import type {
  BaseLayerId,
  BoatingAccessProperties,
  BoundingBox,
  GeoJsonFeature,
  GeoJsonGeometry,
  OfflineRegionRecord,
  PropertyParcelProperties,
  PublicLandProperties,
  StreamCrossingProperties,
  StreamFeatureProperties,
  TroutTrailPointProperties,
  UsgsGaugeReading,
  UsgsGaugeTrend,
} from '../types/trout';
import {
  db,
  type CachedBoatingAccessRow,
  type CachedCrossingRow,
  type CachedGaugeRow,
  type CachedGaugeTrendRow,
  type CachedParcelRecord,
  type CachedPublicLandRow,
  type CachedStreamRow,
  type CachedTroutTrailRow,
  type OfflineTileRow,
} from './db';

const MAX_OFFLINE_TILES_WARNING_THRESHOLD = 400;
const MAX_DOWNLOAD_TILES = 400;
const ESTIMATED_TILE_BYTES = 22 * 1024;
const ESTIMATED_VECTOR_BYTES = 350 * 1024;
const TILE_FETCH_CONCURRENCY = 6;

export interface TileCoord {
  z: number;
  x: number;
  y: number;
}

export interface OfflineRegionEstimate {
  tileCount: number;
  estimatedBytes: number;
  cappedWarning: boolean;
}

export interface CacheViewportDataInput {
  streams?: GeoJsonFeature<StreamFeatureProperties>[];
  publicLands?: GeoJsonFeature<PublicLandProperties>[];
  boatingAccess?: GeoJsonFeature<BoatingAccessProperties>[];
  crossings?: GeoJsonFeature<StreamCrossingProperties>[];
  troutTrails?: GeoJsonFeature<TroutTrailPointProperties>[];
  parcels?: GeoJsonFeature<PropertyParcelProperties>[];
  gauges?: UsgsGaugeReading[];
  gaugeTrend?: UsgsGaugeTrend | null;
  gaugeTrends?: UsgsGaugeTrend[];
}

export interface CachedViewportDataResult {
  streams: GeoJsonFeature<StreamFeatureProperties>[];
  publicLands: GeoJsonFeature<PublicLandProperties>[];
  boatingAccess: GeoJsonFeature<BoatingAccessProperties>[];
  crossings: GeoJsonFeature<StreamCrossingProperties>[];
  troutTrails: GeoJsonFeature<TroutTrailPointProperties>[];
  parcels: GeoJsonFeature<PropertyParcelProperties>[];
  gauges: UsgsGaugeReading[];
}

export interface DownloadOfflineRegionParams {
  name: string;
  bbox: BoundingBox;
  baseLayer: BaseLayerId;
  tileUrlTemplate: string;
  minZoom?: number;
  maxZoom?: number;
  streams: GeoJsonFeature<StreamFeatureProperties>[];
  publicLands: GeoJsonFeature<PublicLandProperties>[];
  boatingAccess: GeoJsonFeature<BoatingAccessProperties>[];
  crossings: GeoJsonFeature<StreamCrossingProperties>[];
  troutTrails: GeoJsonFeature<TroutTrailPointProperties>[];
  parcels?: GeoJsonFeature<PropertyParcelProperties>[];
  gauges: UsgsGaugeReading[];
  gaugeTrends?: UsgsGaugeTrend[];
  onProgress?: (done: number, total: number) => void;
}

interface Bounds2D {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

function normalizeBbox(bbox: BoundingBox): BoundingBox {
  const w0 = Number.isFinite(bbox[0]) ? bbox[0] : 0;
  const s0 = Number.isFinite(bbox[1]) ? bbox[1] : 0;
  const e0 = Number.isFinite(bbox[2]) ? bbox[2] : w0;
  const n0 = Number.isFinite(bbox[3]) ? bbox[3] : s0;
  const west = Math.min(w0, e0);
  const south = Math.min(s0, n0);
  const east = Math.max(w0, e0);
  const north = Math.max(s0, n0);
  return [west, south, east, north];
}

function extendBounds(bounds: Bounds2D, coord: [number, number]): void {
  if (!Array.isArray(coord) || coord.length < 2) {
    return;
  }
  const [lng, lat] = coord;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
    return;
  }
  if (lng < bounds.minLng) bounds.minLng = lng;
  if (lat < bounds.minLat) bounds.minLat = lat;
  if (lng > bounds.maxLng) bounds.maxLng = lng;
  if (lat > bounds.maxLat) bounds.maxLat = lat;
}

