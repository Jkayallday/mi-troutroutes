export type BaseLayerId = 'topo' | 'satellite' | 'outdoors';

export type MapMode = 'guide' | 'access' | 'regulations';

export type ThemeMode = 'light' | 'dark';

export type RegulationCode =
  | 'Type 1'
  | 'Type 2'
  | 'Type 3'
  | 'Type 4'
  | 'GR'
  | 'BTRA'
  | 'RA';

export type StreamQualityTier = 'blue_ribbon' | 'trout_trail' | 'designated';

export type PublicLandCategory =
  | 'state_forest'
  | 'national_forest'
  | 'federal_wildlife_park'
  | 'state_park_game'
  | 'commercial_forest'
  | 'local_conservancy';

export type PropertyOwnershipClass =
  | 'public_state'
  | 'public_federal'
  | 'cfa_public_foot_access'
  | 'public_local_conservancy'
  | 'private_or_county';

export type BoundingBox = [west: number, south: number, east: number, north: number];

export type GeoJsonGeometry =
  | { type: 'Point'; coordinates: [number, number] }
  | { type: 'MultiPoint'; coordinates: [number, number][] }
  | { type: 'LineString'; coordinates: [number, number][] }
  | { type: 'MultiLineString'; coordinates: [number, number][][] }
  | { type: 'Polygon'; coordinates: [number, number][][] }
  | { type: 'MultiPolygon'; coordinates: [number, number][][][] };

export interface GeoJsonFeature<P = Record<string, unknown>, G extends GeoJsonGeometry = GeoJsonGeometry> {
  type: 'Feature';
  id?: string | number;
  properties: P;
  geometry: G;
}

export interface GeoJsonFeatureCollection<P = Record<string, unknown>, G extends GeoJsonGeometry = GeoJsonGeometry> {
  type: 'FeatureCollection';
  features: GeoJsonFeature<P, G>[];
}

export interface RegulationRuleDefinition {
  code: RegulationCode;
  label: string;
  shortLabel: string;
  color: string;
  darkColor: string;
  fishingSeason: string;
  possessionSeason: string;
  gearRestriction: string;
  sizeLimits: {
    brook: string;
    brown: string;
    rainbow: string;
    salmonSteelhead: string;
  };
  dailyPossessionLimit: string;
  summary: string;
}

export interface StreamFeatureProperties {
  id: string;
  objectId: number;
  comId: number | null;
  name: string;
  watershed: string;
  huc8: string;
  reachCode: string;
  regCode: RegulationCode;
  baseStreamType: string | null;
  regDescription: string;
  designated: boolean;
  qualityTier: StreamQualityTier;
  isBlueRibbon: boolean;
  isTroutTrail: boolean;
  hasPublicAccess: boolean;
  gearRestrictionCode?: string | null;
  specialGearRule?: string | null;
  specialPossessionRule?: string | null;
  specialSizeRule?: string | null;
  specialReachLimits?: string | null;
  specialSeason?: string | null;
  blueRibbonLimits?: string | null;
  lengthKm: number;
  centerLat: number;
  centerLng: number;
}

export interface PublicLandProperties {
  id: string;
  siteName: string;
  category: PublicLandCategory;
  ownership: string;
  manager: string;
  managementDescription: string;
  publicAccess: string;
  acres: number | null;
  centerLat: number;
  centerLng: number;
  ownerName?: string | null;
  parcelId?: string | null;
  county?: string | null;
  plss?: string | null;
  publicAccessNote?: string | null;
  sourceLabel?: string | null;
}

export interface PropertyParcelProperties {
  id: string;
  source: 'dnr_lots' | 'commercial_forest' | 'county_gis' | 'public_land';
  ownershipClass: PropertyOwnershipClass;
  ownerName: string | null;
  ownerType: string | null;
  parcelId: string | null;
  county: string | null;
  address: string | null;
  propertyClass: string | null;
  acres: number | null;
  plss: string | null;
  publicAccessNote: string;
  sourceLabel: string;
}

export interface ParcelViewportResult {
  parcels: GeoJsonFeatureCollection<PropertyParcelProperties>;
  skippedBelowMinZoom: boolean;
  activeCountySources: string[];
  countyCoverageAvailable: boolean;
  isFallback: boolean;
  fromCache: boolean;
}

export interface LayerVisibilityState {
  publicLands: boolean;
  commercialForest: boolean;
  privateParcels: boolean;
  gauges: boolean;
  boatingAccess: boolean;
  crossings: boolean;
  troutTrails: boolean;
  waypoints: boolean;
  flyShops: boolean;
  coldFeedersAndDams: boolean;
  multiSpeciesHotspots: boolean;
  zoomFade: boolean;
}

export type MultiSpeciesId = 'pike' | 'bass' | 'catfish' | 'perch' | 'crappie';

export type TacklePreference = 'all' | 'live_bait' | 'lures' | 'fly';

export type WaterbodySizeFilter = 'all' | 'hidden_creeks' | 'major_rivers';

