import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isForcedOfflineMode,
  resolveCachedTile,
  setForcedOfflineMode,
} from '../pwa/offlineTileProtocol';
import { db } from '../storage/db';
import {
  cacheViewportData,
  downloadOfflineRegion,
  enumerateTilesForBbox,
  estimateOfflineRegion,
  getCachedGaugeTrend,
} from '../storage/offlineRegionManager';
import { saveWaypoint } from '../storage/waypointStore';
import type {
  BoundingBox,
  GeoJsonFeature,
  GeoJsonGeometry,
  StreamFeatureProperties,
  UsgsGaugeTrend,
  WaypointRecord,
} from '../types/trout';
import { generateGpxXml } from '../utils/gpx';

const TEST_BBOX: BoundingBox = [-84.75, 44.64, -84.65, 44.7];

const SAMPLE_STREAM: GeoJsonFeature<StreamFeatureProperties> = {
  type: 'Feature',
  id: 'egle-1001',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-84.72, 44.66],
      [-84.68, 44.67],
    ],
  },
  properties: {
    id: 'egle-1001',
    objectId: 1001,
    comId: 83971213,
    name: 'Au Sable River',
    watershed: 'Au Sable',
    huc8: '04070007',
    reachCode: '04070007000166',
    regCode: 'GR',
    baseStreamType: 'Type 1',
    regDescription: 'GR Designated',
    designated: true,
    qualityTier: 'blue_ribbon',
    isBlueRibbon: true,
    isTroutTrail: false,
    hasPublicAccess: true,
    lengthKm: 3.4,
    centerLat: 44.665,
    centerLng: -84.7,
  },
};

function makeWaypoint(overrides: Partial<WaypointRecord> = {}): WaypointRecord {
  return {
    id: 'wp-1',
    category: 'Fish Caught',
    title: 'Brook Trout',
    lat: 44.6615,
    lng: -84.7145,
    streamName: 'Au Sable River',
    flyPattern: 'Adams #14',
    waterTempF: 52.3,
    fishSpecies: 'Brook Trout',
    fishLengthIn: 11,
    notes: 'Pocket water',
    photoDataUrl: null,
    createdAt: Date.parse('2026-12-14T12:00:00Z'),
    updatedAt: Date.parse('2026-12-14T12:00:00Z'),
    ...overrides,
  };
}

