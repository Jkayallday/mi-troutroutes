import type {
  BoatingAccessProperties,
  StreamCrossingProperties,
  StreamFeatureProperties,
  UsgsGaugeReading,
} from '../types/trout';

export interface SpeciesGuideEntry {
  species: 'Brown Trout' | 'Brook Trout' | 'Rainbow Trout' | 'Steelhead' | 'Salmon (Chinook / Coho)';
  likelihood: 'Primary' | 'Seasonal' | 'Bonus';
  bestDates: string;
  bestTimeOfDay: string;
  idealTempF: string;
  holdingWater: string;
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
}

export interface AccessPointTier {
  tier: 'Tier A' | 'Tier B' | 'Tier C';
  label: string;
  reason: string;
  badgeColor: string;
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

interface WatershedPreset {
  match: RegExp;
  summary: string;
  accessStyle: string;
  species: SpeciesGuideEntry[];
  topFlies: string[];
  topBaitsOrLures: string[];
  primeLocations: string;
  hiddenSpotTip: string;
}

const WATERSHED_PRESETS: WatershedPreset[] = [
  {
    match: /au\s*sable/i,
    summary:
      'Classic groundwater-fed northern Michigan freestone with prolific mayfly hatches, gravel riffles, and legendary big-brown night fishing.',
    accessStyle: 'Wadeable upper & Holy Waters (gravel/sand); drift boat or Au Sable riverboat below Mio & lower South Branch.',
    species: [
      {
        species: 'Brown Trout',
        likelihood: 'Primary',
        bestDates: 'Late Apr – Oct (Peak: May–Jun hatches, Oct pre-spawn)',
        bestTimeOfDay: 'Dawn, late-afternoon hatches & dusk-to-midnight (Hex / mousing)',
        idealTempF: '52–62°F',
        holdingWater: 'Cedar sweepers, undercut banks, deep bends & logjams',
      },
      {
        species: 'Brook Trout',
        likelihood: 'Primary',
        bestDates: 'May – Sep',
        bestTimeOfDay: 'Mid-morning & cool overcast afternoons',
        idealTempF: '48–58°F',
        holdingWater: 'North Branch pocket water, upper Main & cold spring seeps',
      },
      {
        species: 'Rainbow Trout',
        likelihood: 'Bonus',
        bestDates: 'May – Oct',
        bestTimeOfDay: 'Midday riffles & tailwater runs',
        idealTempF: '52–60°F',
        holdingWater: 'Fast oxygenated riffles below Mio Dam & deeper runs',
      },
      {
        species: 'Steelhead',
        likelihood: 'Seasonal',
        bestDates: 'Oct – Apr (Below Foote Dam only)',
        bestTimeOfDay: 'Mid-morning through afternoon in cold water',
        idealTempF: '38–50°F',
        holdingWater: 'Tailwater gravel runs & deep wintering holes below Foote Dam',
      },
      {
        species: 'Salmon (Chinook / Coho)',
        likelihood: 'Seasonal',
        bestDates: 'Sep – Oct (Below Foote Dam only)',
        bestTimeOfDay: 'First light & dusk',
        idealTempF: '48–56°F',
        holdingWater: 'Deep pools & tailwater riffles below Foote Dam',
      },
    ],
    topFlies: [
      'Spring: Hendricksons (#12–14), BWO (#16–20), Black Stoneflies',
      'Summer: Sulphurs (#16), Brown Drakes (#10), Isonychia (#12), Hexagenia (#6–8), Borcher Special',
      'Fall/Winter: Olive/White Streamers (#4–8), Terrestrials (Ants/Hoppers), Zebra Midges',
    ],
    topBaitsOrLures: [
      'Outside Flies-Only zones: #1–#2 Panther Martin / Mepps spinners (gold/black)',
      'Rapala Countdown CD05/CD07 (brown trout or rainbow finish) around cedar logs',
      'Drifted nightcrawlers or leaf worms on light split-shot in Type 1/4 non-GR reaches',
    ],
    primeLocations:
      'Burton’s Landing to Wakeley Bridge (Holy Waters), Chase to Smith Bridge (South Branch), Twin Bridges to Kellogg (North Branch), and Mio Dam tailwater.',
    hiddenSpotTip:
      'Toggle "Dams & Cold Feeders" on the map to locate unnamed spring creeks (like East Branch, Big Creek & small groundwater seeps) — trout stack right below cold feeder confluences during warm July/August afternoons.',
  },
  {
    match: /manistee/i,
    summary:
      'High-gradient coldwater powerhouse — wadeable spring-fed trout water above Hodenpyl Dam and major Lake Michigan steelhead/salmon fishery below Tippy Dam.',
    accessStyle: 'Wadeable upper river (Cameron Bridge to Sharon); drift boat / jet boat standard below Tippy Dam.',
    species: [
      {
        species: 'Brown Trout',
        likelihood: 'Primary',
        bestDates: 'Apr – Oct (Year-round below Tippy)',
        bestTimeOfDay: 'Early morning & dusk streamer/dry-fly windows',
        idealTempF: '52–62°F',
        holdingWater: 'Undercut sand/clay banks, sunken timber & Tippy tailwater seams',
      },
      {
        species: 'Brook Trout',
        likelihood: 'Primary',
        bestDates: 'May – Sep (Upper Manistee & headwater creeks)',
        bestTimeOfDay: 'Morning & shaded afternoon runs',
        idealTempF: '48–58°F',
        holdingWater: 'Upper river above M-72, Deward tract & cold feeder tributaries',
      },
      {
        species: 'Steelhead',
        likelihood: 'Primary',
        bestDates: 'Oct – Dec (Fall) & Mar – May (Spring) below Tippy Dam',
        bestTimeOfDay: 'Mid-morning to late afternoon in winter; dawn in spring',
        idealTempF: '38–52°F',
        holdingWater: 'Gravel drops, tailouts & inside seams from Tippy Dam to High Bridge',
      },
      {
        species: 'Salmon (Chinook / Coho)',
        likelihood: 'Primary',
        bestDates: 'Late Aug – Oct below Tippy Dam',
        bestTimeOfDay: 'First light & overcast days',
        idealTempF: '50–58°F',
        holdingWater: 'Co-op hole, Suicide Bend & deep staging pools below Tippy',
      },
    ],
    topFlies: [
      'Resident Trout: Adams, Sulphurs (#16), Brown Drakes, Hex, Sex Dungeon / Sculpin streamers',
      'Steelhead/Salmon: Egg patterns (peach/chartreuse), Black Stoneflies (#8–10), Hex nymphs, Intruder/Leech swung flies',
    ],
    topBaitsOrLures: [
      'Outside GR zones: Spawn bags (salmon/steelhead skein) under floats below Tippy',
      'Bead rigs (8mm–10mm mottled orange/peach) & Wigglers/waxworms on jigs',
      'Small jointed Rapalas or #2 Mepps spinners on upper non-GR stretches',
    ],
    primeLocations:
      'CCC Bridge to Sharon (upper trout water), Bear Creek confluence, and Tippy Dam to High Bridge (migratory runs).',
    hiddenSpotTip:
      'Check cold feeder tributaries entering the Big Manistee (Bear Creek, Slagle Creek, Pine River confluence) — steelhead and resident browns stack at the cold plume lines.',
  },
  {
    match: /pere\s*marquette|baldwin/i,
    summary:
      'Free-flowing National Wild & Scenic river with zero mainstem dams — world-class wild brown trout, fall king salmon, and winter/spring steelhead.',
    accessStyle: 'Wadeable in the Flies-Only section (M-37 to Gleasons); drift boat ideal from Bowman Bridge to Custer.',
    species: [
      {
        species: 'Brown Trout',
        likelihood: 'Primary',
        bestDates: 'Year-round (Peak: May–Jul hatches & Oct–Nov egg bite)',
        bestTimeOfDay: 'Dawn, afternoon hatches & late evening',
        idealTempF: '52–62°F',
        holdingWater: 'Logjams, undercut bends & gravel tailouts behind salmon redds',
      },
      {
        species: 'Steelhead',
        likelihood: 'Primary',
        bestDates: 'Oct – May (Peak: Nov & Mar–Apr)',
        bestTimeOfDay: 'Dawn & warm mid-afternoon windows in winter',
        idealTempF: '38–52°F',
        holdingWater: 'Clay-bank troughs, gravel bars & slow winter pools',
      },
      {
        species: 'Salmon (Chinook / Coho)',
        likelihood: 'Primary',
        bestDates: 'Late Aug – mid-Oct',
        bestTimeOfDay: 'First light',
        idealTempF: '50–58°F',
        holdingWater: 'Gravel spawning flats from Green Cottage to Sulak',
      },
      {
        species: 'Brook Trout',
        likelihood: 'Bonus',
        bestDates: 'May – Sep',
        bestTimeOfDay: 'Morning',
        idealTempF: '48–56°F',
        holdingWater: 'Upper Middle Branch, Little South Branch & Baldwin River headwaters',
      },
    ],
    topFlies: [
      'Resident Trout: BWO (#18), Gray Drake (#12), Hex (#6), Caddis (#14–16), Olive/Black Sculpins',
      'Migratory: Egg-sucking leeches, Trout Beads/Glo-Bugs, Stonefly nymphs (#8), Woolly Buggers',
    ],
    topBaitsOrLures: [
      'Note: M-37 to Gleasons Landing is Artificial Flies Only!',
      'Lower river (below Gleasons): Spawn bags, 8mm–10mm beads, Hot-N-Tots / Thundersticks back-trolled from drift boats',
    ],
    primeLocations:
      'M-37 to Gleasons Landing (Flies-Only), Baldwin River confluence, Bowman Bridge, and Rainbow Rapids.',
    hiddenSpotTip:
      'Explore the Baldwin River, Middle Branch, and Little South Branch headwaters — cooler summer temps hold unpressured brook and brown trout when the mainstem gets busy.',
  },
  {
    match: /muskegon|rogue|grand|kalamazoo|huron/i,
    summary:
      'Fertile southern/west-central Michigan tailwater & spring-fed creek system — heavy brown trout, big steelhead/salmon in Lake Michigan tributaries, and strong forage.',
    accessStyle: 'Wadeable on feeder creeks (Rogue, Augusta, Coldwater) and Croton/Sixth St. gravel; drift boat on lower Muskegon & Grand.',
    species: [
      {
        species: 'Brown Trout',
        likelihood: 'Primary',
        bestDates: 'Apr – Jun & Sep – Nov (Watch summer temps > 68°F)',
        bestTimeOfDay: 'First light & overcast evenings',
        idealTempF: '52–64°F',
        holdingWater: 'Shaded wood, bridge pilings, tailwater riffles & spring-creek bends',
      },
      {
        species: 'Steelhead',
        likelihood: 'Seasonal',
        bestDates: 'Oct – Apr (Muskegon, Grand, Rogue, lower Kalamazoo)',
        bestTimeOfDay: 'Mid-morning to dusk',
        idealTempF: '38–52°F',
        holdingWater: 'Gravel runs below Croton Dam, Rockford Dam & 6th St. Dam',
      },
      {
        species: 'Rainbow Trout',
        likelihood: 'Seasonal',
        bestDates: 'Apr – Jun & Oct – Nov',
        bestTimeOfDay: 'Morning & midday riffles',
        idealTempF: '50–60°F',
        holdingWater: 'Fast riffle chutes & deep pocket water',
      },
      {
        species: 'Salmon (Chinook / Coho)',
        likelihood: 'Seasonal',
        bestDates: 'Sep – Oct (Lake Michigan tribs)',
        bestTimeOfDay: 'Dawn',
        idealTempF: '50–58°F',
        holdingWater: 'Dam tailwaters & deep bends',
      },
    ],
    topFlies: [
      'Trout: Tan Caddis (#14–16), BWO (#18), Hare’s Ear/Pheasant Tail nymphs, Olive Woolly Buggers, Crayfish & Hopper/Ants',
      'Steelhead: Egg patterns, Stoneflies (#8–10), Fry/Sculpin streamers',
    ],
    topBaitsOrLures: [
      'Panther Martin / Rooster Tail inline spinners (#1–#2)',
      'Small crankbaits (Rapala F05/CD05) & marabou jigs',
      'Drifted nightcrawlers, waxworms, or spawn bags (in open-gear stretches)',
    ],
    primeLocations:
      'Tailwaters immediately below dams (Croton, Rockford, Allegan) and shaded coldwater feeder creeks (Rogue, Spring Brook, Augusta Creek).',
    hiddenSpotTip:
      'In southern Michigan, summer mainstems warm quickly — turn on "Dams & Cold Feeders" to find cold groundwater feeder creeks and dam tailwaters where trout stay active all summer.',
  },
];

function buildGenericGuide(
  stream: StreamFeatureProperties,
  isFliesOnly: boolean
): StreamFieldGuide {
  const isType3Or4 = stream.regCode === 'Type 3' || stream.regCode === 'Type 4';
  const isBtra = stream.regCode === 'BTRA';
  const isNorthern = stream.centerLat >= 44.0;
  const isUP = stream.centerLat >= 45.6;

  const species: SpeciesGuideEntry[] = [
    {
      species: isUP || isBtra ? 'Brook Trout' : 'Brown Trout',
      likelihood: 'Primary',
      bestDates: isType3Or4 ? 'Year-round (Peak: May–Jun & Oct)' : 'Last Sat in Apr – Sep 30',
      bestTimeOfDay: 'First light (6–9 AM) & last 2 hours before dark',
      idealTempF: isUP || isBtra ? '48–58°F' : '52–62°F',
      holdingWater: 'Undercut banks, woody debris, riffle-to-pool transitions & shaded bends',
    },
    {
      species: isUP || isBtra ? 'Brown Trout' : 'Brook Trout',
      likelihood: isBtra ? 'Bonus' : 'Primary',
      bestDates: 'May – Sep',
      bestTimeOfDay: 'Cool mornings & overcast afternoons',
      idealTempF: '48–58°F',
      holdingWater: 'Headwater spring seeps, gravel runs & cold feeder mouths',
    },
    {
      species: 'Rainbow Trout',
      likelihood: 'Bonus',
      bestDates: 'May – Oct',
      bestTimeOfDay: 'Midday oxygenated riffles',
      idealTempF: '52–60°F',
      holdingWater: 'Faster runs, pocket water & dam tailwaters',
    },
  ];

  if (isType3Or4) {
    species.push(
      {
        species: 'Steelhead',
        likelihood: 'Seasonal',
        bestDates: 'Oct – Dec & Mar – May (if connected to Great Lakes)',
        bestTimeOfDay: 'Mid-morning to late afternoon in cold water',
        idealTempF: '38–52°F',
        holdingWater: 'Gravel tailouts, deep outside bends & first barrier dam pools',
      },
      {
        species: 'Salmon (Chinook / Coho)',
        likelihood: 'Seasonal',
        bestDates: 'Sep – Oct (Great Lakes tributaries)',
        bestTimeOfDay: 'Dawn & dusk',
        idealTempF: '50–58°F',
        holdingWater: 'Deep staging holes & gravel spawning flats',
      }
    );
  }

  return {
    summary: isUP
      ? 'Upper Peninsula coldwater stream — tannin-stained groundwater & cedar-swamp hydrology favoring native brook trout and migratory Great Lakes runs where open.'
      : isNorthern
        ? 'Northern Michigan coldwater trout stream — sand/gravel bottom, woody cover, and reliable spring-through-fall mayfly and caddis hatches.'
        : 'Southern/mid-Michigan designated trout stream — groundwater-cooled reach where shade, spring seeps, and morning hours are key.',
    accessStyle: isType3Or4
      ? 'Wadeable in upper/mid reaches; drift boat or kayak on wider lower sections.'
      : 'Primarily walk-in wading or bank fishing from public crossings & state/federal land.',
    species,
    topFlies: [
      'Spring: Blue-Winged Olives (#16–20), Hendricksons (#14), Black Stoneflies (#12–14)',
      'Summer: Elk Hair Caddis (#14–16), Parachute Adams (#14–16), Sulphurs, Ants/Beetles/Hoppers',
      'Fall/Winter: Olive/Black Woolly Buggers (#6–10), Sculpins, Pheasant Tail & Hare’s Ear nymphs',
    ],
    topBaitsOrLures: isFliesOnly
      ? ['Artificial flies only on Gear Restricted stretches — no live/scented bait or multi-hook lures.']
      : [
          'Inline spinners: #1–#2 Panther Martin (black/gold) or Mepps Aglia',
          'Small floating/countdown minnow plugs (Rapala F05/CD05)',
          'Live worms, leaf worms, or waxworms drifted naturally through bends (where legal)',
        ],
    isFliesOnly,
    primeLocations:
      'Focus on outside river bends with overhanging brush, bridge-scour pools just below crossings, and the oxygenated tailouts of riffles.',
    hiddenSpotTip:
      'Enable "Dams & Cold Feeders" in Filters/Layers to spot unlisted cold-water feeder creeks and dam tailwaters — trout congregate at cold-water tributary inflows whenever mainstem temps climb.',
    tempVerdict: null,
  };
}

export function getStreamFieldGuide(
  stream: StreamFeatureProperties,
  gauge: UsgsGaugeReading | null
): StreamFieldGuide {
  const isFliesOnly = stream.regCode === 'GR';
  const searchKey = `${stream.name} ${stream.watershed}`;
  const preset = WATERSHED_PRESETS.find((p) => p.match.test(searchKey));
  const base: StreamFieldGuide = preset
    ? {
        summary: preset.summary,
        accessStyle: preset.accessStyle,
        species: preset.species,
        topFlies: preset.topFlies,
        topBaitsOrLures: isFliesOnly
          ? ['Artificial flies only on Gear Restricted stretches — no live bait or spinners permitted.']
          : preset.topBaitsOrLures,
        isFliesOnly,
        primeLocations: preset.primeLocations,
        hiddenSpotTip: preset.hiddenSpotTip,
        tempVerdict: null,
      }
    : buildGenericGuide(stream, isFliesOnly);

  return {
    ...base,
    tempVerdict: evaluateWaterTemp(gauge?.waterTempF),
  };
}