export interface MultiSpeciesFilterState {
  enabled: boolean;
  species: MultiSpeciesId[];
  trophyPikeOnly: boolean;
  tacklePreference: TacklePreference;
  waterbodyFilter: WaterbodySizeFilter;
}

export interface MultiSpeciesHotspotProperties {
  id: string;
  name: string;
  river: string;
  county: string;
  region: 'Upper Peninsula' | 'Northern Lower' | 'West / Central' | 'Southern Lower';
  waterbodyCategory: 'hidden_creek' | 'flooding_slough' | 'major_river';
  primarySpecies: MultiSpeciesId;
  isTrophyPike: boolean;
  trophyRecordNote: string;
  species: MultiSpeciesId[];
  speciesCsv: string;
  bestLocations: string;
  bestSeasons: string;
  baits: string;
  rigs: string;
  liveBait: string;
  lures: string;
  flyTackle: string;
  liveBaitRig: string;
  lureRig: string;
  flyRig: string;
  accessTip: string;
  sourceAttribution: string;
  lat: number;
  lng: number;
}

export interface DamPointProperties {
  id: string;
  name: string;
  river: string;
  county: string;
  damType: string;
  owner: string;
  purpose: string;
  lat: number;
  lng: number;
  isTailwater?: boolean;
}

export type DamFeatureProperties = DamPointProperties;

export interface ColdwaterFeederProperties {
  id: string;
  reachCode: string;
  gradient: string;
  reachType: string;
}

export interface FishingShopProperties {
  id: string;
  name: string;
  shopType: 'fly_shop' | 'bait_tackle' | 'outfitter';
  city: string;
  watershed: string;
  phone: string;
  website: string;
  notes: string;
  lat: number;
  lng: number;
}

export interface BoatingAccessProperties {
  id: string;
  name: string;
  waterbody: string;
  basType: string;
  description: string;
  rampCode: number | null;
  rampLabel: string;
  recPassportRequired: boolean;
  lat: number;
  lng: number;
}

export interface StreamCrossingProperties {
  id: string;
  streamName: string;
  crossingName: string;
  accessStatus: 'public' | 'private' | 'unknown';
  adjacentLandowner: string;
  managingDivision: string;
  roadSurface: string;
  roadType: string;
  passability: string;
  lat: number;
  lng: number;
}

export interface TroutTrailPointProperties {
  id: string;
  locationName: string;
  county: string;
  designation: string;
  species: string;
  description: string;
  directions: string;
  url: string;
  lat: number;
  lng: number;
}

export interface UsgsGaugeReading {
  siteCode: string;
  siteName: string;
  lat: number;
  lng: number;
  dischargeCfs: number | null;
  gageHeightFt: number | null;
  waterTempF: number | null;
  waterTempC: number | null;
  observedAt: string | null;
  fetchedAt: number;
  isStale: boolean;
  sourceStatus: 'live' | 'cached' | 'fallback';
}

export interface UsgsSparklinePoint {
  date: string;
  dischargeCfs: number | null;
  waterTempF: number | null;
}

export interface UsgsGaugeTrend {
  siteCode: string;
  points: UsgsSparklinePoint[];
  fetchedAt: number;
  isFallback?: boolean;
}

export interface StreamFilterState {
  regTypes: RegulationCode[];
  blueRibbonOnly: boolean;
  publicAccessOnly: boolean;
  maxDistanceMiles: number | null;
  userLocation: { lat: number; lng: number; label: string } | null;
}

export type WaypointCategory =
  | 'Parking'
  | 'Access'
  | 'Hatch Note'
  | 'Fish Caught'
  | 'Hazard';

export interface WaypointRecord {
  id: string;
  category: WaypointCategory;
  title: string;
  lat: number;
  lng: number;
  streamName: string;
  flyPattern: string;
  waterTempF: number | null;
  fishSpecies: string;
  fishLengthIn: number | null;
  notes: string;
  photoDataUrl: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface OfflineRegionRecord {
  id: string;
  name: string;
  bbox: BoundingBox;
  baseLayer: BaseLayerId;
  minZoom: number;
  maxZoom: number;
  tileCount: number;
  estimatedBytes: number;
  streamCount: number;
  accessCount: number;
  publicLandCount: number;
  createdAt: number;
}

export interface FallbackWatershedBundle {
  generatedAt: string;
  sourceNote: string;
  streams: GeoJsonFeatureCollection<StreamFeatureProperties>;
  publicLands: GeoJsonFeatureCollection<PublicLandProperties>;
  commercialForest?: GeoJsonFeatureCollection<PublicLandProperties>;
  boatingAccess: GeoJsonFeatureCollection<BoatingAccessProperties>;
  crossings: GeoJsonFeatureCollection<StreamCrossingProperties>;
  troutTrails: GeoJsonFeatureCollection<TroutTrailPointProperties>;
  gauges: UsgsGaugeReading[];
  gaugeTrends?: Record<string, UsgsSparklinePoint[]>;
}