describe('Offline protocol, waypoint validation, GPX 1.1, offlineRegionManager, and vite.config.ts PWA/proxy checks', () => {
  beforeEach(async () => {
    setForcedOfflineMode(false);
    await Promise.all([
      db.waypoints.clear(),
      db.cachedStreams.clear(),
      db.cachedPublicLands.clear(),
      db.cachedBoatingAccess.clear(),
      db.cachedCrossings.clear(),
      db.cachedTroutTrails.clear(),
      db.cachedGauges.clear(),
      db.cachedGaugeTrends.clear(),
      db.offlineRegions.clear(),
      db.offlineTiles.clear(),
    ]);
  });

  afterEach(() => {
    setForcedOfflineMode(false);
    sessionStorage.clear();
  });

  it('clears legacy sessionStorage forced-offline key on boot and keeps forcedOfflineMode in memory only', async () => {
    sessionStorage.setItem('mi_troutroutes_forced_offline', 'true');
    vi.resetModules();

    const freshProtocol = await import('../pwa/offlineTileProtocol');
    expect(sessionStorage.getItem('mi_troutroutes_forced_offline')).toBeNull();
    expect(freshProtocol.isForcedOfflineMode()).toBe(false);

    freshProtocol.setForcedOfflineMode(true);
    expect(freshProtocol.isForcedOfflineMode()).toBe(true);
    expect(sessionStorage.getItem('mi_troutroutes_forced_offline')).toBeNull();
    freshProtocol.setForcedOfflineMode(false);
  });

  it('resolveCachedTile falls back from 0-byte/failing blob to bytes and returns 1x1 transparent PNG when offline or upstream returns HTML', async () => {
    const urlA = 'https://example.org/tiles/10/270/371.png';
    const urlB = 'https://example.org/tiles/10/270/372.png';
    const expectedBytesA = new Uint8Array([137, 80, 78, 71, 10, 20, 30, 40]);
    const expectedBytesB = new Uint8Array([137, 80, 78, 71, 55, 66, 77, 88]);

    await db.offlineTiles.bulkPut([
      {
        tileKey: 'r1:10/270/371',
        url: urlA,
        regionId: 'r1',
        blob: new Blob([]), // 0-byte blob forces fallback to ArrayBuffer bytes
        bytes: expectedBytesA.buffer,
        createdAt: Date.now(),
      },
      {
        tileKey: 'r1:10/270/372',
        url: urlB,
        regionId: 'r1',
        blob: new Blob([]),
        // ArrayBufferView path
        bytes: expectedBytesB as unknown as ArrayBuffer,
        createdAt: Date.now(),
      },
    ]);

    const resA = await resolveCachedTile(`cachedhttps://example.org/tiles/10/270/371.png`);
    expect(Array.from(new Uint8Array(resA.data))).toEqual(Array.from(expectedBytesA));

    const resB = await resolveCachedTile(`cachedhttps://example.org/tiles/10/270/372.png`);
    expect(Array.from(new Uint8Array(resB.data))).toEqual(Array.from(expectedBytesB));

    // Offline missing tile returns 1x1 transparent PNG without calling fetch
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    setForcedOfflineMode(true);
    expect(isForcedOfflineMode()).toBe(true);
    const offlineMiss = await resolveCachedTile('cachedhttps://example.org/tiles/10/999/999.png');
    expect(fetchSpy).not.toHaveBeenCalled();
    const pngHead = Array.from(new Uint8Array(offlineMiss.data).slice(0, 4));
    expect(pngHead).toEqual([137, 80, 78, 71]);

    // Online HTML 200 error page falls back cleanly to 1x1 transparent PNG
    setForcedOfflineMode(false);
    fetchSpy.mockResolvedValueOnce(
      new Response('<html><body>Rate limited</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    );
    const htmlMiss = await resolveCachedTile('cachedhttps://example.org/tiles/10/888/888.png');
    expect(Array.from(new Uint8Array(htmlMiss.data).slice(0, 4))).toEqual([137, 80, 78, 71]);
  });

  it('saveWaypoint rejects NaN and out-of-range coordinates with RangeError and sanitizes non-finite optionals', async () => {
    const baseInput = {
      category: 'Access' as const,
      title: 'Test Access',
      streamName: 'Au Sable River',
      flyPattern: '',
      waterTempF: 50,
      fishSpecies: '',
      fishLengthIn: 12,
      notes: '',
      photoDataUrl: null,
    };

    await expect(
      saveWaypoint({ ...baseInput, lat: Number.NaN, lng: -84.7 }),
    ).rejects.toThrow(RangeError);
    await expect(
      saveWaypoint({ ...baseInput, lat: 44.6, lng: Number.POSITIVE_INFINITY }),
    ).rejects.toThrow(RangeError);
    await expect(
      saveWaypoint({ ...baseInput, lat: 90.1, lng: -84.7 }),
    ).rejects.toThrow(RangeError);
    await expect(
      saveWaypoint({ ...baseInput, lat: -90.1, lng: -84.7 }),
    ).rejects.toThrow(RangeError);
    await expect(
      saveWaypoint({ ...baseInput, lat: 44.6, lng: 180.1 }),
    ).rejects.toThrow(RangeError);
    await expect(
      saveWaypoint({ ...baseInput, lat: 44.6, lng: -180.1 }),
    ).rejects.toThrow(RangeError);

    const saved = await saveWaypoint({
      ...baseInput,
      id: '  wp-trimmed  ',
      lat: 44.6615,
      lng: -84.7145,
      waterTempF: Number.NaN,
      fishLengthIn: Number.POSITIVE_INFINITY,
    });
    expect(saved.id).toBe('wp-trimmed');
    expect(saved.waterTempF).toBeNull();
    expect(saved.fishLengthIn).toBeNull();
  });

  it('generateGpxXml strips XML 1.0 control chars, omits invalid coords (never Null Island), and survives extreme timestamps', () => {
    const xml = generateGpxXml([
      makeWaypoint({
        id: 'wp-valid-ctrl',
        title: 'Clean\u0000\u0007\u0008\u000B\u000C\u001F Title & Spot',
        notes: 'Note\u0001 with control\u001E chars\nand newline',
        createdAt: 1e20, // new Date(1e20) -> Invalid Date
      }),
      makeWaypoint({
        id: 'wp-nan',
        title: 'NaN Waypoint',
        lat: Number.NaN,
        lng: -84.7,
      }),
      makeWaypoint({
        id: 'wp-oob',
        title: 'Out of Range Waypoint',
        lat: 120,
        lng: -200,
      }),
      makeWaypoint({
        id: 'wp-origin',
        title: 'Legit Origin',
        lat: 0,
        lng: 0,
      }),
    ]);

    expect(xml).toContain('<name>Clean Title &amp; Spot</name>');
    expect(xml).toContain('Notes: Note with control chars\nand newline');
    expect(xml).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
    expect(xml).not.toContain('NaN Waypoint');
    expect(xml).not.toContain('Out of Range Waypoint');
    expect(xml).toContain('<name>Legit Origin</name>');
    expect(xml).toContain('<wpt lat="0" lon="0">');
    // Only the 2 valid waypoints are emitted
    expect(xml.match(/<wpt /g)).toHaveLength(2);
    // Extreme timestamp replaced with valid ISO timestamp
    expect(xml).toMatch(/<time>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z<\/time>/);
  });

  it('offlineRegionManager guards NaN bbox/zoom, handles null geometry, rejects HTML/0-byte tiles, and caches gaugeTrends', async () => {
    const est = estimateOfflineRegion(
      [Number.NaN, 44.64, -84.65, 44.7] as BoundingBox,
      Number.NaN,
      12,
    );
    expect(Number.isFinite(est.tileCount)).toBe(true);
    expect(Number.isFinite(est.estimatedBytes)).toBe(true);
    expect(est.tileCount).toBeGreaterThan(0);

    const tiles = enumerateTilesForBbox(
      [Number.NaN, Number.NaN, Number.NaN, Number.NaN] as BoundingBox,
      Number.NaN,
      Number.NaN,
    );
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toEqual({ z: 0, x: 0, y: 0 });

    // Null geometry write-through caching does not throw
    await expect(
      cacheViewportData({
        streams: [
          {
            ...SAMPLE_STREAM,
            geometry: null as unknown as GeoJsonGeometry,
          },
        ],
      }),
    ).resolves.toBeUndefined();

    // HTML / 0-byte tile responses are rejected
    let callIdx = 0;
    const requestedTileUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      requestedTileUrls.push(String(input));
      callIdx += 1;
      if (callIdx % 2 === 1) {
        return new Response('<html>error</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        });
      }
      return new Response(new Uint8Array(0), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
    });

    const trend: UsgsGaugeTrend = {
      siteCode: '04136500',
      fetchedAt: Date.now(),
      points: [{ date: '2026-12-14', dischargeCfs: 920, waterTempF: 39.2 }],
    };

    const badRegion = await downloadOfflineRegion({
      name: 'Invalid Tiles Pack',
      bbox: TEST_BBOX,
      baseLayer: 'topo',
      tileUrlTemplate: 'cachedhttps://example.org/tiles/{z}/{y}/{x}.png',
      minZoom: 8,
      maxZoom: 9,
      streams: [SAMPLE_STREAM],
      publicLands: [],
      boatingAccess: [],
      crossings: [],
      troutTrails: [],
      gauges: [],
      gaugeTrends: [trend],
    });

    expect(requestedTileUrls.every((u) => u.startsWith('https://'))).toBe(true);
    expect(badRegion.tileCount).toBe(0);
    expect(await db.offlineTiles.count()).toBe(0);

    // Optional gaugeTrends persisted cleanly
    const cachedTrend = await getCachedGaugeTrend('04136500');
    expect(cachedTrend).not.toBeNull();
    expect(cachedTrend?.points).toHaveLength(1);
    expect(cachedTrend?.points[0]?.dischargeCfs).toBe(920);
  });

  it('generateGpxXml strips \\uFFFE, \\uFFFF, and unpaired surrogates while preserving valid surrogate pairs, and cappedWarning triggers above 400 tiles', () => {
    const xml = generateGpxXml([
      makeWaypoint({
        id: 'wp-unicode',
        title: 'Fish\uFFFE Spot\uFFFF \uDC00\uD800 🐟',
        notes: 'Valid pair 🐟 plus lone \uDBFF high',
      }),
    ]);

    expect(xml).toContain('Fish Spot  🐟');
    expect(xml).toContain('Notes: Valid pair 🐟 plus lone  high');
    expect(xml).not.toMatch(/[\uFFFE\uFFFF]/);
    expect(xml).not.toMatch(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/,
    );

    const smallEstimate = estimateOfflineRegion([-84.72, 44.65, -84.68, 44.67], 8, 12);
    expect(smallEstimate.tileCount).toBeLessThanOrEqual(400);
    expect(smallEstimate.cappedWarning).toBe(false);

    const over400Estimate = estimateOfflineRegion([-86.2, 43.8, -84.2, 45.2], 8, 13);
    expect(over400Estimate.tileCount).toBeGreaterThan(400);
    expect(over400Estimate.cappedWarning).toBe(true);
  });
});
