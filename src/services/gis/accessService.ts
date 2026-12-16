import { GIS_GUARDRAILS, MICHIGAN_ENDPOINTS } from '../../config/michiganData';
import type {
  BoatingAccessProperties,
  BoundingBox,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  PublicLandCategory,
  PublicLandProperties,
  StreamCrossingProperties,
} from '../../types/trout';
import { fetchArcGisBboxGeoJson, isAbortError } from './arcgisClient';
import { loadFallbackBundle } from './fallbackLoader';
import {
  bboxIntersects,
  featureCenterAndBbox,
  pointInBbox,
} from './spatialUtils';

export interface AccessViewportOptions {
  signal?: AbortSignal;
  forceOffline?: boolean;
}

export interface PublicLandsViewportResult {
  publicLands: GeoJsonFeatureCollection<PublicLandProperties>;
  skippedBelowMinZoom: boolean;
  isFallback: boolean;
  fallbackReason?: string;
}

export interface AccessPointsViewportResult {
  boatingAccess: GeoJsonFeatureCollection<BoatingAccessProperties>;
  crossings: GeoJsonFeatureCollection<StreamCrossingProperties>;
  crossingsSkippedBelowMinZoom: boolean;
  isFallback: boolean;
  fallbackReason?: string;
}

interface EglePublicLandRawProps {
  OBJECTID?: number;
  SiteId?: string | null;
  SiteName?: string | null;
  Ownership?: string | null;
  OwnershipDetail?: string | null;
  Manager?: string | null;
  ManagerDetail?: string | null;
  ManagementDescription?: string | null;
  ProtectionMechanism?: string | null;
  PublicAccess?: string | null;
  Acres?: number | null;
  Comments?: string | null;
}

interface UsfsSurfaceOwnershipRawProps {
  objectid?: number;
  ownerclassification?: string | null;
  nfslandunitname?: string | null;
  forestname?: string | null;
  region?: string | null;
  gis_acres?: number | null;
  casename?: string | null;
}

interface PadUsFeeManagerRawProps {
  OBJECTID?: number;
  Own_Type?: string | null;
  Own_Name?: string | null;
  Mang_Name?: string | null;
  Des_Tp?: string | null;
  Unit_Nm?: string | null;
  State_Nm?: string | null;
  GIS_Acres?: number | null;
}

interface CommercialForestRawProps {
  ObjectId?: number;
  OBJECTID?: number;
  parid?: string | number | null;
  FullLegalName?: string | null;
  OwnerTypeText?: string | null;
  ParcelStatusText?: string | null;
  CountyName?: string | null;
  TownName?: string | null;
  Town?: string | number | null;
  Range_?: string | number | null;
  Section?: string | number | null;
  Acres?: number | null;
  GISAcres?: number | null;
  TaxPin?: string | null;
}

