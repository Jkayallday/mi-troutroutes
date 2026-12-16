import { haversineMiles } from '../services/gis/spatialUtils';
import type {
  BoatingAccessProperties,
  GeoJsonFeatureCollection,
  RegulationCode,
  StreamCrossingProperties,
  StreamFeatureProperties,
  TroutTrailPointProperties,
  UsgsGaugeReading,
} from '../types/trout';

export type FishingSeason = 'Spring' | 'Summer' | 'Fall' | 'Winter';

export type TroutSpeciesName =
  | 'Brown Trout'
  | 'Brook Trout'
  | 'Rainbow Trout'
  | 'Steelhead'
  | 'Salmon (Chinook / Coho)'
  | 'Atlantic Salmon';

export interface SpeciesGuideEntry {
  species: TroutSpeciesName;
  likelihood: 'Primary' | 'Seasonal' | 'Bonus';
  bestDates: string;
  bestTimeOfDay: string;
  idealTempF: string;
  holdingWater: string;
}

export interface SeasonalFlyGuide {
  season: FishingSeason;
  months: string;
  isClosedSeason?: boolean;
  hatches: string[];
  patterns: string[];
  note?: string;
}

export interface FieldGuideContext {
  troutTrails?: GeoJsonFeatureCollection<TroutTrailPointProperties> | null;
}

export interface StreamFieldGuide {
  summary: string;
  accessStyle: string;
  species: SpeciesGuideEntry[];
  topFlies: string[];
  topBaitsOrLures: string[];
  isFliesOnly: boolean;
  primeLocations: string;
  hiddenSpotTip: string;
  tempVerdict: { label: string; tone: 'prime' | 'cool' | 'warm' | 'stress' } | null;
  reachLabel: string;
  profileSource: 'river_profile' | 'dnr_trout_trail' | 'watershed_estimate';
  hasMigratoryAccess: boolean;
  seasonalFlies: SeasonalFlyGuide[];
  dnrTroutTrailNote?: string | null;
}

export interface AccessPointTier {
  tier: 'Tier A' | 'Tier B' | 'Tier C';
  label: string;
  reason: string;
  badgeColor: string;
}

/**
 * Returns the Michigan fishing season for a given date (default: current date).
 */
export function getCurrentFishingSeason(date: Date = new Date()): FishingSeason {
  const month = date.getMonth(); // 0 = Jan ... 11 = Dec
  if (month >= 2 && month <= 4) return 'Spring';
  if (month >= 5 && month <= 7) return 'Summer';
  if (month >= 8 && month <= 10) return 'Fall';
  return 'Winter';
}

/**
 * Scores a nearby boating access site or road/trail crossing into Tier A / B / C
 * so anglers can immediately spot the highest-probability public entry points.
 */
export function scoreAccessPointTier(
  item:
    | { kind: 'launch'; distanceMiles: number; data: BoatingAccessProperties }
    | { kind: 'crossing'; distanceMiles: number; data: StreamCrossingProperties }
): AccessPointTier {
  if (item.kind === 'launch') {
    if (item.distanceMiles <= 1.5) {
      return {
        tier: 'Tier A',
        label: 'Prime DNR Launch',
        reason: 'Official DNR boating/carry-down access directly on reach with parking.',
        badgeColor: '#15803d',
      };
    }
    if (item.distanceMiles <= 4) {
      return {
        tier: 'Tier B',
        label: 'Solid DNR Access',
        reason: 'Public DNR launch nearby — good float put-in/take-out or short drive.',
        badgeColor: '#0369a1',
      };
    }
    return {
      tier: 'Tier C',
      label: 'Regional Launch',
      reason: 'Public DNR launch in same corridor (> 4 mi away).',
      badgeColor: '#64748b',
    };
  }

  const access = item.data.accessStatus;
  if (access === 'public' && item.distanceMiles <= 2) {
    return {
      tier: 'Tier A',
      label: 'Prime Public Crossing',
      reason: 'Verified public-land road/trail crossing right on the reach — wade upstream/downstream.',
      badgeColor: '#15803d',
    };
  }
  if (access === 'public') {
    return {
      tier: 'Tier B',
      label: 'Public Crossing',
      reason: 'Public-land adjacent bridge/culvert access.',
      badgeColor: '#0369a1',
    };
  }
  if (access === 'unknown' && item.distanceMiles <= 1.5) {
    return {
      tier: 'Tier B',
      label: 'Bridge Right-of-Way',
      reason: 'Close road crossing — stay strictly inside county right-of-way & wet streambed.',
      badgeColor: '#b45309',
    };
  }
  return {
    tier: 'Tier C',
    label: access === 'private' ? 'Private Adjacent' : 'Exploratory Crossing',
    reason:
      access === 'private'
        ? 'Adjacent land is private — do not leave public road right-of-way or streambed.'
        : 'Verify signage and public land boundaries before wading.',
    badgeColor: '#64748b',
  };
}

function evaluateWaterTemp(tempF: number | null | undefined): StreamFieldGuide['tempVerdict'] {
  if (tempF == null || !Number.isFinite(tempF)) return null;
  if (tempF >= 68) {
    return {
      label: `${tempF.toFixed(1)}°F — Thermal stress: avoid targeting trout; fish dawn or cold spring feeders`,
      tone: 'stress',
    };
  }
  if (tempF >= 63) {
    return {
      label: `${tempF.toFixed(1)}°F — Warm side: focus on early morning, shaded wood & tributary mouths`,
      tone: 'warm',
    };
  }
  if (tempF >= 50) {
    return {
      label: `${tempF.toFixed(1)}°F — Prime trout feeding zone (50–62°F)`,
      tone: 'prime',
    };
  }
  return {
    label: `${tempF.toFixed(1)}°F — Cold water: slow deep-drift nymphs, eggs & streamers in mid-afternoon`,
    tone: 'cool',
  };
}

type MichiganRegionBand = 'south_lp' | 'mid_lp' | 'north_lp' | 'tip_of_mitt' | 'up';

function inferRegionBand(lat: number): MichiganRegionBand {
  if (lat >= 45.8) return 'up';
  if (lat >= 45.1) return 'tip_of_mitt';
  if (lat >= 44.3) return 'north_lp';
  if (lat >= 43.3) return 'mid_lp';
  return 'south_lp';
}

function isClosedWinterReg(regCode: RegulationCode): boolean {
  return regCode === 'Type 1' || regCode === 'Type 2' || regCode === 'BTRA';
}

interface SeasonalBuilderOptions {
  region: MichiganRegionBand;
  hasHex?: boolean;
  hasMigratoryAccess: boolean;
  hasSalmon?: boolean;
  hasBrookPrimary?: boolean;
  isSpringCreek?: boolean;
  isWarmSummerMainstem?: boolean;
  isClosedWinter: boolean;
  regCode: RegulationCode;
  overrides?: Partial<Record<FishingSeason, Partial<SeasonalFlyGuide>>>;
}

function buildSeasonalFlies(opts: SeasonalBuilderOptions): SeasonalFlyGuide[] {
  const {
    region,
    hasHex = false,
    hasMigratoryAccess,
    hasSalmon = hasMigratoryAccess,
    hasBrookPrimary = false,
    isSpringCreek = false,
    isWarmSummerMainstem = false,
    isClosedWinter,
    regCode,
    overrides,
  } = opts;

  const springTiming =
    region === 'south_lp'
      ? 'Apr – May (1–2 wks earlier than NLP)'
      : region === 'mid_lp'
        ? 'Apr – May (~1 wk earlier than NLP)'
        : region === 'tip_of_mitt'
          ? 'Late Apr – Early Jun (+1–2 wks later)'
          : region === 'up'
            ? 'May – Early Jun (+2–3 wks later)'
            : 'Late Apr – May';

  const summerTiming =
    region === 'south_lp'
      ? 'Jun – Aug (Dawn/dusk — watch >68°F)'
      : region === 'up'
        ? 'Mid Jun – Aug (Compressed prime hatch window)'
        : 'Jun – Aug';

  const fallTiming = region === 'up' ? 'Sep – Oct' : 'Sep – Nov';

  const springHatches: string[] = isSpringCreek
    ? ['BWO (#18–20)', 'Little Black Caddis (#16–18)', 'Scuds / Cress Bugs (#14–16)']
    : region === 'south_lp'
      ? ['BWO (#18–20)', 'Tan/Olive Caddis (#14–16)', 'Hendrickson (#14)']
      : ['Early Black Stonefly (#14–16)', 'BWO (#16–20)', 'Hendrickson (#12–14)', 'Black/Tan Caddis (#14–16)'];

  const springPatterns: string[] = isSpringCreek
    ? ['Parachute BWO (#18–20)', 'Olive/Tan Scud (#14–16)', 'Pheasant Tail & Hare’s Ear (#14–18)']
    : ['Parachute Adams / Hendrickson (#12–16)', 'Elk Hair Caddis (#14–16)', 'Pheasant Tail & Hare’s Ear (#14–18)'];

  if (hasMigratoryAccess) {
    springHatches.push('Spring Steelhead run (Mar – May)');
    springPatterns.push('Egg Patterns (peach/chartreuse)', 'Black Stonefly Nymphs (#8–10)', 'Fry / Sculpin Streamers');
  }

  const summerHatches: string[] = [];
  const summerPatterns: string[] = [];

  if (isWarmSummerMainstem) {
    summerHatches.push('Mainstem warms >70°F (warmwater season)');
    summerPatterns.push('Avoid targeting trout when water >68°F; focus on cold feeder mouths at dawn');
  } else {
    if (isSpringCreek) {
      summerHatches.push('Tan Caddis (#14–16)', 'Sulphurs (#16–18)', 'Tricos (#22–24)', 'Terrestrials (Ants/Beetles/Hoppers)');
      summerPatterns.push('Elk Hair Caddis (#14–16)', 'Sulphur Comparadun (#16)', 'Foam Ant / Beetle / Hopper (#12–16)', 'Small Sculpins (#8–10)');
    } else if (region === 'south_lp') {
      summerHatches.push('Tan Caddis (#14–16)', 'Tricos (#22–24)', 'Terrestrials (Ants/Beetles/Hoppers)');
      if (hasHex) summerHatches.push('Hexagenia (#6–8, mid-Jun silt beds)');
      summerPatterns.push('Elk Hair Caddis (#14–16)', 'Hoppers / Ants / Beetles (#10–16)', 'Olive/Black Woolly Buggers & Sculpins (#6–10)');
    } else if (region === 'up') {
      summerHatches.push('Brown Drake (#10–12, mid–late Jun)', 'Tan/Olive Caddis (#14–16)', 'Golden Stoneflies (#10–12)', 'Terrestrials');
      if (hasHex) summerHatches.push('Hexagenia (#6–8, late Jun–Jul dusk)');
      summerPatterns.push('Royal Wulff / Stimulator / Adams (#12–16)', 'Elk Hair Caddis (#14–16)', 'Brown Drake Dun/Spinner (#10–12)', 'Terrestrials');
    } else {
      summerHatches.push('Sulphurs (#16–18)', 'Brown Drake (#10–12)', 'Gray Drake (#12)', 'Isonychia (#12)', 'Tricos (#22–26)');
      if (hasHex) summerHatches.push('Hexagenia limbata (#6–8, mid Jun–mid Jul dusk/night)');
      summerHatches.push('Terrestrials (Ants/Beetles/Hoppers)');
      summerPatterns.push(
        hasBrookPrimary ? 'Parachute Adams / Royal Wulff (#12–16)' : 'Sulphur & Drake Duns/Spinners (#10–16)',
        hasHex ? 'Hex Dun/Spinner (#6–8) & Night Mice' : 'Borcher Special / Elk Hair Caddis (#12–16)',
        'Ants / Hoppers (#10–16)',
        'Sculpin / Articulated Streamers (#4–8)'
      );
    }
  }

  const fallHatches: string[] = ['Fall BWO (#18–20)'];
  const fallPatterns: string[] = ['Fall BWO Parachute (#18–20)'];

  if (region !== 'south_lp') {
    fallHatches.push('October Caddis (#8–10)', 'Isonychia (#12)');
  }
  if (isSpringCreek) {
    fallPatterns.push('Olive/Tan Scuds (#14–16)', 'Olive/Black Woolly Buggers (#8–10)');
  } else {
    fallPatterns.push('Sculpin, Crayfish & Articulated Streamers (#4–8) for pre-spawn Browns');
  }
  if (hasMigratoryAccess) {
    if (hasSalmon) {
      fallHatches.push('Chinook / Coho Salmon run (Late Aug – Oct)');
      fallPatterns.push('Egg-Sucking Leeches & Chartreuse/Black Streamers (#2–6)');
    }
    fallHatches.push('Fall Steelhead run (Oct – Nov)');
    fallPatterns.push('Steelhead Egg Patterns, Beads & Swung Intruders/Leeches');
  }

  const winterGuide: SeasonalFlyGuide = isClosedWinter
    ? {
        season: 'Winter',
        months: 'Oct 1 – Late Apr',
        isClosedSeason: true,
        hatches: [],
        patterns: [],
        note: `Closed to trout fishing (Oct 1 – Late Apr under FO-200 ${regCode} rules).`,
      }
    : {
        season: 'Winter',
        months: 'Dec – Mar',
        isClosedSeason: false,
        hatches: hasMigratoryAccess
          ? ['Winter Midges (#20–24)', 'Early Black Stoneflies (#12–16)', 'Winter Steelhead holdovers']
          : ['Winter Midges (#20–24)', 'Early Black Stoneflies (#14–18)', 'BWO Nymphs (#18–20)'],
        patterns: hasMigratoryAccess
          ? ['Egg Patterns & Beads', 'Black Stonefly Nymphs (#8–12)', 'Swung Intruders / Leeches', 'Zebra Midges (#20–24)']
          : ['Zebra Midges (#20–24)', 'BWO & Pheasant Tail Nymphs (#16–20)', 'Slow-stripped Sculpins & Woolly Buggers (#6–10)'],
        note: hasMigratoryAccess
          ? 'Year-round open water — focus on deep slow winter bends during midday warmth.'
          : 'Year-round open reach — slow deep drifts in midday sun (11 AM – 3 PM).',
      };

  const base: SeasonalFlyGuide[] = [
    {
      season: 'Spring',
      months: springTiming,
      hatches: springHatches,
      patterns: springPatterns,
    },
    {
      season: 'Summer',
      months: summerTiming,
      hatches: summerHatches,
      patterns: summerPatterns,
    },
    {
      season: 'Fall',
      months: fallTiming,
      hatches: fallHatches,
      patterns: fallPatterns,
    },
    winterGuide,
  ];

  if (!overrides) return base;
  return base.map((entry) => {
    const ov = overrides[entry.season];
    if (!ov) return entry;
    if (entry.isClosedSeason) return entry; // Never override legal winter closure on Type 1/2/BTRA
    return { ...entry, ...ov };
  });
}

function deriveTopFliesFromSeasonal(seasonalFlies: SeasonalFlyGuide[]): string[] {
  return seasonalFlies
    .filter((s) => !s.isClosedSeason && s.patterns.length > 0)
    .map((s) => `${s.season}: ${s.patterns.slice(0, 3).join(', ')}`);
}

function buildBaitsOrLures(
  isFliesOnly: boolean,
  hasMigratoryAccess: boolean,
  customResident?: string[],
  customMigratory?: string[]
): string[] {
  if (isFliesOnly) {
    return [
      'Artificial flies only on Gear Restricted stretches — no live/scented bait or multi-hook lures permitted.',
    ];
  }
  if (hasMigratoryAccess) {
    return (
      customMigratory ?? [
        'Spawn bags (salmon/steelhead skein) or 8mm–10mm beads drifted under floats (where legal)',
        'Plug/crankbait presentations or #2–#3 inline spinners in open-gear stretches',
        'Wigglers, waxworms, or leaf worms on light jigs in slower seams',
      ]
    );
  }
  return (
    customResident ?? [
      'Inline spinners: #1–#2 Panther Martin (black/gold) or Mepps Aglia',
      'Small floating/countdown minnow plugs (Rapala F05 / CD05) around woody cover',
      'Drifted nightcrawlers, leaf worms, or waxworms on light split-shot (where legal)',
    ]
  );
}

