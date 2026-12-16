import {
  COUNTY_PARCEL_ENDPOINTS,
  GIS_GUARDRAILS,
  MICHIGAN_ENDPOINTS,
  type CountyParcelEndpointConfig,
} from '../../config/michiganData';
import type {
  BoundingBox,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  ParcelViewportResult,
  PropertyOwnershipClass,
  PropertyParcelProperties,
  PublicLandProperties,
} from '../../types/trout';
import { fetchArcGisBboxGeoJson, isAbortError } from './arcgisClient';
import { bboxIntersects } from './spatialUtils';

export interface ParcelViewportOptions {
  signal?: AbortSignal;
  forceOffline?: boolean;
}

interface DnrLotsRawProps {
  ObjectID?: number;
  OBJECTID?: number;
  ParID?: string | number | null;
  County?: string | null;
  ParcelType?: string | null;
  ParcelStatus?: string | null;
  CurrentRights?: string | null;
  SurfaceRights?: string | null;
  MineralRights?: string | null;
  LegalDescription?: string | null;
}

type RawRecord = Record<string, unknown>;

const VALID_DNR_SURFACE_RIGHTS = new Set(['surface', 'surface and mineral']);

function cleanStr(val: unknown): string {
  if (typeof val === 'string') {
    return val.trim();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return String(val);
  }
  return '';
}

function cleanNullableStr(val: unknown): string | null {
  const s = cleanStr(val);
  return s.length > 0 ? s : null;
}

function cleanPositiveNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return Math.round(val * 100) / 100;
  }
  if (typeof val === 'string') {
    const parsed = Number.parseFloat(val.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed * 100) / 100;
    }
  }
  return null;
}

function normalizeDnrLotsParcels(
  raw: GeoJsonFeatureCollection<DnrLotsRawProps>
): GeoJsonFeature<PropertyParcelProperties>[] {
  const features: GeoJsonFeature<PropertyParcelProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties ?? {};
    const currentRights = cleanStr(props.CurrentRights);
    // CRITICAL: Never treat mineral-only rights under private surface as public land.
    if (
      currentRights &&
      !VALID_DNR_SURFACE_RIGHTS.has(currentRights.toLowerCase())
    ) {
      continue;
    }

    const objectId = props.ObjectID ?? props.OBJECTID ?? feat.id ?? features.length + 1;
    const id = `dnr-lots-${objectId}`;
    const parcelId = cleanNullableStr(props.ParID);
    const county = cleanNullableStr(props.County);
    const parcelType = cleanNullableStr(props.ParcelType);
    const legalDesc = cleanNullableStr(props.LegalDescription);

    features.push({
      type: 'Feature',
      id,
      geometry: feat.geometry,
      properties: {
        id,
        source: 'dnr_lots',
        ownershipClass: 'public_state',
        ownerName: 'State of Michigan (DNR)',
        ownerType: 'State of Michigan',
        parcelId,
        county,
        address: null,
        propertyClass: parcelType ?? (currentRights || 'State Surface Land'),
        acres: null,
        plss: legalDesc,
        publicAccessNote:
          'State of Michigan DNR surface parcel — open to public fishing access unless posted.',
        sourceLabel: 'MI DNR LOTS Surface Ownership',
      },
    });
  }

  return features;
}

function getRawField(props: RawRecord, fieldName?: string): unknown {
  if (!fieldName) return undefined;
  if (fieldName in props) return props[fieldName];
  const lower = fieldName.toLowerCase();
  for (const key of Object.keys(props)) {
    if (key.toLowerCase() === lower) {
      return props[key];
    }
  }
  return undefined;
}