interface BoatingAccessRawProps {
  OBJECTID?: number;
  name?: string | null;
  labelname?: string | null;
  waterbody?: string | null;
  bas_type?: string | null;
  descrip?: string | null;
  rampcode?: number | null;
  rampcode_new?: number | null;
  recpassport?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

interface StreamCrossingRawProps {
  OBJECTID?: number;
  StreamName?: string | null;
  CrossingName?: string | null;
  AdjacentLandowner?: string | null;
  ManagingDivision?: string | null;
  RoadSurface?: string | null;
  RoadType?: string | null;
  Passability?: string | null;
  ESRIGNSS_LATITUDE?: number | null;
  ESRIGNSS_LONGITUDE?: number | null;
}

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

export function classifyPublicLandCategory(
  ownership: string,
  managementDescription: string,
  siteName: string
): PublicLandCategory {
  const own = (ownership || '').trim().toLowerCase();
  const mgmt = (managementDescription || '').trim().toLowerCase();
  const name = (siteName || '').trim().toLowerCase();

  if (
    own.includes('federal') ||
    own.includes('usfs') ||
    own.includes('forest service') ||
    mgmt.includes('national forest') ||
    name.includes('national forest')
  ) {
    return 'national_forest';
  }

  if (
    own.includes('state') ||
    name.includes('state forest') ||
    name.includes('state game') ||
    name.includes('state park') ||
    name.includes('state wildlife')
  ) {
    if (
      mgmt.includes('park') ||
      mgmt.includes('wildlife') ||
      mgmt.includes('game') ||
      name.includes('game area') ||
      name.includes('wildlife area') ||
      (!mgmt.includes('conservation') &&
        !mgmt.includes('forest') &&
        name.includes('state park'))
    ) {
      return 'state_park_game';
    }
    return 'state_forest';
  }

  return 'local_conservancy';
}

const ROAD_SURFACE_LABELS: Record<string, string> = {
  '1': 'Gravel',
  '2': 'Sand',
  '3': 'Native Surface',
  '4': 'Grass/Vegetated',
};

export function normalizeRoadSurface(raw: unknown): string {
  const val = cleanStr(raw);
  if (!val) {
    return '';
  }
  const lower = val.toLowerCase();
  if (
    lower === '0' ||
    lower === 'none' ||
    lower === 'unknown' ||
    lower === 'na' ||
    lower === 'n/a' ||
    lower === 'null' ||
    lower === '-'
  ) {
    return '';
  }
  return ROAD_SURFACE_LABELS[val] ?? val;
}

export function classifyCrossingAccess(
  adjacentLandowner: string,
  managingDivision: string
): 'public' | 'private' | 'unknown' {
  const adj = (adjacentLandowner || '').trim().toLowerCase();
  const div = (managingDivision || '').trim().toLowerCase();

  const publicPattern =
    /\b(state|federal|usfs|national\s+forest|state\s+forest|state\s+park|state\s+game|public|dnr|municipal|local\s+government|county\s+park|township\s+park|city\s+park|village\s+park|conservancy)\b/;
  const privatePattern = /\b(private|posted|no\s+trespassing)\b/;

  if (publicPattern.test(adj)) {
    return 'public';
  }

  if (privatePattern.test(adj)) {
    return 'private';
  }

  if (
    /\b(usfs|public|state|federal|dnr|prd|frd|wld|fish|fisheries)\b/.test(div)
  ) {
    return 'public';
  }

  if (privatePattern.test(div)) {
    return 'private';
  }

  return 'unknown';
}

function formatRampLabel(rampCode: number | null): string {
  if (rampCode === 4) {
    return 'Carry-down / Canoe / Drift';
  }
  if (typeof rampCode === 'number' && Number.isFinite(rampCode)) {
    return `Ramp Code ${rampCode}`;
  }
  return 'Public Access';
}

const EXCLUDED_EASEMENT_PATTERN =
  /\b(farm\s+service\s+agency|fmha|fsa\s+interest|nrcs|wetland\s+reserve|wrp|wre|conservation\s+easement|farmland\s+preservation|pa\s*116|golf\s+course)\b/i;

const EXCLUDED_MDARD_PATTERN =
  /\b(dept\.?\s+of\s+agriculture|department\s+of\s+agriculture|mdard)\b/i;

const EXCLUDED_MECHANISM_PATTERN = /\b(easement|lease|agreement)\b/i;

/**
 * Returns true if an EGLE MiEnviro/16 Conservation Lands record is actually a
 * private conservation / wetland / farmland easement (e.g. USDA FSA/FmHA
 * wetland easements or MDARD PA 116 farmland easements) that is NOT open to
 * public fishing access.
 */
export function isExcludedPrivateEasement(props: EglePublicLandRawProps): boolean {
  const ownership = cleanStr(props.Ownership).toLowerCase();
  const publicAccess = cleanStr(props.PublicAccess).toLowerCase();
  const mechanism = cleanStr(props.ProtectionMechanism);

  if (
    ownership === 'private' ||
    publicAccess === 'closed' ||
    publicAccess === 'restricted' ||
    publicAccess === 'no'
  ) {
    return true;
  }

  if (mechanism && EXCLUDED_MECHANISM_PATTERN.test(mechanism)) {
    return true;
  }

  const combined = [
    cleanStr(props.SiteName),
    cleanStr(props.OwnershipDetail),
    cleanStr(props.ManagerDetail),
    cleanStr(props.ManagementDescription),
    cleanStr(props.Comments),
  ]
    .filter(Boolean)
    .join(' ');

  if (EXCLUDED_EASEMENT_PATTERN.test(combined)) {
    return true;
  }

  if (EXCLUDED_MDARD_PATTERN.test(combined)) {
    return true;
  }

  return false;
}

export function normalizeEglePublicLands(
  raw: GeoJsonFeatureCollection<EglePublicLandRawProps>
): GeoJsonFeature<PublicLandProperties>[] {
  const features: GeoJsonFeature<PublicLandProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const ownership = cleanStr(props.Ownership);
    const publicAccess = cleanStr(props.PublicAccess);

    if (isExcludedPrivateEasement(props)) {
      continue;
    }

    const objectId = props.OBJECTID ?? features.length + 1;
    const siteName = cleanStr(props.SiteName) || 'Public Conservation Land';
    const managementDescription = cleanStr(props.ManagementDescription);
    const manager = cleanStr(props.Manager) || ownership || 'Public';
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const id = `land-${objectId}`;

    features.push({
      type: 'Feature',
      id,
      geometry: feat.geometry,
      properties: {
        id,
        siteName,
        category: classifyPublicLandCategory(
          ownership,
          managementDescription,
          siteName
        ),
        ownership: ownership || 'Public',
        manager,
        ownerName: manager,
        managementDescription,
        publicAccess: publicAccess || 'Unknown',
        acres:
          typeof props.Acres === 'number' && Number.isFinite(props.Acres)
            ? props.Acres
            : null,
        centerLat: Math.round(centerLat * 10000) / 10000,
        centerLng: Math.round(centerLng * 10000) / 10000,
        publicAccessNote:
          'Public conservation land — open to public fishing access unless posted.',
        sourceLabel: 'MI EGLE Conservation Lands',
      },
    });
  }

