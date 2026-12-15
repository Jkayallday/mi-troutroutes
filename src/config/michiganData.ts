import type {
  BaseLayerId,
  BoundingBox,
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
  usfsNationalForests:
    'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_ForestSystemBoundaries_01/MapServer/0',
  huc8Watersheds:
    'https://gisagoegle.state.mi.us/arcgis/rest/services/EGLE/MiEnviro/FeatureServer/47',
  usgsInstantaneousValues: 'https://waterservices.usgs.gov/nwis/iv/',
  usgsDailyValues: 'https://waterservices.usgs.gov/nwis/dv/',
  /** Modern USGS Water Data OGC API (CORS-enabled) — primary 7-day trend source. */
  usgsOgcDailyValues: 'https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items',
  usgsDevProxyBase: '/api/usgs',
  /** Resolved against Vite's `base` so the bundle loads under GitHub Pages subpaths too. */
  fallbackBundleUrl: `${import.meta.env.BASE_URL || '/'}data/fallback-mi-watersheds.json`,
} as const;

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
  state_park_game: {
    label: 'State Park / Game Area',
    fill: '#65a30d',
    stroke: '#3f6212',
    darkFill: '#84cc16',
    darkStroke: '#bef264',
  },
  local_conservancy: {
    label: 'Local / Conservancy Land',
    fill: '#0d9488',
    stroke: '#115e59',
    darkFill: '#14b8a6',
    darkStroke: '#5eead4',
  },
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