// ---------------------------------------------------------------------------
// Species entry builders (strictly location-pure — zero cross-river landmarks)
// ---------------------------------------------------------------------------
function spBrown(
  likelihood: SpeciesGuideEntry['likelihood'],
  holdingWater: string,
  bestDates = 'Late Apr – Oct (Peak: May–Jun hatches & Fall)',
  bestTimeOfDay = 'Dawn, hatch windows & dusk'
): SpeciesGuideEntry {
  return {
    species: 'Brown Trout',
    likelihood,
    bestDates,
    bestTimeOfDay,
    idealTempF: '52–62°F',
    holdingWater,
  };
}

function spBrook(
  likelihood: SpeciesGuideEntry['likelihood'],
  holdingWater: string,
  bestDates = 'May – Sep',
  bestTimeOfDay = 'Morning & cool overcast afternoons'
): SpeciesGuideEntry {
  return {
    species: 'Brook Trout',
    likelihood,
    bestDates,
    bestTimeOfDay,
    idealTempF: '48–58°F',
    holdingWater,
  };
}

function spRainbow(
  likelihood: SpeciesGuideEntry['likelihood'],
  holdingWater: string,
  bestDates = 'May – Oct',
  bestTimeOfDay = 'Midday oxygenated riffles & runs'
): SpeciesGuideEntry {
  return {
    species: 'Rainbow Trout',
    likelihood,
    bestDates,
    bestTimeOfDay,
    idealTempF: '52–60°F',
    holdingWater,
  };
}

function spSteelhead(
  likelihood: SpeciesGuideEntry['likelihood'],
  holdingWater: string,
  bestDates = 'Oct – Dec & Mar – May',
  bestTimeOfDay = 'Mid-morning to afternoon in cold water; dawn in spring'
): SpeciesGuideEntry {
  return {
    species: 'Steelhead',
    likelihood,
    bestDates,
    bestTimeOfDay,
    idealTempF: '38–52°F',
    holdingWater,
  };
}

function spSalmon(
  likelihood: SpeciesGuideEntry['likelihood'],
  holdingWater: string,
  bestDates = 'Late Aug – Oct',
  bestTimeOfDay = 'First light & overcast days'
): SpeciesGuideEntry {
  return {
    species: 'Salmon (Chinook / Coho)',
    likelihood,
    bestDates,
    bestTimeOfDay,
    idealTempF: '50–58°F',
    holdingWater,
  };
}

function spAtlantic(
  likelihood: SpeciesGuideEntry['likelihood'],
  holdingWater: string,
  bestDates = 'Jun – Oct',
  bestTimeOfDay = 'Dawn, dusk & fast current seams'
): SpeciesGuideEntry {
  return {
    species: 'Atlantic Salmon',
    likelihood,
    bestDates,
    bestTimeOfDay,
    idealTempF: '50–60°F',
    holdingWater,
  };
}

// ---------------------------------------------------------------------------
// Tier 1: Curated Location-Exclusive Michigan River & Barrier-Dam Profiles
// ---------------------------------------------------------------------------
interface RiverProfile {
  id: string;
  reachLabel: string;
  namePattern: RegExp;
  huc8s?: string[];
  reachFilter?: (stream: StreamFeatureProperties) => boolean;
  region: MichiganRegionBand;
  hasMigratoryAccess: boolean;
  hasSalmon?: boolean;
  hasHex?: boolean;
  hasBrookPrimary?: boolean;
  isSpringCreek?: boolean;
  isWarmSummerMainstem?: boolean;
  summary: string;
  accessStyle: string;
  species: SpeciesGuideEntry[];
  primeLocations: string;
  hiddenSpotTip: string;
  customResidentBaits?: string[];
  customMigratoryBaits?: string[];
  seasonalOverrides?: Partial<Record<FishingSeason, Partial<SeasonalFlyGuide>>>;
}

