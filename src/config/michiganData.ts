import type {
  BaseLayerId,
  BoundingBox,
  LayerVisibilityState,
  PublicLandCategory,
  RegulationCode,
  RegulationRuleDefinition,
  StreamQualityTier,
  WaypointCategory,
} from '../types/trout';

export const MICHIGAN_DEFAULT_VIEW = {
  lat: 44.3148,
  lng: -85.6024,
  zoom: 6.6,
} as const;

export const MICHIGAN_CENTER_LNGLAT: [number, number] = [-85.6024, 44.3148];

export const MICHIGAN_BOUNDS: [[number, number], [number, number]] = [
  [-90.55, 41.65],
  [-82.10, 48.35],
];

export const MICHIGAN_STATE_BBOX: BoundingBox = [-90.55, 41.65, -82.10, 48.35];

export const GIS_GUARDRAILS = {
  bboxDebounceMs: 300,
  publicLandsMinZoom: 11,
  commercialForestMinZoom: 11,
  dnrParcelDetailMinZoom: 13,
  countyParcelsMinZoom: 13.5,
  crossingsMinZoom: 10.5,
  fullStreamDetailZoom: 11,
  midStreamDetailZoom: 8.5,
  usgsStaleMinutes: 120,
  streamColdBootTimeoutMs: 20_000,
  usgsOgcLookbackDays: 14,
  usgsOgcMaxAgeDays: 21,
  thermalStressTempF: 68,
} as const;

export const MICHIGAN_ENDPOINTS = {
  egleDesignatedTroutStreams:
    'https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/MiEnviro/FeatureServer/32',
  mdnrTroutRegsStreams:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/DNRFisheriesTroutRegsOPENDATA/FeatureServer/0',
  mdnrBtraPolygons:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/DNRFisheriesTroutRegsOPENDATA/FeatureServer/1',
  blueRibbonStreams:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/DNRFisheriesDataOPENDATA/FeatureServer/2',
  troutTrailPoints:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/TroutTrailPointsOpenData/FeatureServer/0',
  boatingAccessSites:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/PRDBASPublicView/FeatureServer/0',
  streamCrossings:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/Great_Lakes_Stream_Crossing_Inventory_Viewer/FeatureServer/0',
  publicConservationLands:
    'https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/MiEnviro/FeatureServer/16',
  /** True USFS surface ownership parcels (excludes private inholdings inside proclamation boundaries). */
  usfsNationalForests:
    'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_SurfaceOwnership_01/MapServer/0',
  /** Michigan DNR Commercial Forest Act (CFA) parcels — privately owned timberland open to public foot access. */
  commercialForestParcels:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/CommercialForestParcels_View/FeatureServer/0',
  /** Michigan DNR LOTS surface ownership parcels (MUST filter CurrentRights IN ('Surface', 'Surface and Mineral')). */
  dnrLotsSurfaceParcels:
    'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/DNRLOTSParcelsOPENDATA/FeatureServer/4',
  /** USGS PAD-US 4.1 Fee Managers (FWS / NPS / BLM federal wildlife & park lands). */
  padUsFeeManagers:
    'https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Fee_Managers_PADUS/FeatureServer/0',
  huc8Watersheds:
    'https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/MiEnviro/FeatureServer/47',
  /** Official Michigan EGLE Water Resources Division Dams (tailwaters & spillways). */
  wrdDams:
    'https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/MiEnviro/FeatureServer/0',
  /** Official Michigan EGLE Cold / Cold-Transitional Streams (unlisted coldwater feeders & headwaters). */
  coldwaterStreams:
    'https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/MiEnviro/FeatureServer/1',
  usgsInstantaneousValues: 'https://waterservices.usgs.gov/nwis/iv/',
  usgsDailyValues: 'https://waterservices.usgs.gov/nwis/dv/',
  /** Modern USGS Water Data OGC API (CORS-enabled) — primary 7-day trend source. */
  usgsOgcDailyValues: 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items',
  usgsDevProxyBase: '/api/usgs',
  /** Resolved against Vite's `base` so the bundle loads under GitHub Pages subpaths too. */
  fallbackBundleUrl: `${import.meta.env.BASE_URL || '/'}data/fallback-mi-watersheds.json`,
} as const;