function normalizeCountyParcels(
  raw: GeoJsonFeatureCollection<RawRecord>,
  config: CountyParcelEndpointConfig
): GeoJsonFeature<PropertyParcelProperties>[] {
  const features: GeoJsonFeature<PropertyParcelProperties>[] = [];
  const fm = config.fieldMap;
  const countySlug = config.county
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  for (const feat of raw.features) {
    const props = feat.properties ?? {};
    const rawId =
      cleanNullableStr(getRawField(props, fm.id)) ??
      cleanNullableStr(getRawField(props, fm.parcelId)) ??
      (feat.id != null ? cleanNullableStr(feat.id) : null) ??
      String(features.length + 1);
    const id = `county-${countySlug}-${rawId}`;

    // Real county-published owner name ONLY — NEVER fabricate or mock.
    let ownerName: string | null = null;
    if (config.hasOwnerName && fm.ownerName) {
      const primary = cleanNullableStr(getRawField(props, fm.ownerName));
      const secondary = cleanNullableStr(getRawField(props, fm.ownerName2));
      if (primary && secondary && secondary.toLowerCase() !== primary.toLowerCase()) {
        ownerName = `${primary} / ${secondary}`;
      } else {
        ownerName = primary ?? secondary;
      }
    }

    const street = cleanNullableStr(getRawField(props, fm.address));
    const city = cleanNullableStr(getRawField(props, fm.city));
    const address =
      street && city && !street.toLowerCase().includes(city.toLowerCase())
        ? `${street}, ${city}`
        : street ?? city;

    const parcelId = cleanNullableStr(getRawField(props, fm.parcelId));
    const county = cleanNullableStr(getRawField(props, fm.county)) ?? config.county;
    const propertyClass = cleanNullableStr(getRawField(props, fm.propertyClass));
    const acres = cleanPositiveNumber(getRawField(props, fm.acres));

    features.push({
      type: 'Feature',
      id,
      geometry: feat.geometry,
      properties: {
        id,
        source: 'county_gis',
        ownershipClass: 'private_or_county',
        ownerName,
        ownerType: null,
        parcelId,
        county,
        address,
        propertyClass,
        acres,
        plss: null,
        publicAccessNote:
          'County tax parcel — presumed private unless verified public. Respect posted signs and verify property lines before entering.',
        sourceLabel: config.sourceLabel,
      },
    });
  }

  return features;
}

/**
 * Loads parcel-level property ownership for the current viewport:
 * - Below zoom 13: ZERO network requests (strict zoom guardrail).
 * - Zoom >= 13: Queries MI DNR LOTS Surface Ownership (`CurrentRights IN ('Surface', 'Surface and Mineral')`).
 * - Zoom >= 13.5: Non-blockingly queries any verified CORS-enabled county parcel endpoints intersecting `bbox`.
 */