const RIVER_PROFILES: RiverProfile[] = [
  // ================= A. SOUTHERN & SOUTHWEST LOWER PENINSULA =================
  {
    id: 'south-branch-kalamazoo',
    reachLabel: 'South Branch Kalamazoo River (Landlocked Type 1)',
    namePattern: /south\s+branch\s+kalamazoo/i,
    huc8s: ['04050003'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Groundwater-influenced southern Michigan sand/gravel trout stream in Calhoun, Jackson & Hillsdale counties — stocked and holdover Brown Trout upstream of multiple impassable Kalamazoo mainstem dams.',
    accessStyle: 'Walk-in wading and bank fishing from county road crossings and small woodlot corridors.',
    species: [
      spBrown(
        'Primary',
        'Undercut banks, deadfall logjams, shaded woodlot bends & bridge-scour pools',
        'Last Sat in Apr – Sep 30 (Peak: May–Jun & Sep; watch >68°F in midsummer)',
        'First light & overcast evenings'
      ),
    ],
    primeLocations:
      'Shaded woodlot bends, outside undercut banks, and deeper bridge-scour pools along the designated Type 1 corridor.',
    hiddenSpotTip:
      'On warm July–August afternoons, fish right at dawn and target cold spring seeps and shaded logjams where Brown Trout escape peak afternoon heat.',
  },
  {
    id: 'kalamazoo-below-allegan',
    reachLabel: 'Kalamazoo River — Below Allegan Dam (Migratory)',
    namePattern: /\bkalamazoo\s+river\b/i,
    huc8s: ['04050003'],
    reachFilter: (s) => s.centerLng < -85.945,
    region: 'south_lp',
    hasMigratoryAccess: true,
    isWarmSummerMainstem: true,
    summary:
      'Lower Kalamazoo River below Allegan (Calkins Bridge) Dam — open to Lake Michigan for seasonal fall Salmon and fall-through-spring Steelhead runs.',
    accessStyle: 'Drift boat, jet boat, or bank/wading access near Allegan Dam tailwater and downstream launches.',
    species: [
      spSteelhead('Primary', 'Tailwater gravel runs, current seams & deep slow bends below Allegan Dam', 'Oct – Apr'),
      spSalmon('Primary', 'Deep staging pools & gravel runs below Allegan Dam', 'Sep – Oct'),
      spBrown('Seasonal', 'Cooler tailwater seams & tributary mouths in spring/fall', 'Oct – May'),
      spRainbow('Seasonal', 'Oxygenated tailwater runs below Allegan Dam', 'Oct – May'),
    ],
    primeLocations: 'Allegan (Calkins Bridge) Dam tailwater runs, New Richmond bends, and deep wintering holes downstream.',
    hiddenSpotTip:
      'Focus on cooler fall–spring windows below Allegan Dam; summer water warms rapidly and shifts to warmwater species.',
  },
  {
    id: 'kalamazoo-above-allegan',
    reachLabel: 'Kalamazoo River — Above Allegan Dam (Landlocked)',
    namePattern: /\bkalamazoo\s+river\b/i,
    huc8s: ['04050003'],
    reachFilter: (s) => s.centerLng >= -85.945,
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Kalamazoo River reaches upstream of Allegan Dam — completely isolated from Great Lakes migratory fish; trout are confined to cold groundwater stretches and feeder confluences.',
    accessStyle: 'Wadeable upper stretches and bridge access; kayak/canoe on wider sections.',
    species: [
      spBrown('Primary', 'Shaded outside bends, woody cover & cold groundwater inflows', 'Late Apr – Sep 30'),
    ],
    primeLocations: 'Cold feeder confluences, shaded bends, and bridge-scour pockets.',
    hiddenSpotTip:
      'Enable "Dams & Cold Feeders" to locate cold groundwater tributaries entering the upper Kalamazoo corridor.',
  },
  {
    id: 'spring-brook-kalamazoo',
    reachLabel: 'Spring Brook — Kalamazoo County (Spring Creek)',
    namePattern: /\bspring\s+brook\b/i,
    huc8s: ['04050003'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    isSpringCreek: true,
    summary:
      'Clear, cold groundwater-fed spring creek in Kalamazoo County supporting wild and holdover Brown Trout (DNR FishPop verified). Landlocked above Kalamazoo mainstem dams.',
    accessStyle: 'Stealthy bank walking and light wading along clear spring-creek bends.',
    species: [
      spBrown('Primary', 'Clear undercut turf banks, weedbed edges, gravel riffles & sunken brush', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Spring-fed gravel runs, undercut sod banks, and shaded cedar/alder bends.',
    hiddenSpotTip:
      'Use long 9 ft 5X–6X leaders and approach from downstream — Spring Brook’s gin-clear water spooks browns quickly.',
  },
  {
    id: 'spring-brook-kent',
    reachLabel: 'Spring Brook — Kent County',
    namePattern: /\bspring\s+brook\b/i,
    huc8s: ['04050006'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    isSpringCreek: true,
    summary:
      'Small Kent County coldwater spring brook holding Brook Trout and Rainbow Trout (DNR FishPop verified).',
    accessStyle: 'Tight walk-in wading and roll-casting along brushy banks.',
    species: [
      spBrook('Primary', 'Shaded headwater pools, cold seeps & woody pockets', 'Last Sat in Apr – Sep 30'),
      spRainbow('Seasonal', 'Oxygenated riffles & deeper bends', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Shaded brushy bends and cold spring-seep pockets.',
    hiddenSpotTip: 'Short 6.5–7.5 ft rods make roll-casting under overhanging alders much easier.',
  },
  {
    id: 'augusta-creek',
    reachLabel: 'Augusta Creek (Kellogg Forest / Landlocked Type 4)',
    namePattern: /\baugusta\s+creek\b/i,
    huc8s: ['04050003'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    isSpringCreek: true,
    summary:
      'Brushy, groundwater-fed Kalamazoo County creek winding through Kellogg Experimental Forest — stocked and holdover Brown Trout upstream of Knappen Mills Dam (no Great Lakes migratory access).',
    accessStyle: 'Walk-in wading via Kellogg Forest trails and county road crossings.',
    species: [
      spBrown(
        'Primary',
        'Undercut banks, tangled logjams, Kellogg Forest gravel runs & shaded pools',
        'Year-round Type 4 (Harvest: Last Sat in Apr – Sep 30; Peak: Apr–Jun & Fall)'
      ),
    ],
    primeLocations: 'Kellogg Experimental Forest public corridor, logjam bends, and gravel riffle tailouts.',
    hiddenSpotTip:
      'Because Augusta Creek is Type 4, winter catch-and-release fishing with small scuds, midges, and slow olive buggers can be surprisingly productive on mild afternoons.',
  },
  {
    id: 'kalamazoo-tribs-brown',
    reachLabel: 'Kalamazoo Watershed Cold Feeder (Landlocked)',
    namePattern: /\b(rice|portage|bear)\s+creek\b/i,
    huc8s: ['04050003'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    isSpringCreek: true,
    summary:
      'Southern Michigan groundwater feeder creek in the Kalamazoo watershed supporting resident Brown Trout (DNR Trout Trails verified; landlocked above mainstem barriers).',
    accessStyle: 'Walk-in wading from public road crossings and park corridors.',
    species: [
      spBrown('Primary', 'Shaded wood cover, undercut banks & deeper culvert/bridge pools', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Shaded brushy bends, bridge pools, and spring-seep inflows.',
    hiddenSpotTip: 'Fish early morning during July–August and downsize to 5X tippet in clear low flows.',
  },
  {
    id: 'dowagiac-river',
    reachLabel: 'Dowagiac River (Open Post-Pucker St. Dam Removal)',
    namePattern: /\bdowagiac\s+river\b/i,
    huc8s: ['04050001'],
    region: 'south_lp',
    hasMigratoryAccess: true,
    hasHex: true,
    summary:
      'Groundwater-stabilized southwest Michigan river with newly restored meanders — following the 2020–2021 Pucker Street Dam removal, migratory Steelhead and Salmon now ascend from the St. Joseph River alongside resident Brown Trout.',
    accessStyle: 'Wadeable gravel/sand stretches and canoe/kayak floats from Dodd Park, Arthur Dodd, and Sumnerville launches.',
    species: [
      spBrown('Primary', 'Restored meander bends, woody habitat structures & cold spring seams', 'Year-round (Peak: May–Jun & Fall)'),
      spSteelhead('Seasonal', 'Gravel riffles, deep outside bends & current seams', 'Oct – Apr'),
      spSalmon('Seasonal', 'Deep staging pools & restored gravel flats', 'Sep – Oct'),
    ],
    primeLocations: 'Restored meander sections, Dodd Park corridor, and lower river bends near Niles.',
    hiddenSpotTip:
      'Dowagiac’s strong groundwater input keeps it cooler than neighboring southern rivers — watch for mid-June Hex hatches over silt-edged bends.',
  },
  {
    id: 'dowagiac-pokagon-creek',
    reachLabel: 'Dowagiac / Pokagon Creek (Upper Tributary)',
    namePattern: /\b(dowagiac|pokagon)\s+creek\b/i,
    huc8s: ['04050001'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    isSpringCreek: true,
    summary:
      'Coldwater southwest Michigan feeder creek holding resident and stocked Brown Trout.',
    accessStyle: 'Walk-in wading from public crossings.',
    species: [
      spBrown('Primary', 'Undercut banks, deadfall wood & cold spring-fed pockets', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Shaded bends and deeper culvert tailouts.',
    hiddenSpotTip: 'Stealthy upstream presentations with tan caddis and small olive sculpins shine in low summer water.',
  },
  {
    id: 'st-joseph-river',
    reachLabel: 'St. Joseph River — Lower Migratory Corridor',
    namePattern: /\bst\.?\s*joseph\s+river\b/i,
    huc8s: ['04050001'],
    region: 'south_lp',
    hasMigratoryAccess: true,
    isWarmSummerMainstem: true,
    summary:
      'Major southwest Michigan Lake Michigan tributary famous for summer-run Skamania Steelhead, fall Chinook/Coho Salmon, and fall-through-spring Steelhead up through Berrien Springs and Buchanan.',
    accessStyle: 'Boat/drift boat standard; shore/wading access near Berrien Springs, Buchanan, and Niles dam tailwaters.',
    species: [
      spSteelhead('Primary', 'Dam tailwaters, gravel chutes & deep channel seams (incl. Summer Skamania)', 'Jun – Aug (Skamania) & Oct – Apr'),
      spSalmon('Primary', 'Deep staging bends & tailwater runs below Buchanan and Berrien Springs', 'Late Aug – Oct'),
      spBrown('Seasonal', 'Cooler tributary mouths & dam tailwaters in spring/fall', 'Oct – May'),
    ],
    primeLocations: 'Berrien Springs Dam, Buchanan Dam, and Niles tailwater corridors.',
    hiddenSpotTip:
      'Summer Skamania steelhead respond best to early-morning swung flies and plugs right after cool rain bumps.',
  },
  {
    id: 'paw-paw-upper-branches',
    reachLabel: 'Paw Paw River — Upper Coldwater Branches',
    namePattern: /(east|south|north)\s+branch\s+paw\s+paw/i,
    huc8s: ['04050001'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Coldwater upper branches of the Paw Paw River in Van Buren County supporting resident Brown Trout and isolated wild Brook Trout in cold spring headwaters.',
    accessStyle: 'Walk-in wading from public crossings.',
    species: [
      spBrown('Primary', 'Woody cover, undercut bends & shaded runs', 'Last Sat in Apr – Sep 30'),
      spBrook('Bonus', 'Coldest headwater spring seeps & cedar pockets', 'May – Sep'),
    ],
    primeLocations: 'Cold spring-fed headwater bends and shaded woodlot runs.',
    hiddenSpotTip: 'Target upper groundwater seeps at first light during warm summer months.',
  },
  {
    id: 'paw-paw-mainstem',
    reachLabel: 'Paw Paw River — Lower Migratory Reach',
    namePattern: /\bpaw\s+paw\s+river\b/i,
    huc8s: ['04050001'],
    region: 'south_lp',
    hasMigratoryAccess: true,
    summary:
      'Lower Paw Paw River entering the St. Joseph near Benton Harbor — seasonal Lake Michigan Steelhead and Salmon runs plus holdover Brown Trout.',
    accessStyle: 'Kayak/canoe float or bank access at public parks and road crossings.',
    species: [
      spSteelhead('Primary', 'Logjam seams, gravel drops & deeper clay-bank bends', 'Oct – Apr'),
      spSalmon('Seasonal', 'Deep staging holes & gravel runs', 'Sep – Oct'),
      spBrown('Seasonal', 'Shaded woody bends & tributary mouths', 'Apr – Jun & Fall'),
    ],
    primeLocations: 'Watervliet to Benton Harbor public access sites and cold feeder mouths.',
    hiddenSpotTip: 'Watch river clarity after rain — Paw Paw clears slower than sandy northern rivers; swing dark leeches in stained water.',
  },
  {
    id: 'prairie-river-spring-creek-stjoe',
    reachLabel: 'Prairie River / Spring Creek (St. Joseph County)',
    namePattern: /\b(prairie\s+river|spring\s+creek)\b/i,
    huc8s: ['04050001'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Landlocked southern Michigan coldwater stream in St. Joseph County holding stocked and holdover Brown Trout.',
    accessStyle: 'Walk-in wading from public crossings.',
    species: [
      spBrown('Primary', 'Undercut banks, woody debris & bridge pools', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Shaded bends and deeper bridge pools.',
    hiddenSpotTip: 'Focus on May–June caddis and BWO mornings before midsummer temperatures climb.',
  },
  {
    id: 'black-river-van-buren',
    reachLabel: 'Black River — Van Buren County (Lake Michigan Trib)',
    namePattern: /\bblack\s+river\b/i,
    huc8s: ['04050002'],
    region: 'south_lp',
    hasMigratoryAccess: true,
    summary:
      'Southern Lake Michigan tributary entering at South Haven — seasonal Steelhead and Chinook/Coho Salmon runs with cooler upper branches holding Brown Trout.',
    accessStyle: 'Bank and wading access at public crossings; small boats on lower river.',
    species: [
      spSteelhead('Primary', 'Gravel runs, woody bends & deep wintering pools', 'Oct – Apr'),
      spSalmon('Seasonal', 'Lower river staging pools & gravel runs', 'Sep – Oct'),
      spBrown('Seasonal', 'Upper coldwater branches & shaded wood', 'Apr – Jun & Fall'),
    ],
    primeLocations: 'South Haven lower corridor for migratory runs and upper cold branches for browns.',
    hiddenSpotTip: 'Fresh lake-run steelhead push rapidly upstream after autumn and spring rain events.',
  },
  {
    id: 'rogue-below-rockford',
    reachLabel: 'Rogue River — Below Rockford Dam (Migratory)',
    namePattern: /\brogue\s+river\b/i,
    huc8s: ['04050006'],
    reachFilter: (s) => s.centerLat < 43.122,
    region: 'south_lp',
    hasMigratoryAccess: true,
    summary:
      'Lower Rogue River from Rockford Dam to the Grand River confluence — year-round Type 4 fishery with resident Brown Trout plus strong Lake Michigan Steelhead and Salmon runs.',
    accessStyle: 'Wadeable gravel runs from Rockford Dam park, Childsdale, and Packer Drive access.',
    species: [
      spBrown('Primary', 'Shaded wood, pocket water & gravel tailouts', 'Year-round (Harvest: Late Apr – Sep 30)'),
      spSteelhead('Primary', 'Gravel runs below Rockford Dam, Childsdale riffles & deeper bends', 'Oct – Apr'),
      spSalmon('Seasonal', 'Staging pools & gravel flats below Rockford Dam', 'Sep – Oct'),
    ],
    primeLocations: 'Rockford Dam tailwater, Childsdale rapids, and Packer Drive to the Grand confluence.',
    hiddenSpotTip: 'Walk 15 minutes downstream from crowded dam parking to find unpressured steelhead pockets.',
  },
  {
    id: 'rogue-above-rockford',
    reachLabel: 'Rogue River — Above Rockford Dam (Resident Type 1)',
    namePattern: /\brogue\s+river\b/i,
    huc8s: ['04050006'],
    reachFilter: (s) => s.centerLat >= 43.122,
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Upper Rogue River upstream of Rockford Dam — resident Brown Trout and stocked Rainbow Trout fishery completely separated from Great Lakes steelhead and salmon by Rockford Dam.',
    accessStyle: 'Walk-in wading from 11 Mile, 12 Mile, Friske Drive, and northern Kent County road crossings.',
    species: [
      spBrown('Primary', 'Undercut banks, cedar sweepers, logjams & gravel runs', 'Last Sat in Apr – Sep 30'),
      spRainbow('Bonus', 'Oxygenated riffles & deeper pocket water', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Friske Drive, 12 Mile Road, and shaded upper gravel stretches above Rockford.',
    hiddenSpotTip: 'Upper Rogue stays markedly cooler than the lower river in July — focus on dawn caddis and hopper drops.',
  },
  {
    id: 'bear-creek-kent',
    reachLabel: 'Bear Creek — Kent County',
    namePattern: /\bbear\s+creek\b/i,
    huc8s: ['04050006'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Coldwater Kent County tributary holding resident Brown Trout and Rainbow Trout.',
    accessStyle: 'Walk-in wading from public crossings.',
    species: [
      spBrown('Primary', 'Shaded wood cover & undercut bends', 'Last Sat in Apr – Sep 30'),
      spRainbow('Bonus', 'Oxygenated riffles & pocket water', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Shaded gravel runs and bridge-scour pools.',
    hiddenSpotTip: 'Small olive sculpins and tan caddis fished tightly to undercut banks produce well.',
  },
  {
    id: 'grand-river-lower',
    reachLabel: 'Grand River — Below 6th St. / Lyons Dam (Migratory)',
    namePattern: /\bgrand\s+river\b/i,
    huc8s: ['04050006'],
    reachFilter: (s) => s.centerLng < -84.90,
    region: 'south_lp',
    hasMigratoryAccess: true,
    isWarmSummerMainstem: true,
    summary:
      'Big-water Lake Michigan tributary through Grand Rapids and downstream — premier urban and drift-boat fishery for fall Salmon and fall-through-spring Steelhead.',
    accessStyle: 'Wadeable rock ledges below 6th Street Dam; jet/drift boat downstream.',
    species: [
      spSteelhead('Primary', 'Rock ledges & current seams below 6th Street Dam and downstream bends', 'Oct – Apr'),
      spSalmon('Primary', 'Deep tailwater pools & gravel runs below 6th Street Dam', 'Sep – Oct'),
      spBrown('Seasonal', 'Cold tributary mouths & tailwater seams in cool seasons', 'Oct – May'),
    ],
    primeLocations: '6th Street Dam fish ladder tailwater, Fulton Street ledges, and tributary confluences.',
    hiddenSpotTip: 'Use wading cleats on slippery limestone ledges below 6th Street and check USGS Grand Rapids CFS before wading.',
  },
  {
    id: 'coldwater-river-kent-barry',
    reachLabel: 'Coldwater River — Kent / Barry County (Landlocked)',
    namePattern: /\bcoldwater\s+river\b/i,
    huc8s: ['04050007'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Fertile, groundwater-fed Brown Trout stream in Kent and Barry counties — landlocked above Thornapple/Grand River dams (no Great Lakes steelhead or salmon).',
    accessStyle: 'Walk-in wading from county road crossings and public park access.',
    species: [
      spBrown('Primary', 'Deep outside bends, logjams, riffle tailouts & shaded wood', 'Last Sat in Apr – Sep 30 (Year-round on Type 4 stretches)'),
    ],
    primeLocations: 'Freeport-to-Whitneyville gravel stretches, bridge pools, and shaded logjams.',
    hiddenSpotTip: 'Coldwater browns love crayfish and mottled sculpin streamers stripped tight to undercut clay banks.',
  },
  {
    id: 'paint-creek-oakland',
    reachLabel: 'Paint Creek — Oakland County (SE MI Coldwater)',
    namePattern: /\bpaint\s+creek\b/i,
    huc8s: ['04090003'],
    region: 'south_lp',
    hasMigratoryAccess: false,
    isSpringCreek: true,
    summary:
      'Southeast Michigan’s premier coldwater trout stream — self-sustaining wild Brown Trout and stocked Rainbow Trout along the Paint Creek Trail (DNR Trout Trails verified; no Brook Trout or migratory runs).',
    accessStyle: 'Easy walk-in wading from the public Paint Creek Trail between Lake Orion and Rochester.',
    species: [
      spBrown('Primary', 'Shaded boulder pockets, undercut banks, riffle heads & bridge pools', 'Last Sat in Apr – Sep 30'),
      spRainbow('Bonus', 'Faster oxygenated riffles & deeper runs', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Paint Creek Trail corridor between Dutton Road, Silver Bell, and Tienken Road.',
    hiddenSpotTip: 'Paint Creek browns see heavy pressure — fish dawn/dusk with 6X tippet, tiny BWOs (#18–20), and cress bugs.',
  },
  {
    id: 'clinton-river-upper',
    reachLabel: 'Clinton River — Upper Oakland County',
    namePattern: /\bclinton\s+river\b/i,
    huc8s: ['04090003'],
    reachFilter: (s) => s.centerLng < -83.12,
    region: 'south_lp',
    hasMigratoryAccess: false,
    summary:
      'Upper Clinton River in Oakland County (River Woods / Rochester area) — coolwater tailwater/urban fishery holding stocked Brown Trout and Rainbow Trout.',
    accessStyle: 'Bank fishing and wading from municipal parks and public trailheads.',
    species: [
      spBrown('Primary', 'Shaded bends, bridge pilings & deeper runs', 'Apr – Jun & Fall'),
      spRainbow('Seasonal', 'Oxygenated riffles & pocket water', 'Apr – Jun & Fall'),
    ],
    primeLocations: 'River Woods Park, Yates Park, and Paint Creek confluence.',
    hiddenSpotTip: 'Focus on cool spring and autumn windows right below the Paint Creek cold-water inflow.',
  },
  {
    id: 'clinton-river-lower',
    reachLabel: 'Clinton River — Lower Macomb County (Lake St. Clair Trib)',
    namePattern: /\bclinton\s+river\b/i,
    huc8s: ['04090003'],
    reachFilter: (s) => s.centerLng >= -83.12,
    region: 'south_lp',
    hasMigratoryAccess: true,
    hasSalmon: false,
    isWarmSummerMainstem: true,
    summary:
      'Lower Clinton River in Macomb County (River Bends / Yates corridor) — seasonal Lake St. Clair / Huron Steelhead run from fall through spring.',
    accessStyle: 'Bank fishing and wading from Macomb County park corridors.',
    species: [
      spSteelhead('Primary', 'Gravel runs, logjam seams & deep bends from Yates to River Bends', 'Nov – Apr'),
      spBrown('Bonus', 'Cool-season deeper runs & feeder mouths', 'Oct – May'),
    ],
    primeLocations: 'Yates Cider Mill to River Bends Park corridor.',
    hiddenSpotTip: 'Target post-rain clearing water in November and March–April with small egg patterns and dark leeches.',
  },
  {
    id: 'huron-river-below-flat-rock',
    reachLabel: 'Huron River — Below Flat Rock Dam (Lake Erie Trib)',
    namePattern: /\bhuron\s+river\b/i,
    huc8s: ['04090005'],
    reachFilter: (s) => s.centerLat < 42.10 && s.centerLng > -83.30,
    region: 'south_lp',
    hasMigratoryAccess: true,
    hasSalmon: false,
    isWarmSummerMainstem: true,
    summary:
      'Lower Huron River downstream of Flat Rock Dam to Lake Erie — seasonal Lake Erie Steelhead fishery from late fall through early spring.',
    accessStyle: 'Shore and wading access at Flat Rock / Huroc Park and lower Metroparks.',
    species: [
      spSteelhead('Primary', 'Tailwater runs below Flat Rock Dam & deeper lower river bends', 'Nov – Apr'),
    ],
    primeLocations: 'Flat Rock Dam tailwater and Oakwoods / Willow Metropark stretches.',
    hiddenSpotTip: 'Lake Erie steelhead push into the lower Huron on warming winter thaws and early spring bumps.',
  },
  {
    id: 'huron-river-proud-lake',
    reachLabel: 'Huron River — Proud Lake / Upper (Landlocked Stocked)',
    namePattern: /\bhuron\s+river\b/i,
    huc8s: ['04090005'],
    reachFilter: (s) => s.centerLat >= 42.10 || s.centerLng <= -83.30,
    region: 'south_lp',
    hasMigratoryAccess: false,
    isWarmSummerMainstem: true,
    summary:
      'Upper Huron River at Proud Lake Recreation Area (Oakland County) — seasonal stocked Brown and Rainbow Trout fishery below Moss Lake Dam; completely landlocked from Great Lakes runs.',
    accessStyle: 'Easy wading from Proud Lake Recreation Area trails and Wixom Road access.',
    species: [
      spBrown('Seasonal', 'Shaded riffles, log cover & tailwater seams below Moss Lake Dam', 'Apr – Jun & Oct – Nov'),
      spRainbow('Seasonal', 'Oxygenated runs & gravel pockets below Moss Lake Dam', 'Apr – Jun & Oct – Nov'),
    ],
    primeLocations: 'Moss Lake Dam to Wixom Road inside Proud Lake Recreation Area.',
    hiddenSpotTip: 'Water warms above 70°F by mid-summer — fish April–June and October–November when trout are active.',
  },

  // ================= B. WEST-CENTRAL & NORTHERN LOWER PENINSULA =================
  {
    id: 'muskegon-below-croton',
    reachLabel: 'Muskegon River — Below Croton Dam (Tailwater / Migratory)',
    namePattern: /\bmuskegon\s+river\b/i,
    huc8s: ['04060102'],
    reachFilter: (s) => s.centerLng < -85.66 && s.centerLat < 43.46,
    region: 'mid_lp',
    hasMigratoryAccess: true,
    summary:
      'Premier big-water Lake Michigan tailwater below Croton Dam — year-round trophy Brown & Rainbow Trout plus massive fall Chinook/Coho Salmon and fall-through-spring Steelhead runs.',
    accessStyle: 'Drift boat or jet boat standard (Thornapple, Pine St., Henning, Anderson); wadeable gravel at Croton & Pine Street.',
    species: [
      spBrown('Primary', 'Tailwater gravel seams, deep shelves & woody banks from Croton to Bridgeton', 'Year-round (Peak: May–Jun & Oct–Nov)'),
      spRainbow('Primary', 'Fast oxygenated runs & tailwater gravel below Croton Dam', 'Year-round'),
      spSteelhead('Primary', 'Gravel drops, inside seams & wintering holes from Croton Dam to Newaygo', 'Oct – May'),
      spSalmon('Primary', 'Spawning gravel flats from Croton Dam to Henning Park', 'Sep – Oct'),
    ],
    primeLocations: 'Croton Dam tailwater, Thornapple launch, Pine Street, and Henning Park.',
    hiddenSpotTip: 'Check Croton Dam generation flow before wading — sudden CFS spikes change gravel bar safety quickly.',
  },
  {
    id: 'muskegon-above-croton',
    reachLabel: 'Muskegon River — Above Croton Dam (Landlocked)',
    namePattern: /\bmuskegon\s+river\b/i,
    huc8s: ['04060102'],
    reachFilter: (s) => s.centerLng >= -85.66 || s.centerLat >= 43.46,
    region: 'mid_lp',
    hasMigratoryAccess: false,
    summary:
      'Upper Muskegon River reaches above Croton/Hardy/Rogers dams — landlocked from Lake Michigan migratory fish; trout concentrate near coldwater feeder inflows.',
    accessStyle: 'Drift boat, kayak, or wading near cold feeder confluences.',
    species: [
      spBrown('Primary', 'Cold feeder mouths, shaded bends & woody cover', 'Apr – Oct'),
      spRainbow('Bonus', 'Oxygenated riffles & upper dam tailwaters', 'Apr – Oct'),
    ],
    primeLocations: 'Cold tributary mouths (Hersey, Clam, Little Muskegon) and upper tailwater runs.',
    hiddenSpotTip: 'Target the cold plume lines where spring-fed creeks enter the mainstem.',
  },
  {
    id: 'muskegon-cold-tribs',
    reachLabel: 'Muskegon Watershed Cold Tributary (Landlocked)',
    namePattern: /\b(little\s+muskegon|bigelow\s+creek|hersey\s+river|clam\s+river)\b/i,
    huc8s: ['04060102'],
    region: 'mid_lp',
    hasMigratoryAccess: false,
    summary:
      'Coldwater tributary of the upper/middle Muskegon system — resident Brown, Brook, and Rainbow Trout completely isolated from Great Lakes salmon/steelhead by Croton & Hardy dams.',
    accessStyle: 'Walk-in wading from public road crossings and Manistee National Forest / state land access.',
    species: [
      spBrown('Primary', 'Undercut banks, cedar sweepers & gravel runs', 'Last Sat in Apr – Sep 30'),
      spBrook('Primary', 'Headwater spring seeps & cold shaded pockets', 'May – Sep'),
      spRainbow('Bonus', 'Faster riffles & deeper runs', 'May – Oct'),
    ],
    primeLocations: 'Shaded gravel bends, cold feeder inflows, and public forest crossings.',
    hiddenSpotTip: 'These cold tributaries stay fishable all summer even when the lower Muskegon warms up.',
  },
  {
    id: 'pere-marquette',
    reachLabel: 'Pere Marquette River (Free-Flowing Wild & Scenic)',
    namePattern: /\bpere\s+marquette\b/i,
    huc8s: ['04060101'],
    region: 'mid_lp',
    hasMigratoryAccess: true,
    hasHex: true,
    summary:
      'Free-flowing National Wild & Scenic river with zero mainstem dams — world-class wild Brown Trout, fall Chinook/Coho Salmon, and fall-through-spring Steelhead.',
    accessStyle: 'Wadeable in the Flies-Only reach (M-37 to Gleasons Landing); drift boat ideal from Bowman Bridge to Custer.',
    species: [
      spBrown('Primary', 'Logjams, undercut bends & gravel tailouts behind salmon redds', 'Year-round (Peak: May–Jul & Oct–Nov)'),
      spSteelhead('Primary', 'Clay-bank troughs, gravel bars & slow winter pools', 'Oct – May'),
      spSalmon('Primary', 'Gravel spawning flats from Green Cottage to Sulak', 'Late Aug – mid-Oct'),
      spRainbow('Seasonal', 'Oxygenated riffles & deeper runs', 'Year-round'),
      spBrook('Bonus', 'Upper Middle Branch & Little South Branch headwaters', 'May – Sep'),
    ],
    primeLocations: 'M-37 to Gleasons Landing (Flies-Only), Bowman Bridge, Rainbow Rapids, and Upper Branch.',
    hiddenSpotTip: 'Explore the Middle Branch and Little South Branch headwaters for cooler summer temps and unpressured wild brook/brown trout.',
    customMigratoryBaits: [
      'Note: M-37 to Gleasons Landing is Artificial Flies Only!',
      'Lower river (below Gleasons): Spawn bags, 8mm–10mm beads, and back-trolled plugs from drift boats',
    ],
  },
  {
    id: 'baldwin-river',
    reachLabel: 'Baldwin River (Pere Marquette Tributary)',
    namePattern: /\bbaldwin\s+river\b/i,
    huc8s: ['04060101'],
    region: 'mid_lp',
    hasMigratoryAccess: true,
    hasHex: true,
    summary:
      'Cold groundwater tributary of the Pere Marquette River — prime wild Brown and Brook Trout water with seasonal Steelhead and Salmon entering the lower miles near the PM confluence.',
    accessStyle: 'Walk-in wading from public crossings and Pere Marquette State Forest access.',
    species: [
      spBrown('Primary', 'Cedar sweepers, undercut banks & sand/gravel bends', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spBrook('Primary', 'Cold upper headwaters & spring seeps', 'May – Sep'),
      spSteelhead('Seasonal', 'Lower miles near the Pere Marquette confluence', 'Oct – Apr'),
      spSalmon('Seasonal', 'Lower gravel runs near Baldwin', 'Sep – Oct'),
    ],
    primeLocations: 'Upper headwater bends for brook/brown trout and lower miles above the PM confluence.',
    hiddenSpotTip: 'Baldwin River stays several degrees colder than the mainstem PM during July–August heat waves.',
  },
  {
    id: 'white-river',
    reachLabel: 'White River (Free-Flowing Lake Michigan Trib)',
    namePattern: /\bwhite\s+river\b/i,
    huc8s: ['04060101'],
    region: 'mid_lp',
    hasMigratoryAccess: true,
    hasHex: true,
    summary:
      'Scenic Huron-Manistee National Forest river flowing unobstructed to White Lake & Lake Michigan — wild Brown Trout, Brook Trout in cold branches, and strong Steelhead/Salmon runs.',
    accessStyle: 'Wadeable upper stretches & North/South Branches; canoe/drift boat from Hesperia downstream.',
    species: [
      spBrown('Primary', 'Timber jams, shaded outside bends & gravel riffles', 'Year-round lower / Late Apr – Sep 30 upper'),
      spSteelhead('Primary', 'Deep clay-bank bends & gravel runs below Hesperia', 'Oct – May'),
      spSalmon('Seasonal', 'Staging pools & spawning gravel below Hesperia', 'Sep – Oct'),
      spBrook('Bonus', 'Cold North & South Branch headwaters', 'May – Sep'),
    ],
    primeLocations: 'Hesperia-to-Whitehall corridor for migratory fish; North & South Branch headwaters for resident trout.',
    hiddenSpotTip: 'The North Branch White River holds surprisingly cold summer water and solid evening Hex hatches.',
  },
  {
    id: 'little-manistee',
    reachLabel: 'Little Manistee River (Wild Steelhead Broodstock Stream)',
    namePattern: /\blittle\s+manistee\b/i,
    huc8s: ['04060103'],
    region: 'north_lp',
    hasMigratoryAccess: true,
    hasHex: true,
    summary:
      'Michigan’s premier wild Steelhead broodstock stream — cold, technical, wood-choked freestone with wild Brown Trout, Steelhead, and fall Salmon (minimal Brook Trout).',
    accessStyle: 'Strictly wadeable river — public access at Spencer’s Bridge, Johnson’s Bridge, Nine Mile, and Six Mile.',
    species: [
      spBrown('Primary', 'Heavy logjams, undercut sand banks & dark timber pockets', 'Apr 1 – Dec 31 (Verify reach closure dates)'),
      spSteelhead('Primary', 'Gravel drops, tight logjam seams & deep bends', 'Oct – Dec & Apr – May'),
      spSalmon('Primary', 'Gravel runs & staging holes below the DNR weir', 'Sep – Oct'),
      spRainbow('Seasonal', 'Juvenile steelhead / resident rainbows in fast riffles', 'Apr – Nov'),
    ],
    primeLocations: 'Spencer’s Bridge, Johnson’s Bridge, Nine Mile Bridge, and Six Mile Bridge.',
    hiddenSpotTip: 'Note the special Jan 1 – Mar 31 winter closure on the Little Manistee above the weir to protect broodstock.',
  },
  {
    id: 'bear-creek-manistee',
    reachLabel: 'Bear Creek — Manistee County (Below Tippy Dam Trib)',
    namePattern: /\bbear\s+creek\b/i,
    huc8s: ['04060103'],
    region: 'north_lp',
    hasMigratoryAccess: true,
    summary:
      'Major coldwater tributary entering the Big Manistee below Tippy Dam — supports wild Brown, Brook, and Rainbow Trout plus strong Steelhead and Coho/Chinook Salmon runs.',
    accessStyle: 'Wadeable throughout; public road crossings and Manistee National Forest stretches.',
    species: [
      spBrown('Primary', 'Logjams, undercut bends & cold gravel runs', 'Year-round lower / Late Apr – Sep 30 upper'),
      spSteelhead('Primary', 'Gravel riffles & deep timber holes from the Manistee confluence upstream', 'Oct – Apr'),
      spSalmon('Primary', 'Gravel flats & staging holes in lower/mid creek', 'Sep – Oct'),
      spBrook('Bonus', 'Upper cold headwater feeder branches', 'May – Sep'),
      spRainbow('Seasonal', 'Fast oxygenated runs', 'Apr – Nov'),
    ],
    primeLocations: 'Lower Bear Creek below Nine Mile Road for steelhead/salmon; upper cold reaches for resident browns and brookies.',
    hiddenSpotTip: 'Bear Creek clears faster than the Big Manistee after heavy rain — great backup when the mainstem is blown out.',
  },
  {
    id: 'pine-river-manistee',
    reachLabel: 'Pine River — Wexford / Lake / Osceola (Above Tippy Dam)',
    namePattern: /\bpine\s+river\b/i,
    huc8s: ['04060103'],
    region: 'north_lp',
    hasMigratoryAccess: false,
    summary:
      'High-gradient, crystal-clear National Scenic freestone river entering Tippy Dam Pond — wild Brown, Brook, and Rainbow Trout ONLY (completely above Tippy Dam, zero steelhead or salmon).',
    accessStyle: 'Wadeable upper river (Edgetts, Walker, Meadowbrook); kayak/canoe floats from Elm Flats to Peterson Bridge.',
    species: [
      spBrown('Primary', 'Fast boulder pockets, undercut clay/sand banks & sunken timber', 'Last Sat in Apr – Sep 30 (Year-round Type 4 lower)'),
      spBrook('Primary', 'Cold upper headwaters & shaded cedar pockets', 'May – Sep'),
      spRainbow('Primary', 'Fast oxygenated chutes, rapids & deep bends', 'May – Oct'),
    ],
    primeLocations: 'Walker Bridge, Skookum, Dobson Bridge, and Peterson Bridge public corridors.',
    hiddenSpotTip: 'Fish early morning or weekdays to beat summer canoe/kayak traffic on the mid-Pine.',
  },
  {
    id: 'manistee-below-tippy',
    reachLabel: 'Manistee River — Lower (Below Tippy Dam / Migratory)',
    namePattern: /\bmanistee\s+river\b/i,
    huc8s: ['04060103'],
    reachFilter: (s) => s.centerLng < -85.935,
    region: 'north_lp',
    hasMigratoryAccess: true,
    hasHex: true,
    summary:
      'Big-water Lake Michigan migratory powerhouse below Tippy Dam — legendary Chinook/Coho Salmon, winter & spring Steelhead, and trophy Brown & Rainbow Trout.',
    accessStyle: 'Drift boat or jet boat standard from Tippy Dam to High Bridge and Rainbow Bend; wadeable gravel at Tippy Dam.',
    species: [
      spSteelhead('Primary', 'Gravel drops, tailouts & inside seams from Tippy Dam to High Bridge', 'Oct – Dec & Mar – May'),
      spSalmon('Primary', 'Co-op Hole, Suicide Bend & deep staging pools below Tippy Dam', 'Late Aug – Oct'),
      spBrown('Primary', 'Undercut clay banks, sunken timber & Tippy tailwater seams', 'Year-round'),
      spRainbow('Primary', 'Fast oxygenated tailwater runs below Tippy Dam', 'Year-round'),
    ],
    primeLocations: 'Tippy Dam tailwater, Sawdust Hole, Suicide Bend, Bear Creek confluence, and High Bridge.',
    hiddenSpotTip: 'Target the cold plume lines where Bear Creek and Slagle Creek enter the Big Manistee.',
  },
  {
    id: 'manistee-middle',
    reachLabel: 'Manistee River — Middle (Hodenpyl to Tippy Dam)',
    namePattern: /\bmanistee\s+river\b/i,
    huc8s: ['04060103'],
    reachFilter: (s) => s.centerLng >= -85.935 && s.centerLng < -85.82,
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: true,
    summary:
      'Big-water tailwater reach between Hodenpyl Dam and Tippy Dam Pond — landlocked resident Brown, Rainbow, and Brook Trout (zero Lake Michigan steelhead or salmon).',
    accessStyle: 'Drift boat or wading near Hodenpyl tailwater and Red Bridge.',
    species: [
      spBrown('Primary', 'Deep tailwater bends, timber jams & current seams below Hodenpyl', 'Year-round'),
      spRainbow('Primary', 'Fast oxygenated tailwater runs below Hodenpyl Dam', 'Year-round'),
      spBrook('Bonus', 'Cold feeder mouths entering the middle river', 'May – Sep'),
    ],
    primeLocations: 'Hodenpyl Dam tailwater down to Red Bridge.',
    hiddenSpotTip: 'Big articulated streamers stripped off the shaded banks below Hodenpyl pull trophy resident browns.',
  },
  {
    id: 'manistee-upper',
    reachLabel: 'Manistee River — Upper & North Branch (Above Hodenpyl)',
    namePattern: /\bmanistee\b/i,
    huc8s: ['04060103'],
    reachFilter: (s) => s.centerLng >= -85.82,
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: true,
    summary:
      'Crystal-clear groundwater freestone above Hodenpyl Dam (Crawford/Kalkaska) — wild Brown and Brook Trout ONLY (DNR FishPop verified; zero steelhead or salmon).',
    accessStyle: 'Wadeable sand/gravel water from Deward and Cameron Bridge to CCC Bridge and Sharon.',
    species: [
      spBrown('Primary', 'Undercut sand banks, cedar sweepers & sunken timber', 'Apr – Oct (Year-round on GR reaches)'),
      spBrook('Primary', 'Upper river above M-72, Deward tract & cold feeder seeps', 'May – Sep'),
    ],
    primeLocations: 'Deward tract, Cameron Bridge, M-72 to CCC Bridge (Flies-Only), and Sharon.',
    hiddenSpotTip: 'The Upper Manistee’s night Hexagenia hatch (late June – July) is one of Michigan’s finest dry-fly events.',
  },
  {
    id: 'betsie-river',
    reachLabel: 'Betsie River (Lake Michigan Migratory Trib)',
    namePattern: /\bbetsie\s+river\b/i,
    huc8s: ['04060104'],
    region: 'north_lp',
    hasMigratoryAccess: true,
    summary:
      'Free-flowing lower Betsie River (Homestead Dam removed) entering Betsie Lake & Lake Michigan — heavy fall Chinook/Coho Salmon and fall-through-spring Steelhead runs plus resident Brown Trout.',
    accessStyle: 'Wadeable gravel runs at Homestead Dam site, Kurick Road, and County Line; drift boat on lower river.',
    species: [
      spSteelhead('Primary', 'Gravel riffles, Homestead rapids & deep outside bends', 'Oct – Apr'),
      spSalmon('Primary', 'Spawning gravel flats from Homestead downstream to US-31', 'Sep – Oct'),
      spBrown('Seasonal', 'Shaded wood & cooler upper reaches near Grass Lake', 'Apr – Oct'),
    ],
    primeLocations: 'Homestead Dam site, Kurick Road, and County Line access.',
    hiddenSpotTip: 'Upper headwaters above Grass Lake hold small resident trout when lower stretches are crowded.',
  },
  {
    id: 'platte-lower',
    reachLabel: 'Platte River — Lower (Below Honor / Premier Coho)',
    namePattern: /\bplatte\s+river\b/i,
    huc8s: ['04060104'],
    reachFilter: (s) => s.centerLng < -86.01,
    region: 'north_lp',
    hasMigratoryAccess: true,
    summary:
      'Michigan’s historic birth-river of Great Lakes Coho Salmon — premier fall Coho run, Chinook Salmon, and winter/spring Steelhead below the Honor / US-31 corridor.',
    accessStyle: 'Wadeable gravel stretches in Sleeping Bear Dunes NL & Benzie State Forest; kayak/canoe floats.',
    species: [
      spSalmon('Primary', 'Gravel runs & staging pools from US-31 down to Loon Lake & Platte Bay (Premier Coho)', 'Late Aug – Oct'),
      spSteelhead('Primary', 'Clear gravel seams & deeper holes below Honor', 'Oct – Apr'),
      spBrown('Seasonal', 'Undercut banks & logjams', 'Apr – Oct'),
      spRainbow('Seasonal', 'Oxygenated gravel chutes', 'Apr – Oct'),
    ],
    primeLocations: 'US-31 to Haze Road, Indian Hill, and lower river below Loon Lake.',
    hiddenSpotTip: 'Platte water is gin-clear — step down to 6–8 lb fluorocarbon tippets for pressured fall Coho and winter steelhead.',
  },
  {
    id: 'platte-upper',
    reachLabel: 'Platte River — Upper (Above Honor / Resident)',
    namePattern: /\bplatte\s+river\b/i,
    huc8s: ['04060104'],
    reachFilter: (s) => s.centerLng >= -86.01,
    region: 'north_lp',
    hasMigratoryAccess: false,
    summary:
      'Upper Platte River above Honor and the DNR Hatchery weir — resident Brown, Brook, and Rainbow Trout in clear groundwater gravel.',
    accessStyle: 'Walk-in wading from public road crossings.',
    species: [
      spBrown('Primary', 'Shaded cedar sweepers & undercut bends', 'Last Sat in Apr – Sep 30'),
      spBrook('Primary', 'Cold headwater spring seeps & upper branches', 'May – Sep'),
      spRainbow('Bonus', 'Oxygenated gravel runs', 'May – Sep'),
    ],
    primeLocations: 'Upper gravel bends above US-31 and Honor.',
    hiddenSpotTip: 'Upper Platte stays cool all summer and gets a fraction of the foot traffic of the lower salmon river.',
  },
  {
    id: 'boardman-below-union',
    reachLabel: 'Boardman River — Below Union St. Dam (Migratory)',
    namePattern: /\bboardman\s+river\b/i,
    huc8s: ['04060105'],
    reachFilter: (s) => s.centerLat > 44.7615,
    region: 'north_lp',
    hasMigratoryAccess: true,
    summary:
      'Lower Boardman River downstream of Union Street Dam / FishPass to Grand Traverse Bay — seasonal Lake Michigan Steelhead and Chinook/Coho Salmon fishery.',
    accessStyle: 'Urban bank and wading access along Traverse City riverfront parks below Union Street Dam.',
    species: [
      spSteelhead('Primary', 'Tailwater seams & gravel runs below Union Street Dam', 'Oct – Apr'),
      spSalmon('Primary', 'Staging pools between Union Street Dam and Grand Traverse Bay', 'Sep – Oct'),
      spBrown('Seasonal', 'Cooler harbor/tailwater seams in spring & fall', 'Oct – May'),
    ],
    primeLocations: 'Union Street Dam tailwater down to West Grand Traverse Bay.',
    hiddenSpotTip: 'Union Street Dam / FishPass is a strict upstream barrier — all migratory fish stack in this short lower stretch.',
  },
  {
    id: 'boardman-above-union',
    reachLabel: 'Boardman River — Above Union St. Dam (Resident Trout ONLY)',
    namePattern: /\bboardman\b/i,
    huc8s: ['04060105'],
    reachFilter: (s) => s.centerLat <= 44.7615,
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: true,
    hasBrookPrimary: true,
    summary:
      'Restored coldwater freestone (Sabin, Boardman & Brown Bridge dams removed, while Union St. Dam blocks migratory fish) — pure wild Brook, Brown, and Rainbow Trout water with ZERO steelhead or salmon.',
    accessStyle: 'Wadeable throughout; public access at Beitner, Shumsky’s, Ranch Rudolf, Scheck’s Place, and Forks State Forest Campground.',
    species: [
      spBrook('Primary', 'Upper North & South Branches, cedar sweepers & cold spring pockets', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Restored valley bends, undercut banks & deep logjams', 'Last Sat in Apr – Sep 30'),
      spRainbow('Bonus', 'Faster riffles & restored pocket water', 'May – Sep'),
    ],
    primeLocations: 'Forks State Forest Campground, Scheck’s Place, Brown Bridge Quiet Area, and Beitner Road.',
    hiddenSpotTip: 'Walk into the restored Brown Bridge Quiet Area valley — newly uncovered gravel runs hold aggressive wild brook and brown trout.',
  },
  {
    id: 'jordan-river',
    reachLabel: 'Jordan River (National Wild & Scenic Coldwater)',
    namePattern: /\bjordan\s+river\b/i,
    huc8s: ['04060105'],
    region: 'tip_of_mitt',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasHex: false,
    hasBrookPrimary: true,
    summary:
      'Icy, spring-fed Tip-of-the-Mitt river flowing through the Jordan Valley to Lake Charlevoix — native Brook Trout, Brown Trout, Rainbow Trout, and seasonal Steelhead in lower reaches (DNR Trout Trails verified; too cold for heavy Hex).',
    accessStyle: 'Wadeable upper valley (Deadman’s Hill / Graves Crossing); kayak/canoe float from Graves Crossing to Webster Bridge.',
    species: [
      spBrook('Primary', 'Icy upper headwaters, cedar logjams & spring seeps above Graves Crossing', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deep cedar sweepers & undercut bends below Graves Crossing', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spRainbow('Seasonal', 'Fast oxygenated runs & gravel pockets', 'Apr – Oct'),
      spSteelhead('Seasonal', 'Lower gravel runs from Lake Charlevoix up to Graves Crossing', 'Nov – Apr'),
    ],
    primeLocations: 'Pinney Bridge, Graves Crossing, Chestonia Bridge, and Webster Bridge.',
    hiddenSpotTip: 'Because the Jordan stays icy all summer, it is a top refuge during August heat waves when other rivers exceed 68°F.',
  },
  {
    id: 'boyne-below-kirchner',
    reachLabel: 'Boyne River — Below Kirchner Dam (Migratory)',
    namePattern: /\bboyne\s+river\b/i,
    huc8s: ['04060105'],
    reachFilter: (s) => s.centerLng < -84.955,
    region: 'tip_of_mitt',
    hasMigratoryAccess: true,
    summary:
      'Lower Boyne River from Kirchner Dam to Lake Charlevoix — year-round Type 4 fishery with resident Brown & Rainbow Trout plus seasonal Steelhead and fall Salmon.',
    accessStyle: 'Wadeable gravel runs from Old City Park, Dam Road, and public crossings.',
    species: [
      spBrown('Primary', 'Cedar sweepers, undercut bends & tailwater seams below Kirchner Dam', 'Year-round'),
      spRainbow('Primary', 'Fast gravel chutes & pocket water', 'Year-round'),
      spSteelhead('Seasonal', 'Gravel runs & deeper bends below Kirchner Dam', 'Nov – Apr'),
      spSalmon('Seasonal', 'Lower river staging pools', 'Sep – Oct'),
    ],
    primeLocations: 'Kirchner Dam tailwater down through Boyne City.',
    hiddenSpotTip: 'Fish small stonefly nymphs and egg patterns in the pocket water right below Kirchner Dam during late fall and spring.',
  },
  {
    id: 'boyne-above-kirchner',
    reachLabel: 'Boyne River — Above Kirchner Dam (Resident Type 1)',
    namePattern: /\bboyne\b/i,
    huc8s: ['04060105'],
    reachFilter: (s) => s.centerLng >= -84.955,
    region: 'tip_of_mitt',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Upper North and South Branches of the Boyne River above Kirchner Dam — cold, fast-flowing Brook, Brown, and Rainbow Trout water (no Great Lakes steelhead or salmon).',
    accessStyle: 'Walk-in wading from road crossings and state land near Boyne Falls.',
    species: [
      spBrook('Primary', 'Cold upper branches, cedar sweepers & spring seeps', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Undercut banks & logjams', 'Last Sat in Apr – Sep 30'),
      spRainbow('Bonus', 'Oxygenated riffles', 'May – Sep'),
    ],
    primeLocations: 'North and South Branch public crossings near Boyne Falls.',
    hiddenSpotTip: 'Compact attractor dries like Royal Wulffs and Elk Hair Caddis (#14) excel in the fast pocket water.',
  },
  {
    id: 'ausable-north-branch',
    reachLabel: 'Au Sable River — North Branch (Brook & Brown ONLY)',
    namePattern: /north\s+branch\s+au\s*sable/i,
    huc8s: ['04070007'],
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: false,
    hasBrookPrimary: true,
    summary:
      'Wide, shallow, crystal-clear gravel wade-only freestone (Lovells corridor) — pure wild Brook Trout and Brown Trout fishery (DNR FishPop & Trout Trails verified; ZERO Rainbow, ZERO Steelhead, ZERO Salmon).',
    accessStyle: 'Strictly wadeable river — easy gravel wading from Twin Bridges, Dam 4, Lovells, and Kellogg Bridge.',
    species: [
      spBrook('Primary', 'Shallow gravel pocket water, mid-stream cobble & shaded bank edges', 'Year-round on GR stretches / Late Apr – Sep 30 Type 1'),
      spBrown('Primary', 'Undercut cedar sweepers, deeper outside bends & riffle tailouts', 'Year-round on GR stretches / Late Apr – Sep 30 Type 1'),
    ],
    primeLocations: 'Sheep Ranch, Twin Bridges, Dam 4, Lovells Bridge, and Kellogg Bridge.',
    hiddenSpotTip: 'The North Branch is famous for daytime dry-fly fishing (Hendricksons, Sulphurs, Brown Drakes, Isonychia, Tricos) with far less Hex than the South Branch.',
  },
  {
    id: 'ausable-south-branch',
    reachLabel: 'Au Sable River — South Branch (Mason Tract / Brook & Brown ONLY)',
    namePattern: /south\s+branch\s+au\s*sable/i,
    huc8s: ['04070007'],
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: true,
    summary:
      'Wilderness Mason Tract coldwater river — premier wild Brown Trout and Brook Trout water (DNR FishPop verified; ZERO Rainbow, ZERO Steelhead, ZERO Salmon) renowned for night Hexagenia and mousing.',
    accessStyle: 'Wadeable at Chase, Daisy Bend, Dogtown & Smith Bridge; Au Sable riverboat or canoe float through the Mason Tract.',
    species: [
      spBrown('Primary', 'Deep cedar sweepers, dark Mason Tract bends & undercut banks', 'Year-round on GR stretches (Peak: May–Jul hatches & night Hex)'),
      spBrook('Primary', 'Cold spring inflows, shaded shallow flats & upper reach above Roscommon', 'May – Sep'),
    ],
    primeLocations: 'Chase Bridge to Smith Bridge (Mason Tract Flies-Only), Mason Chapel, and Dogtown.',
    hiddenSpotTip: 'The Mason Tract’s silt-lined bends produce Michigan’s most legendary Hexagenia (#6–8) hatch from mid-June into July.',
  },
  {
    id: 'ausable-below-foote',
    reachLabel: 'Au Sable River — Below Foote Dam (Oscoda / Migratory)',
    namePattern: /\bau\s*sable\b/i,
    huc8s: ['04070007'],
    reachFilter: (s) => s.centerLng > -83.45,
    region: 'north_lp',
    hasMigratoryAccess: true,
    summary:
      'Lower Au Sable River from Foote Dam to Lake Huron in Oscoda — Michigan’s premier Lake Huron migratory tailwater with Steelhead, Chinook/Coho Salmon, Atlantic Salmon, and trophy Brown Trout.',
    accessStyle: 'Drift boat or jet boat from Foote Dam launch; shore/wading access right below Foote Dam.',
    species: [
      spSteelhead('Primary', 'Tailwater gravel runs & deep wintering bends below Foote Dam', 'Oct – May'),
      spSalmon('Primary', 'Deep staging pools & gravel riffles below Foote Dam', 'Sep – Oct'),
      spAtlantic('Seasonal', 'Fast oxygenated tailwater currents below Foote Dam', 'Jun – Oct'),
      spBrown('Primary', 'Deep drop-offs, woody banks & tailwater seams', 'Year-round'),
    ],
    primeLocations: 'Foote Dam tailwater, Highbanks, and lower river bends to Oscoda.',
    hiddenSpotTip: 'Watch for chrome Atlantic Salmon slashing baitfish in the fast Foote Dam tailwater currents during June–July and autumn.',
  },
  {
    id: 'ausable-mio-alcona',
    reachLabel: 'Au Sable River — Mio Dam to Alcona (Big-Water Tailwater)',
    namePattern: /\bau\s*sable\b/i,
    huc8s: ['04070007'],
    reachFilter: (s) => s.centerLng > -84.20 && s.centerLng <= -83.45,
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: true,
    summary:
      'Big-water bottom-release tailwater below Mio Dam to Alcona Pond — trophy resident Brown Trout and acrobatic Rainbow Trout (ZERO Lake Huron steelhead or salmon above Foote/Alcona/Loud/Cooke dams).',
    accessStyle: 'Drift boat or Au Sable riverboat standard (Mio Dam to Comins Flats & McKinley Bridge); wadeable gravel near Mio.',
    species: [
      spBrown('Primary', 'Deep outside bends, logjams & gravel shelves from Mio to McKinley', 'Year-round (Peak: May–Jul hatches & Fall streamers)'),
      spRainbow('Primary', 'Fast oxygenated riffles & tailwater chutes below Mio Dam', 'Year-round'),
      spBrook('Bonus', 'Cold feeder mouths entering the Mio-to-McKinley corridor', 'May – Sep'),
    ],
    primeLocations: 'Mio Dam tailwater (Trophy Waters), Comins Flats, and McKinley Bridge.',
    hiddenSpotTip: 'Check Mio Dam generation flows and swing big articulated streamers along shaded bank drops during overcast days.',
  },
  {
    id: 'ausable-holy-waters',
    reachLabel: 'Au Sable River — Mainstem Holy Waters & Upper (Resident ONLY)',
    namePattern: /\bau\s*sable\b/i,
    huc8s: ['04070007'],
    reachFilter: (s) => s.centerLng <= -84.20,
    region: 'north_lp',
    hasMigratoryAccess: false,
    hasHex: true,
    summary:
      'The iconic groundwater-fed Au Sable Mainstem (Grayling through the Holy Waters to Mio Pond) — legendary wild Brown & Brook Trout (+ Rainbow below Wakeley) with ZERO steelhead or salmon (blocked by 6 downstream hydro dams).',
    accessStyle: 'Wadeable sand/gravel water from Burton’s Landing, Keystone, Stephan Bridge, and Wakeley Bridge; Au Sable riverboat below Wakeley.',
    species: [
      spBrown('Primary', 'Cedar sweepers, undercut banks, gravel riffles & deep bends', 'Year-round on Holy Waters GR (Peak: May–Jun hatches & Oct)'),
      spBrook('Primary', 'Upper Mainstem above Grayling, shallow gravel & cold spring seeps', 'May – Sep'),
      spRainbow('Bonus', 'Faster riffles & deeper runs below Wakeley Bridge', 'May – Oct'),
    ],
    primeLocations: 'Burton’s Landing to Wakeley Bridge (Holy Waters Flies-Only), Stephan Bridge, and Parmalee Bridge.',
    hiddenSpotTip: 'Toggle "Dams & Cold Feeders" to spot cold groundwater seeps and East Branch inflows where browns stack during July heat.',
  },
  {
    id: 'pigeon-river',
    reachLabel: 'Pigeon River (Tip of the Mitt)',
    namePattern: /\bpigeon\s+river\b/i,
    huc8s: ['04070004'],
    region: 'tip_of_mitt',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasBrookPrimary: true,
    summary:
      'Wilderness Pigeon River Country State Forest stream — wild Brook, Brown, and Rainbow Trout with seasonal Steelhead reaching lower Cheboygan County stretches (DNR Trout Trails verified; +1–2 wk hatch offset).',
    accessStyle: 'Walk-in wading from Pigeon River Country State Forest campgrounds and bridge crossings.',
    species: [
      spBrook('Primary', 'Upper coldwater cedar pockets & headwater runs', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Logjams, undercut bends & gravel pools', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spRainbow('Seasonal', 'Oxygenated riffles & deeper runs', 'May – Oct'),
      spSteelhead('Seasonal', 'Lower Cheboygan County gravel runs below M-68', 'Nov – Apr'),
    ],
    primeLocations: 'Pigeon Bridge Campground, Pine Grove Campground, and lower M-68 corridor.',
    hiddenSpotTip: 'Tip-of-the-Mitt hatches run 1–2 weeks later than the Au Sable — hit Pigeon Brown Drakes in mid-June.',
  },
  {
    id: 'sturgeon-river-cheboygan',
    reachLabel: 'Sturgeon River — Cheboygan / Otsego (Fastest LP River)',
    namePattern: /\bsturgeon\s+river\b/i,
    huc8s: ['04070004'],
    region: 'tip_of_mitt',
    hasMigratoryAccess: false,
    summary:
      'Michigan’s fastest-flowing Lower Peninsula river — icy groundwater-fed Brown, Brook, and Rainbow Trout fishery with fall migratory Brown Trout running up from Burt Lake (no Great Lakes salmon).',
    accessStyle: 'Technical wading with wading staff & studs; kayak/canoe float from Wolverine to Indian River.',
    species: [
      spBrown('Primary', 'Fast boulder seams, undercut cedar sweepers & deep pools (incl. fall Burt Lake lake-run Browns)', 'Last Sat in Apr – Sep 30 (Year-round Type 4 lower)'),
      spBrook('Primary', 'Cold upper Otsego County headwaters & feeder mouths', 'May – Sep'),
      spRainbow('Primary', 'Fast whitewater chutes & oxygenated runs', 'May – Oct'),
    ],
    primeLocations: 'Trowbridge Road, Wolverine, Rondo Road, and Haakwood State Forest Campground.',
    hiddenSpotTip: 'A wading staff is essential in the Sturgeon’s swift current; heavy stonefly nymphs and streamers shine.',
  },
  {
    id: 'black-river-cheboygan',
    reachLabel: 'Black River — Cheboygan / Montmorency (Wild Brook BTRA)',
    namePattern: /\bblack\s+river\b/i,
    huc8s: ['04070005'],
    region: 'tip_of_mitt',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Designated Brook Trout Restoration Area (BTRA) in Pigeon River Country — wild native Brook Trout water with occasional Browns in lower reaches (ZERO steelhead or salmon above Kleber Dam).',
    accessStyle: 'Walk-in wading from state forest trails and Tin Shanty / Clark Bridge crossings.',
    species: [
      spBrook('Primary', 'Cedar sweepers, cold spring runs & shaded gravel pockets (wild BTRA)', 'Last Sat in Apr – Sep 30'),
      spBrown('Bonus', 'Deeper bends in lower reaches toward Kleber Pond', 'May – Sep'),
    ],
    primeLocations: 'Tin Shanty Bridge, Clark Bridge, and Pigeon River Country State Forest corridor.',
    hiddenSpotTip: 'Check BTRA 20" Brook Trout minimum size protection — practice gentle catch-and-release on native brookies.',
  },
  {
    id: 'maple-river-emmet',
    reachLabel: 'Maple River — Emmet / Cheboygan (Coldwater)',
    namePattern: /\bmaple\s+river\b/i,
    huc8s: ['04070004'],
    region: 'tip_of_mitt',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Coldwater Tip-of-the-Mitt stream (West & East Branches) feeding Burt Lake — wild Brook Trout, Brown Trout, and Rainbow Trout (DNR Trout Trails & FishPop verified; no Great Lakes salmon/steelhead above Cheboygan Lock).',
    accessStyle: 'Walk-in wading from public crossings and UM Biological Station / state land corridors.',
    species: [
      spBrook('Primary', 'West Branch cold gravel runs, cedar sweepers & spring seeps', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Undercut banks & deeper bends below the forks', 'Last Sat in Apr – Sep 30'),
      spRainbow('Bonus', 'Faster gravel chutes', 'May – Sep'),
    ],
    primeLocations: 'West Branch Maple River crossings (Brutus Road, Woodland Road) and mainstem below Lake Kathleen dam removal.',
    hiddenSpotTip: 'The West Branch stays icy even in late July and offers classic Tip-of-the-Mitt brook trout dry-fly action.',
  },
  {
    id: 'rifle-river',
    reachLabel: 'Rifle River (Free-Flowing Lake Huron Trib)',
    namePattern: /\brifle\s+river\b/i,
    huc8s: ['04080101'],
    region: 'north_lp',
    hasMigratoryAccess: true,
    hasSalmon: false,
    summary:
      'Free-flowing Lake Huron / Saginaw Bay tributary — resident Brown and Rainbow Trout in the upper Ogemaw County reaches plus seasonal Steelhead running from Lake Huron.',
    accessStyle: 'Wadeable upper stretches near Rifle River Rec Area & Selkirk; canoe/kayak floats downstream.',
    species: [
      spBrown('Primary', 'Shaded outside bends, cobble riffles & woody cover', 'Year-round lower / Late Apr – Sep 30 upper'),
      spRainbow('Seasonal', 'Oxygenated riffles & deeper runs', 'Apr – Oct'),
      spSteelhead('Seasonal', 'Gravel runs & deep bends from Omer upstream', 'Nov – Apr'),
    ],
    primeLocations: 'Rifle River Recreation Area, Selkirk, and Omer-to-Sterling gravel runs.',
    hiddenSpotTip: 'Upper Rifle tributaries inside the Rifle River Recreation Area stay noticeably cooler during summer heat.',
  },
  {
    id: 'pine-river-alcona-iosco',
    reachLabel: 'Pine River — Alcona / Iosco County (Lake Huron Trib)',
    namePattern: /\bpine\s+river\b/i,
    huc8s: ['04080101'],
    region: 'north_lp',
    hasMigratoryAccess: true,
    hasSalmon: false,
    summary:
      'Northeast Lower Peninsula tributary entering Lake Huron near Oscoda/Greenbush — resident Brown and Brook Trout in upper Huron National Forest reaches plus seasonal Steelhead in lower stretches.',
    accessStyle: 'Walk-in wading from Huron National Forest roads and county crossings.',
    species: [
      spBrown('Primary', 'Shaded wood cover & undercut bends', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spBrook('Primary', 'Upper coldwater branches & spring seeps', 'May – Sep'),
      spSteelhead('Seasonal', 'Lower gravel runs near Van Etten / Lake Huron', 'Nov – Apr'),
    ],
    primeLocations: 'Huron National Forest crossings on upper branches and lower gravel stretches.',
    hiddenSpotTip: 'Unpressured alternative to the Au Sable during busy summer weekends.',
  },
  {
    id: 'ocqueoc-river',
    reachLabel: 'Ocqueoc River (Presque Isle County)',
    namePattern: /\bocqueoc\s+river\b/i,
    huc8s: ['04070003'],
    region: 'tip_of_mitt',
    hasMigratoryAccess: true,
    hasSalmon: false,
    summary:
      'Presque Isle County Lake Huron tributary — seasonal Steelhead below Ocqueoc Falls and wild Brook Trout in cold upper feeder creeks.',
    accessStyle: 'Walk-in wading below Ocqueoc Falls and at US-23 / public crossings.',
    species: [
      spSteelhead('Primary', 'Gravel runs & deeper bends below Ocqueoc Falls', 'Nov – Apr'),
      spBrook('Seasonal', 'Cold upper headwater feeders above the falls', 'May – Sep'),
    ],
    primeLocations: 'Ocqueoc Falls downstream to Ocqueoc Lake and Lake Huron.',
    hiddenSpotTip: 'Spring steelhead stack below Ocqueoc Falls as soon as water temps cross 42°F in April.',
  },

  // ================= C. UPPER PENINSULA =================
  {
    id: 'two-hearted-river',
    reachLabel: 'Two Hearted River (Lake Superior Wilderness)',
    namePattern: /\btwo\s+hearted\b/i,
    huc8s: ['04020201'],
    region: 'up',
    hasMigratoryAccess: true,
    hasBrookPrimary: true,
    summary:
      'Free-flowing, tannin-stained Lake Superior wilderness river in Luce County — iconic wild Brook Trout fishery plus premier spring and fall Lake Superior Steelhead and fall Coho/Chinook runs.',
    accessStyle: 'Remote walk-in wading from High Bridge, Reed & Green Bridge, and Two Hearted River Mouth State Forest campgrounds.',
    species: [
      spBrook('Primary', 'Cedar sweepers, undercut sand banks & cold tributary mouths', 'Last Sat in Apr – Sep 30 (Year-round lower Type 4)'),
      spSteelhead('Primary', 'Gravel drops, deep outside bends & timber jams from the mouth to High Bridge', 'Oct – Nov & Apr – May'),
      spSalmon('Seasonal', 'Lower river staging pools & gravel runs', 'Sep – Oct'),
    ],
    primeLocations: 'High Bridge, Reed & Green Bridge, and the river mouth campground.',
    hiddenSpotTip: 'UP hatches run 2–3 weeks later than the Au Sable — hit Two Hearted Brown Drakes in mid-to-late June and spring steelhead in late April–May.',
  },
  {
    id: 'fox-river-up',
    reachLabel: 'Fox River & East Branch Fox (Schoolcraft / Landlocked)',
    namePattern: /\bfox\s+river\b/i,
    huc8s: ['04060106'],
    region: 'up',
    hasMigratoryAccess: false,
    hasHex: true,
    hasBrookPrimary: true,
    summary:
      'Classic Hemingway UP coldwater freestone near Seney — wild native Brook Trout throughout the Mainstem & East Branch plus wild Brown Trout in the East Branch (ZERO steelhead or salmon above Manistique dam).',
    accessStyle: 'Walk-in wading from Fox River State Forest Campground, M-28, and sand-road crossings.',
    species: [
      spBrook('Primary', 'Mainstem & East Branch cedar sweepers, undercut banks & cold spring seeps', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'East Branch deeper bends, logjams & lower Fox runs', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Fox River State Forest Campground, Seney M-28 corridor, and East Branch Fox crossings.',
    hiddenSpotTip: 'Carry Royal Wulffs, Stimulators, and Elk Hair Caddis (#12–16) — UP brookies crush high-floating attractor dries.',
  },
  {
    id: 'tahquamenon-upper',
    reachLabel: 'Tahquamenon River — Upper (Above Upper Falls / Brook ONLY)',
    namePattern: /\btahquamenon\b/i,
    huc8s: ['04020202'],
    reachFilter: (s) => s.centerLng < -85.255,
    region: 'up',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Upper Tahquamenon River in Luce County upstream of Upper Tahquamenon Falls — remote tannin-stained wilderness holding native Brook Trout ONLY (DNR FishPop verified; blocked by Upper & Lower Falls).',
    accessStyle: 'Remote walk-in wading and canoe access from forest road crossings near Newberry and Dollarville.',
    species: [
      spBrook('Primary', 'Shaded cedar sweepers, cold feeder mouths & dark tannin bends', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Cold feeder inflows and upper gravel stretches west of Upper Falls.',
    hiddenSpotTip: 'Tannin-stained water gives great cover — bright Royal Wulffs and gold-ribbed Hare’s Ears stand out.',
  },
  {
    id: 'tahquamenon-between-falls',
    reachLabel: 'Tahquamenon River — Between Upper & Lower Falls',
    namePattern: /\btahquamenon\b/i,
    huc8s: ['04020202'],
    reachFilter: (s) => s.centerLng >= -85.255 && s.centerLng <= -85.20,
    region: 'up',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Scenic gorge stretch between Upper and Lower Tahquamenon Falls — resident Brown Trout and Brook Trout (DNR Trout Trails verified; Lower Falls blocks Lake Superior migratory fish).',
    accessStyle: 'Trail access from Tahquamenon Falls State Park; rocky footing requires careful wading.',
    species: [
      spBrown('Primary', 'Deep gorge pools, boulder seams & waterfall tailouts', 'Last Sat in Apr – Sep 30'),
      spBrook('Primary', 'Pocket water & shaded shoreline eddies', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Gorge pools below Upper Falls and pocket water approaching Lower Falls.',
    hiddenSpotTip: 'Bring studded boots — sandstone ledges in the gorge are slick.',
  },
  {
    id: 'tahquamenon-below-lower-falls',
    reachLabel: 'Tahquamenon River — Below Lower Falls (Lake Superior Access)',
    namePattern: /\btahquamenon\b/i,
    huc8s: ['04020202'],
    reachFilter: (s) => s.centerLng > -85.20,
    region: 'up',
    hasMigratoryAccess: true,
    summary:
      'Lower Tahquamenon River below Lower Falls to Whitefish Bay (Lake Superior) — Brook and Brown Trout plus seasonal Lake Superior Steelhead and Salmon.',
    accessStyle: 'Wadeable below Lower Falls island; boat/kayak on wider lower river to the mouth.',
    species: [
      spBrook('Primary', 'Pocket water & rocky seams below Lower Falls', 'Apr – Oct'),
      spBrown('Primary', 'Deep pools & current seams below Lower Falls', 'Apr – Oct'),
      spSteelhead('Seasonal', 'Tailwater runs below Lower Falls & lower bends', 'Oct – Nov & Apr – May'),
      spSalmon('Seasonal', 'Staging pools below Lower Falls', 'Sep – Oct'),
    ],
    primeLocations: 'Lower Falls island tailwater and downstream river bends.',
    hiddenSpotTip: 'Late April through May is prime for Lake Superior spring steelhead pushing up to Lower Falls.',
  },
  {
    id: 'escanaba-below-dam1',
    reachLabel: 'Escanaba River — Lower (Below Dam #1 / Migratory)',
    namePattern: /\bescanaba\s+river\b/i,
    huc8s: ['04030110'],
    reachFilter: (s) => s.centerLat < 45.78 && s.centerLng > -87.07,
    region: 'up',
    hasMigratoryAccess: true,
    summary:
      'Lower 2 miles of the Escanaba River below Dam #1 to Little Bay de Noc — seasonal Steelhead, Chinook/Coho Salmon, and lake-run Brown Trout.',
    accessStyle: 'Shore and wading access below Dam #1 and US-2 bridge corridor.',
    species: [
      spSteelhead('Primary', 'Tailwater runs & rocky seams below Dam #1', 'Oct – Apr'),
      spSalmon('Primary', 'Staging pools below Dam #1', 'Sep – Oct'),
      spBrown('Seasonal', 'Cool-season tailwater seams & lower river', 'Oct – May'),
    ],
    primeLocations: 'Dam #1 tailwater down to US-2 and Little Bay de Noc.',
    hiddenSpotTip: 'Dam #1 is a complete barrier — migratory fish concentrate tightly in this lower 2-mile stretch.',
  },
  {
    id: 'escanaba-upper-mid',
    reachLabel: 'Escanaba River — Middle & Upper (Blue Ribbon / Above Dam #1)',
    namePattern: /\bescanaba\b/i,
    huc8s: ['04030110'],
    reachFilter: (s) => s.centerLat >= 45.78 || s.centerLng <= -87.07,
    region: 'up',
    hasMigratoryAccess: false,
    hasHex: true,
    summary:
      'Premier UP Blue Ribbon big-water freestone (Marquette & Delta counties above Dam #1 / Boney Falls) — trophy Brown Trout, wild Brook Trout, and Rainbow Trout with ZERO Great Lakes steelhead or salmon.',
    accessStyle: 'Wadeable cobble/boulder runs (Boney Falls to Cornell); drift boat or raft on wider sections.',
    species: [
      spBrown('Primary', 'Boulder pocket water, deep tailwater runs & shaded ledges', 'Apr – Oct (Year-round on Type 4 stretches)'),
      spBrook('Primary', 'Upper branches (East/Middle/West Branch) & cold feeder mouths', 'May – Sep'),
      spRainbow('Seasonal', 'Fast oxygenated cobble chutes below Boney Falls', 'May – Oct'),
    ],
    primeLocations: 'Boney Falls tailwater, Cornell corridor, and Gwinn/upper branches.',
    hiddenSpotTip: 'The Escanaba’s late-June Brown Drake and Hex hatches rival any river in the Midwest — check Boney Falls flow before wading.',
  },
  {
    id: 'ontonagon-middle-branch',
    reachLabel: 'Ontonagon River — Middle Branch (Above Bond Falls)',
    namePattern: /middle\s+branch\s+ontonagon/i,
    huc8s: ['04020102'],
    region: 'up',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Western UP coldwater freestone in Ottawa National Forest above Bond Falls — wild Brook Trout and Brown Trout (DNR FishPop verified; Bond Falls blocks Lake Superior fish).',
    accessStyle: 'Walk-in wading from Ottawa National Forest roads and Burned Dam / Watersmeet crossings.',
    species: [
      spBrook('Primary', 'Cold cedar sweepers, boulder pockets & headwater runs', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deeper bends & logjams near Watersmeet & Burned Dam', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Burned Dam Campground, Watersmeet corridor, and Ottawa National Forest crossings.',
    hiddenSpotTip: 'Watch for intense June caddis and stonefly hatches along the forest boulder pockets.',
  },
  {
    id: 'ontonagon-south-west-branch',
    reachLabel: 'Ontonagon River — South / West Branch (Landlocked)',
    namePattern: /(south|west)\s+branch\s+ontonagon/i,
    huc8s: ['04020102'],
    region: 'up',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'Ottawa National Forest western UP branches above Victoria Dam — resident Brook Trout and Brown Trout isolated from Lake Superior migratory runs.',
    accessStyle: 'Walk-in wading from forest crossings.',
    species: [
      spBrook('Primary', 'Cold headwater pockets & woody bends', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deeper pools & shaded clay/gravel bends', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Ottawa National Forest crossings and cold feeder inflows.',
    hiddenSpotTip: 'Attractor dry-dropper rigs (Stimulator + Pheasant Tail) cover pocket water efficiently.',
  },
  {
    id: 'ontonagon-east-mainstem',
    reachLabel: 'Ontonagon River — East Branch & Mainstem (Lake Superior Open)',
    namePattern: /\bontonagon\b/i,
    huc8s: ['04020102'],
    region: 'up',
    hasMigratoryAccess: true,
    hasHex: true,
    hasBrookPrimary: true,
    summary:
      'Free-flowing East Branch & Mainstem Ontonagon open to Lake Superior — renowned wild Brook & Brown Trout hatches (Brown Drakes & Hex) plus Lake Superior Steelhead and fall Salmon (DNR Trout Trails verified).',
    accessStyle: 'Walk-in wading along Ottawa National Forest access on East Branch; boat/bank on lower mainstem.',
    species: [
      spBrook('Primary', 'Upper East Branch coldwater runs & spring inflows', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Undercut banks, timber jams & deeper pools', 'Apr – Oct'),
      spSteelhead('Primary', 'Gravel runs & deeper bends open to Lake Superior', 'Oct – Nov & Apr – May'),
      spSalmon('Seasonal', 'Lower river staging holes', 'Sep – Oct'),
    ],
    primeLocations: 'East Branch Sparrow Rapids, Military Hill, and lower mainstem bends.',
    hiddenSpotTip: 'Red clay banks color up quickly after heavy rain — check clarity and switch to dark streamers if stained.',
  },
  {
    id: 'carp-river-mackinac',
    reachLabel: 'Carp River — Mackinac County (Hiawatha NF)',
    namePattern: /\bcarp\s+river\b/i,
    huc8s: ['04070002'],
    region: 'up',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasBrookPrimary: true,
    summary:
      'Wild & Scenic Hiawatha National Forest river flowing unobstructed to Lake Huron (St. Martin Bay) — Brook Trout, Brown Trout, and seasonal Steelhead (DNR Trout Trails verified).',
    accessStyle: 'Wadeable upper stretches & canoe/kayak floats through Hiawatha National Forest.',
    species: [
      spBrook('Primary', 'Upper coldwater branches & cedar sweepers', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deep outside bends & woody cover', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spSteelhead('Seasonal', 'Lower gravel runs from I-75 to St. Martin Bay', 'Oct – Nov & Apr – May'),
    ],
    primeLocations: 'Hiawatha National Forest crossings and lower river below I-75.',
    hiddenSpotTip: 'Great quiet wilderness float with virtually zero crowds.',
  },
  {
    id: 'pine-river-chippewa',
    reachLabel: 'Pine River — Chippewa County (Eastern UP)',
    namePattern: /\bpine\s+river\b/i,
    huc8s: ['04070002'],
    region: 'up',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasBrookPrimary: true,
    summary:
      'Eastern UP tributary flowing to St. Martin Bay (Lake Huron) — wild Brook Trout in cold upper branches and seasonal Steelhead in lower stretches.',
    accessStyle: 'Walk-in wading from Hiawatha National Forest crossings.',
    species: [
      spBrook('Primary', 'Cold upper headwaters & shaded runs', 'Last Sat in Apr – Sep 30'),
      spSteelhead('Seasonal', 'Lower gravel runs & deeper pools', 'Oct – Nov & Apr – May'),
    ],
    primeLocations: 'Upper forest crossings for brookies; lower river for spring steelhead.',
    hiddenSpotTip: 'Fish bright attractor dries in the tannin-stained upper headwaters.',
  },
  {
    id: 'marquette-alger-superior-tribs',
    reachLabel: 'Central UP Lake Superior Tributary (Chocolay / Anna / Au Train / Rock)',
    namePattern: /\b(chocolay|anna|au\s*train|rock)\s+river\b/i,
    huc8s: ['04020201'],
    region: 'up',
    hasMigratoryAccess: true,
    hasBrookPrimary: true,
    summary:
      'Central UP Lake Superior coldwater tributary (Marquette/Alger counties) — wild Brook & Brown Trout plus strong Lake Superior Steelhead and fall Coho Salmon runs (DNR FishPop & Trout Trails verified).',
    accessStyle: 'Walk-in wading from M-28 / US-41 and state forest crossings.',
    species: [
      spBrook('Primary', 'Upper cold headwater branches & cedar pockets', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Undercut bends, timber jams & deeper runs', 'Year-round lower / Late Apr – Sep 30 upper'),
      spSteelhead('Primary', 'Gravel runs & deeper bends below first barrier', 'Oct – Nov & Apr – May'),
      spSalmon('Seasonal', 'Lower gravel runs & staging pools (Coho primary)', 'Sep – Oct'),
    ],
    primeLocations: 'Lower river corridors near M-28 for migratory runs; upper headwater branches for resident trout.',
    hiddenSpotTip: 'Lake Superior spring steelhead peak later than Lake Michigan — late April through mid-May is prime.',
  },
  {
    id: 'yellow-dog-river',
    reachLabel: 'Yellow Dog River — Marquette County (Wild Brook Trout)',
    namePattern: /\byellow\s+dog\b/i,
    huc8s: ['04020105'],
    region: 'up',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasBrookPrimary: true,
    summary:
      'Pristine Marquette County wilderness river — wild native Brook Trout above the falls, with Lake Superior Steelhead and Coaster Brook Trout below the falls.',
    accessStyle: 'Remote walk-in wading from county road 510 and trail crossings.',
    species: [
      spBrook('Primary', 'Cold granite boulder pockets, cedar sweepers & plunge pools (Coasters below falls)', 'Last Sat in Apr – Sep 30'),
      spSteelhead('Seasonal', 'Lower river below falls', 'Apr – May & Oct'),
    ],
    primeLocations: 'Yellow Dog Plains headwaters above falls and lower gorge pools.',
    hiddenSpotTip: 'Check BTRA/Coaster regulations on Lake Superior tributaries before harvesting any brook trout.',
  },
  {
    id: 'black-river-gogebic',
    reachLabel: 'Black River — Gogebic County (Western UP)',
    namePattern: /\bblack\s+river\b/i,
    huc8s: ['04020101'],
    region: 'up',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasBrookPrimary: true,
    summary:
      'Western UP National Scenic River entering Lake Superior at Black River Harbor — wild Brook and Brown Trout above the waterfalls, plus Lake Superior Steelhead below Rainbow Falls.',
    accessStyle: 'Trail access to gorge pools below waterfalls; road crossings on upper river.',
    species: [
      spBrook('Primary', 'Upper coldwater boulder pockets & forest runs', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Mid-river deeper bends & rocky pools', 'Last Sat in Apr – Sep 30'),
      spSteelhead('Seasonal', 'Lower gorge pools below Rainbow Falls to Black River Harbor', 'Apr – May & Oct'),
    ],
    primeLocations: 'Lower gorge below Rainbow Falls for steelhead; upper Ottawa NF stretches for resident trout.',
    hiddenSpotTip: 'Spring snowmelt makes the gorge dramatic — wait for receding flows in late April–May for safe wading.',
  },
  {
    id: 'sturgeon-river-baraga',
    reachLabel: 'Sturgeon River — Baraga / Houghton County (Western UP)',
    namePattern: /\bsturgeon\s+river\b/i,
    huc8s: ['04020104'],
    region: 'up',
    hasMigratoryAccess: true,
    hasSalmon: false,
    hasBrookPrimary: true,
    summary:
      'Western UP wilderness river — wild Brook & Brown Trout in the Sturgeon River Gorge above Prickett Dam, plus Lake Superior Steelhead below Prickett Dam.',
    accessStyle: 'Remote forest access above Prickett Dam; bank/boat access below Prickett Dam.',
    species: [
      spBrook('Primary', 'Sturgeon River Gorge boulder pockets & cold tributaries', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deeper bends & tailwater runs', 'Apr – Oct'),
      spSteelhead('Seasonal', 'Tailwater gravel runs below Prickett Dam', 'Apr – May & Oct'),
    ],
    primeLocations: 'Prickett Dam tailwater for steelhead; Sturgeon River Gorge for wild brook trout.',
    hiddenSpotTip: 'Verify Prickett Dam generation schedules before wading the tailwater.',
  },
  {
    id: 'sturgeon-river-delta',
    reachLabel: 'Sturgeon River — Delta County (Bay de Noc Trib)',
    namePattern: /\bsturgeon\s+river\b/i,
    huc8s: ['04030112'],
    region: 'up',
    hasMigratoryAccess: true,
    hasSalmon: false,
    summary:
      'Hiawatha National Forest river flowing to Big Bay de Noc — resident Brown Trout and seasonal Steelhead runs.',
    accessStyle: 'Walk-in wading from Hiawatha NF roads and US-2 access.',
    species: [
      spBrown('Primary', 'Shaded outside bends, logjams & gravel runs', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spSteelhead('Seasonal', 'Lower river gravel runs & deeper bends', 'Oct – Nov & Apr – May'),
    ],
    primeLocations: 'Hiawatha NF road crossings and lower US-2 corridor.',
    hiddenSpotTip: 'Quiet alternative to nearby Escanaba and Whitefish rivers.',
  },
  {
    id: 'brule-paint-iron',
    reachLabel: 'Brule / Paint / Iron River — Iron County (Landlocked UP)',
    namePattern: /\b(brule|paint|iron)\s+river\b/i,
    huc8s: ['04030106'],
    region: 'up',
    hasMigratoryAccess: false,
    hasHex: true,
    hasBrookPrimary: true,
    summary:
      'Western UP coldwater freestones in Iron County — trophy wild Brook Trout and Brown Trout with ZERO Great Lakes steelhead or salmon (blocked by impassable Menominee River hydro dams).',
    accessStyle: 'Walk-in wading and canoe floats from Ottawa National Forest and county road crossings.',
    species: [
      spBrook('Primary', 'Cold upper branches, boulder pockets & spring inflows', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deep bends, undercut banks & logjams', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Iron River, Paint River forks, and MI–WI border Brule River stretches.',
    hiddenSpotTip: 'June–July Brown Drake and Hex hatches on the Brule and Paint draw out heavy resident brown trout.',
  },
  {
    id: 'ford-river',
    reachLabel: 'Ford River — Delta / Dickinson / Marquette County',
    namePattern: /\bford\s+river\b/i,
    huc8s: ['04030109'],
    region: 'up',
    hasMigratoryAccess: true,
    hasBrookPrimary: true,
    summary:
      'Free-flowing Green Bay tributary — wild Brook and Brown Trout in upper/middle reaches plus seasonal Steelhead and fall Salmon in lower Delta County stretches.',
    accessStyle: 'Walk-in wading from state forest crossings and M-35 access near the mouth.',
    species: [
      spBrook('Primary', 'Upper coldwater branches & spring inflows', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Mid-river cobble runs & shaded bends', 'Last Sat in Apr – Sep 30 (Year-round lower)'),
      spSteelhead('Seasonal', 'Lower Delta County gravel runs & pools', 'Oct – Nov & Apr – May'),
      spSalmon('Seasonal', 'Lower river near M-35', 'Sep – Oct'),
    ],
    primeLocations: 'Upper state forest crossings for resident trout; lower Delta County stretches for migratory fish.',
    hiddenSpotTip: 'Ford River warms in midsummer — focus on spring/early summer and autumn runs.',
  },
  {
    id: 'menominee-river',
    reachLabel: 'Menominee River — Below Hattie St. Dam (Green Bay Migratory)',
    namePattern: /\bmenominee\s+river\b/i,
    huc8s: ['04030108'],
    reachFilter: (s) => s.centerLat < 45.12 && s.centerLng > -87.66,
    region: 'up',
    hasMigratoryAccess: true,
    isWarmSummerMainstem: true,
    summary:
      'Lower Menominee River below Hattie Street Dam (Menominee/Marinette) — major Green Bay tributary for lake-run Brown Trout, Steelhead, and fall Chinook/Coho Salmon.',
    accessStyle: 'Shore access below Hattie Street Dam and boat fishing to Green Bay.',
    species: [
      spBrown('Primary', 'Tailwater seams & deeper channel edges below Hattie St. Dam', 'Oct – May'),
      spSteelhead('Primary', 'Fast tailwater runs below Hattie St. Dam', 'Oct – May'),
      spSalmon('Primary', 'Staging pools below Hattie St. Dam', 'Sep – Oct'),
    ],
    primeLocations: 'Hattie Street Dam tailwater down to Stephenson Island and Green Bay.',
    hiddenSpotTip: 'Verify MI–WI boundary water fishing regulations before harvesting fish on the Menominee.',
  },
  {
    id: 'whitefish-river-delta',
    reachLabel: 'Whitefish River — Delta County (Wild & Scenic)',
    namePattern: /\bwhitefish\s+river\b/i,
    huc8s: ['04030111'],
    region: 'up',
    hasMigratoryAccess: true,
    hasBrookPrimary: true,
    summary:
      'National Wild & Scenic Hiawatha National Forest river entering Little Bay de Noc — native Brook Trout in upper branches plus seasonal Steelhead and fall Salmon in lower reaches.',
    accessStyle: 'Walk-in wading from Hiawatha NF crossings and US-2 access.',
    species: [
      spBrook('Primary', 'Upper East & West Branch cold cedar pockets', 'Last Sat in Apr – Sep 30'),
      spSteelhead('Primary', 'Lower limestone/gravel runs & deep bends', 'Oct – Nov & Apr – May'),
      spSalmon('Seasonal', 'Lower river staging holes near US-2', 'Sep – Oct'),
    ],
    primeLocations: 'Upper East/West Branches for brook trout; lower river below Rapid River for steelhead.',
    hiddenSpotTip: 'Limestone ledges in the lower Whitefish hold great pocket water for spring steelhead.',
  },
  {
    id: 'indian-river-schoolcraft',
    reachLabel: 'Indian River — Schoolcraft / Alger (Landlocked UP)',
    namePattern: /\bindian\s+river\b/i,
    huc8s: ['04060106'],
    region: 'up',
    hasMigratoryAccess: false,
    hasBrookPrimary: true,
    summary:
      'National Wild & Scenic Hiawatha National Forest river — coldwater wild Brook Trout and Brown Trout completely landlocked above the Manistique River dam (ZERO steelhead or salmon).',
    accessStyle: 'Walk-in wading and canoe floats from Widewaters, Indian River Campground, and FH-13 crossings.',
    species: [
      spBrook('Primary', 'Upper coldwater runs, cedar sweepers & spring seeps', 'Last Sat in Apr – Sep 30'),
      spBrown('Primary', 'Deeper outside bends & woody cover', 'Last Sat in Apr – Sep 30'),
    ],
    primeLocations: 'Widewaters Campground, Indian River Campground, and FH-13 corridor.',
    hiddenSpotTip: 'Crystal-clear water and sandy runs reward stealthy upstream dry-fly presentations.',
  },
];

function matchRiverProfile(stream: StreamFeatureProperties): RiverProfile | null {
  const name = (stream.name || '').trim();
  if (!name) return null;
  const huc8 = (stream.huc8 || '').trim();

  // Pass 1: Strict match (name + HUC-8 + reachFilter)
  for (const profile of RIVER_PROFILES) {
    if (!profile.namePattern.test(name)) continue;
    if (profile.huc8s && (!huc8 || !profile.huc8s.includes(huc8))) continue;
    if (profile.reachFilter && !profile.reachFilter(stream)) continue;
    return profile;
  }

  // Pass 2: If stream.huc8 is empty/missing, allow name + reachFilter ONLY for unambiguous single-HUC profiles
  if (!huc8) {
    const candidates = RIVER_PROFILES.filter(
      (p) => p.namePattern.test(name) && (!p.reachFilter || p.reachFilter(stream))
    );
    if (candidates.length === 1) {
      return candidates[0];
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Tier 2: Live DNR Trout Trails Biologist Overlay
// ---------------------------------------------------------------------------
function normalizeRiverNameTokens(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(river|creek|brook|stream|branch|tributary|state|park|access|dnr|sfwa)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findMatchingTroutTrail(
  stream: StreamFeatureProperties,
  troutTrails: GeoJsonFeatureCollection<TroutTrailPointProperties> | null | undefined
): TroutTrailPointProperties | null {
  if (!troutTrails || troutTrails.features.length === 0) return null;

  const streamTokens = normalizeRiverNameTokens(stream.name);
  let bestPoint: TroutTrailPointProperties | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const feat of troutTrails.features) {
    const tp = feat.properties;
    const dist = haversineMiles(stream.centerLat, stream.centerLng, tp.lat, tp.lng);
    if (!Number.isFinite(dist) || dist > 5) continue;

    const trailTokens = normalizeRiverNameTokens(tp.locationName);
    const nameMatches =
      streamTokens.length >= 3 &&
      trailTokens.length >= 3 &&
      (trailTokens.includes(streamTokens) || streamTokens.includes(trailTokens));

    if (dist <= 1.5 || (nameMatches && dist <= 5)) {
      const score = nameMatches ? dist * 0.5 : dist;
      if (score < bestScore) {
        bestScore = score;
        bestPoint = tp;
      }
    }
  }

  return bestPoint;
}

const GREAT_LAKES_HARBOR_PATTERN = /\b(st\.?\s*marys|saugatuck|harbor|mouth|bay)\b/i;

function parseDnrTroutTrailSpecies(
  rawSpecies: string,
  stream: StreamFeatureProperties
): { species: SpeciesGuideEntry[]; hasMigratoryAccess: boolean; hasSalmon: boolean } {
  const allowLakeSpecies = GREAT_LAKES_HARBOR_PATTERN.test(stream.name);
  const tokens = rawSpecies
    .split(/[,;/]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<TroutSpeciesName>();
  const entries: SpeciesGuideEntry[] = [];
  let hasMigratoryAccess = false;
  let hasSalmon = false;
  const isClosedWinter = isClosedWinterReg(stream.regCode);
  const residentDates = isClosedWinter ? 'Last Sat in Apr – Sep 30' : 'Year-round (verify FO-200 reach rules)';

  for (const token of tokens) {
    const lower = token.toLowerCase();
    // Filter out lake-only species (Lake Trout / Splake) on inland creeks (e.g. Augusta Creek SFWA)
    if (!allowLakeSpecies && (lower.includes('lake trout') || lower.includes('splake'))) {
      continue;
    }

    if (lower.includes('brown') && !seen.has('Brown Trout')) {
      seen.add('Brown Trout');
      entries.push(
        spBrown('Primary', 'Undercut banks, woody debris & shaded bends along this DNR Trout Trail reach', residentDates)
      );
    } else if (lower.includes('brook') && !seen.has('Brook Trout')) {
      seen.add('Brook Trout');
      entries.push(
        spBrook('Primary', 'Cold spring seeps, shaded pockets & headwater gravel', 'Last Sat in Apr – Sep 30')
      );
    } else if (lower.includes('steelhead') && !seen.has('Steelhead')) {
      seen.add('Steelhead');
      hasMigratoryAccess = true;
      entries.push(
        spSteelhead('Seasonal', 'Gravel runs, deep outside bends & current seams', 'Oct – Apr')
      );
    } else if ((lower.includes('chinook') || lower.includes('coho') || lower.includes('salmon')) && !lower.includes('atlantic')) {
      if (!seen.has('Salmon (Chinook / Coho)')) {
        seen.add('Salmon (Chinook / Coho)');
        hasMigratoryAccess = true;
        hasSalmon = true;
        entries.push(
          spSalmon('Seasonal', 'Deep staging pools & gravel spawning runs', 'Sep – Oct')
        );
      }
    } else if (lower.includes('atlantic') && !seen.has('Atlantic Salmon')) {
      seen.add('Atlantic Salmon');
      hasMigratoryAccess = true;
      entries.push(spAtlantic('Seasonal', 'Fast oxygenated tailwater currents'));
    } else if (lower.includes('rainbow') && !seen.has('Rainbow Trout')) {
      seen.add('Rainbow Trout');
      entries.push(
        spRainbow('Seasonal', 'Oxygenated riffles & deeper runs', residentDates)
      );
    }
  }

  return { species: entries, hasMigratoryAccess, hasSalmon };
}

// ---------------------------------------------------------------------------
// Tier 3: Conservative HUC-8 + FO-200 + Latitude Fallback (Zero Hallucinations)
// ---------------------------------------------------------------------------
function buildConservativeFallbackGuide(
  stream: StreamFeatureProperties,
  isFliesOnly: boolean
): StreamFieldGuide {
  const region = inferRegionBand(stream.centerLat);
  const isClosedWinter = isClosedWinterReg(stream.regCode);
  const isType3Or4 = stream.regCode === 'Type 3' || stream.regCode === 'Type 4';
  const isBtra = stream.regCode === 'BTRA';
  const isSouthLp = stream.centerLat < 43.3;
  const isUp = stream.centerLat >= 45.6;

  const residentDates = isClosedWinter ? 'Last Sat in Apr – Sep 30' : 'Year-round (Peak: May–Jun & Fall)';
  const species: SpeciesGuideEntry[] = [];
  let hasMigratoryAccess = false;

  if (isBtra) {
    species.push(
      spBrook(
        'Primary',
        'Cold headwater spring seeps, shaded wood cover & gravel pockets (BTRA native Brook Trout protection)',
        'Last Sat in Apr – Sep 30'
      )
    );
  } else if (isSouthLp) {
    species.push(
      spBrown(
        'Primary',
        'Shaded outside bends, woody debris, undercut banks & cold groundwater seeps',
        residentDates,
        'First light & overcast evenings'
      )
    );
  } else if (isUp) {
    species.push(
      spBrook(
        'Primary',
        'Cold cedar sweepers, boulder pockets & groundwater spring seeps',
        residentDates
      ),
      spBrown(
        'Bonus',
        'Deeper outside bends, logjams & riffle tailouts',
        residentDates
      )
    );
  } else {
    species.push(
      spBrown(
        'Primary',
        'Undercut banks, woody debris & riffle-to-pool transitions',
        residentDates
      ),
      spBrook(
        'Primary',
        'Cold headwater spring seeps, shaded bends & feeder inflows',
        'Last Sat in Apr – Sep 30'
      )
    );
  }

  // Hard Rule: NEVER include Steelhead/Salmon on Type 1, Type 2, BTRA, or RA!
  if (isType3Or4) {
    hasMigratoryAccess = true;
    species.push(
      spSteelhead(
        'Seasonal',
        'Only in reaches unobstructed to Great Lakes — verify downstream barrier dams',
        'Oct – Apr (if unobstructed to Great Lakes)'
      )
    );
  }

  const seasonalFlies = buildSeasonalFlies({
    region,
    hasHex: false,
    hasMigratoryAccess,
    hasSalmon: false,
    hasBrookPrimary: isBtra || isUp,
    isClosedWinter,
    regCode: stream.regCode,
  });

  const summary = isUp
    ? 'Upper Peninsula designated coldwater stream — tannin-stained groundwater and cedar-swamp hydrology favoring native Brook Trout and resident Brown Trout.'
    : isSouthLp
      ? 'Southern Michigan designated trout stream — groundwater-cooled reach supporting resident Brown Trout where shade, spring seeps, and morning hours are key.'
      : 'Northern/mid-Michigan designated coldwater trout stream — sand/gravel streambed, woody cover, and reliable spring-through-fall mayfly and caddis hatches.';

  return {
    reachLabel: `${stream.name || 'Michigan Trout Stream'} (${stream.regCode} Watershed Estimate)`,
    profileSource: 'watershed_estimate',
    hasMigratoryAccess,
    summary,
    accessStyle: isType3Or4
      ? 'Wadeable in upper/mid reaches; canoe, kayak, or drift boat on wider lower sections.'
      : 'Primarily walk-in wading or bank fishing from public road crossings and state/federal land.',
    species,
    seasonalFlies,
    topFlies: deriveTopFliesFromSeasonal(seasonalFlies),
    topBaitsOrLures: buildBaitsOrLures(isFliesOnly, hasMigratoryAccess),
    isFliesOnly,
    primeLocations:
      'Focus on outside river bends with overhanging brush, bridge-scour pools below crossings, and oxygenated riffle tailouts.',
    hiddenSpotTip:
      'Enable "Dams & Cold Feeders" in Layers/Filters to spot unlisted coldwater spring feeders where trout stack during summer warmth.',
    tempVerdict: null,
    dnrTroutTrailNote: null,
  };
}

// ---------------------------------------------------------------------------
// Public Resolver: 4-Tier Location-Exclusive Field Guide
// ---------------------------------------------------------------------------
export function getStreamFieldGuide(
  stream: StreamFeatureProperties,
  gauge: UsgsGaugeReading | null,
  context?: FieldGuideContext
): StreamFieldGuide {
  const isFliesOnly = stream.regCode === 'GR';
  const isClosedWinter = isClosedWinterReg(stream.regCode);
  const tempVerdict = evaluateWaterTemp(gauge?.waterTempF);

  const matchedTrail = findMatchingTroutTrail(stream, context?.troutTrails);
  const dnrTroutTrailNote = matchedTrail
    ? [
        `MI DNR Trout Trail: ${matchedTrail.locationName}`,
        matchedTrail.designation ? matchedTrail.designation : null,
      ]
        .filter(Boolean)
        .join(' — ')
    : null;

  // Tier 1: Curated Named River & Barrier-Dam Reach Profile
  const profile = matchRiverProfile(stream);
  if (profile) {
    const seasonalFlies = buildSeasonalFlies({
      region: profile.region,
      hasHex: profile.hasHex,
      hasMigratoryAccess: profile.hasMigratoryAccess,
      hasSalmon: profile.hasSalmon,
      hasBrookPrimary: profile.hasBrookPrimary,
      isSpringCreek: profile.isSpringCreek,
      isWarmSummerMainstem: profile.isWarmSummerMainstem,
      isClosedWinter,
      regCode: stream.regCode,
      overrides: profile.seasonalOverrides,
    });

    return {
      reachLabel: profile.reachLabel,
      profileSource: 'river_profile',
      hasMigratoryAccess: profile.hasMigratoryAccess,
      summary: profile.summary,
      accessStyle: profile.accessStyle,
      species: profile.species,
      seasonalFlies,
      topFlies: deriveTopFliesFromSeasonal(seasonalFlies),
      topBaitsOrLures: buildBaitsOrLures(
        isFliesOnly,
        profile.hasMigratoryAccess,
        profile.customResidentBaits,
        profile.customMigratoryBaits
      ),
      isFliesOnly,
      primeLocations: profile.primeLocations,
      hiddenSpotTip: profile.hiddenSpotTip,
      tempVerdict,
      dnrTroutTrailNote,
    };
  }

  // Tier 2: Live DNR Trout Trails Biologist Overlay (for streams not in Tier 1)
  if (matchedTrail && matchedTrail.species.trim().length > 0) {
    const parsed = parseDnrTroutTrailSpecies(matchedTrail.species, stream);
    if (parsed.species.length > 0) {
      const region = inferRegionBand(stream.centerLat);
      const seasonalFlies = buildSeasonalFlies({
        region,
        hasHex: false,
        hasMigratoryAccess: parsed.hasMigratoryAccess,
        hasSalmon: parsed.hasSalmon,
        hasBrookPrimary: parsed.species.some((s) => s.species === 'Brook Trout'),
        isClosedWinter,
        regCode: stream.regCode,
      });

      return {
        reachLabel: `${stream.name || matchedTrail.locationName} (DNR Trout Trail Verified)`,
        profileSource: 'dnr_trout_trail',
        hasMigratoryAccess: parsed.hasMigratoryAccess,
        summary:
          matchedTrail.description ||
          `Michigan DNR Trout Trail site (${matchedTrail.locationName}, ${matchedTrail.county} County) — biologist-verified coldwater trout fishery.`,
        accessStyle:
          'Public wading or bank access verified via Michigan DNR Trout Trails — check site directions and posted signage.',
        species: parsed.species,
        seasonalFlies,
        topFlies: deriveTopFliesFromSeasonal(seasonalFlies),
        topBaitsOrLures: buildBaitsOrLures(isFliesOnly, parsed.hasMigratoryAccess),
        isFliesOnly,
        primeLocations:
          matchedTrail.directions ||
          'Focus on shaded bends, woody cover, and oxygenated riffle tailouts near the DNR Trout Trail access.',
        hiddenSpotTip:
          'Check nearby cold feeder inflows and public road crossings to spread out from the primary Trout Trail access point.',
        tempVerdict,
        dnrTroutTrailNote,
      };
    }
  }

  // Tier 3: Conservative HUC-8 + FO-200 + Latitude Fallback
  const fallback = buildConservativeFallbackGuide(stream, isFliesOnly);
  return {
    ...fallback,
    tempVerdict,
    dnrTroutTrailNote,
  };
}