export interface CountyParcelFieldMap {
  id?: string;
  parcelId?: string;
  ownerName?: string;
  ownerName2?: string;
  address?: string;
  city?: string;
  county?: string;
  propertyClass?: string;
  acres?: string;
}

export interface CountyParcelEndpointConfig {
  county: string;
  bbox: BoundingBox;
  url: string;
  outFields: string;
  fieldMap: CountyParcelFieldMap;
  hasOwnerName: boolean;
  sourceLabel: string;
}

/**
 * Live-verified, zero-API-key, CORS-enabled Michigan county parcel endpoints.
 * Queried non-blockingly at zoom >= 13.5 only when the viewport intersects the county bbox.
 */
export const COUNTY_PARCEL_ENDPOINTS: readonly CountyParcelEndpointConfig[] = [
  {
    county: 'Kent',
    bbox: [-85.82, 42.76, -85.31, 43.30],
    url: 'https://gis.kentcountymi.gov/agisprod/rest/services/ParcelsPublicView/FeatureServer/0',
    outFields:
      'OBJECTID,PNUM,PROPERTYADDRESS,PROPADDRESSCITY,PROPERTYCLASS,GOVERNMENTALUNIT,ACREAGE',
    fieldMap: {
      id: 'OBJECTID',
      parcelId: 'PNUM',
      address: 'PROPERTYADDRESS',
      city: 'PROPADDRESSCITY',
      propertyClass: 'PROPERTYCLASS',
      acres: 'ACREAGE',
    },
    hasOwnerName: false,
    sourceLabel: 'Kent County GIS',
  },
  {
    county: 'Ottawa',
    bbox: [-86.27, 42.76, -85.78, 43.21],
    url: 'https://gis.miottawa.org/arcgis/rest/services/HostedServices/ParcelsPublic/MapServer/0',
    outFields: 'FinalPIN,OwnerName,PropertyAddress,PropertyCity',
    fieldMap: {
      parcelId: 'FinalPIN',
      ownerName: 'OwnerName',
      address: 'PropertyAddress',
      city: 'PropertyCity',
    },
    hasOwnerName: true,
    sourceLabel: 'Ottawa County GIS',
  },
  {
    county: 'Emmet',
    bbox: [-85.15, 45.28, -84.72, 45.80],
    url: 'https://gis.emmetcounty.org/arcgis/rest/services/ParcelOverlay/MapServer/4',
    outFields: 'OWNER1,OWNER2,PAR_ADDR,PROP_CLASS,ACREAGE',
    fieldMap: {
      ownerName: 'OWNER1',
      ownerName2: 'OWNER2',
      address: 'PAR_ADDR',
      propertyClass: 'PROP_CLASS',
      acres: 'ACREAGE',
    },
    hasOwnerName: true,
    sourceLabel: 'Emmet County GIS',
  },
  {
    county: 'Antrim',
    bbox: [-85.43, 44.85, -84.84, 45.22],
    url: 'https://services6.arcgis.com/ZcCP0G3kEnUDVego/arcgis/rest/services/AllParcels_shp/FeatureServer/0',
    outFields: 'PARCEL_NO,OWNER_NAME,OWNER_NAM2,P_ADDRESS,CLASS,SHAPE_ACRE',
    fieldMap: {
      parcelId: 'PARCEL_NO',
      ownerName: 'OWNER_NAME',
      ownerName2: 'OWNER_NAM2',
      address: 'P_ADDRESS',
      propertyClass: 'CLASS',
      acres: 'SHAPE_ACRE',
    },
    hasOwnerName: true,
    sourceLabel: 'Antrim County GIS',
  },
  {
    county: 'Marquette',
    bbox: [-88.13, 45.97, -87.10, 46.94],
    url: 'https://services9.arcgis.com/6EuFgO4fLTqfNOhu/ArcGIS/rest/services/MarquetteParcelData/FeatureServer/2',
    outFields: 'FID,address,city,county,UseClass',
    fieldMap: {
      id: 'FID',
      address: 'address',
      city: 'city',
      county: 'county',
      propertyClass: 'UseClass',
    },
    hasOwnerName: false,
    sourceLabel: 'Marquette County GIS',
  },
] as const;