  return features;
}

function normalizeUsfsForests(
  raw: GeoJsonFeatureCollection<UsfsSurfaceOwnershipRawProps>
): GeoJsonFeature<PublicLandProperties>[] {
  const features: GeoJsonFeature<PublicLandProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const ownerClass = cleanStr(props.ownerclassification);
    if (ownerClass && ownerClass.toUpperCase() !== 'USDA FOREST SERVICE') {
      continue;
    }

    const objectId = props.objectid ?? features.length + 1;
    const siteName =
      cleanStr(props.nfslandunitname) ||
      cleanStr(props.forestname) ||
      cleanStr(props.casename) ||
      'National Forest';
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const id = `usfs-${objectId}`;

    features.push({
      type: 'Feature',
      id,
      geometry: feat.geometry,
      properties: {
        id,
        siteName,
        category: 'national_forest',
        ownership: 'Federal',
        manager: 'USDA Forest Service',
        ownerName: 'USDA Forest Service',
        managementDescription: 'National Forest Surface Ownership',
        publicAccess: 'Open',
        acres:
          typeof props.gis_acres === 'number' &&
          Number.isFinite(props.gis_acres)
            ? props.gis_acres
            : null,
        centerLat: Math.round(centerLat * 10000) / 10000,
        centerLng: Math.round(centerLng * 10000) / 10000,
        publicAccessNote:
          'USDA Forest Service surface ownership — open to public fishing access unless posted.',
        sourceLabel: 'USFS EDW Surface Ownership',
      },
    });
  }

  return features;
}

const PAD_US_AGENCY_NAMES: Record<string, string> = {
  FWS: 'U.S. Fish & Wildlife Service',
  NPS: 'National Park Service',
  BLM: 'Bureau of Land Management',
};

function normalizePadUsLands(
  raw: GeoJsonFeatureCollection<PadUsFeeManagerRawProps>
): GeoJsonFeature<PublicLandProperties>[] {
  const features: GeoJsonFeature<PublicLandProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const ownName = cleanStr(props.Own_Name).toUpperCase();
    const mangName = cleanStr(props.Mang_Name).toUpperCase();
    const desTp = cleanStr(props.Des_Tp).toUpperCase();

    // Strictly exclude DOD/military restricted areas.
    if (mangName === 'DOD' || desTp === 'MIL' || ownName === 'DOD') {
      continue;
    }

    const objectId = props.OBJECTID ?? features.length + 1;
    const agencyLabel = PAD_US_AGENCY_NAMES[ownName] || cleanStr(props.Mang_Name) || 'Federal Agency';
    const siteName = cleanStr(props.Unit_Nm) || agencyLabel;
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const id = `padus-${objectId}`;

    features.push({
      type: 'Feature',
      id,
      geometry: feat.geometry,
      properties: {
        id,
        siteName,
        category: 'federal_wildlife_park',
        ownership: 'Federal',
        manager: agencyLabel,
        ownerName: agencyLabel,
        managementDescription: cleanStr(props.Des_Tp) || 'Federal Wildlife / Park Land',
        publicAccess: 'Open',
        acres:
          typeof props.GIS_Acres === 'number' && Number.isFinite(props.GIS_Acres)
            ? props.GIS_Acres
            : null,
        centerLat: Math.round(centerLat * 10000) / 10000,
        centerLng: Math.round(centerLng * 10000) / 10000,
        publicAccessNote:
          'Federal wildlife refuge / park land — check site-specific fishing regulations and posted boundaries.',
        sourceLabel: 'USGS PAD-US 4.1',
      },
    });
  }

  return features;
}