export async function loadParcelsForViewport(
  bbox: BoundingBox,
  zoom: number,
  options: ParcelViewportOptions = {}
): Promise<ParcelViewportResult> {
  const matchingCounties = COUNTY_PARCEL_ENDPOINTS.filter((cfg) =>
    bboxIntersects(cfg.bbox, bbox)
  );
  const countyCoverageAvailable = matchingCounties.length > 0;

  if (zoom < GIS_GUARDRAILS.dnrParcelDetailMinZoom) {
    return {
      parcels: { type: 'FeatureCollection', features: [] },
      skippedBelowMinZoom: true,
      activeCountySources: [],
      countyCoverageAvailable,
      isFallback: false,
      fromCache: false,
    };
  }

  if (options.signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (options.forceOffline) {
    return {
      parcels: { type: 'FeatureCollection', features: [] },
      skippedBelowMinZoom: false,
      activeCountySources: [],
      countyCoverageAvailable,
      isFallback: true,
      fromCache: false,
    };
  }

  const dnrLotsPromise = fetchArcGisBboxGeoJson<DnrLotsRawProps>(
    MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels,
    bbox,
    {
      where: "CurrentRights IN ('Surface', 'Surface and Mineral')",
      outFields:
        'ObjectID,ParID,County,ParcelType,ParcelStatus,CurrentRights,SurfaceRights,MineralRights,LegalDescription',
      maxAllowableOffset: 0.0001,
      maxRecords: 1000,
      signal: options.signal,
    }
  );

  const shouldQueryCounties = zoom >= GIS_GUARDRAILS.countyParcelsMinZoom;
  const countyConfigsToQuery = shouldQueryCounties ? matchingCounties : [];

  const countyPromises = countyConfigsToQuery.map((cfg) =>
    fetchArcGisBboxGeoJson<RawRecord>(cfg.url, bbox, {
      outFields: cfg.outFields,
      maxAllowableOffset: 0.00005,
      maxRecords: 500,
      signal: options.signal,
    })
  );

  const [dnrSettled, ...countySettled] = await Promise.allSettled([
    dnrLotsPromise,
    ...countyPromises,
  ]);

  const anyAborted =
    options.signal?.aborted &&
    [dnrSettled, ...countySettled].some(
      (res) => res.status === 'rejected' && isAbortError(res.reason)
    );
  if (anyAborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const features: GeoJsonFeature<PropertyParcelProperties>[] = [];
  const activeCountySources: string[] = [];

  countySettled.forEach((settled, idx) => {
    const cfg = countyConfigsToQuery[idx];
    if (settled.status === 'fulfilled' && cfg) {
      activeCountySources.push(cfg.county);
      features.push(...normalizeCountyParcels(settled.value, cfg));
    }
  });

  if (dnrSettled.status === 'fulfilled') {
    features.push(...normalizeDnrLotsParcels(dnrSettled.value));
  }

  return {
    parcels: { type: 'FeatureCollection', features },
    skippedBelowMinZoom: false,
    activeCountySources,
    countyCoverageAvailable,
    isFallback: false,
    fromCache: false,
  };
}

/**
 * Converts a clicked Public Land or Commercial Forest (CFA) polygon feature into a unified
 * `PropertyParcelProperties` record for the Property Ownership Inspector card at zoom >= 11.
 */
export function buildPropertyFromPublicLand(
  feature: GeoJsonFeature<PublicLandProperties>
): PropertyParcelProperties {
  const p = feature.properties;

  if (p.category === 'commercial_forest') {
    return {
      id: p.id,
      source: 'commercial_forest',
      ownershipClass: 'cfa_public_foot_access',
      ownerName: p.ownerName ?? null,
      ownerType: p.ownership || 'Private (Commercial Forest Act)',
      parcelId: p.parcelId ?? null,
      county: p.county ?? null,
      address: null,
      propertyClass: p.managementDescription || 'Commercial Forest Act Timberland',
      acres: p.acres,
      plss: p.plss ?? null,
      publicAccessNote:
        p.publicAccessNote ||
        'Commercial Forest (CFA): Privately owned timberland open to public foot fishing & hunting; no motorized vehicles.',
      sourceLabel: p.sourceLabel || 'MI DNR Commercial Forest Program',
    };
  }

  let ownershipClass: PropertyOwnershipClass = 'public_state';
  let defaultOwnerName: string | null = p.manager || p.ownership || null;
  let defaultAccessNote =
    'Public conservation land — open to public fishing access unless posted.';

  if (p.category === 'national_forest' || p.category === 'federal_wildlife_park') {
    ownershipClass = 'public_federal';
    defaultOwnerName =
      p.ownerName ||
      p.manager ||
      (p.category === 'national_forest' ? 'USDA Forest Service' : 'Federal Agency');
    defaultAccessNote =
      p.category === 'national_forest'
        ? 'USDA Forest Service surface ownership — open to public fishing access unless posted.'
        : 'Federal wildlife refuge / park land — check site-specific fishing regulations and posted boundaries.';
  } else if (p.category === 'state_forest' || p.category === 'state_park_game') {
    ownershipClass = 'public_state';
    defaultOwnerName = p.ownerName || p.manager || 'State of Michigan (DNR)';
    defaultAccessNote =
      'State of Michigan public land — open to public fishing access unless posted.';
  } else if (p.category === 'local_conservancy') {
    ownershipClass = 'public_local_conservancy';
    defaultOwnerName = p.ownerName || p.manager || p.ownership || null;
    defaultAccessNote =
      'Local government or conservancy land — verify posted hours and site access rules.';
  }

  return {
    id: p.id,
    source: 'public_land',
    ownershipClass,
    ownerName: p.ownerName ?? defaultOwnerName,
    ownerType: p.ownership || null,
    parcelId: p.parcelId ?? null,
    county: p.county ?? null,
    address: null,
    propertyClass: p.siteName || p.managementDescription || null,
    acres: p.acres,
    plss: p.plss ?? null,
    publicAccessNote: p.publicAccessNote || defaultAccessNote,
    sourceLabel: p.sourceLabel || 'Michigan Public Conservation Lands',
  };
}