export const MAPTILER_KEY = (import.meta.env.VITE_MAPTILER_KEY || '').trim();

export const MAPLIBRE_GLYPHS_URL =
  'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export interface BasemapLayerConfig {
  id: BaseLayerId;
  label: string;
  tiles: string[];
  attribution: string;
  maxzoom: number;
  tileSize: number;
}

export const BASEMAP_CONFIGS: Record<BaseLayerId, BasemapLayerConfig> = {
  topo: MAPTILER_KEY
    ? {
        id: 'topo',
        label: 'USGS / Topo',
        tiles: [
          `https://api.maptiler.com/maps/topo-v2/256/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`,
        ],
        attribution: '© MapTiler © OpenStreetMap contributors',
        maxzoom: 18,
        tileSize: 256,
      }
    : {
        id: 'topo',
        label: 'USGS / Topo',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: 'USGS The National Map · Esri World Topographic',
        maxzoom: 19,
        tileSize: 256,
      },
  satellite: MAPTILER_KEY
    ? {
        id: 'satellite',
        label: 'Satellite',
        tiles: [
          `https://api.maptiler.com/maps/hybrid/256/{z}/{x}/{y}.jpg?key=${MAPTILER_KEY}`,
        ],
        attribution: '© MapTiler © OpenStreetMap contributors',
        maxzoom: 18,
        tileSize: 256,
      }
    : {
        id: 'satellite',
        label: 'Satellite',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: 'Esri World Imagery',
        maxzoom: 18,
        tileSize: 256,
      },
  outdoors: MAPTILER_KEY
    ? {
        id: 'outdoors',
        label: 'Outdoors',
        tiles: [
          `https://api.maptiler.com/maps/outdoor-v2/256/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`,
        ],
        attribution: '© MapTiler © OpenStreetMap contributors',
        maxzoom: 18,
        tileSize: 256,
      }
    : {
        id: 'outdoors',
        label: 'Outdoors / Roads',
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        ],
        attribution: 'Esri World Street Map · © OpenStreetMap contributors',
        maxzoom: 19,
        tileSize: 256,
      },
};

export const DNR_REGULATION_META = {
  lastVerifiedYear: 2026,
  cycleLabel: '2026–2027 Michigan Fishing Guide (DNR FO-200 / FO-210)',
  officialGuideUrl:
    'https://www.michigan.gov/dnr/things-to-do/fishing/fishing-guide',
  fisheriesOrdersUrl:
    'https://www.michigan.gov/dnr/managing-resources/laws/orders',
  reminderText:
    'Verified against Michigan DNR FO-200 / FO-210 (2026). Always verify annual Michigan DNR Fishing Guide updates and posted reach signage before harvesting fish.',
} as const;