function computeGeometryBounds(
  geometry: GeoJsonGeometry | null | undefined,
  fallbackLng = 0,
  fallbackLat = 0,
): Bounds2D {
  const safeFallbackLng = Number.isFinite(fallbackLng) ? fallbackLng : 0;
  const safeFallbackLat = Number.isFinite(fallbackLat) ? fallbackLat : 0;
  const bounds: Bounds2D = {
    minLng: Number.POSITIVE_INFINITY,
    minLat: Number.POSITIVE_INFINITY,
    maxLng: Number.NEGATIVE_INFINITY,
    maxLat: Number.NEGATIVE_INFINITY,
  };

  if (geometry && typeof geometry.type === 'string') {
    switch (geometry.type) {
      case 'Point':
        extendBounds(bounds, geometry.coordinates);
        break;
      case 'MultiPoint':
      case 'LineString':
        if (Array.isArray(geometry.coordinates)) {
          for (const coord of geometry.coordinates) {
            extendBounds(bounds, coord);
          }
        }
        break;
      case 'MultiLineString':
      case 'Polygon':
        if (Array.isArray(geometry.coordinates)) {
          for (const ring of geometry.coordinates) {
            if (!Array.isArray(ring)) continue;
            for (const coord of ring) {
              extendBounds(bounds, coord);
            }
          }
        }
        break;
      case 'MultiPolygon':
        if (Array.isArray(geometry.coordinates)) {
          for (const polygon of geometry.coordinates) {
            if (!Array.isArray(polygon)) continue;
            for (const ring of polygon) {
              if (!Array.isArray(ring)) continue;
              for (const coord of ring) {
                extendBounds(bounds, coord);
              }
            }
          }
        }
        break;
    }
  }

  if (!Number.isFinite(bounds.minLng) || !Number.isFinite(bounds.minLat)) {
    return {
      minLng: safeFallbackLng,
      minLat: safeFallbackLat,
      maxLng: safeFallbackLng,
      maxLat: safeFallbackLat,
    };
  }

  return bounds;
}

function intersectsBbox(row: Bounds2D, bbox: BoundingBox): boolean {
  return (
    row.maxLng >= bbox[0] &&
    row.minLng <= bbox[2] &&
    row.maxLat >= bbox[1] &&
    row.minLat <= bbox[3]
  );
}

export function lngLatToTileXY(lng: number, lat: number, zoom: number): { x: number; y: number } {
  const safeZoom = Number.isFinite(zoom) ? zoom : 0;
  const safeLng = Number.isFinite(lng) ? Math.max(-180, Math.min(180, lng)) : 0;
  const safeLat = Number.isFinite(lat) ? lat : 0;

  const z = Math.max(0, Math.min(22, Math.floor(safeZoom)));
  const n = 2 ** z;
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, safeLat));
  const latRad = (clampedLat * Math.PI) / 180;
  const rawX = Math.floor(((safeLng + 180) / 360) * n);
  const rawY = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );

  return {
    x: Math.max(0, Math.min(n - 1, rawX)),
    y: Math.max(0, Math.min(n - 1, rawY)),
  };
}

export function enumerateTilesForBbox(
  bbox: BoundingBox,
  minZoom: number,
  maxZoom: number,
): TileCoord[] {
  const [west, south, east, north] = normalizeBbox(bbox);
  const safeMin = Number.isFinite(minZoom) ? minZoom : 0;
  const safeMax = Number.isFinite(maxZoom) ? maxZoom : safeMin;
  const zMin = Math.max(0, Math.floor(Math.min(safeMin, safeMax)));
  const zMax = Math.max(0, Math.floor(Math.max(safeMin, safeMax)));

  const tiles: TileCoord[] = [];
  for (let z = zMin; z <= zMax; z += 1) {
    const topLeft = lngLatToTileXY(west, north, z);
    const bottomRight = lngLatToTileXY(east, south, z);
    const minX = Math.min(topLeft.x, bottomRight.x);
    const maxX = Math.max(topLeft.x, bottomRight.x);
    const minY = Math.min(topLeft.y, bottomRight.y);
    const maxY = Math.max(topLeft.y, bottomRight.y);

    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        tiles.push({ z, x, y });
      }
    }
  }

  return tiles;
}