function formatPlss(
  town: string | number | null | undefined,
  range: string | number | null | undefined,
  section: string | number | null | undefined
): string | null {
  const t = town != null ? String(town).trim() : '';
  const r = range != null ? String(range).trim() : '';
  const s = section != null ? String(section).trim() : '';
  const parts: string[] = [];
  if (t) parts.push(t.toUpperCase().startsWith('T') ? t : `T${t}`);
  if (r) parts.push(r.toUpperCase().startsWith('R') ? r : `R${r}`);
  if (s) parts.push(`Sec ${s}`);
  return parts.length > 0 ? parts.join(' ') : null;
}

function normalizeCommercialForestLands(
  raw: GeoJsonFeatureCollection<CommercialForestRawProps>
): GeoJsonFeature<PublicLandProperties>[] {
  const features: GeoJsonFeature<PublicLandProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const status = cleanStr(props.ParcelStatusText);
    if (status && status.toLowerCase() !== 'active') {
      continue;
    }

    const objectId = props.ObjectId ?? props.OBJECTID ?? features.length + 1;
    const ownerName = cleanStr(props.FullLegalName) || null;
    const ownerType = cleanStr(props.OwnerTypeText);
    const county = cleanStr(props.CountyName) || null;
    const taxPin = cleanStr(props.TaxPin);
    const parId = props.parid != null ? String(props.parid).trim() : '';
    const parcelId = taxPin || parId || null;
    const plss = formatPlss(props.Town, props.Range_, props.Section);
    const acresRaw = props.Acres ?? props.GISAcres ?? null;
    const acres =
      typeof acresRaw === 'number' && Number.isFinite(acresRaw)
        ? Math.round(acresRaw * 100) / 100
        : null;
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const id = `cfa-${objectId}`;

    features.push({
      type: 'Feature',
      id,
      geometry: feat.geometry,
      properties: {
        id,
        siteName: ownerName
          ? `Commercial Forest — ${ownerName}`
          : 'Michigan Commercial Forest (CFA)',
        category: 'commercial_forest',
        ownership: ownerType || 'Private (Commercial Forest Act)',
        manager: ownerName || 'MI DNR Commercial Forest Program',
        ownerName,
        managementDescription: ownerType || 'Commercial Forest Act Timberland',
        publicAccess: 'Open (Foot Access)',
        acres,
        parcelId,
        county,
        plss,
        centerLat: Math.round(centerLat * 10000) / 10000,
        centerLng: Math.round(centerLng * 10000) / 10000,
        publicAccessNote:
          'Commercial Forest (CFA): Privately owned timberland open to public foot fishing & hunting; no motorized vehicles.',
        sourceLabel: 'MI DNR Commercial Forest Program',
      },
    });
  }

  return features;
}