export const FO200_REGULATIONS: Record<RegulationCode, RegulationRuleDefinition> = {
  'Type 1': {
    code: 'Type 1',
    label: 'Type 1 — Standard Trout Stream',
    shortLabel: 'Type 1',
    color: '#0e7490',
    darkColor: '#22d3ee',
    fishingSeason: 'Last Saturday in April – September 30',
    possessionSeason: 'Last Saturday in April – September 30',
    gearRestriction:
      'Artificial lures and all types of natural bait permitted (check posted seasonal hook rules where applicable).',
    sizeLimits: {
      brook: '7"',
      brown: '8"',
      rainbow: '10"',
      salmonSteelhead: '10"',
    },
    dailyPossessionLimit:
      '5 fish total (no more than 3 trout 15" or greater; 0 Arctic Grayling)',
    summary:
      'Classic seasonal Michigan trout stream open from the last Saturday in April through September 30 with standard 7"/8"/10" minimum size limits.',
  },
  'Type 2': {
    code: 'Type 2',
    label: 'Type 2 — Quality Trout Stream',
    shortLabel: 'Type 2',
    color: '#15803d',
    darkColor: '#4ade80',
    fishingSeason: 'Last Saturday in April – September 30',
    possessionSeason: 'Last Saturday in April – September 30',
    gearRestriction:
      'Artificial lures and all types of natural bait permitted.',
    sizeLimits: {
      brook: '10"',
      brown: '12"',
      rainbow: '12"',
      salmonSteelhead: '10"',
    },
    dailyPossessionLimit:
      '5 fish total (no more than 3 trout 15" or greater; 0 Arctic Grayling)',
    summary:
      'Seasonal trout water managed for larger resident trout with elevated 10" Brook and 12" Brown/Rainbow minimums.',
  },
  'Type 3': {
    code: 'Type 3',
    label: 'Type 3 — Year-Round Trout & Salmon',
    shortLabel: 'Type 3',
    color: '#1d4ed8',
    darkColor: '#60a5fa',
    fishingSeason: 'Open all year (Jan 1 – Dec 31)',
    possessionSeason: 'Open all year (Jan 1 – Dec 31)',
    gearRestriction:
      'Artificial lures and natural bait permitted (spring single-pointed unweighted hook rules apply on select reaches Mar 16 – Fri before last Sat in Apr).',
    sizeLimits: {
      brook: '15"',
      brown: '15"',
      rainbow: '10"',
      salmonSteelhead: '10"',
    },
    dailyPossessionLimit:
      '5 fish total (no more than 3 trout 15" or greater; 0 Arctic Grayling)',
    summary:
      'Year-round fishing and harvest water featuring migratory steelhead/salmon opportunities and higher 15" Brook/Brown size protection.',
  },
  'Type 4': {
    code: 'Type 4',
    label: 'Type 4 — Year-Round Fishing / Seasonal Brook & Brown',
    shortLabel: 'Type 4',
    color: '#ca8a04',
    darkColor: '#facc15',
    fishingSeason: 'Open all year (Jan 1 – Dec 31)',
    possessionSeason:
      'Brook, Brown & Atlantic Salmon: Last Sat in Apr – Sep 30; Rainbow/Steelhead & Pacific Salmon: Open all year',
    gearRestriction:
      'Artificial lures and natural bait permitted (check Aug 1 – Nov 15 and spring single-hook restrictions on select tributaries).',
    sizeLimits: {
      brook: '7"',
      brown: '10"',
      rainbow: '10"',
      salmonSteelhead: '10"',
    },
    dailyPossessionLimit:
      '5 fish total (no more than 3 trout 15" or greater; 0 Arctic Grayling)',
    summary:
      'Great Lakes tributary regulation allowing year-round catch-and-release fishing and year-round harvest of steelhead/Pacific salmon while protecting summer resident Brook & Brown Trout.',
  },
  GR: {
    code: 'GR',
    label: 'Gear Restricted (GR) — Special Regulation',
    shortLabel: 'Gear Restricted',
    color: '#dc2626',
    darkColor: '#f87171',
    fishingSeason:
      'Reach-specific (commonly open all year or Oct 1 – Fri before last Sat in Apr)',
    possessionSeason:
      'Reach-specific (frequently Catch-and-Release only, or reduced limit May–Sep)',
    gearRestriction:
      'Artificial flies only or artificial lures only (all natural bait & scented attractants prohibited).',
    sizeLimits: {
      brook: 'Reach-specific (7"–10" or Catch & Release)',
      brown: 'Reach-specific (12"–18" or Catch & Release)',
      rainbow: 'Reach-specific (10"–12" or Catch & Release)',
      salmonSteelhead: '10" (or Catch & Release per reach)',
    },
    dailyPossessionLimit:
      'Reach-specific (0–2 trout; 0 Arctic Grayling — confirm reach box & posted signs)',
    summary:
      'Blue-ribbon quality special-regulation reaches restricted to artificial flies or lures only with trophy size minimums or zero-harvest protections.',
  },
  BTRA: {
    code: 'BTRA',
    label: 'Brook Trout Restoration Area (BTRA)',
    shortLabel: 'BTRA',
    color: '#ea580c',
    darkColor: '#fb923c',
    fishingSeason: 'Follows underlying Stream Type (Type 1, Type 3, or Type 4)',
    possessionSeason:
      'Brook Trout: Last Sat in Apr – Sep 30 (where harvest open); other trout per underlying Type',
    gearRestriction:
      'Follows underlying Stream Type gear rules unless posted otherwise.',
    sizeLimits: {
      brook: '20" minimum (trophy / Coaster protection)',
      brown: 'Per underlying Type (8"–15")',
      rainbow: '10"',
      salmonSteelhead: '10"',
    },
    dailyPossessionLimit:
      '5 fish total (max 3 >= 15"; max 1 Brook Trout, Lake Trout, or Splake >= 20" combined; 0 Arctic Grayling)',
    summary:
      'Special Lake Superior / northern watershed Coaster Brook Trout restoration reaches protecting native Brook Trout up to 20 inches.',
  },
  RA: {
    code: 'RA',
    label: 'Fisheries Research Area (RA)',
    shortLabel: 'Research Area',
    color: '#475569',
    darkColor: '#cbd5e1',
    fishingSeason: 'Experimental research schedule — verify posted DNR signage',
    possessionSeason:
      'Experimental limits — commonly Catch-and-Release only (0 possession)',
    gearRestriction:
      'Experimental tackle restrictions apply — check posted DNR signs at access points.',
    sizeLimits: {
      brook: 'Special experimental limit',
      brown: 'Special experimental limit',
      rainbow: 'Special experimental limit',
      salmonSteelhead: 'Special experimental limit',
    },
    dailyPossessionLimit:
      'Special experimental limit (verify posted DNR Fisheries Research signage)',
    summary:
      'DNR Fisheries Research Area (such as Hunt Creek) governed by special experimental seasons, tackle, and harvest rules.',
  },
};

