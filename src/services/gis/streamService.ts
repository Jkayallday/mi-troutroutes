import { GIS_GUARDRAILS, MICHIGAN_ENDPOINTS } from '../../config/michiganData';
import type {
  BoundingBox,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  RegulationCode,
  StreamFeatureProperties,
  StreamQualityTier,
  TroutTrailPointProperties,
} from '../../types/trout';
import {
  fetchArcGisBboxGeoJson,
  getStreamSimplificationOffset,
  getStreamWhereClause,
  isAbortError,
} from './arcgisClient';
import { loadFallbackBundle } from './fallbackLoader';
import {
  bboxIntersects,
  computePolylineMiles,
  distanceToStreamMiles,
  featureCenterAndBbox,
  haversineMiles,
} from './spatialUtils';

export interface StreamViewportOptions {
  signal?: AbortSignal;
  forceOffline?: boolean;
}

export interface StreamViewportResult {
  streams: GeoJsonFeatureCollection<StreamFeatureProperties>;
  troutTrails: GeoJsonFeatureCollection<TroutTrailPointProperties>;
  isFallback: boolean;
  fallbackReason?: string;
}

interface EgleStreamRawProps {
  OBJECTID?: number;
  ComID?: number | null;
  GNISName?: string | null;
  ReachCode?: string | null;
  Designated?: number | null;
  StreamType1?: string | null;
  StreamType2?: string | null;
  RegulationType?: string | null;
  RegulationTypeDescription?: string | null;
  Shape__Length?: number | null;
}

interface BlueRibbonRawProps {
  OBJECTID?: number;
  COMID?: number | null;
  GNISName?: string | null;
  Name?: string | null;
  ReachCode?: string | null;
  BlueRibbonTroutStreamDescriptio?: string | null;
  UpstreamLimit?: string | null;
  DownstreamLimit?: string | null;
  LengthKM?: number | null;
}

interface MdnrGrRawProps {
  OBJECTID?: number;
  DNRName?: string | null;
  WaterID?: number | null;
  PermanentIdentifier?: string | null;
  StreamType?: string | null;
  GearRestriction?: string | null;
  RegulationDesc?: string | null;
  GRFSeasonStart?: string | null;
  GRFSeasonEnd?: string | null;
  GRPSeasonStart?: string | null;
  GRPSeasonEnd?: string | null;
  GRDPL?: string | null;
  GRTackle?: string | null;
  GRSL?: string | null;
  GRLocDesc?: string | null;
}

interface Huc8RawProps {
  HUC_8?: string | null;
  Name?: string | null;
}

interface TroutTrailRawProps {
  OBJECTID?: number;
  locationname?: string | null;
  locationcounty?: string | null;
  locationdesignation?: string | null;
  speciesconcatenation?: string | null;
  locationdescription?: string | null;
  locationdirections?: string | null;
  regionalvisitorurl?: string | null;
  latitude2?: number | null;
  longitude2?: number | null;
}

interface BlueRibbonIndex {
  byComId: Map<number, BlueRibbonRawProps>;
  byReachCode: Map<string, BlueRibbonRawProps>;
  features: GeoJsonFeature<BlueRibbonRawProps>[];
}

interface IndexedGrFeature {
  feature: GeoJsonFeature<MdnrGrRawProps>;
  asStreamFeature: GeoJsonFeature<StreamFeatureProperties>;
  bbox: BoundingBox;
  normalizedName: string;
}

interface BlueRibbonStore {
  bboxes: BoundingBox[];
  byKey: Map<string, GeoJsonFeature<BlueRibbonRawProps>>;
  byComId: Map<number, BlueRibbonRawProps>;
  byReachCode: Map<string, BlueRibbonRawProps>;
}

interface GrTierStore {
  bboxes: BoundingBox[];
  byObjectId: Map<number, IndexedGrFeature>;
}

interface Huc8Entry {
  huc8: string;
  name: string;
}

interface Huc8QueryCacheEntry {
  bbox: BoundingBox;
  entries: Huc8Entry[];
}

interface Huc8Store {
  queries: Huc8QueryCacheEntry[];
  map: Map<string, string>;
}

const MAX_CACHED_BBOXES = 24;

let blueRibbonStoreByTier: Record<'coarse' | 'fine', BlueRibbonStore> = {
  coarse: {
    bboxes: [],
    byKey: new Map(),
    byComId: new Map(),
    byReachCode: new Map(),
  },
  fine: {
    bboxes: [],
    byKey: new Map(),
    byComId: new Map(),
    byReachCode: new Map(),
  },
};

let mdnrGrStoreByTier: Record<'coarse' | 'fine', GrTierStore> = {
  coarse: { bboxes: [], byObjectId: new Map() },
  fine: { bboxes: [], byObjectId: new Map() },
};

let huc8Store: Huc8Store = {
  queries: [],
  map: new Map(),
};