function normalizeBoatingAccess(
  raw: GeoJsonFeatureCollection<BoatingAccessRawProps>
): GeoJsonFeatureCollection<BoatingAccessProperties> {
  const features: GeoJsonFeature<BoatingAccessProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const objectId = props.OBJECTID ?? features.length + 1;
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const lat =
      typeof props.latitude === 'number' && Number.isFinite(props.latitude)
        ? props.latitude
        : centerLat;
    const lng =
      typeof props.longitude === 'number' && Number.isFinite(props.longitude)
        ? props.longitude
        : centerLng;
    const rampCodeRaw = props.rampcode_new ?? props.rampcode ?? null;
    const rampCode =
      typeof rampCodeRaw === 'number' && Number.isFinite(rampCodeRaw)
        ? rampCodeRaw
        : null;
    const id = `bas-${objectId}`;

    features.push({
      type: 'Feature',
      id,
      geometry:
        feat.geometry.type === 'Point'
          ? feat.geometry
          : { type: 'Point', coordinates: [lng, lat] },
      properties: {
        id,
        name:
          cleanStr(props.name) ||
          cleanStr(props.labelname) ||
          'Boating Access Site',
        waterbody: cleanStr(props.waterbody),
        basType: cleanStr(props.bas_type) || 'Boating Access Site',
        description: cleanStr(props.descrip),
        rampCode,
        rampLabel: formatRampLabel(rampCode),
        recPassportRequired: cleanStr(props.recpassport).toLowerCase() === 'yes',
        lat,
        lng,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function normalizeStreamCrossings(
  raw: GeoJsonFeatureCollection<StreamCrossingRawProps>
): GeoJsonFeatureCollection<StreamCrossingProperties> {
  const features: GeoJsonFeature<StreamCrossingProperties>[] = [];

  for (const feat of raw.features) {
    const props = feat.properties;
    const objectId = props.OBJECTID ?? features.length + 1;
    const { centerLat, centerLng } = featureCenterAndBbox(feat.geometry);
    const lat =
      typeof props.ESRIGNSS_LATITUDE === 'number' &&
      Number.isFinite(props.ESRIGNSS_LATITUDE)
        ? props.ESRIGNSS_LATITUDE
        : centerLat;
    const lng =
      typeof props.ESRIGNSS_LONGITUDE === 'number' &&
      Number.isFinite(props.ESRIGNSS_LONGITUDE)
        ? props.ESRIGNSS_LONGITUDE
        : centerLng;
    const adjacentLandowner = cleanStr(props.AdjacentLandowner);
    const managingDivision = cleanStr(props.ManagingDivision);
    const id = `cross-${objectId}`;

    features.push({
      type: 'Feature',
      id,
      geometry:
        feat.geometry.type === 'Point'
          ? feat.geometry
          : { type: 'Point', coordinates: [lng, lat] },
      properties: {
        id,
        streamName: cleanStr(props.StreamName) || 'Stream Crossing',
        crossingName: cleanStr(props.CrossingName) || 'Road Crossing',
        accessStatus: classifyCrossingAccess(
          adjacentLandowner,
          managingDivision
        ),
        adjacentLandowner: adjacentLandowner || 'Road Right-of-Way / Unknown',
        managingDivision,
        roadSurface: normalizeRoadSurface(props.RoadSurface),
        roadType: cleanStr(props.RoadType),
        passability: cleanStr(props.Passability),
        lat,
        lng,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

function sanitizeFallbackCrossings(
  crossings: GeoJsonFeature<StreamCrossingProperties>[]
): GeoJsonFeature<StreamCrossingProperties>[] {
  return crossings.map((feat) => {
    const p = feat.properties;
    const reclassified =
      p.accessStatus === 'unknown'
        ? classifyCrossingAccess(p.adjacentLandowner, p.managingDivision)
        : p.accessStatus;
    const cleanSurface = normalizeRoadSurface(p.roadSurface);
    if (reclassified === p.accessStatus && cleanSurface === p.roadSurface) {
      return feat;
    }
    return {
      ...feat,
      properties: {
        ...p,
        accessStatus: reclassified,
        roadSurface: cleanSurface,
      },
    };
  });
}

function filterFallbackPublicLands(
  bundle: Awaited<ReturnType<typeof loadFallbackBundle>>,
  bbox: BoundingBox
): GeoJsonFeature<PublicLandProperties>[] {
  const allFallback = [
    ...bundle.publicLands.features,
    ...(bundle.commercialForest?.features ?? []),
  ];
  return allFallback.filter((feat) => {
    const { bbox: featBbox } = featureCenterAndBbox(feat.geometry);
    return bboxIntersects(featBbox, bbox);
  });
}

export async function loadPublicLandsForViewport(
  bbox: BoundingBox,
  zoom: number,
  options: AccessViewportOptions = {}
): Promise<PublicLandsViewportResult> {
  // HARD GIS GUARDRAIL: Zero public land network requests below zoom 11.
  if (zoom < GIS_GUARDRAILS.publicLandsMinZoom) {
    return {
      publicLands: { type: 'FeatureCollection', features: [] },
      skippedBelowMinZoom: true,
      isFallback: false,
    };
  }

  if (options.signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (options.forceOffline) {
    const bundle = await loadFallbackBundle(options.signal);
    const filtered = filterFallbackPublicLands(bundle, bbox);
    return {
      publicLands: { type: 'FeatureCollection', features: filtered },
      skippedBelowMinZoom: false,
      isFallback: true,
      fallbackReason:
        'Offline mode enabled — showing bundled Michigan public lands.',
    };
  }

  const simplificationOffset = zoom >= 13 ? 0.0003 : 0.001;
  const cfaOffset = zoom >= 13 ? 0.0002 : 0.0005;

  const [egleSettled, usfsSettled, padUsSettled, cfaSettled] =
    await Promise.allSettled([
      fetchArcGisBboxGeoJson<EglePublicLandRawProps>(
        MICHIGAN_ENDPOINTS.publicConservationLands,
        bbox,
        {
          where: "Ownership <> 'Private' AND PublicAccess <> 'Closed'",
          outFields:
            'OBJECTID,SiteId,SiteName,Ownership,OwnershipDetail,Manager,ManagerDetail,ManagementDescription,ProtectionMechanism,PublicAccess,Acres,Comments',
          maxAllowableOffset: simplificationOffset,
          maxRecords: 1000,
          signal: options.signal,
        }
      ),
      fetchArcGisBboxGeoJson<UsfsSurfaceOwnershipRawProps>(
        MICHIGAN_ENDPOINTS.usfsNationalForests,
        bbox,
        {
          where: "ownerclassification = 'USDA FOREST SERVICE'",
          outFields:
            'objectid,ownerclassification,nfslandunitname,region,gis_acres,casename',
          maxAllowableOffset: simplificationOffset,
          maxRecords: 1000,
          signal: options.signal,
        }
      ),
      fetchArcGisBboxGeoJson<PadUsFeeManagerRawProps>(
        MICHIGAN_ENDPOINTS.padUsFeeManagers,
        bbox,
        {
          where: "State_Nm = 'MI' AND Own_Name IN ('FWS','NPS','BLM')",
          outFields:
            'OBJECTID,Own_Type,Own_Name,Mang_Name,Des_Tp,Unit_Nm,State_Nm,GIS_Acres',
          maxAllowableOffset: simplificationOffset,
          maxRecords: 1000,
          signal: options.signal,
        }
      ),
      zoom >= GIS_GUARDRAILS.commercialForestMinZoom
        ? fetchArcGisBboxGeoJson<CommercialForestRawProps>(
            MICHIGAN_ENDPOINTS.commercialForestParcels,
            bbox,
            {
              where: "ParcelStatusText = 'Active'",
              outFields:
                'ObjectId,parid,FullLegalName,OwnerTypeText,ParcelStatusText,CountyName,TownName,Town,Range_,Section,Acres,GISAcres,TaxPin',
              maxAllowableOffset: cfaOffset,
              maxRecords: 1000,
              signal: options.signal,
            }
          )
        : Promise.resolve<GeoJsonFeatureCollection<CommercialForestRawProps>>({
            type: 'FeatureCollection',
            features: [],
          }),
    ]);

  const allSettled = [egleSettled, usfsSettled, padUsSettled, cfaSettled];
  if (
    options.signal?.aborted &&
    allSettled.some(
      (res) => res.status === 'rejected' && isAbortError(res.reason)
    )
  ) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (allSettled.every((res) => res.status === 'rejected')) {
    const bundle = await loadFallbackBundle(options.signal);
    const filtered = filterFallbackPublicLands(bundle, bbox);
    return {
      publicLands: { type: 'FeatureCollection', features: filtered },
      skippedBelowMinZoom: false,
      isFallback: true,
      fallbackReason:
        'Upstream public land services unavailable — showing bundled public lands.',
    };
  }

  const combined: GeoJsonFeature<PublicLandProperties>[] = [];
  if (usfsSettled.status === 'fulfilled') {
    combined.push(...normalizeUsfsForests(usfsSettled.value));
  }
  if (padUsSettled.status === 'fulfilled') {
    combined.push(...normalizePadUsLands(padUsSettled.value));
  }
  if (egleSettled.status === 'fulfilled') {
    combined.push(...normalizeEglePublicLands(egleSettled.value));
  }
  if (cfaSettled.status === 'fulfilled') {
    combined.push(...normalizeCommercialForestLands(cfaSettled.value));
  }

  return {
    publicLands: { type: 'FeatureCollection', features: combined },
    skippedBelowMinZoom: false,
    isFallback: false,
  };
}

export async function loadAccessPointsForViewport(
  bbox: BoundingBox,
  zoom: number,
  options: AccessViewportOptions = {}
): Promise<AccessPointsViewportResult> {
  if (options.signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const crossingsSkipped = zoom < GIS_GUARDRAILS.crossingsMinZoom;

  if (options.forceOffline) {
    const bundle = await loadFallbackBundle(options.signal);
    const bas = bundle.boatingAccess.features.filter((f) =>
      pointInBbox(f.properties.lng, f.properties.lat, bbox)
    );
    const crossings = crossingsSkipped
      ? []
      : sanitizeFallbackCrossings(
          bundle.crossings.features.filter((f) =>
            pointInBbox(f.properties.lng, f.properties.lat, bbox)
          )
        );
    return {
      boatingAccess: { type: 'FeatureCollection', features: bas },
      crossings: { type: 'FeatureCollection', features: crossings },
      crossingsSkippedBelowMinZoom: crossingsSkipped,
      isFallback: true,
      fallbackReason:
        'Offline mode enabled — showing bundled access sites and crossings.',
    };
  }

  const basPromise = fetchArcGisBboxGeoJson<BoatingAccessRawProps>(
    MICHIGAN_ENDPOINTS.boatingAccessSites,
    bbox,
    {
      outFields:
        'OBJECTID,name,labelname,waterbody,bas_type,descrip,rampcode,rampcode_new,recpassport,latitude,longitude',
      maxRecords: 1000,
      signal: options.signal,
    }
  );

  const crossingsPromise = crossingsSkipped
    ? Promise.resolve<GeoJsonFeatureCollection<StreamCrossingRawProps>>({
        type: 'FeatureCollection',
        features: [],
      })
    : fetchArcGisBboxGeoJson<StreamCrossingRawProps>(
        MICHIGAN_ENDPOINTS.streamCrossings,
        bbox,
        {
          where:
            "state_territory = 'MI' AND (DeleteSite IS NULL OR DeleteSite <> '1')",
          outFields:
            'OBJECTID,StreamName,CrossingName,AdjacentLandowner,ManagingDivision,RoadSurface,RoadType,Passability,ESRIGNSS_LATITUDE,ESRIGNSS_LONGITUDE',
          maxRecords: 1000,
          signal: options.signal,
        }
      );

  const [basSettled, crossSettled] = await Promise.allSettled([
    basPromise,
    crossingsPromise,
  ]);

  if (
    options.signal?.aborted &&
    ((basSettled.status === 'rejected' && isAbortError(basSettled.reason)) ||
      (crossSettled.status === 'rejected' && isAbortError(crossSettled.reason)))
  ) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (basSettled.status === 'rejected') {
    const bundle = await loadFallbackBundle(options.signal);
    const bas = bundle.boatingAccess.features.filter((f) =>
      pointInBbox(f.properties.lng, f.properties.lat, bbox)
    );
    const crossings = crossingsSkipped
      ? []
      : sanitizeFallbackCrossings(
          bundle.crossings.features.filter((f) =>
            pointInBbox(f.properties.lng, f.properties.lat, bbox)
          )
        );
    return {
      boatingAccess: { type: 'FeatureCollection', features: bas },
      crossings: { type: 'FeatureCollection', features: crossings },
      crossingsSkippedBelowMinZoom: crossingsSkipped,
      isFallback: true,
      fallbackReason:
        'Upstream access endpoints unavailable — showing bundled access snapshot.',
    };
  }

  const boatingAccess = normalizeBoatingAccess(basSettled.value);
  const crossings: GeoJsonFeatureCollection<StreamCrossingProperties> =
    !crossingsSkipped && crossSettled.status === 'fulfilled'
      ? normalizeStreamCrossings(crossSettled.value)
      : { type: 'FeatureCollection', features: [] };

  return {
    boatingAccess,
    crossings,
    crossingsSkippedBelowMinZoom: crossingsSkipped,
    isFallback: false,
  };
}