export const QUALITY_TIER_COLORS: Record<
  StreamQualityTier,
  { label: string; color: string; darkColor: string }
> = {
  blue_ribbon: {
    label: 'Blue Ribbon Trout Stream',
    color: '#0369a1',
    darkColor: '#38bdf8',
  },
  trout_trail: {
    label: 'Michigan Trout Trail',
    color: '#b45309',
    darkColor: '#f59e0b',
  },
  designated: {
    label: 'Designated Trout Stream',
    color: '#0f766e',
    darkColor: '#2dd4bf',
  },
};

export const PUBLIC_LAND_COLORS: Record<
  PublicLandCategory,
  { label: string; fill: string; stroke: string; darkFill: string; darkStroke: string }
> = {
  state_forest: {
    label: 'Michigan State Forest',
    fill: '#15803d',
    stroke: '#14532d',
    darkFill: '#22c55e',
    darkStroke: '#86efac',
  },
  national_forest: {
    label: 'USFS National Forest',
    fill: '#047857',
    stroke: '#064e3b',
    darkFill: '#10b981',
    darkStroke: '#6ee7b7',
  },
  federal_wildlife_park: {
    label: 'Federal Wildlife / Park (USFWS / NPS / BLM)',
    fill: '#0f766e',
    stroke: '#134e4a',
    darkFill: '#14b8a6',
    darkStroke: '#5eead4',
  },
  state_park_game: {
    label: 'State Park / Game Area',
    fill: '#65a30d',
    stroke: '#3f6212',
    darkFill: '#84cc16',
    darkStroke: '#bef264',
  },
  commercial_forest: {
    label: 'Commercial Forest (CFA — Foot Access)',
    fill: '#b45309',
    stroke: '#92400e',
    darkFill: '#d97706',
    darkStroke: '#fcd34d',
  },
  local_conservancy: {
    label: 'Local / Conservancy Land',
    fill: '#0d9488',
    stroke: '#115e59',
    darkFill: '#14b8a6',
    darkStroke: '#5eead4',
  },
};