export function clearStreamServiceCaches(): void {
  blueRibbonStoreByTier = {
    coarse: {
      bboxes: [],
      byKey: new Map(),
      byComId: new Map(),
      byReachCode: new Map(),
    },
    fine: {
      bboxes: [],
      byKey: new Map(),
      byComId: new Map(),
      byReachCode: new Map(),
    },
  };
  mdnrGrStoreByTier = {
    coarse: { bboxes: [], byObjectId: new Map() },
    fine: { bboxes: [], byObjectId: new Map() },
  };
  huc8Store = {
    queries: [],
    map: new Map(),
  };
}

function bboxContains(outer: BoundingBox, inner: BoundingBox): boolean {
  return (
    outer[0] <= inner[0] &&
    outer[1] <= inner[1] &&
    outer[2] >= inner[2] &&
    outer[3] >= inner[3]
  );
}

function recordCachedBbox(list: BoundingBox[], bbox: BoundingBox): void {
  if (list.some((existing) => bboxContains(existing, bbox))) {
    return;
  }
  list.push(bbox);
  if (list.length > MAX_CACHED_BBOXES) {
    list.shift();
  }
}

function cleanText(val: unknown): string {
  if (typeof val !== 'string') {
    return '';
  }
  return val.trim();
}

function normalizeNameForMatch(name: string): string {
  return name
    .toLowerCase()
    .replace(/\bau\s+sable\b/g, 'ausable')
    .replace(/[^a-z0-9]/g, '');
}

function formatSeasonRange(startRaw: unknown, endRaw: unknown): string {
  const start = cleanText(startRaw);
  const end = cleanText(endRaw);
  if (start && end) {
    if (start === end) {
      return start;
    }
    if (start.includes(':') && end.includes(':')) {
      return `Opens ${start}; Closes ${end}`;
    }
    return `${start} – ${end}`;
  }
  return start || end;
}

function formatGrSpecialSeason(
  gr?: Pick<
    MdnrGrRawProps,
    'GRFSeasonStart' | 'GRFSeasonEnd' | 'GRPSeasonStart' | 'GRPSeasonEnd'
  > | null
): string | null {
  if (!gr) {
    return null;
  }
  const fishing = formatSeasonRange(gr.GRFSeasonStart, gr.GRFSeasonEnd);
  const possession = formatSeasonRange(gr.GRPSeasonStart, gr.GRPSeasonEnd);
  if (fishing && possession) {
    if (fishing === possession) {
      return fishing;
    }
    return `Fishing: ${fishing} · Possession: ${possession}`;
  }
  if (fishing) {
    return fishing;
  }
  if (possession) {
    return `Possession: ${possession}`;
  }
  return null;
}

export type RegulationRawInput =
  | string
  | null
  | undefined
  | {
      RegulationType?: string | null;
      RegulationTypeDescription?: string | null;
      RegulationDesc?: string | null;
      StreamType1?: string | null;
      StreamType2?: string | null;
      GearRestriction?: string | null;
      StreamType?: string | null;
    };