export function estimateOfflineRegion(
  bbox: BoundingBox,
  minZoom = 8,
  maxZoom = 13,
): OfflineRegionEstimate {
  const [west, south, east, north] = normalizeBbox(bbox);
  const safeMin = Number.isFinite(minZoom) ? minZoom : 8;
  const safeMax = Number.isFinite(maxZoom) ? maxZoom : 13;
  const zMin = Math.max(0, Math.floor(Math.min(safeMin, safeMax)));
  const zMax = Math.max(0, Math.floor(Math.max(safeMin, safeMax)));

  let tileCount = 0;
  for (let z = zMin; z <= zMax; z += 1) {
    const topLeft = lngLatToTileXY(west, north, z);
    const bottomRight = lngLatToTileXY(east, south, z);
    const width = Math.abs(bottomRight.x - topLeft.x) + 1;
    const height = Math.abs(bottomRight.y - topLeft.y) + 1;
    tileCount += width * height;
  }

  return {
    tileCount,
    estimatedBytes: tileCount * ESTIMATED_TILE_BYTES + ESTIMATED_VECTOR_BYTES,
    cappedWarning: tileCount > MAX_OFFLINE_TILES_WARNING_THRESHOLD,
  };
}

function formatTileUrl(template: string, tile: TileCoord): string {
  return template
    .replace(/^cachedhttps:\/\//i, 'https://')
    .replace(/\{s\}/g, 'a')
    .replace(/\{z\}/g, String(tile.z))
    .replace(/\{x\}/g, String(tile.x))
    .replace(/\{y\}/g, String(tile.y));
}

function resolveFeatureId(
  propId: string | undefined,
  featureId: string | number | undefined,
  prefix: string,
  index: number,
): string {
  if (propId && propId.length > 0) return propId;
  if (featureId !== undefined && String(featureId).length > 0) return String(featureId);
  return `${prefix}-${index}`;
}

export async function cacheViewportData(input: CacheViewportDataInput): Promise<void> {
  const now = Date.now();

  const streamRows: CachedStreamRow[] = (input.streams ?? []).map((feature, idx) => {
    const bounds = computeGeometryBounds(
      feature.geometry,
      feature.properties.centerLng,
      feature.properties.centerLat,
    );
    return {
      id: resolveFeatureId(feature.properties.id, feature.id, 'stream', idx),
      ...bounds,
      feature,
      updatedAt: now,
    };
  });

  const publicLandRows: CachedPublicLandRow[] = (input.publicLands ?? []).map((feature, idx) => {
    const bounds = computeGeometryBounds(
      feature.geometry,
      feature.properties.centerLng,
      feature.properties.centerLat,
    );
    return {
      id: resolveFeatureId(feature.properties.id, feature.id, 'public-land', idx),
      ...bounds,
      feature,
      updatedAt: now,
    };
  });

  const boatingRows: CachedBoatingAccessRow[] = (input.boatingAccess ?? []).map((feature, idx) => {
    const bounds = computeGeometryBounds(
      feature.geometry,
      feature.properties.lng,
      feature.properties.lat,
    );
    return {
      id: resolveFeatureId(feature.properties.id, feature.id, 'boating', idx),
      ...bounds,
      feature,
      updatedAt: now,
    };
  });

  const crossingRows: CachedCrossingRow[] = (input.crossings ?? []).map((feature, idx) => {
    const bounds = computeGeometryBounds(
      feature.geometry,
      feature.properties.lng,
      feature.properties.lat,
    );
    return {
      id: resolveFeatureId(feature.properties.id, feature.id, 'crossing', idx),
      ...bounds,
      feature,
      updatedAt: now,
    };
  });

  const troutTrailRows: CachedTroutTrailRow[] = (input.troutTrails ?? []).map((feature, idx) => {
    const bounds = computeGeometryBounds(
      feature.geometry,
      feature.properties.lng,
      feature.properties.lat,
    );
    return {
      id: resolveFeatureId(feature.properties.id, feature.id, 'trout-trail', idx),
      ...bounds,
      feature,
      updatedAt: now,
    };
  });

  const parcelRows: CachedParcelRecord[] = (input.parcels ?? []).map((feature, idx) => {
    const bounds = computeGeometryBounds(feature.geometry);
    return {
      id: resolveFeatureId(feature.properties.id, feature.id, 'parcel', idx),
      ...bounds,
      cachedAt: now,
      feature,
    };
  });

  const gaugeRows: CachedGaugeRow[] = (input.gauges ?? []).map((reading) => ({
    siteCode: reading.siteCode,
    reading,
    updatedAt: now,
  }));

  const trendsList: UsgsGaugeTrend[] = [];
  if (input.gaugeTrend) {
    trendsList.push(input.gaugeTrend);
  }
  if (input.gaugeTrends && input.gaugeTrends.length > 0) {
    trendsList.push(...input.gaugeTrends);
  }
  const trendRows: CachedGaugeTrendRow[] = trendsList.map((trend) => ({
    siteCode: trend.siteCode,
    trend,
  }));

  await db.transaction(
    'rw',
    [
      db.cachedStreams,
      db.cachedPublicLands,
      db.cachedBoatingAccess,
      db.cachedCrossings,
      db.cachedTroutTrails,
      db.cachedParcels,
      db.cachedGauges,
      db.cachedGaugeTrends,
    ],
    async () => {
      if (streamRows.length > 0) await db.cachedStreams.bulkPut(streamRows);
      if (publicLandRows.length > 0) await db.cachedPublicLands.bulkPut(publicLandRows);
      if (boatingRows.length > 0) await db.cachedBoatingAccess.bulkPut(boatingRows);
      if (crossingRows.length > 0) await db.cachedCrossings.bulkPut(crossingRows);
      if (troutTrailRows.length > 0) await db.cachedTroutTrails.bulkPut(troutTrailRows);
      if (parcelRows.length > 0) await db.cachedParcels.bulkPut(parcelRows);
      if (gaugeRows.length > 0) await db.cachedGauges.bulkPut(gaugeRows);
      if (trendRows.length > 0) await db.cachedGaugeTrends.bulkPut(trendRows);
    },
  );
}

export async function loadCachedViewportData(
  bbox: BoundingBox,
  _zoom = 12,
): Promise<CachedViewportDataResult> {
  const normalized = normalizeBbox(bbox);

  const [
    streamRows,
    publicLandRows,
    boatingRows,
    crossingRows,
    trailRows,
    parcelRows,
    gaugeRows,
  ] = await Promise.all([
    db.cachedStreams.where('maxLng').aboveOrEqual(normalized[0]).toArray(),
    db.cachedPublicLands.where('maxLng').aboveOrEqual(normalized[0]).toArray(),
    db.cachedBoatingAccess.where('maxLng').aboveOrEqual(normalized[0]).toArray(),
    db.cachedCrossings.where('maxLng').aboveOrEqual(normalized[0]).toArray(),
    db.cachedTroutTrails.where('maxLng').aboveOrEqual(normalized[0]).toArray(),
    db.cachedParcels.where('maxLng').aboveOrEqual(normalized[0]).toArray(),
    db.cachedGauges.toArray(),
  ]);

  const streams = streamRows
    .filter((row) => intersectsBbox(row, normalized))
    .map((row) => row.feature);

  const publicLands = publicLandRows
    .filter((row) => intersectsBbox(row, normalized))
    .map((row) => row.feature);

  const boatingAccess = boatingRows
    .filter((row) => intersectsBbox(row, normalized))
    .map((row) => row.feature);

  const crossings = crossingRows
    .filter((row) => intersectsBbox(row, normalized))
    .map((row) => row.feature);

  const troutTrails = trailRows
    .filter((row) => intersectsBbox(row, normalized))
    .map((row) => row.feature);

  const parcels = parcelRows
    .filter((row) => intersectsBbox(row, normalized))
    .map((row) => row.feature);

  const gauges: UsgsGaugeReading[] = gaugeRows
    .filter(
      (row) =>
        row.reading.lng >= normalized[0] &&
        row.reading.lng <= normalized[2] &&
        row.reading.lat >= normalized[1] &&
        row.reading.lat <= normalized[3],
    )
    .map((row) => ({
      ...row.reading,
      isStale: true,
      sourceStatus: 'cached',
    }));

  return {
    streams,
    publicLands,
    boatingAccess,
    crossings,
    troutTrails,
    parcels,
    gauges,
  };
}

export async function getCachedGaugeTrend(siteCode: string): Promise<UsgsGaugeTrend | null> {
  const row = await db.cachedGaugeTrends.get(siteCode);
  return row ? row.trend : null;
}

async function blobToArrayBufferIfNeeded(blob: Blob): Promise<ArrayBuffer | undefined> {
  if (typeof blob.arrayBuffer === 'function') {
    return undefined;
  }

  if (typeof FileReader !== 'undefined') {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('FileReader did not produce an ArrayBuffer'));
        }
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error('Failed to read blob'));
      };
      reader.readAsArrayBuffer(blob);
    });
  }

  return undefined;
}