export const PROPERTY_PARCEL_COLORS = {
  private: {
    stroke: '#dc2626',
    darkStroke: '#f87171',
    fill: 'rgba(220, 38, 38, 0.04)',
    darkFill: 'rgba(248, 113, 113, 0.06)',
    label: 'Private / County Tax Parcel',
  },
  dnrParcel: {
    stroke: '#15803d',
    darkStroke: '#34d399',
    fill: 'rgba(21, 128, 61, 0.12)',
    darkFill: 'rgba(52, 211, 153, 0.16)',
    label: 'MI DNR Surface Parcel (LOTS)',
  },
  selected: {
    stroke: '#f59e0b',
    darkStroke: '#fbbf24',
    fill: 'rgba(245, 158, 11, 0.18)',
    darkFill: 'rgba(251, 191, 36, 0.22)',
    label: 'Selected Parcel',
  },
} as const;

export const DEFAULT_LAYER_VISIBILITY: LayerVisibilityState = {
  publicLands: true,
  commercialForest: true,
  privateParcels: true,
  gauges: true,
  boatingAccess: true,
  crossings: true,
  troutTrails: true,
  waypoints: true,
  flyShops: true,
  coldFeedersAndDams: false,
  zoomFade: true,
};

export const WAYPOINT_CATEGORY_META: Record<
  WaypointCategory,
  { label: string; color: string; darkColor: string; shortCode: string }
> = {
  Parking: {
    label: 'Parking',
    color: '#2563eb',
    darkColor: '#60a5fa',
    shortCode: 'P',
  },
  Access: {
    label: 'Stream Access',
    color: '#059669',
    darkColor: '#34d399',
    shortCode: 'A',
  },
  'Hatch Note': {
    label: 'Hatch Note',
    color: '#d97706',
    darkColor: '#fbbf24',
    shortCode: 'H',
  },
  'Fish Caught': {
    label: 'Fish Caught',
    color: '#0891b2',
    darkColor: '#22d3ee',
    shortCode: 'F',
  },
  Hazard: {
    label: 'Hazard',
    color: '#dc2626',
    darkColor: '#f87171',
    shortCode: '!',
  },
};

export interface MichiganQuickHub {
  id: string;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}

export const MICHIGAN_QUICK_HUBS: MichiganQuickHub[] = [
  {
    id: 'ausable-grayling',
    label: 'Au Sable · Grayling',
    lat: 44.6614,
    lng: -84.7148,
    zoom: 11.4,
  },
  {
    id: 'upper-manistee',
    label: 'Upper Manistee · Frederic',
    lat: 44.7106,
    lng: -84.8892,
    zoom: 11.4,
  },
  {
    id: 'pere-marquette',
    label: 'Pere Marquette · Baldwin',
    lat: 43.8986,
    lng: -85.8517,
    zoom: 11.4,
  },
  {
    id: 'rogue-rockford',
    label: 'Rogue River · Rockford',
    lat: 43.12,
    lng: -85.56,
    zoom: 11.8,
  },
  {
    id: 'fox-seney',
    label: 'Fox River · Seney (UP)',
    lat: 46.3458,
    lng: -85.9489,
    zoom: 11.4,
  },
];