export function normalizeRegulationCode(
  raw: RegulationRawInput
): RegulationCode {
  if (!raw) {
    return 'Type 1';
  }

  let combined = '';
  let gearRestrictionVal = '';

  if (typeof raw === 'string') {
    combined = raw.trim();
  } else {
    gearRestrictionVal = cleanText(raw.GearRestriction);
    combined = [
      cleanText(raw.RegulationType),
      cleanText(raw.StreamType1),
      cleanText(raw.StreamType2),
      cleanText(raw.StreamType),
      cleanText(raw.RegulationTypeDescription),
      cleanText(raw.RegulationDesc),
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (!combined && !gearRestrictionVal) {
    return 'Type 1';
  }

  if (
    /\bRA\b/i.test(combined) ||
    /\bresearch\s*area\b/i.test(combined)
  ) {
    return 'RA';
  }

  if (
    gearRestrictionVal ||
    /\bGR\d*\b/i.test(combined) ||
    /\bgear\s*restrict/i.test(combined)
  ) {
    return 'GR';
  }

  if (
    /\bBTRA\b/i.test(combined) ||
    /\bbrook\s*trout\s*restoration/i.test(combined)
  ) {
    return 'BTRA';
  }

  if (/\bType\s*4\b/i.test(combined) || /^4$/.test(combined)) {
    return 'Type 4';
  }
  if (/\bType\s*3\b/i.test(combined) || /^3$/.test(combined)) {
    return 'Type 3';
  }
  if (/\bType\s*2\b/i.test(combined) || /^2$/.test(combined)) {
    return 'Type 2';
  }
  if (/\bType\s*1\b/i.test(combined) || /^1$/.test(combined)) {
    return 'Type 1';
  }

  return 'Type 1';
}

async function getBlueRibbonIndex(
  bbox: BoundingBox,
  zoom: number,
  signal?: AbortSignal
): Promise<BlueRibbonIndex> {
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const tier: 'coarse' | 'fine' =
    zoom < GIS_GUARDRAILS.midStreamDetailZoom ? 'coarse' : 'fine';
  const tierStore = blueRibbonStoreByTier[tier];

  if (tierStore.bboxes.some((cached) => bboxContains(cached, bbox))) {
    return {
      byComId: tierStore.byComId,
      byReachCode: tierStore.byReachCode,
      features: Array.from(tierStore.byKey.values()),
    };
  }

  const maxAllowableOffset =
    zoom < GIS_GUARDRAILS.midStreamDetailZoom ? 0.008 : 0.0005;
  const maxRecords = 2000;

  const fc = await fetchArcGisBboxGeoJson<BlueRibbonRawProps>(
    MICHIGAN_ENDPOINTS.blueRibbonStreams,
    bbox,
    {
      outFields:
        'OBJECTID,COMID,GNISName,Name,ReachCode,BlueRibbonTroutStreamDescriptio,UpstreamLimit,DownstreamLimit,LengthKM',
      maxAllowableOffset,
      maxRecords,
      timeoutMs: 12_000,
      signal,
    }
  );

  for (let i = 0; i < fc.features.length; i += 1) {
    const feat = fc.features[i];
    const props = feat.properties;
    const rc = cleanText(props.ReachCode);
    const key =
      typeof props.OBJECTID === 'number' && Number.isFinite(props.OBJECTID)
        ? `oid-${props.OBJECTID}`
        : typeof props.COMID === 'number' && Number.isFinite(props.COMID)
          ? `com-${props.COMID}`
          : rc || `idx-${tierStore.byKey.size + i}`;

    tierStore.byKey.set(key, feat);
    if (typeof props.COMID === 'number' && Number.isFinite(props.COMID)) {
      tierStore.byComId.set(props.COMID, props);
    }
    if (rc) {
      tierStore.byReachCode.set(rc, props);
    }
  }

  if (fc.features.length < maxRecords) {
    recordCachedBbox(tierStore.bboxes, bbox);
  }

  return {
    byComId: tierStore.byComId,
    byReachCode: tierStore.byReachCode,
    features: Array.from(tierStore.byKey.values()),
  };
}

async function getGearRestrictedFeatures(
  bbox: BoundingBox,
  zoom: number,
  signal?: AbortSignal
): Promise<IndexedGrFeature[]> {
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const tier: 'coarse' | 'fine' =
    zoom < GIS_GUARDRAILS.midStreamDetailZoom ? 'coarse' : 'fine';
  const tierStore = mdnrGrStoreByTier[tier];

  if (tierStore.bboxes.some((cached) => bboxContains(cached, bbox))) {
    return Array.from(tierStore.byObjectId.values());
  }

  const maxAllowableOffset = tier === 'coarse' ? 0.008 : 0.001;
  const timeoutMs = tier === 'coarse' ? 12_000 : 12_000;
  const queryBboxes: BoundingBox[] =
    bbox[2] - bbox[0] > 5 || bbox[3] - bbox[1] > 4
      ? (() => {
          const midLng = (bbox[0] + bbox[2]) / 2;
          const midLat = (bbox[1] + bbox[3]) / 2;
          return [
            [bbox[0], bbox[1], midLng, midLat],
            [midLng, bbox[1], bbox[2], midLat],
            [bbox[0], midLat, midLng, bbox[3]],
            [midLng, midLat, bbox[2], bbox[3]],
          ];
        })()
      : [bbox];

  const settled = await Promise.allSettled(
    queryBboxes.map((subBbox) =>
      fetchArcGisBboxGeoJson<MdnrGrRawProps>(
        MICHIGAN_ENDPOINTS.mdnrTroutRegsStreams,
        subBbox,
        {
          where: 'GearRestriction IS NOT NULL',
          outFields:
            'OBJECTID,DNRName,WaterID,PermanentIdentifier,StreamType,GearRestriction,RegulationDesc,GRFSeasonStart,GRFSeasonEnd,GRPSeasonStart,GRPSeasonEnd,GRDPL,GRTackle,GRSL,GRLocDesc',
          maxAllowableOffset,
          maxRecords: 500,
          timeoutMs,
          signal,
        }
      )
    )
  );

  if (
    signal?.aborted &&
    settled.some((s) => s.status === 'rejected' && isAbortError(s.reason))
  ) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const fulfilled = settled.filter(
    (
      s
    ): s is PromiseFulfilledResult<GeoJsonFeatureCollection<MdnrGrRawProps>> =>
      s.status === 'fulfilled'
  );
  if (fulfilled.length === 0) {
    const firstErr = settled.find((s) => s.status === 'rejected');
    throw firstErr && firstErr.status === 'rejected'
      ? firstErr.reason
      : new Error('MDNR GR query failed');
  }

  const features = fulfilled.flatMap((s) => s.value.features);

  for (let i = 0; i < features.length; i += 1) {
    const feature = features[i];
    const objectId =
      typeof feature.properties.OBJECTID === 'number' &&
      Number.isFinite(feature.properties.OBJECTID)
        ? feature.properties.OBJECTID
        : tierStore.byObjectId.size + i + 1;
    const { centerLat, centerLng, bbox: featureBbox } = featureCenterAndBbox(
      feature.geometry
    );
    const dnrName = cleanText(feature.properties.DNRName);
    const asStreamFeature: GeoJsonFeature<StreamFeatureProperties> = {
      type: 'Feature',
      geometry: feature.geometry,
      properties: {
        id: `gr-idx-${objectId}`,
        objectId,
        comId: null,
        name: dnrName,
        watershed: '',
        huc8: '',
        reachCode: '',
        regCode: 'GR',
        baseStreamType: null,
        regDescription: '',
        designated: true,
        qualityTier: 'blue_ribbon',
        isBlueRibbon: true,
        isTroutTrail: false,
        hasPublicAccess: true,
        specialSeason: formatGrSpecialSeason(feature.properties),
        lengthKm: 0,
        centerLat,
        centerLng,
      },
    };
    tierStore.byObjectId.set(objectId, {
      feature,
      asStreamFeature,
      bbox: featureBbox,
      normalizedName: normalizeNameForMatch(dnrName),
    });
  }

  if (fulfilled.length === settled.length) {
    recordCachedBbox(tierStore.bboxes, bbox);
  }
  return Array.from(tierStore.byObjectId.values());
}

async function getHuc8Map(
  bbox: BoundingBox,
  signal?: AbortSignal
): Promise<{ map: Map<string, string>; viewportEntries: Huc8Entry[] }> {
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const cachedHit = huc8Store.queries.find((entry) => bboxContains(entry.bbox, bbox));
  if (cachedHit) {
    return { map: huc8Store.map, viewportEntries: cachedHit.entries };
  }

  const maxRecords = 200;
  const fc = await fetchArcGisBboxGeoJson<Huc8RawProps>(
    MICHIGAN_ENDPOINTS.huc8Watersheds,
    bbox,
    {
      outFields: 'OBJECTID,HUC_8,Name',
      returnGeometry: false,
      maxRecords,
      timeoutMs: 8_000,
      signal,
    }
  );

  const viewportEntries: Huc8Entry[] = [];
  for (const feat of fc.features) {
    const code = cleanText(feat.properties.HUC_8);
    const name = cleanText(feat.properties.Name);
    if (code && name) {
      huc8Store.map.set(code, name);
      viewportEntries.push({ huc8: code, name });
    }
  }

  const widthDeg = Math.abs(bbox[2] - bbox[0]);
  const heightDeg = Math.abs(bbox[3] - bbox[1]);
  if (widthDeg <= 2.0 && heightDeg <= 2.0 && fc.features.length < maxRecords) {
    huc8Store.queries.push({ bbox, entries: viewportEntries });
    if (huc8Store.queries.length > MAX_CACHED_BBOXES) {
      huc8Store.queries.shift();
    }
  }

  return { map: huc8Store.map, viewportEntries };
}

function normalizeTroutTrailFeatures(
  raw: GeoJsonFeatureCollection<TroutTrailRawProps>
): GeoJsonFeatureCollection<TroutTrailPointProperties> {
  const features: GeoJsonFeature<TroutTrailPointProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const lat =
      typeof props.latitude2 === 'number' && Number.isFinite(props.latitude2)
        ? props.latitude2
        : centerLat;
    const lng =
      typeof props.longitude2 === 'number' && Number.isFinite(props.longitude2)
        ? props.longitude2
        : centerLng;
    const objectId = props.OBJECTID ?? features.length + 1;

    features.push({
      type: 'Feature',
      id: `tt-${objectId}`,
      geometry:
        feat.geometry.type === 'Point'
          ? feat.geometry
          : { type: 'Point', coordinates: [lng, lat] },
      properties: {
        id: `tt-${objectId}`,
        locationName: cleanText(props.locationname) || 'Michigan Trout Trail',
        county: cleanText(props.locationcounty),
        designation: cleanText(props.locationdesignation),
        species: cleanText(props.speciesconcatenation),
        description: cleanText(props.locationdescription),
        directions: cleanText(props.locationdirections),
        url: cleanText(props.regionalvisitorurl),
        lat,
        lng,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

function formatBlueRibbonLimits(props: BlueRibbonRawProps): string | null {
  const up = cleanText(props.UpstreamLimit);
  const down = cleanText(props.DownstreamLimit);
  if (up && down) {
    return `${up} to ${down}`;
  }
  const desc = cleanText(props.BlueRibbonTroutStreamDescriptio);
  return desc || up || down || null;
}

function findMatchingGrFeature(
  comId: number | null,
  streamName: string,
  centerLat: number,
  centerLng: number,
  streamBbox: BoundingBox,
  grIndex: IndexedGrFeature[]
): MdnrGrRawProps | null {
  if (grIndex.length === 0) {
    return null;
  }

  if (comId !== null) {
    const byPermId = grIndex.find(
      (item) =>
        cleanText(item.feature.properties.PermanentIdentifier) === String(comId)
    );
    if (byPermId) {
      return byPermId.feature.properties;
    }
  }

  const expandedBbox: BoundingBox = [
    streamBbox[0] - 0.02,
    streamBbox[1] - 0.02,
    streamBbox[2] + 0.02,
    streamBbox[3] + 0.02,
  ];
  const normStream = normalizeNameForMatch(streamName);

  let best: MdnrGrRawProps | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const item of grIndex) {
    if (!bboxIntersects(expandedBbox, item.bbox)) {
      continue;
    }
    const dist = distanceToStreamMiles(
      centerLat,
      centerLng,
      item.asStreamFeature
    );
    if (dist > 1.5) {
      continue;
    }

    const nameMatches =
      normStream.length > 0 &&
      item.normalizedName.length > 0 &&
      (normStream.includes(item.normalizedName) ||
        item.normalizedName.includes(normStream));

    const score = nameMatches ? dist : dist + 0.35;
    if (score < bestScore && (dist <= 0.75 || (nameMatches && dist <= 1.5))) {
      bestScore = score;
      best = item.feature.properties;
    }
  }

  return best;
}

function buildLineLengthKm(
  geometry: GeoJsonFeature['geometry'],
  shapeLengthMeters?: number | null
): number {
  if (
    typeof shapeLengthMeters === 'number' &&
    Number.isFinite(shapeLengthMeters) &&
    shapeLengthMeters > 0
  ) {
    return Math.round((shapeLengthMeters / 1000) * 100) / 100;
  }
  let miles = 0;
  if (geometry.type === 'LineString') {
    miles = computePolylineMiles(geometry.coordinates);
  } else if (geometry.type === 'MultiLineString') {
    for (const part of geometry.coordinates) {
      miles += computePolylineMiles(part);
    }
  }
  return Math.round(miles * 1.60934 * 100) / 100;
}

function isNearTroutTrail(
  streamName: string,
  centerLat: number,
  centerLng: number,
  trails: GeoJsonFeature<TroutTrailPointProperties>[]
): boolean {
  if (trails.length === 0) {
    return false;
  }
  const normName = normalizeNameForMatch(streamName);
  for (const trail of trails) {
    const dist = haversineMiles(
      centerLat,
      centerLng,
      trail.properties.lat,
      trail.properties.lng
    );
    if (dist <= 1.2) {
      return true;
    }
    if (dist <= 6 && normName.length > 3) {
      const trailText = normalizeNameForMatch(
        `${trail.properties.locationName} ${trail.properties.designation}`
      );
      if (trailText.includes(normName)) {
        return true;
      }
    }
  }
  return false;
}

function buildFallbackStreamResult(
  bbox: BoundingBox,
  bundle: Awaited<ReturnType<typeof loadFallbackBundle>>,
  reason: string
): StreamViewportResult {
  const streams = bundle.streams.features.filter((feature) => {
    const { bbox: featBbox } = featureCenterAndBbox(feature.geometry);
    return bboxIntersects(featBbox, bbox);
  });

  const troutTrails = bundle.troutTrails.features.filter((feature) => {
    const { bbox: featBbox } = featureCenterAndBbox(feature.geometry);
    return bboxIntersects(featBbox, bbox);
  });

  return {
    streams: { type: 'FeatureCollection', features: streams },
    troutTrails: { type: 'FeatureCollection', features: troutTrails },
    isFallback: true,
    fallbackReason: reason,
  };
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    return Promise.reject(abortErr);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

function resolveGrHuc8AndWatershed(
  grItem: IndexedGrFeature,
  normalizedStreams: GeoJsonFeature<StreamFeatureProperties>[],
  brFeatures: GeoJsonFeature<BlueRibbonRawProps>[],
  huc8Map: Map<string, string>,
  viewportHuc8Entries: Huc8Entry[]
): { huc8: string; watershed: string } {
  const { centerLat, centerLng } = grItem.asStreamFeature.properties;
  const { bbox: grBbox, normalizedName } = grItem;
  const expandedBbox: BoundingBox = [
    grBbox[0] - 0.02,
    grBbox[1] - 0.02,
    grBbox[2] + 0.02,
    grBbox[3] + 0.02,
  ];

  let bestHuc8 = '';
  let bestWatershed = '';
  let bestScore = Number.POSITIVE_INFINITY;

  for (const stream of normalizedStreams) {
    const huc8 = stream.properties.huc8;
    if (!huc8) {
      continue;
    }
    const { bbox: sBbox } = featureCenterAndBbox(stream.geometry);
    if (!bboxIntersects(expandedBbox, sBbox)) {
      continue;
    }
    const dist = distanceToStreamMiles(centerLat, centerLng, stream);
    const sNorm = normalizeNameForMatch(stream.properties.name);
    const nameMatches =
      normalizedName.length > 0 &&
      sNorm.length > 0 &&
      (sNorm.includes(normalizedName) || normalizedName.includes(sNorm));

    if (dist <= 0.35 || (nameMatches && dist <= 2.5)) {
      const score = nameMatches ? dist : dist + 0.5;
      if (score < bestScore) {
        bestScore = score;
        bestHuc8 = huc8;
        bestWatershed =
          huc8Map.get(huc8) || stream.properties.watershed || `HUC ${huc8}`;
      }
    }
  }

  if (!bestHuc8) {
    for (const brFeat of brFeatures) {
      const rc = cleanText(brFeat.properties.ReachCode);
      const huc8 = rc.slice(0, 8);
      if (!huc8) {
        continue;
      }
      const {
        centerLat: brLat,
        centerLng: brLng,
        bbox: brBbox,
      } = featureCenterAndBbox(brFeat.geometry);
      if (!bboxIntersects(expandedBbox, brBbox)) {
        continue;
      }
      const dist = haversineMiles(centerLat, centerLng, brLat, brLng);
      const brNorm = normalizeNameForMatch(
        cleanText(brFeat.properties.GNISName) ||
          cleanText(brFeat.properties.Name)
      );
      const nameMatches =
        normalizedName.length > 0 &&
        brNorm.length > 0 &&
        (brNorm.includes(normalizedName) || normalizedName.includes(brNorm));

      if (dist <= 0.5 || (nameMatches && dist <= 2.5)) {
        const score = nameMatches ? dist : dist + 0.5;
        if (score < bestScore) {
          bestScore = score;
          bestHuc8 = huc8;
          bestWatershed = huc8Map.get(huc8) || `HUC ${huc8}`;
        }
      }
    }
  }

  if (bestHuc8) {
    return { huc8: bestHuc8, watershed: bestWatershed };
  }

  if (viewportHuc8Entries.length === 1) {
    return {
      huc8: viewportHuc8Entries[0].huc8,
      watershed: viewportHuc8Entries[0].name,
    };
  }

  return { huc8: '', watershed: 'Michigan' };
}

export async function loadStreamsForViewport(
  bbox: BoundingBox,
  zoom: number,
  options: StreamViewportOptions = {}
): Promise<StreamViewportResult> {
  if (options.signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (options.forceOffline) {
    const bundle = await loadFallbackBundle(options.signal);
    return buildFallbackStreamResult(
      bbox,
      bundle,
      'Offline mode enabled — displaying bundled Michigan watershed snapshot.'
    );
  }

  const where = getStreamWhereClause(zoom);
  const maxAllowableOffset = getStreamSimplificationOffset(zoom);
  const egleTimeoutMs =
    zoom < GIS_GUARDRAILS.midStreamDetailZoom
      ? GIS_GUARDRAILS.streamColdBootTimeoutMs
      : 12_000;

  try {
    const [egleSettled, brSettled, grSettled, huc8Settled, trailSettled] =
      await raceWithSignal(
        Promise.allSettled([
          fetchArcGisBboxGeoJson<EgleStreamRawProps>(
            MICHIGAN_ENDPOINTS.egleDesignatedTroutStreams,
            bbox,
            {
              where,
              outFields:
                'OBJECTID,ComID,GNISName,ReachCode,Designated,StreamType1,StreamType2,RegulationType,RegulationTypeDescription,Shape__Length',
              maxAllowableOffset,
              maxRecords: 1000,
              timeoutMs: egleTimeoutMs,
              signal: options.signal,
            }
          ),
          getBlueRibbonIndex(bbox, zoom, options.signal),
          getGearRestrictedFeatures(bbox, zoom, options.signal),
          getHuc8Map(bbox, options.signal),
          fetchArcGisBboxGeoJson<TroutTrailRawProps>(
            MICHIGAN_ENDPOINTS.troutTrailPoints,
            bbox,
            {
              outFields:
                'OBJECTID,locationname,locationcounty,locationdesignation,speciesconcatenation,locationdescription,locationdirections,regionalvisitorurl,latitude2,longitude2',
              maxRecords: 500,
              signal: options.signal,
            }
          ),
        ]),
        options.signal
      );

    if (egleSettled.status === 'rejected') {
      if (isAbortError(egleSettled.reason) && options.signal?.aborted) {
        throw egleSettled.reason;
      }
      throw egleSettled.reason;
    }

    const egleFc = egleSettled.value;
    const brIndex: BlueRibbonIndex =
      brSettled.status === 'fulfilled'
        ? brSettled.value
        : { byComId: new Map(), byReachCode: new Map(), features: [] };
    const grIndex: IndexedGrFeature[] =
      grSettled.status === 'fulfilled' ? grSettled.value : [];
    const huc8Map: Map<string, string> =
      huc8Settled.status === 'fulfilled'
        ? huc8Settled.value.map
        : huc8Store.map;
    const viewportHuc8Entries: Huc8Entry[] =
      huc8Settled.status === 'fulfilled'
        ? huc8Settled.value.viewportEntries
        : [];
    const troutTrailsFc: GeoJsonFeatureCollection<TroutTrailPointProperties> =
      trailSettled.status === 'fulfilled'
        ? normalizeTroutTrailFeatures(trailSettled.value)
        : { type: 'FeatureCollection', features: [] };

    const seenComIds = new Set<number>();
    const seenGrObjectIds = new Set<number>();
    const normalizedStreams: GeoJsonFeature<StreamFeatureProperties>[] = [];

    for (const feat of egleFc.features) {
      const props = feat.properties;
      const objectId =
        typeof props.OBJECTID === 'number'
          ? props.OBJECTID
          : normalizedStreams.length + 1;
      const comId =
        typeof props.ComID === 'number' && Number.isFinite(props.ComID)
          ? props.ComID
          : null;
      const reachCode = cleanText(props.ReachCode);
      const huc8 = reachCode.slice(0, 8);

      const brMatch =
        (comId !== null ? brIndex.byComId.get(comId) : undefined) ??
        (reachCode ? brIndex.byReachCode.get(reachCode) : undefined);

      const { centerLat, centerLng, bbox: streamBbox } = featureCenterAndBbox(
        feat.geometry
      );

      const regCode = normalizeRegulationCode(props);
      const rawName =
        cleanText(props.GNISName) ||
        cleanText(brMatch?.Name) ||
        cleanText(brMatch?.GNISName);

      const grMatch =
        regCode === 'GR'
          ? findMatchingGrFeature(
              comId,
              rawName,
              centerLat,
              centerLng,
              streamBbox,
              grIndex
            )
          : null;

      const resolvedName =
        rawName || cleanText(grMatch?.DNRName) || 'Unnamed Trout Stream';

      const isBlueRibbon = Boolean(brMatch);
      const isTroutTrail = isNearTroutTrail(
        resolvedName,
        centerLat,
        centerLng,
        troutTrailsFc.features
      );

      const qualityTier: StreamQualityTier = isBlueRibbon
        ? 'blue_ribbon'
        : isTroutTrail
          ? 'trout_trail'
          : 'designated';

      const designated = Number(props.Designated) === 1;
      const hasPublicAccess = Boolean(
        isBlueRibbon || isTroutTrail || (designated && rawName.length > 0)
      );

      if (comId !== null) {
        seenComIds.add(comId);
      }
      const grCode = cleanText(grMatch?.GearRestriction) || null;
      if (
        typeof grMatch?.OBJECTID === 'number' &&
        Number.isFinite(grMatch.OBJECTID)
      ) {
        seenGrObjectIds.add(grMatch.OBJECTID);
      }

      const specialSeason = formatGrSpecialSeason(grMatch);

      const watershed =
        huc8Map.get(huc8) || (huc8 ? `HUC ${huc8}` : 'Michigan');

      const streamProps: StreamFeatureProperties = {
        id: `egle-${objectId}`,
        objectId,
        comId,
        name: resolvedName,
        watershed,
        huc8,
        reachCode,
        regCode,
        baseStreamType:
          cleanText(props.StreamType1) || cleanText(props.StreamType2) || null,
        regDescription:
          cleanText(props.RegulationTypeDescription) || `${regCode} Stream`,
        designated,
        qualityTier,
        isBlueRibbon,
        isTroutTrail,
        hasPublicAccess,
        gearRestrictionCode: grCode,
        specialGearRule: cleanText(grMatch?.GRTackle) || null,
        specialPossessionRule: cleanText(grMatch?.GRDPL) || null,
        specialSizeRule: cleanText(grMatch?.GRSL) || null,
        specialReachLimits: cleanText(grMatch?.GRLocDesc) || null,
        specialSeason,
        blueRibbonLimits: brMatch ? formatBlueRibbonLimits(brMatch) : null,
        lengthKm: buildLineLengthKm(feat.geometry, props.Shape__Length),
        centerLat: Math.round(centerLat * 10000) / 10000,
        centerLng: Math.round(centerLng * 10000) / 10000,
      };

      normalizedStreams.push({
        type: 'Feature',
        id: streamProps.id,
        geometry: feat.geometry,
        properties: streamProps,
      });
    }

    // Always supplement unmatched MDNR Gear Restricted reaches in viewport (e.g. if
    // the underlying EGLE segment lacked GR tagging), while deduplicating via seenGrObjectIds.
    for (const item of grIndex) {
      if (!bboxIntersects(item.bbox, bbox)) {
        continue;
      }
      const grProps = item.feature.properties;
      const objectId =
        typeof grProps.OBJECTID === 'number' &&
        Number.isFinite(grProps.OBJECTID)
          ? grProps.OBJECTID
          : normalizedStreams.length + 10_000;
      if (seenGrObjectIds.has(objectId)) {
        continue;
      }
      seenGrObjectIds.add(objectId);

      const grCode = cleanText(grProps.GearRestriction);
      const { centerLat, centerLng } = featureCenterAndBbox(
        item.feature.geometry
      );
      const specialSeason = formatGrSpecialSeason(grProps);
      const { huc8, watershed } = resolveGrHuc8AndWatershed(
        item,
        normalizedStreams,
        brIndex.features,
        huc8Map,
        viewportHuc8Entries
      );

      normalizedStreams.push({
        type: 'Feature',
        id: `mdnr-gr-${objectId}`,
        geometry: item.feature.geometry,
        properties: {
          id: `mdnr-gr-${objectId}`,
          objectId,
          comId: null,
          name: cleanText(grProps.DNRName) || 'Gear Restricted Reach',
          watershed,
          huc8,
          reachCode: '',
          regCode: 'GR',
          baseStreamType: cleanText(grProps.StreamType) || 'GR',
          regDescription:
            cleanText(grProps.RegulationDesc) || 'GR Designated',
          designated: true,
          qualityTier: 'blue_ribbon',
          isBlueRibbon: true,
          isTroutTrail: false,
          hasPublicAccess: true,
          gearRestrictionCode: grCode || null,
          specialGearRule: cleanText(grProps.GRTackle) || null,
          specialPossessionRule: cleanText(grProps.GRDPL) || null,
          specialSizeRule: cleanText(grProps.GRSL) || null,
          specialReachLimits: cleanText(grProps.GRLocDesc) || null,
          specialSeason,
          blueRibbonLimits: cleanText(grProps.GRLocDesc) || null,
          lengthKm: buildLineLengthKm(item.feature.geometry),
          centerLat: Math.round(centerLat * 10000) / 10000,
          centerLng: Math.round(centerLng * 10000) / 10000,
        },
      });
    }

    // At generalized zoom (< fullStreamDetailZoom), supplement Blue Ribbon reaches
    // inside the viewport whose individual NHD segments fell below Shape__Length threshold.
    if (zoom < GIS_GUARDRAILS.fullStreamDetailZoom) {
      for (const brFeat of brIndex.features) {
        const brProps = brFeat.properties;
        const comId =
          typeof brProps.COMID === 'number' && Number.isFinite(brProps.COMID)
            ? brProps.COMID
            : null;
        if (comId !== null && seenComIds.has(comId)) {
          continue;
        }
        const { centerLat, centerLng, bbox: brBbox } = featureCenterAndBbox(
          brFeat.geometry
        );
        if (!bboxIntersects(brBbox, bbox)) {
          continue;
        }
        const reachCode = cleanText(brProps.ReachCode);
        const huc8 = reachCode.slice(0, 8);
        const objectId = brProps.OBJECTID ?? normalizedStreams.length + 20_000;
        if (comId !== null) {
          seenComIds.add(comId);
        }

        const brName =
          cleanText(brProps.GNISName) ||
          cleanText(brProps.Name) ||
          'Blue Ribbon Trout Stream';

        normalizedStreams.push({
          type: 'Feature',
          id: `br-${objectId}`,
          geometry: brFeat.geometry,
          properties: {
            id: `br-${objectId}`,
            objectId,
            comId,
            name: brName,
            watershed:
              huc8Map.get(huc8) || (huc8 ? `HUC ${huc8}` : 'Michigan'),
            huc8,
            reachCode,
            regCode: 'Type 1',
            baseStreamType: 'Type 1',
            regDescription: 'Blue Ribbon Designated Trout Stream',
            designated: true,
            qualityTier: 'blue_ribbon',
            isBlueRibbon: true,
            isTroutTrail: isNearTroutTrail(
              brName,
              centerLat,
              centerLng,
              troutTrailsFc.features
            ),
            hasPublicAccess: true,
            gearRestrictionCode: null,
            specialGearRule: null,
            specialPossessionRule: null,
            specialSizeRule: null,
            specialReachLimits: null,
            specialSeason: null,
            blueRibbonLimits: formatBlueRibbonLimits(brProps),
            lengthKm:
              typeof brProps.LengthKM === 'number' &&
              Number.isFinite(brProps.LengthKM)
                ? Math.round(brProps.LengthKM * 100) / 100
                : buildLineLengthKm(brFeat.geometry),
            centerLat: Math.round(centerLat * 10000) / 10000,
            centerLng: Math.round(centerLng * 10000) / 10000,
          },
        });
      }
    }

    return {
      streams: {
        type: 'FeatureCollection',
        features: normalizedStreams,
      },
      troutTrails: troutTrailsFc,
      isFallback: false,
    };
  } catch (error) {
    if (isAbortError(error) && options.signal?.aborted) {
      throw error;
    }

    const bundle = await loadFallbackBundle(options.signal);
    const reason =
      error instanceof Error
        ? `Upstream EGLE stream endpoint unavailable (${error.message}) — showing bundled watershed snapshot.`
        : 'Upstream EGLE stream endpoint unavailable — showing bundled watershed snapshot.';
    return buildFallbackStreamResult(bbox, bundle, reason);
  }
}

export function computeClosestStreamMatch(
  lat: number,
  lng: number,
  features: GeoJsonFeature<StreamFeatureProperties>[]
): { feature: GeoJsonFeature<StreamFeatureProperties>; distanceMiles: number } | null {
  let best: GeoJsonFeature<StreamFeatureProperties> | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const feat of features) {
    const dist = distanceToStreamMiles(lat, lng, feat);
    if (dist < bestDist) {
      bestDist = dist;
      best = feat;
    }
  }
  return best ? { feature: best, distanceMiles: bestDist } : null;
}