const TILE_FETCH_TIMEOUT_MS = 10_000;

async function fetchTileData(url: string): Promise<{ blob: Blob; bytes?: ArrayBuffer } | null> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(new Error('Tile fetch timed out')), TILE_FETCH_TIMEOUT_MS)
    : undefined;

  try {
    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) {
      return null;
    }

    const contentType = (response.headers?.get('content-type') || '').toLowerCase();
    if (
      contentType.includes('json') ||
      contentType.includes('html') ||
      contentType.includes('xml')
    ) {
      return null;
    }

    if (typeof response.blob === 'function') {
      const blob = await response.blob();
      if (blob.size === 0) {
        return null;
      }
      const bytes = await blobToArrayBufferIfNeeded(blob);
      return { blob, bytes };
    }

    if (typeof response.arrayBuffer === 'function') {
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0) {
        return null;
      }
      const blob = new Blob([buffer], { type: 'image/png' });
      const bytes = typeof blob.arrayBuffer === 'function' ? undefined : buffer;
      return { blob, bytes };
    }

    return null;
  } catch {
    return null;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function downloadOfflineRegion(
  params: DownloadOfflineRegionParams,
): Promise<OfflineRegionRecord> {
  const rawMin = Number.isFinite(params.minZoom) ? (params.minZoom as number) : 8;
  const rawMax = Number.isFinite(params.maxZoom) ? (params.maxZoom as number) : 13;
  const minZoom = Math.max(0, Math.floor(Math.min(rawMin, rawMax)));
  const maxZoom = Math.max(0, Math.floor(Math.max(rawMin, rawMax)));
  const normalizedBbox = normalizeBbox(params.bbox);
  const regionId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `region-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await cacheViewportData({
    streams: params.streams,
    publicLands: params.publicLands,
    boatingAccess: params.boatingAccess,
    crossings: params.crossings,
    troutTrails: params.troutTrails,
    parcels: params.parcels,
    gauges: params.gauges,
    gaugeTrends: params.gaugeTrends,
  });

  const allTiles = enumerateTilesForBbox(normalizedBbox, minZoom, maxZoom);
  const tiles = allTiles.slice(0, MAX_DOWNLOAD_TILES);
  const total = tiles.length;
  let done = 0;

  params.onProgress?.(0, total);

  const tileRows: OfflineTileRow[] = [];
  let nextIndex = 0;
  const now = Date.now();

  if (total > 0) {
    const workerCount = Math.min(TILE_FETCH_CONCURRENCY, total);
    const workers = Array.from({ length: workerCount }, async () => {
      while (nextIndex < tiles.length) {
        const currentIdx = nextIndex;
        nextIndex += 1;
        const tile = tiles[currentIdx];
        if (!tile) {
          continue;
        }

        const url = formatTileUrl(params.tileUrlTemplate, tile);
        const tileData = await fetchTileData(url);
        if (tileData) {
          tileRows.push({
            tileKey: `${regionId}:${tile.z}/${tile.x}/${tile.y}`,
            url,
            regionId,
            blob: tileData.blob,
            ...(tileData.bytes ? { bytes: tileData.bytes } : {}),
            createdAt: now,
          });
        }

        done += 1;
        params.onProgress?.(done, total);
      }
    });

    await Promise.all(workers);
  }

  const storedBytes = tileRows.reduce(
    (sum, row) => sum + (row.bytes?.byteLength ?? row.blob.size ?? 0),
    0,
  );
  const vectorBytes =
    params.streams.length * 1536 +
    params.publicLands.length * 3072 +
    (params.boatingAccess.length + params.crossings.length + params.troutTrails.length) * 512 +
    params.gauges.length * 512;

  const regionRecord: OfflineRegionRecord = {
    id: regionId,
    name: params.name,
    bbox: normalizedBbox,
    baseLayer: params.baseLayer,
    minZoom,
    maxZoom,
    tileCount: tileRows.length,
    estimatedBytes: storedBytes + vectorBytes,
    streamCount: params.streams.length,
    accessCount:
      params.boatingAccess.length + params.crossings.length + params.troutTrails.length,
    publicLandCount: params.publicLands.length,
    createdAt: now,
  };

  await db.transaction('rw', [db.offlineTiles, db.offlineRegions], async () => {
    if (tileRows.length > 0) {
      await db.offlineTiles.bulkPut(tileRows);
    }
    await db.offlineRegions.put(regionRecord);
  });

  return regionRecord;
}

export async function listOfflineRegions(): Promise<OfflineRegionRecord[]> {
  return db.offlineRegions.orderBy('createdAt').reverse().toArray();
}

export async function deleteOfflineRegion(id: string): Promise<void> {
  await db.transaction('rw', [db.offlineRegions, db.offlineTiles], async () => {
    await db.offlineTiles.where('regionId').equals(id).delete();
    await db.offlineRegions.delete(id);
  });
}
