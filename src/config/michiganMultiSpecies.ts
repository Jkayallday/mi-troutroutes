import type {
  GeoJsonFeatureCollection,
  MultiSpeciesFilterState,
  MultiSpeciesHotspotProperties,
  MultiSpeciesId,
  StreamFeatureProperties,
  TacklePreference,
  WaterbodySizeFilter,
} from '../types/trout';

export interface MultiSpeciesMeta {
  id: MultiSpeciesId;
  label: string;
  shortLabel: string;
  color: string;
  darkColor: string;
  symbolId: string;
  masterAnglerMinIn: string;
  idealTempF: string;
  primaryRigs: string[];
}

export const ALL_MULTI_SPECIES: MultiSpeciesId[] = [
  'pike',
  'bass',
  'catfish',
  'perch',
  'crappie',
];

export const TACKLE_PREFERENCE_OPTIONS: {
  id: TacklePreference;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'all', label: 'All Tackle', shortLabel: 'All' },
  { id: 'live_bait', label: 'Live Bait & Rigs', shortLabel: 'Live Bait' },
  { id: 'lures', label: 'Lures & Spinners', shortLabel: 'Lures' },
  { id: 'fly', label: 'Fly Tackle', shortLabel: 'Fly' },
];

export const WATERBODY_FILTER_OPTIONS: {
  id: WaterbodySizeFilter;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'all', label: 'All Waters', shortLabel: 'All' },
  { id: 'hidden_creeks', label: 'Hidden Creeks & Floodings', shortLabel: 'Creeks & Sloughs' },
  { id: 'major_rivers', label: 'Major Rivers & Flowages', shortLabel: 'Major Rivers' },
];

export const DEFAULT_MULTI_SPECIES_FILTER: MultiSpeciesFilterState = {
  enabled: false,
  species: [...ALL_MULTI_SPECIES],
  trophyPikeOnly: false,
  tacklePreference: 'all',
  waterbodyFilter: 'all',
};

export const MULTI_SPECIES_META: Record<MultiSpeciesId, MultiSpeciesMeta> = {
  pike: {
    id: 'pike',
    label: 'Northern Pike',
    shortLabel: 'Pike',
    color: '#15803d',
    darkColor: '#4ade80',
    symbolId: 'sym-pike',
    masterAnglerMinIn: '36" (MI DNR Master Angler)',
    idealTempF: '50–68°F',
    primaryRigs: [
      'Quick-Strike Sucker Rig: 6"–10" live white sucker on twin #2–#4 trebles with 12"–18" 40–60 lb titanium/wire or 80 lb fluorocarbon leader under a large slip-float.',
      'Heavy Casting Setup: 7\'–7\'6" MH/H rod, 30–50 lb braid + 12" 60–80 lb fluoro or wire leader for #5 Mepps, 5/8 oz Daredevle spoons, 6" Husky Jerks, and 6"–8" soft swimbaits.',
    ],
  },
  bass: {
    id: 'bass',
    label: 'Smallmouth & Largemouth Bass',
    shortLabel: 'Bass',
    color: '#0369a1',
    darkColor: '#38bdf8',
    symbolId: 'sym-bass',
    masterAnglerMinIn: '20" Smallmouth / 22" Largemouth',
    idealTempF: '62–76°F',
    primaryRigs: [
      'River Smallmouth Ned / Tube Rig: 1/8–1/4 oz mushroom head or internal tube jig (green pumpkin / craw) on 8–10 lb fluoro leader drifted through rock/gravel seams.',
      'Texas-Rigged Soft Plastic / Chatterbait: 3/8 oz bladed jig or weightless Senko pitched into slack-water wood, eddies, and impoundment weed edges.',
    ],
  },
  catfish: {
    id: 'catfish',
    label: 'Channel & Flathead Catfish',
    shortLabel: 'Catfish',
    color: '#92400e',
    darkColor: '#fbbf24',
    symbolId: 'sym-catfish',
    masterAnglerMinIn: '29" Channel / 35" Flathead',
    idealTempF: '68–82°F',
    primaryRigs: [
      'Carolina / Slip-Sinker River Rig: 1–3 oz no-roll sinker above a barrel swivel + 18"–24" 30–50 lb mono leader to a 5/0–8/0 circle hook (fresh cut sucker/shad for channels; live bluegill/chub for flatheads).',
      'Santee Cooper Float Rig: Pegged 2"–3" cigar float 4" above circle hook to suspend cutbait or live bait just off snaggy river timber.',
    ],
  },
  perch: {
    id: 'perch',
    label: 'Yellow Perch',
    shortLabel: 'Perch',
    color: '#b45309',
    darkColor: '#facc15',
    symbolId: 'sym-perch',
    masterAnglerMinIn: '14" (MI DNR Master Angler)',
    idealTempF: '58–70°F',
    primaryRigs: [
      'Perch Drop-Shot / Two-Hook Spreader: 1/4–3/8 oz bell sinker on bottom with #6–#8 gold/red light-wire hooks tipped with emerald shiners or fathead minnows.',
      'Light Slip-Bobber or 1/16 oz Jig: Small minnow or wigglers suspended 6"–12" off sand/weed transitions near river mouths and bays.',
    ],
  },
  crappie: {
    id: 'crappie',
    label: 'Black & White Crappie',
    shortLabel: 'Crappie',
    color: '#0f766e',
    darkColor: '#2dd4bf',
    symbolId: 'sym-crappie',
    masterAnglerMinIn: '14" (MI DNR Master Angler)',
    idealTempF: '58–72°F',
    primaryRigs: [
      'Slip-Bobber Minnow Rig: 4–6 lb mono, #6 light-wire Aberdeen hook + tiny split-shot 10" above hook, suspending a crappie minnow over submerged brushpiles & bayou timber.',
      '1/32–1/16 oz Tube / Hair Jig: Chartreuse-white or monkey-milk plastic pitched and slow-swum along oxbow laydowns and impoundment stumps.',
    ],
  },
};

export interface RiverSpeciesProfile {
  species: MultiSpeciesId;
  abundance: 'Trophy / Prime' | 'Strong' | 'Seasonal / Lower Reach';
  bestLocations: string;
  bestMonths: string;
  liveBait: string;
  lures: string;
  flyTackle: string;
  liveBaitRig: string;
  lureRig: string;
  flyRig: string;
  /** Summary text formatted according to the active tacklePreference */
  baitsAndLures: string;
  recommendedRig: string;
}

export interface RiverMultiSpeciesGuide {
  riverContext: string;
  isTrophyPikeWater: boolean;
  trophyPikeNote: string | null;
  isGearRestrictedTroutReach: boolean;
  tacklePreference: TacklePreference;
  speciesProfiles: RiverSpeciesProfile[];
  sourceNote: string;
}

interface RawHotspotSeed {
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
  bestLocations: string;
  bestSeasons: string;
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

function hydrateHotspot(seed: RawHotspotSeed): MultiSpeciesHotspotProperties {
  return {
    ...seed,
    speciesCsv: seed.species.join(','),
    baits: `Live: ${seed.liveBait} | Lures: ${seed.lures}`,
    rigs: `Live Rig: ${seed.liveBaitRig} | Lure Rig: ${seed.lureRig}`,
  };
}

/**
 * 34 Researched Michigan Multi-Species Hotspots — covering both major rivers/impoundments
 * AND lesser-known small streams, creeks, sloughs, and DNR floodings across Michigan.
 * Grounded in Michigan DNR Master Angler records, MDNR Status of the Fishery reports,
 * MDNR Fisheries Assessments, and MDNR Weekly Fishing Reports.
 */
const RAW_MULTISPECIES_HOTSPOTS: RawHotspotSeed[] = [
  // ============================================================================
  // MAJOR MICHIGAN RIVERS & IMPOUNDMENTS (15)
  // ============================================================================
  {
    id: 'ms-stmarys-pike',
    name: 'St. Marys River (Ashmun & Munuscong Bays)',
    river: 'St. Marys River',
    county: 'Chippewa',
    region: 'Upper Peninsula',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Premier MI DNR Master Angler 40"+ northern pike river; huge weedbeds & cold Great Lakes forage produce 15–22+ lb gators.',
    species: ['pike', 'perch', 'bass'],
    bestLocations:
      'Ashmun Bay, Munuscong River mouth, Raber Bay weed edges, and drop-offs near Sugar & Neebish islands.',
    bestSeasons: 'May–Jun (post-spawn weedlines) & Sep–Nov (massive fall feed)',
    liveBait: '6"–9" live white suckers, large golden shiners (pike); emerald shiners & wigglers (perch).',
    lures: '#5 Mepps Bucktails, large Husky Jerks/X-Raps, 1 oz red/white Daredevle spoons, 6"–8" swimbaits.',
    flyTackle: '7"–9" articulated Flashabou deceivers, Bunny Leeches & Bufords (white/chartreuse, perch).',
    liveBaitRig: 'Quick-strike sucker rig under heavy slip-float (50 lb braid + 18" 80 lb fluoro/wire leader).',
    lureRig: '7\'6" H casting rod, 40–50 lb braid + 12" titanium leader for spoons, jerkbaits & bucktails.',
    flyRig: '9–10 wt fly rod, intermediate sink-tip line + 12" 30 lb knotable wire bite tippet.',
    accessTip: 'Public launches at Ashmun Bay Park, Brimley State Park, Munuscong River DNR BAS, and Raber Township Park.',
    sourceAttribution: 'MI DNR Master Angler & Eastern UP Fisheries Reports',
    lat: 46.2215,
    lng: -84.2455,
  },
  {
    id: 'ms-baydenoc-delta-pike',
    name: 'Little & Big Bay de Noc · Rapid & Escanaba Mouths',
    river: 'Escanaba / Rapid River & Bay de Noc',
    county: 'Delta',
    region: 'Upper Peninsula',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Site of Michigan’s 2025 #1 Master Angler Northern Pike (48 inches, Delta County) — vast weedlines & river-mouth drop-offs.',
    species: ['pike', 'perch', 'bass'],
    bestLocations:
      'Rapid River & Kipling shorelines, Ogontz & Martin Bays, Escanaba River mouth flats, and Nahma/Fayette drop-offs.',
    bestSeasons: 'May–Jun, Sep–Nov, and first/late ice on tip-ups',
    liveBait: 'Large golden shiners & 7"–9" suckers (pike); emerald shiners & minnows (jumbo perch).',
    lures: '6"–8" paddle-tail swimbaits, Johnson Silver Minnow, big rattling crankbaits, 1/4 oz blade baits.',
    flyTackle: '6"–8" synthetic baitfish streamers (alewife/perch) & weighted Clouser Minnows for flats.',
    liveBaitRig: 'Quick-strike live-bait rig with wire/heavy fluoro leader; two-hook perch spreader on sand edges.',
    lureRig: 'MH/H casting setup with 40 lb braid + 12" wire leader; 1/4 oz drop-shot rig for river-mouth perch.',
    flyRig: '9 wt rod + floating/intermediate line with 30 lb wire shock tippet for weedline pike.',
    accessTip: 'DNR launches at Kipling, Rapid River, Escanaba Municipal Marina, and Nahma.',
    sourceAttribution: 'MI DNR 2025 Master Angler Report & Northern Lake Michigan Unit',
    lat: 45.8895,
    lng: -86.9685,
  },
  {
    id: 'ms-tahquamenon-pike',
    name: 'Tahquamenon River (Lower Falls to Mouth)',
    river: 'Tahquamenon River',
    county: 'Luce / Chippewa',
    region: 'Upper Peninsula',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Documented 40"+ northern pike & muskellunge water in dark tannin river bends, submerged logs, and river-mouth bays.',
    species: ['pike', 'bass', 'perch'],
    bestLocations:
      'Slow oxbow bends below Lower Falls, Rivermouth State Park sloughs, and timber-lined channel edges.',
    bestSeasons: 'May–Jun & Sep–Oct (peak trophy predator window)',
    liveBait: '6"–8" live suckers & chubs (pike); nightcrawlers & minnows (perch/smallmouth).',
    lures: '6" Husky Jerk / Jointed Rapala J13 (firetiger/perch), 3/4 oz white/chartreuse spinnerbaits, weedless spoons.',
    flyTackle: 'Bright firetiger/chartreuse & black-red 6" pike bunnies for dark tannin visibility.',
    liveBaitRig: 'Slip-float quick-strike sucker rig drifted along 8–14 ft dark-water outside bends.',
    lureRig: 'MH casting rod, 40 lb braid + 12" steel/titanium leader; slow-trolled jointed minnows.',
    flyRig: '8–9 wt rod, sink-tip line + 25–30 lb knotable wire bite tippet.',
    accessTip: 'Tahquamenon Falls State Park Rivermouth Boat Launch (Rec Passport).',
    sourceAttribution: 'MI DNR Eastern UP Fisheries Surveys & Angler Reports',
    lat: 46.5565,
    lng: -85.0345,
  },
  {
    id: 'ms-menominee-multispecies',
    name: 'Menominee River Impoundments & Hattie St. Reach',
    river: 'Menominee River',
    county: 'Menominee / Dickinson',
    region: 'Upper Peninsula',
    waterbodyCategory: 'major_river',
    primarySpecies: 'bass',
    isTrophyPike: true,
    trophyRecordNote:
      'Premier UP river for trophy 2–4 lb smallmouth bass plus 36"–42" northern pike and walleye across power-company flowages.',
    species: ['pike', 'bass', 'catfish', 'crappie', 'perch'],
    bestLocations:
      'Below Hattie Street Dam, Chalk Hills & Grand Rapids flowages, and Michigamme/Brule confluence eddies.',
    bestSeasons: 'May–Oct (Peak smallmouth Jun–Sep; trophy pike May & Oct)',
    liveBait: 'Live suckers & chubs (pike); nightcrawlers & leeches (smallmouth); cut sucker (channel cats).',
    lures: 'Green-pumpkin tubes & Ned rigs (smallmouth); large spinnerbaits & bucktails (pike); crankbaits.',
    flyTackle: 'Olive/rust crayfish patterns & poppers (smallmouth); 6" white/perch pike streamers.',
    liveBaitRig: 'Quick-strike sucker rig in flowage bays; 1–2 oz slip-sinker Carolina rig below Hattie St. Dam.',
    lureRig: '1/4 oz tube jig on 8 lb fluoro for rock seams; 50 lb braid + wire leader for big flowage pike.',
    flyRig: '7 wt rod for river smallmouth crayfish/poppers; 9 wt + wire tippet for flowage pike.',
    accessTip: 'Public utility & DNR launches below Hattie St. Dam, Stephenson, and Piers Gorge/Quinnesec.',
    sourceAttribution: 'MI DNR / WI DNR Border Waters Fisheries Management',
    lat: 45.1068,
    lng: -87.6305,
  },
  {
    id: 'ms-croton-muskegon-pike',
    name: 'Croton Dam Pond & Muskegon River Backwaters',
    river: 'Muskegon River',
    county: 'Newaygo',
    region: 'West / Central',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      '1,380-acre Muskegon River impoundment packed with white & redhorse suckers — famous MI DNR Master Angler trophy pike factory.',
    species: ['pike', 'bass', 'catfish', 'crappie', 'perch'],
    bestLocations:
      'Croton Pond stump flats & Little Muskegon arm, Hardy Pond weed breaks, and lower Muskegon bayous near Bridgeton & Muskegon Lake.',
    bestSeasons: 'May–Jun & Sep–Nov (open water) + Jan–Feb tip-ups',
    liveBait: '6"–9" live white suckers/chubs (pike); cut sucker/shad (catfish); crappie minnows (bayous).',
    lures: '1 oz Daredevle spoons, suspending jerkbaits, white spinnerbaits; crawdad tubes for river smallmouth.',
    flyTackle: 'White/silver sucker-imitation streamers (6"–8") for pike; olive sculpin/crayfish flies for smallmouth.',
    liveBaitRig: 'Quick-strike sucker rig with 60–80 lb fluoro leader; Carolina slip-sinker rig below Croton Dam for cats.',
    lureRig: 'MH casting rod + 12" wire leader on stump flats; 1/8–1/4 oz Ned/tube jig on 8 lb fluoro for bass.',
    flyRig: '8–9 wt fly rod + sink-tip & wire bite guard on Croton stump edges; 7 wt floating line below dam.',
    accessTip: 'Public launches in Croton Village, Pine Street, Thornapple, and Bridgeton DNR BAS.',
    sourceAttribution: 'MI DNR Master Angler Database & Central Lake Michigan Unit',
    lat: 43.4388,
    lng: -85.6642,
  },
  {
    id: 'ms-ausable-impoundments-pike',
    name: 'Au Sable Impoundments (Alcona, Cooke & Foote Ponds)',
    river: 'Au Sable River',
    county: 'Alcona / Iosco',
    region: 'Northern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Fertile river-fed flowages below Mio hold massive northern pike, smallmouth bass, walleye, and channel catfish below Foote Dam.',
    species: ['pike', 'bass', 'catfish', 'perch', 'crappie'],
    bestLocations:
      'Alcona & Cooke Pond flooded timber/weed flats, Foote Pond bayous, and lower river below Foote Dam (channel cats & smallmouth).',
    bestSeasons: 'May–Oct (midsummer flow keeps flowages cooler and more active than natural lakes)',
    liveBait: 'Live suckers/shiners (pike); nightcrawlers & fresh cutbait (lower river channel cats); minnows (perch).',
    lures: 'White/chartreuse spinnerbaits, 5/8 oz Daredevles, crawfish crankbaits & green-pumpkin tubes.',
    flyTackle: '6" white/chartreuse pike streamers, Clouser Minnows & Boogle Bug poppers along flooded wood.',
    liveBaitRig: 'Slip-float quick-strike rig along flooded river channel edges; 1–2 oz Carolina rig below Foote Dam.',
    lureRig: 'Wire-leader casting/trolling rig for pike; 1/8–1/4 oz Ned/tube rigs for flowage smallmouth.',
    flyRig: '8 wt rod + intermediate line & 25 lb wire tippet for flowage timber pike.',
    accessTip: 'USFS & Consumers Energy public launches at Alcona Dam, Cooke Dam, and Foote Site Park.',
    sourceAttribution: 'MI DNR Northern Lake Huron Management Unit',
    lat: 44.4512,
    lng: -83.4895,
  },
  {
    id: 'ms-manistee-hodenpyl-tippy',
    name: 'Hodenpyl Pond & Tippy Dam Backwaters',
    river: 'Manistee River',
    county: 'Wexford / Manistee',
    region: 'Northern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Deep flooded river channels and weedy backwaters produce Master Angler 36"–42" northern pike alongside walleye, smallmouth, and slab crappie.',
    species: ['pike', 'bass', 'crappie', 'perch'],
    bestLocations:
      'Hodenpyl Pond submerged stumps & creek arms, Tippy Pond weed bays, and Manistee Lake mouth flats.',
    bestSeasons: 'May–Jun & Sep–Nov (pike/crappie); Jun–Sep (smallmouth)',
    liveBait: 'Live white suckers (pike); live crappie minnows & wigglers (slab crappie/perch).',
    lures: '6" swimbaits, Suspending X-Raps, 1/16 oz chartreuse/white crappie tubes & hair jigs.',
    flyTackle: '6" perch/shiner streamers for pike; #10–#12 marabou micro-jigs & Woolly Buggers for crappie.',
    liveBaitRig: 'Slip-bobber + quick-strike sucker rig on channel drop-offs; ultralight slip-bobber minnow rig in brushy coves.',
    lureRig: 'MH casting rod + 60 lb fluoro leader for jerkbaits; UL spinning rod (4 lb mono) for crappie jigs.',
    flyRig: '8–9 wt + wire tippet for pike bays; 4–5 wt floating line for brushpile crappie.',
    accessTip: 'DNR/USFS launches at Hodenpyl Dam, Red Bridge (Coates Hwy), and Tippy Dam.',
    sourceAttribution: 'MI DNR Status of the Fishery Report 2012-137 (Hodenpyl Pond)',
    lat: 44.3612,
    lng: -85.8264,
  },
  {
    id: 'ms-grand-river-bayous',
    name: 'Grand River Bayous & Lower Reach (GR to Grand Haven)',
    river: 'Grand River',
    county: 'Ottawa / Kent',
    region: 'West / Central',
    waterbodyCategory: 'major_river',
    primarySpecies: 'catfish',
    isTrophyPike: true,
    trophyRecordNote:
      'Massive warmwater river system — trophy flathead & channel catfish, big bayou northern pike, smallmouth bass, crappie, and spring perch.',
    species: ['pike', 'bass', 'catfish', 'crappie', 'perch'],
    bestLocations:
      'Eastmanville Bayou, Stearns & Pottawattomie Bayous (pike/crappie/perch), 6th St. Dam tailwater & deep outside logjam bends (flatheads/smallmouth).',
    bestSeasons: 'Apr–Jun (crappie/pike/smallmouth), Jun–Sep (flathead/channel catfish nights), Oct–Nov (fall pike)',
    liveBait: 'Live bluegill/creek chubs (flatheads); cut sucker/shad (channels); live suckers (pike); minnows (crappie).',
    lures: 'White spinnerbaits, 3/8 oz chatterbaits, green-pumpkin tubes, 1/16 oz Bobby Garland crappie jigs.',
    flyTackle: '5"–6" white deceivers in bayous (pike); crayfish streamers & poppers around GR bridge pilings.',
    liveBaitRig: 'Santee Cooper or Carolina 2–3 oz no-roll sinker rig with 7/0 circle hook (flatheads); slip-bobber minnow rigs (crappie).',
    lureRig: 'MH baitcaster + 40 lb braid for bayou spinnerbaits; UL spinning rod for oxbow crappie plastics.',
    flyRig: '7–8 wt rod + floating line for bayou pike & river smallmouth.',
    accessTip: 'DNR & Ottawa County launches at Eastmanville Bayou, Riverside Park (GR), Conner Bayou, and Harbor Island.',
    sourceAttribution: 'MI DNR Grand River Assessment & Weekly Fishing Reports',
    lat: 43.0168,
    lng: -86.0172,
  },
  {
    id: 'ms-stjoseph-flathead-multi',
    name: 'St. Joseph River (Berrien Springs to Mouth)',
    river: 'St. Joseph River',
    county: 'Berrien / St. Joseph',
    region: 'Southern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'catfish',
    isTrophyPike: false,
    trophyRecordNote:
      'Home to Michigan’s 2025 #1 Master Angler Flathead Catfish (47.80 inches, Berrien County) plus strong channel catfish, smallmouth & backwater pike.',
    species: ['catfish', 'bass', 'pike', 'crappie', 'perch'],
    bestLocations:
      'Deep timber holes below Berrien Springs & Buchanan dams (trophy flatheads), rocky runs (smallmouth), and slack oxbow pockets (pike/crappie).',
    bestSeasons: 'May–Sep (flathead & channel catfish peak at dusk/night); Apr–Oct (smallmouth)',
    liveBait: 'Live bluegill, creek chubs or bullheads (trophy flatheads); cut shad/sucker & dipbait (channels).',
    lures: 'Crayfish tubes, Ned rigs, squarebill crankbaits (smallmouth); 1/2 oz spinnerbaits (backwater pike).',
    flyTackle: 'Weighted crayfish patterns, Game Changers & Boogle Bug poppers for summer smallmouth.',
    liveBaitRig: 'Heavy 8\' MH/H catfish rod, 50–65 lb braid, 2–4 oz no-roll slip-sinker Carolina rig with 8/0 circle hook.',
    lureRig: '1/4 oz tube/Ned rig on 8–10 lb fluoro for gravel runs; MH rod for squarebills around wood.',
    flyRig: '7 wt rod + floating line with 10–12 lb fluoro leader for smallmouth.',
    accessTip: 'Public launches at Jasper Dairy Rd, Shamrock Park (Berrien Springs), Niles, and St. Joseph Harbor.',
    sourceAttribution: 'MI DNR 2025 Master Angler Report (47.8" Flathead Catfish)',
    lat: 41.9465,
    lng: -86.3382,
  },
  {
    id: 'ms-kalamazoo-allegan',
    name: 'Kalamazoo River · Morrow Lake & Lake Allegan',
    river: 'Kalamazoo River',
    county: 'Allegan / Kalamazoo',
    region: 'Southern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'catfish',
    isTrophyPike: true,
    trophyRecordNote:
      'Proven big-water fishery for 30+ lb flathead & channel catfish, big northern pike in Morrow/Allegan weedbeds, smallmouth bass, and slab crappie.',
    species: ['pike', 'catfish', 'bass', 'crappie', 'perch'],
    bestLocations:
      'Below Allegan Dam (catfish & smallmouth), Morrow Lake stump flats & Swan Creek backwaters (pike & crappie), and Saugatuck lower bayous.',
    bestSeasons: 'Apr–Jun (crappie/pike), Jun–Sep (catfish & smallmouth), Sep–Nov (fall pike)',
    liveBait: 'Live bluegill/chubs & fresh cut sucker (catfish); live suckers (pike); crappie minnows.',
    lures: '1/2 oz chatterbaits, swimbaits & spinnerbaits (pike); 1/16 oz crappie jigs; Ned rigs (bass).',
    flyTackle: 'Large chartreuse/white pike streamers in Morrow flats; clousers & crayfish below Allegan Dam.',
    liveBaitRig: 'Carolina slip-sinker catfish rig (2–3 oz no-roll) in deep bends; slip-bobber minnow rig in Swan Creek.',
    lureRig: 'Wire-leader swimbait/chatterbait casting in Lake Allegan & Morrow flats.',
    flyRig: '8 wt rod + wire tippet for impoundment pike; 6–7 wt for river bass.',
    accessTip: 'DNR launches at Allegan Dam, Echo Point, Morrow Lake (River Oaks), and Saugatuck.',
    sourceAttribution: 'MI DNR Fisheries Special Report 35 (Kalamazoo River Assessment)',
    lat: 42.5678,
    lng: -85.9488,
  },
  {
    id: 'ms-tittabawassee-saginaw',
    name: 'Tittabawassee & Saginaw River System (Midland to Bay)',
    river: 'Tittabawassee / Saginaw River',
    county: 'Midland / Saginaw',
    region: 'West / Central',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'MI DNR-cited underutilized northern pike system rich in redhorse/white suckers, plus big channel catfish, smallmouth bass, and fall/spring perch.',
    species: ['pike', 'catfish', 'bass', 'perch', 'crappie'],
    bestLocations:
      'Free-flowing Tittabawassee rock runs (smallmouth), below Dow Dam & Zilwaukee Bridge (channel cats & walleye), and river-mouth bayous (pike/perch).',
    bestSeasons: 'Apr–Jun & Sep–Nov (pike/perch); Jun–Sep (smallmouth & channel catfish)',
    liveBait: 'Live suckers (pike); cut shad, shrimp & nightcrawlers (channel cats); emerald shiners (perch).',
    lures: 'White/chartreuse spinnerbaits, jointed minnows, crawdad crankbaits, 1/4 oz jig & twister tail.',
    flyTackle: '6" redhorse/sucker streamers for pike; olive Clousers & crayfish patterns on Tittabawassee cobble.',
    liveBaitRig: '1–2 oz slip-sinker catfish rig; perch two-hook spreader rig near Saginaw River mouth.',
    lureRig: 'MH casting rod + 12" wire leader for pike; 1/8–1/4 oz tube/Ned rig for smallmouth.',
    flyRig: '8 wt + wire tippet for bayou pike; 7 wt floating line for Tittabawassee smallmouth.',
    accessTip: 'Public access at Emerson Park (Midland), Caldwell Boat Launch, Wickes Park, and Bay City State Park.',
    sourceAttribution: 'MI DNR Southern Lake Huron Unit & Weekly Fishing Reports',
    lat: 43.5295,
    lng: -84.1135,
  },
  {
    id: 'ms-huron-river-impoundments',
    name: 'Huron River (Barton, Ford & Belleville Impoundments to Mouth)',
    river: 'Huron River',
    county: 'Washtenaw / Wayne',
    region: 'Southern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'bass',
    isTrophyPike: false,
    trophyRecordNote:
      'Premier SE Michigan smallmouth river with strong northern pike & crappie in impoundments and seasonal yellow perch runs at Lake Erie mouth.',
    species: ['bass', 'pike', 'crappie', 'perch', 'catfish'],
    bestLocations:
      'Dexter-to-Ann Arbor gravel riffles (smallmouth), Kent/Barton/Belleville Lake weedlines (pike & crappie), and Lake Erie mouth (yellow perch).',
    bestSeasons: 'May–Oct (smallmouth & pike); Apr–May & Oct (crappie & mouth perch)',
    liveBait: 'Emerald shiners & fathead minnows (perch/crappie); nightcrawlers & crawfish (bass/cats).',
    lures: 'Green-pumpkin Ned rigs, topwater poppers & Whopper Ploppers (smallmouth); inline spinners & chatterbaits (pike).',
    flyTackle: 'Clouser Minnows, NearNuff Crayfish, Boogle Bug poppers & white Hex/damselfly patterns.',
    liveBaitRig: 'Light slip-bobber minnow rig for impoundment crappie; two-hook perch spreader at Lake Erie mouth.',
    lureRig: '1/8 oz Ned rig on 8 lb fluoro for wading smallmouth; 30 lb braid + fluoro leader for impoundment pike.',
    flyRig: '6–7 wt floating line with 8–10 lb fluorocarbon leader for wading Dexter–Ann Arbor riffles.',
    accessTip: 'Metropark launches (Hudson Mills, Delhi, Lake Erie Metropark) and Belleville Lake DNR BAS.',
    sourceAttribution: 'MI DNR Huron River Assessment & Lake Erie Unit Reports',
    lat: 42.2045,
    lng: -83.4855,
  },
  {
    id: 'ms-fletcher-thunderbay-pike',
    name: 'Fletcher Pond & Thunder Bay River Impoundments',
    river: 'Thunder Bay River',
    county: 'Alpena / Montmorency',
    region: 'Northern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      '9,000-acre flooded timber impoundment on the South Branch Thunder Bay River — legendary northern pike, largemouth bass & slab crappie water.',
    species: ['pike', 'bass', 'crappie', 'perch'],
    bestLocations:
      'Flooded stump fields & old river channels of Fletcher Pond, plus 7th/9th Street Pond & Four Mile Dam impoundments.',
    bestSeasons: 'May–Jun & Sep–Oct (pike/bass/crappie)',
    liveBait: 'Live suckers/large shiners (pike); live crappie minnows & red worms (stump-field crappie).',
    lures: 'Weedless Johnson Silver Minnow spoons, 1/2 oz spinnerbaits, hollow-body frogs, 1/16 oz crappie jigs.',
    flyTackle: 'Weedguard Dahlberg Divers, large weedless pike bunnies & foam poppers over timber.',
    liveBaitRig: 'Slip-bobber minnow rig (#6 Aberdeen hook) around flooded stumps; quick-strike float rig on channel edges.',
    lureRig: '30–50 lb braid + 12" wire leader for weedless spoons & spinnerbaits through heavy timber.',
    flyRig: '8–9 wt floating line + weedguard flies & 25 lb knotable wire bite tippet.',
    accessTip: 'DNR & township launches on Fletcher Pond (Jack’s Landing / Hillman) and Alpena Ninth St. launch.',
    sourceAttribution: 'MI DNR Northern Lake Huron Management Unit',
    lat: 45.0165,
    lng: -83.8295,
  },
  {
    id: 'ms-inland-waterway-pike',
    name: 'Inland Waterway (Indian, Cheboygan & Black Rivers · Burt/Mullett)',
    river: 'Indian / Cheboygan / Black River',
    county: 'Cheboygan',
    region: 'Northern Lower',
    waterbodyCategory: 'major_river',
    primarySpecies: 'perch',
    isTrophyPike: true,
    trophyRecordNote:
      'Connected river-lake chain holding trophy 38"+ northern pike, jumbo yellow perch, walleye, and clear-water smallmouth bass.',
    species: ['pike', 'perch', 'bass', 'crappie'],
    bestLocations:
      'Indian River spread/weedbeds, Pigeon & Sturgeon River mouths entering Burt/Mullett Lakes, and Cheboygan River below the lock.',
    bestSeasons: 'May–Jun & Sep–Nov (trophy pike & jumbo perch)',
    liveBait: 'Emerald shiners & fatheads (jumbo perch); 6"–8" live suckers (trophy pike).',
    lures: 'Large suspending jerkbaits & #5 bucktails (pike); 3" goby/craw tubes (smallmouth); small jigging raps (perch).',
    flyTackle: 'Clear-water translucent baitfish streamers (pike/bass) & olive sculpin/goby flies.',
    liveBaitRig: 'Quick-strike sucker rig on river-mouth drop-offs; 1/4 oz drop-shot rig with shiner for deep channel perch.',
    lureRig: 'MH casting setup + 60 lb fluoro leader for clear-water pike; 8 lb fluoro spinning rod for smallmouth.',
    flyRig: '8 wt intermediate line + 12" 25 lb fluoro/wire shock tippet.',
    accessTip: 'DNR launches at Burt Lake State Park, Aloha State Park (Mullett), and Cheboygan River.',
    sourceAttribution: 'MI DNR Northern Lake Huron / Inland Waterway Surveys',
    lat: 45.4192,
    lng: -84.6115,
  },
  {
    id: 'ms-manistique-river-pike',
    name: 'Manistique River & Oxbow Backwaters',
    river: 'Manistique River',
    county: 'Schoolcraft',
    region: 'Upper Peninsula',
    waterbodyCategory: 'major_river',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Remote dark-water UP river with miles of quiet oxbow sloughs holding 36"–42" northern pike, walleye, and smallmouth bass.',
    species: ['pike', 'bass', 'perch'],
    bestLocations:
      'Oxbow bayous between Germfask and Mead Creek, Seney Wildlife Refuge boundary reaches, and lower river above Manistique dam.',
    bestSeasons: 'May–Jun & Sep–Oct',
    liveBait: 'Live suckers & creek chubs (pike); nightcrawlers & minnows (smallmouth/perch).',
    lures: 'Firetiger/gold Husky Jerks, #4–#5 Mepps spinners, weedless spoons, crawfish crankbaits.',
    flyTackle: 'Bright firetiger/gold 5"–7" pike streamers & black Woolly Buggers in dark tannin bends.',
    liveBaitRig: 'Slip-float sucker rig parked at oxbow mouths and logjam eddies.',
    lureRig: 'MH casting rod with 30 lb braid + steel/titanium leader for timber-lined oxbows.',
    flyRig: '8 wt sink-tip + 25 lb knotable wire tippet.',
    accessTip: 'DNR launches at Mead Creek State Forest Campground, Germfask, and Manistique.',
    sourceAttribution: 'MI DNR Northern Lake Michigan / UP Fisheries Unit',
    lat: 46.1545,
    lng: -86.0545,
  },

  // ============================================================================
  // LESSER-KNOWN MICHIGAN SMALL STREAMS, CREEKS, FLOODINGS & SLOUGHS (19)
  // ============================================================================
  {
    id: 'ms-portage-river-jackson',
    name: 'Portage River & Little Portage Creek (Jackson Co.)',
    river: 'Portage River (Grand Trib)',
    county: 'Jackson',
    region: 'Southern Lower',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'pike',
    isTrophyPike: false,
    trophyRecordNote:
      'Quiet 16-mile warmwater Grand River tributary explicitly noted by MI anglers as teeming with northern pike, plus creek smallmouth, crappie & channel cats.',
    species: ['pike', 'bass', 'crappie', 'catfish'],
    bestLocations:
      'Bridge crossings & marshy bends from Munith/Waterloo Rec Area down to Portage River confluence with the Grand River north of Jackson.',
    bestSeasons: 'Apr–Jun (creek pike & crappie) & Jul–Oct (bass & fall pike)',
    liveBait: '4"–6" creek chubs or large shiners (pike); crappie minnows (brushy holes); nightcrawlers (catfish).',
    lures: '#3–#4 Mepps Aglia, 3/8 oz white spinnerbaits, 1/8 oz Ned rigs, 1/16 oz chartreuse crappie jigs.',
    flyTackle: '4"–5" white/olive Clouser Minnows, Woolly Buggers & small pike bunnies on wire tippet.',
    liveBaitRig: 'Light slip-float + 12" 20 lb wire leader with #4 treble/circle hook for creek chubs in marsh bends.',
    lureRig: '6\'6" M spinning rod, 15–20 lb braid + 10" 30–40 lb fluoro leader for tight creek casting.',
    flyRig: '6–7 wt rod + floating line with 15 lb knotable wire tippet for wading/kayaking narrow bends.',
    accessTip: 'Public kayak/wade access via Waterloo Recreation Area & Jackson County road bridges (Hawkins Rd, Portage Rd).',
    sourceAttribution: 'MI DNR Grand River Basin Assessment & Jackson County Field Reports',
    lat: 42.3265,
    lng: -84.3545,
  },
  {
    id: 'ms-dead-stream-flooding',
    name: 'Dead Stream Flooding & Reedsburg Dam (Muskegon Headwaters)',
    river: 'Dead Stream / Upper Muskegon River',
    county: 'Roscommon / Missaukee',
    region: 'Northern Lower',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      '567-acre quiet MI DNR wildlife flooding on the Muskegon headwaters — sleeper water for big northern pike, largemouth/smallmouth bass, crappie & yellow perch.',
    species: ['pike', 'bass', 'crappie', 'perch', 'catfish'],
    bestLocations:
      'Reedsburg Dam spillway & flooded cedar stump channels, Dead Stream marsh cuts, and shallow backwater pockets.',
    bestSeasons: 'May–Jun (pike/crappie/bass) & Sep–Oct (fall pike)',
    liveBait: '5"–7" live suckers & golden shiners (pike); crappie minnows & waxworms (panfish); crawlers (bullheads/cats).',
    lures: 'Weedless Johnson Silver Minnow, 3/8 oz buzzbaits & hollow frogs, wacky Senkos, 1/16 oz hair jigs.',
    flyTackle: 'Weedguard foam frogs/divers, 5" chartreuse pike flies & #10 olive buggers around stumps.',
    liveBaitRig: 'Slip-bobber + wire leader over stump channels; ultralight slip-bobber minnow rig in flooded brush.',
    lureRig: '30 lb braid + 10" titanium leader for casting weedless spoons & spinnerbaits through cedar stumps.',
    flyRig: '7–8 wt floating line + weedguard streamers for kayak/canoe casting.',
    accessTip: 'DNR Boating Access Site & State Forest Campground right at Reedsburg Dam (west of Houghton Lake).',
    sourceAttribution: 'MI DNR Wildlife Flooding & Muskegon River Headwaters Fisheries Reports',
    lat: 44.3618,
    lng: -84.8812,
  },
  {
    id: 'ms-blind-sucker-flooding',
    name: 'Blind Sucker Flooding & Blind Sucker River (UP)',
    river: 'Blind Sucker River',
    county: 'Luce',
    region: 'Upper Peninsula',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'MI DNR Status of the Fishery report documents northern pike at 39% of catch biomass (protected slot limit grows big pike) plus jumbo yellow perch & panfish.',
    species: ['pike', 'perch', 'crappie'],
    bestLocations:
      'Old flooded Blind Sucker River channel, eastern dam spillway bay, and submerged timber edges near State Forest Campgrounds #1 & #2.',
    bestSeasons: 'May–Jun & Sep–Oct (low-pressure UP wilderness paddle)',
    liveBait: '5"–7" suckers & large fatheads (pike); small minnows & nightcrawler pieces (yellow perch).',
    lures: 'Red/white 1/2 oz Daredevles, #4 Mepps spinners, weedless spoons, 1/16 oz perch jigs.',
    flyTackle: '5"–6" red-and-white or perch-pattern pike bunnies & weighted leech patterns.',
    liveBaitRig: 'Slip-bobber quick-strike rig along the old creek channel; light slip-bobber minnow rig for perch.',
    lureRig: 'M/MH spinning or casting rod, 20–30 lb braid + 12" wire leader for snag-heavy timber.',
    flyRig: '8 wt floating line + 20 lb wire bite tippet from canoe/kayak.',
    accessTip: 'DNR Boat Launch & two Lake Superior State Forest Campgrounds (#1 & #2) off H-58 / County Rd 410.',
    sourceAttribution: 'MI DNR Status of the Fishery Resource Report (Blind Sucker Flooding)',
    lat: 46.6635,
    lng: -85.6625,
  },
  {
    id: 'ms-dollarville-flooding',
    name: 'Dollarville Flooding (Upper Tahquamenon Headwaters)',
    river: 'Upper Tahquamenon River',
    county: 'Luce',
    region: 'Upper Peninsula',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'MI DNR-cited shallow wilderness flooding west of Newberry packed with northern pike, muskellunge, yellow perch & crappie — far quieter than Lower Falls.',
    species: ['pike', 'perch', 'crappie'],
    bestLocations:
      'Dollarville Dam tailwater & upstream flooded timber flats, weeded creek inlets, and old river bends.',
    bestSeasons: 'May–Jun & Sep–Oct',
    liveBait: 'Live suckers/shiners (pike); fathead minnows & worms (perch/crappie).',
    lures: 'Weedless spoons, 3/8 oz white/chartreuse spinnerbaits, jointed minnows, small crappie tubes.',
    flyTackle: '6" bright chartreuse/orange pike streamers & surface divers over shallow timber.',
    liveBaitRig: 'Shallow slip-float sucker rig with wire leader; ultralight bobber rig near timber.',
    lureRig: '30 lb braid + wire leader on MH rod to horse pike away from submerged logs.',
    flyRig: '8 wt floating line + wire tippet.',
    accessTip: 'Public DNR access at Dollarville Dam off M-28 / Co. Rd 405 west of Newberry.',
    sourceAttribution: 'MI DNR Eastern UP Fisheries Unit & Tahquamenon Watershed Guide',
    lat: 46.3515,
    lng: -85.5455,
  },
  {
    id: 'ms-au-train-basin-river',
    name: 'Au Train Basin (Forest Lake) & Au Train River',
    river: 'Au Train River',
    county: 'Alger',
    region: 'Upper Peninsula',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'perch',
    isTrophyPike: false,
    trophyRecordNote:
      'MI DNR Fisheries Order 206 water — tannin-stained power impoundment and winding creek holding strong northern pike, yellow perch, walleye & smallmouth bass.',
    species: ['perch', 'pike', 'bass'],
    bestLocations:
      'Au Train Basin submerged stumps & old creek channel, plus winding lower Au Train River bends toward Lake Superior.',
    bestSeasons: 'May–Jun (pike/perch) & Jul–Sep (smallmouth/perch)',
    liveBait: 'Fathead minnows, wigglers & nightcrawlers (perch); large shiners/suckers (pike).',
    lures: '1/8 oz jig & twister tail, #3–#4 Mepps spinners, gold/firetiger crankbaits, green-pumpkin tubes.',
    flyTackle: 'Olive Woolly Buggers, Clouser Minnows & 5" firetiger pike streamers.',
    liveBaitRig: 'Light slip-bobber or 1/8 oz jig-and-minnow around stump edges for perch; wire-leader float rig for pike.',
    lureRig: '6\'6" M spinning rod (8 lb fluoro) for perch/bass; 20 lb braid + fluoro leader for pike.',
    flyRig: '6–7 wt rod for river bass & perch; 8 wt for basin pike.',
    accessTip: 'Public DNR launches at Au Train Basin (Forest Lake) and Au Train Lake / Hiawatha NF access.',
    sourceAttribution: 'MI DNR Fisheries Order 206 & Eastern UP Fisheries Surveys',
    lat: 46.3225,
    lng: -86.8295,
  },
  {
    id: 'ms-sturgeon-river-sloughs',
    name: 'Sturgeon River Sloughs & Lower Creek (Houghton/Baraga)',
    river: 'Sturgeon River (Portage Lake)',
    county: 'Houghton / Baraga',
    region: 'Upper Peninsula',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'pike',
    isTrophyPike: true,
    trophyRecordNote:
      'Vast, uncrowded Western UP DNR Wildlife Area sloughs & oxbows — sleeper 36"+ northern pike, jumbo yellow perch, crappie & walleye.',
    species: ['pike', 'perch', 'crappie', 'bass'],
    bestLocations:
      'Otter Lake outlet, Sturgeon River Sloughs wildlife impoundments, and slow oxbow bends down to Portage Lake.',
    bestSeasons: 'May–Jun & Sep–Oct',
    liveBait: '6"–8" live suckers (pike); fathead minnows & worms (perch/crappie).',
    lures: '5/8 oz red/white Daredevles, #4–#5 inline spinners, suspending jerkbaits, 1/16 oz crappie tubes.',
    flyTackle: '6" perch/white pike bunnies & small weighted leeches along slough weed edges.',
    liveBaitRig: 'Quick-strike sucker rig under slip-float; ultralight slip-bobber minnow rig in oxbow brush.',
    lureRig: 'MH casting rod + 12" wire leader for spoons/spinners; UL spinning rod for panfish.',
    flyRig: '8 wt floating/intermediate line + wire bite tippet.',
    accessTip: 'Public DNR launches at Chassell / Sturgeon River Sloughs Wildlife Area off US-41.',
    sourceAttribution: 'MI DNR Western UP Fisheries & Sturgeon River Sloughs Wildlife Area',
    lat: 46.9685,
    lng: -88.4985,
  },
  {
    id: 'ms-looking-glass-river',
    name: 'Looking Glass River (DeWitt to Portland)',
    river: 'Looking Glass River',
    county: 'Clinton / Ionia',
    region: 'Southern Lower',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'pike',
    isTrophyPike: false,
    trophyRecordNote:
      'Sleeper mid-Michigan small river — upper stretches hold surprisingly strong northern pike, while rocky lower runs toward Portland produce aggressive smallmouth & pike.',
    species: ['pike', 'bass', 'crappie', 'catfish'],
    bestLocations:
      'Weedy slow bends around Laingsburg/DeWitt (pike & crappie) and rocky riffle-pool runs from Wacousta to Portland confluence (smallmouth & big-hole pike).',
    bestSeasons: 'Apr–Jun (pike/crappie) & Jun–Sep (wading smallmouth)',
    liveBait: 'Creek chubs & large shiners (pike); nightcrawlers & hellgrammites (smallmouth/catfish).',
    lures: '#3 Mepps/Panther Martin, 3/8 oz white spinnerbaits, 1/8 oz Ned rigs, Rebel Crawfish crankbaits.',
    flyTackle: 'Olive/rust crayfish patterns, #4 Clouser Minnows, foam poppers & 4" white pike streamers.',
    liveBaitRig: 'Free-lined or bobber-drifted creek chub with 15 lb wire trace into deep creek bends.',
    lureRig: '6\'6" ML/M spinning rod, 10–15 lb braid + 8–10 lb fluoro leader (step up to 30 lb fluoro for pike).',
    flyRig: '6 wt floating line for wading smallmouth; 7 wt + wire tippet for upper-river pike.',
    accessTip: 'Public kayak/wade access at Babcock Landing, Wacousta, Looking Glass County Park, and Portland.',
    sourceAttribution: 'MI DNR Grand River Watershed Assessment & Clinton County Reports',
    lat: 42.8285,
    lng: -84.6645,
  },
  {
    id: 'ms-red-cedar-sycamore',
    name: 'Red Cedar River & Sycamore Creek (Ingham Co.)',
    river: 'Red Cedar River / Sycamore Creek',
    county: 'Ingham',
    region: 'Southern Lower',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'pike',
    isTrophyPike: false,
    trophyRecordNote:
      'Overlooked small-stream Grand River tributaries — Sycamore Creek & Red Cedar hold sneaky northern pike, creek smallmouth, rock bass & channel catfish.',
    species: ['pike', 'bass', 'catfish', 'crappie'],
    bestLocations:
      'Williamston-to-Okemos woody bends, Sycamore Creek confluence & Holt/Mason bridges, and MSU/Lansing rocky runs.',
    bestSeasons: 'Apr–Jun & Sep–Nov (creek pike); Jun–Sep (smallmouth & catfish)',
    liveBait: 'Creek chubs & shiners (pike); nightcrawlers & chicken liver (channel cats).',
    lures: '#3–#4 inline spinners, 3/8 oz chatterbaits, 3" green-pumpkin Ned worms, small crankbaits.',
    flyTackle: 'Olive/black Woolly Buggers, crayfish patterns & 4" chartreuse streamers.',
    liveBaitRig: '1/2 oz slip-sinker rig with #2 circle hook for creek channel cats; float-rigged chub for pike.',
    lureRig: '6\'6" M spinning rod, 15 lb braid + 10–25 lb fluoro leader for pitching under creek deadfalls.',
    flyRig: '6 wt floating line with 8–10 lb leader (add light wire trace in pike bends).',
    accessTip: 'Public access at McCormick Park (Williamston), Ferguson Park (Okemos), and Sycamore Park.',
    sourceAttribution: 'MI DNR Grand River Basin Survey & Ingham County Water Trail Guide',
    lat: 42.6945,
    lng: -84.4265,
  },
  {
    id: 'ms-maple-river-sga',
    name: 'Maple River State Game Area & Floodings',
    river: 'Maple River',
    county: 'Gratiot / Clinton',
    region: 'West / Central',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'crappie',
    isTrophyPike: false,
    trophyRecordNote:
      'Extensive MI DNR State Game Area wetland floodings & slow creek channels — sleeper spring black crappie, northern pike, largemouth bass & channel catfish.',
    species: ['crappie', 'pike', 'bass', 'catfish'],
    bestLocations:
      'US-127 impoundment dikes & sluiceways, flooded timber marsh ditches, and lower Maple River bridge holes toward Muir.',
    bestSeasons: 'Apr–Jun (peak crappie & pike) & Sep–Oct',
    liveBait: 'Live crappie minnows & red worms (crappie); golden shiners/chubs (pike); crawlers (catfish).',
    lures: '1/32–1/16 oz chartreuse/white crappie tubes, roadrunners, weedless spoons & white spinnerbaits.',
    flyTackle: '#10 marabou crappie jigs, tiny poppers & weedless 4"–5" pike flies.',
    liveBaitRig: 'Ultralight slip-bobber minnow rig (4 lb mono, #6 Aberdeen hook) around dike riprap & brush.',
    lureRig: 'UL spinning rod for crappie jigs; 30 lb braid + wire leader for marsh-edge pike.',
    flyRig: '4–5 wt rod for dike crappie; 7 wt floating line for marsh pike.',
    accessTip: 'Public DNR parking & kayak launches along US-127 (Maple River SGA) and Crapo / Bridgeville roads.',
    sourceAttribution: 'MI DNR Maple River State Game Area & Grand River Basin Reports',
    lat: 43.1125,
    lng: -84.5685,
  },
  {
    id: 'ms-flat-river-sga',
    name: 'Flat River & Flat River State Game Area',
    river: 'Flat River',
    county: 'Montcalm / Ionia',
    region: 'West / Central',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'bass',
    isTrophyPike: false,
    trophyRecordNote:
      'Clear, sandy/gravel sleeper river that stays fishable after rain — strong smallmouth bass, surprising numbers of northern pike, black crappie & channel catfish.',
    species: ['bass', 'pike', 'crappie', 'catfish'],
    bestLocations:
      'Greenville-to-Belding gravel runs (smallmouth), Flat River SGA woody bends (pike & crappie), and Lowell tailwater confluence.',
    bestSeasons: 'May–Oct (Peak smallmouth Jun–Sep; pike Apr–Jun & Oct)',
    liveBait: 'Creek chubs & shiners (pike); live crappie minnows (slack holes); nightcrawlers (bass/catfish).',
    lures: '3" green-pumpkin tubes, Ned rigs, Whopper Plopper 75, #3–#4 Mepps spinners & jerkbaits.',
    flyTackle: 'Natural crayfish patterns, tan/olive Clousers & small deer-hair poppers in clear water.',
    liveBaitRig: 'Light split-shot rig drifting crawlers/chubs through deep bends; slip-bobber minnows in logjams.',
    lureRig: '6\'8" ML/M spinning rod, 8 lb fluoro leader for clear-water bass; light wire leader for pike pockets.',
    flyRig: '6 wt floating line with 9 ft 8–10 lb fluorocarbon leader.',
    accessTip: 'Public DNR & city launches at Greenville, Belding, Flat River SGA (Long Lake Rd), and Lowell.',
    sourceAttribution: 'MI DNR Grand River Assessment & Flat River State Game Area Guide',
    lat: 43.0955,
    lng: -85.2245,
  },
  {
    id: 'ms-thornapple-little-thornapple',
    name: 'Thornapple & Little Thornapple Rivers (Barry/Kent)',
    river: 'Thornapple River',
    county: 'Barry / Kent',
    region: 'West / Central',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'bass',
    isTrophyPike: false,
    trophyRecordNote:
      'Under-pressured mid-sized river & small creek tributary — standout river smallmouth bass, northern pike in Thornapple Lake/impoundments, channel & flathead catfish, and crappie.',
    species: ['bass', 'pike', 'catfish', 'crappie'],
    bestLocations:
      'Hastings-to-Middleville cobble runs (smallmouth), Thornapple Lake weedlines (pike/crappie), and Cascade/Ada dam tailwaters (catfish & bass).',
    bestSeasons: 'May–Oct (smallmouth/catfish); Apr–Jun & Oct (pike/crappie)',
    liveBait: 'Live bluegill/chubs & cut sucker (catfish); live shiners (pike); crappie minnows.',
    lures: 'Ned rigs, craw tubes, 3/8 oz chatterbaits, squarebill crankbaits & topwater walking baits.',
    flyTackle: 'Crayfish streamers, Clouser Minnows & Boogle Bug poppers.',
    liveBaitRig: '1–2 oz no-roll Carolina rig below Cascade/Ada dams for catfish; slip-bobber minnow rig in impoundments.',
    lureRig: '1/8–1/4 oz Ned/tube jig on 8 lb fluoro; MH casting rod for chatterbaits & pike spinnerbaits.',
    flyRig: '6–7 wt floating line for wading Middleville & Hastings riffles.',
    accessTip: 'Public DNR & township launches at Hastings, Middleville, Thornapple Lake, and Ada.',
    sourceAttribution: 'MI DNR Thornapple River Fisheries Surveys & Grand River Assessment',
    lat: 42.7125,
    lng: -85.4625,
  },
  {
    id: 'ms-paw-paw-branches',
    name: 'South & East Branch Paw Paw River (Van Buren)',
    river: 'Paw Paw River',
    county: 'Van Buren / Berrien',
    region: 'Southern Lower',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'crappie',
    isTrophyPike: false,
    trophyRecordNote:
      'Quiet, canopy-shaded SW Michigan creek system — sleeper black crappie in logjam eddies, smallmouth & largemouth bass, northern pike & channel catfish.',
    species: ['crappie', 'bass', 'pike', 'catfish'],
    bestLocations:
      'Paw Paw-to-Lawrence slow woody bends (crappie/pike), Watervliet gravel runs (smallmouth), and Benton Harbor lower bayous (catfish).',
    bestSeasons: 'Apr–Jun (crappie & pike) & Jun–Sep (bass & catfish)',
    liveBait: 'Live crappie minnows (logjam eddies); creek chubs (pike); nightcrawlers & cutbait (catfish).',
    lures: '1/16 oz chartreuse/monkey-milk crappie jigs, #3 inline spinners, weightless Senkos & Ned rigs.',
    flyTackle: '#10 marabou crappie jigs, olive Woolly Buggers & small poppers under overhanging branches.',
    liveBaitRig: 'Compact slip-bobber minnow rig (6 lb mono) pitched tight to deadfalls; 1 oz slip-sinker for cats.',
    lureRig: '6\' UL spinning rod for creek crappie; 6\'6" M spinning rod for tight-quarters bass/pike.',
    flyRig: '5–6 wt short 8\'–8\'6" rod for canopy-shaded creek casting.',
    accessTip: 'Public kayak/canoe launches at Paw Paw, Lawrence, Hartford, and Watervliet Water Trail.',
    sourceAttribution: 'MI DNR Paw Paw River Assessment & Southwest Lake Michigan Unit',
    lat: 42.2185,
    lng: -86.0545,
  },
  {
    id: 'ms-river-raisin',
    name: 'River Raisin (Tecumseh to Dundee & Monroe)',
    river: 'River Raisin',
    county: 'Lenawee / Monroe',
    region: 'Southern Lower',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'bass',
    isTrophyPike: false,
    trophyRecordNote:
      'Restored SE Michigan sleeper river — dam removals opened miles of rocky smallmouth bass runs, plus northern pike, channel catfish, crappie & Lake Erie mouth perch.',
    species: ['bass', 'catfish', 'pike', 'crappie', 'perch'],
    bestLocations:
      'Tecumseh-to-Blissfield gravel riffles (smallmouth), Dundee dam tailwater & deep bends (channel cats & pike), and Monroe mouth (perch/crappie).',
    bestSeasons: 'May–Oct (smallmouth & catfish); Apr–May & Oct (pike/perch)',
    liveBait: 'Nightcrawlers, cut shad & shrimp (channel cats); emerald shiners (Monroe perch); minnows (crappie).',
    lures: 'Green-pumpkin Ned rigs, crawfish crankbaits, 1/4 oz tubes, 3/8 oz white spinnerbaits.',
    flyTackle: 'Olive/brown crayfish patterns, Clouser Minnows & small foam poppers.',
    liveBaitRig: '1 oz no-roll slip-sinker rig with 4/0 circle hook for channel cats; perch spreader at mouth.',
    lureRig: '1/8 oz Ned head on 8 lb fluoro for limestone/gravel riffles.',
    flyRig: '6 wt floating line for wading Tecumseh–Adrian–Dundee runs.',
    accessTip: 'Public access at Tecumseh, Adrian, Dundee Ford Park, and Sterling State Park (mouth).',
    sourceAttribution: 'MI DNR River Raisin Assessment & Lake Erie Management Unit',
    lat: 41.9565,
    lng: -83.6625,
  },
  {
    id: 'ms-shiawassee-flats-misteguay',
    name: 'Shiawassee River, Flats & Misteguay Creek',
    river: 'Shiawassee River',
    county: 'Shiawassee / Saginaw',
    region: 'West / Central',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'pike',
    isTrophyPike: false,
    trophyRecordNote:
      'Under-fished mid-Michigan river & sprawling Shiawassee Flats backwaters — strong northern pike, smallmouth bass (upper rock runs), slab crappie & channel catfish.',
    species: ['pike', 'bass', 'crappie', 'catfish'],
    bestLocations:
      'Corunna-to-Chesaning rocky runs (smallmouth & pike), Shiawassee Flats & Misteguay Creek marshes (crappie, pike & catfish).',
    bestSeasons: 'Apr–Jun (crappie/pike) & Jun–Sep (smallmouth/catfish)',
    liveBait: 'Live suckers/shiners (pike); crappie minnows (Flats brush); cutbait & crawlers (catfish).',
    lures: '3/8 oz white spinnerbaits, 1/8 oz Ned rigs, craw tubes, 1/16 oz crappie tubes.',
    flyTackle: 'Crayfish patterns & poppers (Owosso/Chesaning rock runs); 5" white streamers (pike).',
    liveBaitRig: 'Slip-bobber minnow rig in Flats timber; 1–2 oz Carolina rig for channel cats.',
    lureRig: '6\'6" M spinning rod + fluoro leader for wading rock seams; wire leader in marsh flats.',
    flyRig: '6–7 wt floating line for upper smallmouth; 8 wt for lower Flats pike.',
    accessTip: 'Public Water Trail launches at Byron, Corunna, Owosso, Chesaning, and St. Charles.',
    sourceAttribution: 'MI DNR Shiawassee River Assessment & Saginaw Bay Unit Reports',
    lat: 43.2525,
    lng: -84.1385,
  },
  {
    id: 'ms-white-river-bayou',
    name: 'Lower White River & White Lake Bayou (Oceana/Muskegon)',
    river: 'White River',
    county: 'Muskegon / Oceana',
    region: 'West / Central',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'pike',
    isTrophyPike: false,
    trophyRecordNote:
      'Quiet marshy bayou delta below Hesperia — sleeper northern pike, largemouth & smallmouth bass, black crappie & spring/fall yellow perch.',
    species: ['pike', 'bass', 'crappie', 'perch'],
    bestLocations:
      'Slow oxbows below Fruitvale Rd, White River marsh delta entering White Lake, and Whitehall weed edges.',
    bestSeasons: 'Apr–Jun & Sep–Nov',
    liveBait: 'Live suckers/shiners (pike); fathead minnows & emerald shiners (perch/crappie).',
    lures: 'Weedless spoons, 3/8 oz spinnerbaits, wacky Senkos, 1/16 oz crappie jigs.',
    flyTackle: '5"–6" baitfish streamers for marsh pike; olive Woolly Buggers & poppers.',
    liveBaitRig: 'Slip-float shiner/sucker rig along delta weed edges; ultralight bobber rig for crappie/perch.',
    lureRig: 'MH rod + 30 lb braid & fluoro/wire leader for marsh-edge pike and largemouth.',
    flyRig: '7–8 wt floating line + wire tippet.',
    accessTip: 'Public DNR launches at Fruitvale Rd, Maple Island, and Whitehall / Montague.',
    sourceAttribution: 'MI DNR White River Assessment & Central Lake Michigan Unit',
    lat: 43.4285,
    lng: -86.3125,
  },
  {
    id: 'ms-chippewa-pine-rivers',
    name: 'Chippewa & Pine Rivers (Isabella / Midland)',
    river: 'Chippewa / Pine River',
    county: 'Isabella / Midland',
    region: 'West / Central',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'bass',
    isTrophyPike: false,
    trophyRecordNote:
      'Clear, wadeable central-Michigan small rivers — prime creek smallmouth bass, sleeper northern pike in slow pools, black crappie & channel catfish near Midland.',
    species: ['bass', 'pike', 'crappie', 'catfish'],
    bestLocations:
      'Deerfield Nature Park to Mt. Pleasant gravel runs (smallmouth), Pine River woody bends near Alma/St. Louis, and Midland confluence (pike & cats).',
    bestSeasons: 'May–Oct (Peak smallmouth Jun–Sep; pike Apr–Jun & Oct)',
    liveBait: 'Creek chubs (pike); nightcrawlers & hellgrammites (smallmouth/catfish); minnows (crappie).',
    lures: '1/8 oz Ned rigs, 3" green-pumpkin tubes, #3 Mepps inline spinners, small topwater poppers.',
    flyTackle: 'Olive/brown crayfish patterns, Clouser Minnows & Boogle Bug poppers.',
    liveBaitRig: 'Light split-shot drift rig for smallmouth; slip-bobber chub rig in deep quiet bends for pike.',
    lureRig: '6\'6" ML spinning rod (8 lb fluoro) for wading gravel seams.',
    flyRig: '5–6 wt floating line with 8 lb fluorocarbon leader.',
    accessTip: 'Public launches at Deerfield Nature Park, Meridian Park, Mt. Pleasant, and Chippewa Nature Center (Midland).',
    sourceAttribution: 'MI DNR Tittabawassee/Chippewa Watershed Surveys',
    lat: 43.5965,
    lng: -84.7485,
  },
  {
    id: 'ms-betsie-grass-lake',
    name: 'Upper Betsie River & Grass Lake Flooding (Benzie)',
    river: 'Betsie River',
    county: 'Benzie',
    region: 'Northern Lower',
    waterbodyCategory: 'flooding_slough',
    primarySpecies: 'crappie',
    isTrophyPike: false,
    trophyRecordNote:
      'Secluded 480-acre DNR wildlife flooding on the upper Betsie — sleeper northern pike, largemouth bass, slab black crappie & yellow perch away from main-river crowds.',
    species: ['crappie', 'pike', 'bass', 'perch'],
    bestLocations:
      'Grass Lake Dam spillway & flooded stump channels, upper Betsie slow marsh bends, and Betsie Lake mouth (Frankfort).',
    bestSeasons: 'May–Jun & Sep–Oct',
    liveBait: 'Crappie minnows & waxworms (crappie/perch); live golden shiners/suckers (pike).',
    lures: '1/16 oz chartreuse/white crappie tubes, weedless spoons, hollow frogs & white spinnerbaits.',
    flyTackle: '#10 marabou crappie jigs, foam frogs & weedguard 5" pike streamers.',
    liveBaitRig: 'Ultralight slip-bobber minnow rig around flooded stumps; wire-leader float rig for pike.',
    lureRig: 'UL rod for crappie; 30 lb braid + wire leader for snag-filled timber pike.',
    flyRig: '5 wt for crappie; 7–8 wt floating line for flooding pike/bass.',
    accessTip: 'Public DNR Boating Access Site at Grass Lake Dam (off Wallin Rd / Thompsonville).',
    sourceAttribution: 'MI DNR Grass Lake Wildlife Flooding & Betsie River Assessment',
    lat: 44.5965,
    lng: -85.8545,
  },
  {
    id: 'ms-big-sable-hamlin',
    name: 'Big Sable River (Below Hamlin Dam & Upper Oxbow)',
    river: 'Big Sable River',
    county: 'Mason',
    region: 'West / Central',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'perch',
    isTrophyPike: false,
    trophyRecordNote:
      'Ludington State Park tailwater & Hamlin Lake Bayou — sleeper northern pike, smallmouth/largemouth bass, yellow perch & crappie right alongside fall salmon/trout.',
    species: ['perch', 'pike', 'bass', 'crappie'],
    bestLocations:
      'Hamlin Dam spillway pool (pike/bass), Upper Bayou lily-pad channels (crappie/pike), and State Park river channel (perch/bass).',
    bestSeasons: 'May–Jun & Aug–Oct',
    liveBait: 'Emerald shiners & fathead minnows (perch/crappie); large shiners/suckers (pike).',
    lures: '#3–#4 inline spinners, 3/8 oz spinnerbaits, green-pumpkin Ned rigs & 1/16 oz crappie jigs.',
    flyTackle: 'Olive/white Clousers, poppers & 5" pike streamers in Upper Bayou.',
    liveBaitRig: 'Light slip-bobber minnow rig in bayou pockets; drop-shot minnow rig for channel perch.',
    lureRig: '6\'6" M spinning rod + 10 lb fluoro (step up to wire leader near dam for pike).',
    flyRig: '6–7 wt floating line for bayou bass, crappie & pike.',
    accessTip: 'Ludington State Park launches (Rec Passport) and Hamlin Dam / Upper Bayou DNR access.',
    sourceAttribution: 'MI DNR Central Lake Michigan Unit & Ludington State Park Reports',
    lat: 44.0345,
    lng: -86.4865,
  },
  {
    id: 'ms-ford-cedar-up',
    name: 'Ford River & Cedar River (Delta / Menominee UP)',
    river: 'Ford / Cedar River',
    county: 'Delta / Menominee',
    region: 'Upper Peninsula',
    waterbodyCategory: 'hidden_creek',
    primarySpecies: 'bass',
    isTrophyPike: false,
    trophyRecordNote:
      'Low-pressure UP limestone-bottom small rivers — uncrowded smallmouth bass, creek northern pike in deeper bends, and seasonal yellow perch near Green Bay mouths.',
    species: ['bass', 'pike', 'perch'],
    bestLocations:
      'Lower Ford River limestone ledges & bends near M-35, and Cedar River slow pools down to J.W. Wells State Park.',
    bestSeasons: 'Jun–Sep (smallmouth) & May / Sep–Oct (pike & mouth perch)',
    liveBait: 'Nightcrawlers & minnows (smallmouth/perch); creek chubs & shiners (pike).',
    lures: '1/8 oz Ned rigs, 3" craw tubes, #3–#4 Mepps inline spinners & gold crankbaits.',
    flyTackle: 'Olive/rust crayfish patterns, Clouser Minnows & 5" perch pike streamers.',
    liveBaitRig: 'Light split-shot crawler/minnow rig; slip-float chub rig in deep limestone holes.',
    lureRig: '6\'6" ML/M spinning rod, 8–10 lb fluoro leader for wading clear limestone runs.',
    flyRig: '6–7 wt floating line with 9 ft 8–10 lb fluoro leader.',
    accessTip: 'Public access at Ford River DNR BAS (M-35) and J.W. Wells State Park / Cedar River Harbor.',
    sourceAttribution: 'MI DNR Northern Lake Michigan / UP Fisheries Unit',
    lat: 45.6725,
    lng: -87.1425,
  },
];

export const MICHIGAN_MULTISPECIES_HOTSPOTS: MultiSpeciesHotspotProperties[] =
  RAW_MULTISPECIES_HOTSPOTS.map(hydrateHotspot);

function matchesWaterbodyFilter(
  category: MultiSpeciesHotspotProperties['waterbodyCategory'],
  filter: WaterbodySizeFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'hidden_creeks') {
    return category === 'hidden_creek' || category === 'flooding_slough';
  }
  return category === 'major_river';
}

export function getHotspotCountsBySpecies(
  waterbodyFilter: WaterbodySizeFilter = 'all',
  trophyPikeOnly = false
): Record<MultiSpeciesId, number> {
  const counts: Record<MultiSpeciesId, number> = {
    pike: 0,
    bass: 0,
    catfish: 0,
    perch: 0,
    crappie: 0,
  };
  for (const spot of MICHIGAN_MULTISPECIES_HOTSPOTS) {
    if (!matchesWaterbodyFilter(spot.waterbodyCategory, waterbodyFilter)) continue;
    if (trophyPikeOnly && !spot.isTrophyPike) continue;
    for (const sp of spot.species) {
      counts[sp] += 1;
    }
  }
  return counts;
}

export function getMultiSpeciesHotspotsGeoJson(
  filter: MultiSpeciesFilterState
): GeoJsonFeatureCollection<MultiSpeciesHotspotProperties> {
  const activeSet = new Set(filter.species);
  const waterbodyFilter = filter.waterbodyFilter ?? 'all';
  const filtered = MICHIGAN_MULTISPECIES_HOTSPOTS.filter((spot) => {
    if (!matchesWaterbodyFilter(spot.waterbodyCategory, waterbodyFilter)) {
      return false;
    }
    if (filter.trophyPikeOnly && !spot.isTrophyPike) {
      return false;
    }
    if (activeSet.size === 0) {
      return false;
    }
    return spot.species.some((sp) => activeSet.has(sp));
  });

  return {
    type: 'FeatureCollection',
    features: filtered.map((spot) => ({
      type: 'Feature',
      id: spot.id,
      geometry: { type: 'Point', coordinates: [spot.lng, spot.lat] },
      properties: spot,
    })),
  };
}

interface RawSpeciesProfileSeed {
  species: MultiSpeciesId;
  abundance: 'Trophy / Prime' | 'Strong' | 'Seasonal / Lower Reach';
  bestLocations: string;
  bestMonths: string;
  liveBait: string;
  lures: string;
  flyTackle: string;
  liveBaitRig: string;
  lureRig: string;
  flyRig: string;
}

function resolveProfileForTackle(
  seed: RawSpeciesProfileSeed,
  tacklePreference: TacklePreference,
  isGR: boolean
): RiverSpeciesProfile {
  if (isGR) {
    return {
      ...seed,
      liveBait: 'Not permitted on Gear Restricted (Artificial Flies Only) trout reaches.',
      lures: 'Not permitted on Gear Restricted (Artificial Flies Only) trout reaches.',
      liveBaitRig: 'Flies-Only reach — save live-bait rigs for non-GR river sections.',
      lureRig: 'Flies-Only reach — save conventional lure rigs for non-GR river sections.',
      baitsAndLures: `${seed.flyTackle} (Flies-Only GR reach)`,
      recommendedRig: seed.flyRig,
    };
  }

  let baitsAndLures = '';
  let recommendedRig = '';

  if (tacklePreference === 'live_bait') {
    baitsAndLures = seed.liveBait;
    recommendedRig = seed.liveBaitRig;
  } else if (tacklePreference === 'lures') {
    baitsAndLures = seed.lures;
    recommendedRig = seed.lureRig;
  } else if (tacklePreference === 'fly') {
    baitsAndLures = seed.flyTackle;
    recommendedRig = seed.flyRig;
  } else {
    baitsAndLures = `Live: ${seed.liveBait} · Lures: ${seed.lures} · Fly: ${seed.flyTackle}`;
    recommendedRig = `Live: ${seed.liveBaitRig} · Lures: ${seed.lureRig}`;
  }

  return {
    ...seed,
    baitsAndLures,
    recommendedRig,
  };
}

/**
 * Resolves a location-accurate Multi-Species River Guide (Pike, Bass, Catfish, Perch, Crappie)
 * for any tapped stream/river/creek in Michigan, respecting coldwater headwaters vs. warmwater
 * creeks/floodings, active tacklePreference, and strictly enforcing Gear Restricted (Flies Only) stretches.
 */
export function getRiverMultiSpeciesGuide(
  stream: StreamFeatureProperties,
  selectedSpecies: MultiSpeciesId[] = ALL_MULTI_SPECIES,
  tacklePreference: TacklePreference = 'all'
): RiverMultiSpeciesGuide {
  const hay = `${stream.name} ${stream.watershed}`.toLowerCase();
  const isGR = stream.regCode === 'GR';
  const isType3Or4 = stream.regCode === 'Type 3' || stream.regCode === 'Type 4';
  const isSouthern = stream.centerLat < 43.45;
  const isUP = stream.centerLat >= 45.55;
  const isColdHeadwater =
    !isType3Or4 && (stream.regCode === 'BTRA' || stream.regCode === 'Type 1' || stream.regCode === 'GR');

  const activeSet = new Set(selectedSpecies.length > 0 ? selectedSpecies : ALL_MULTI_SPECIES);

  const grNote = isGR
    ? ' (Note: This reach is Gear Restricted — Artificial Flies Only; use wire-tipped streamer flies here and save live bait / conventional lures for non-GR sections!)'
    : '';

  let riverContext = '';
  let isTrophyPikeWater = false;
  let trophyPikeNote: string | null = null;
  let rawProfiles: RawSpeciesProfileSeed[] = [];

  if (/au\s*sable/i.test(hay)) {
    const isLower = stream.centerLng > -84.15 || isType3Or4;
    isTrophyPikeWater = isLower;
    trophyPikeNote = isLower
      ? 'Lower Au Sable impoundments (Alcona, Cooke, Foote Ponds) hold 36"+ northern pike around flooded timber and weed edges.'
      : null;
    riverContext = isLower
      ? 'Lower Au Sable & impoundment tailwaters transition from trout into strong smallmouth bass, trophy impoundment northern pike, channel catfish below Foote Dam, and panfish in backwaters.'
      : 'Upper Au Sable is primarily coldwater trout habitat — northern pike and smallmouth bass appear mostly in slower backwaters, oxbows, and downstream toward Mio/Alcona impoundments.';
    rawProfiles = [
      {
        species: 'pike',
        abundance: isLower ? 'Trophy / Prime' : 'Seasonal / Lower Reach',
        bestLocations: isLower
          ? 'Alcona, Cooke & Foote Pond weedbeds, flooded timber, and slow eddies below Mio/Foote dams.'
          : 'Slow warm sloughs, Wakeley/Mio backwaters, and downstream impoundments.',
        bestMonths: 'May–Jun & Sep–Nov',
        liveBait: '6"–8" live white suckers & large golden shiners.',
        lures: '#5 Mepps spinners, 5/8 oz red/white Daredevles, white spinnerbaits, 6" Husky Jerks.',
        flyTackle: '5"–7" white/chartreuse pike deceivers & bunny streamers.',
        liveBaitRig: 'Quick-strike sucker rig under heavy slip-float with 60–80 lb fluoro/wire leader.',
        lureRig: 'MH casting rod, 30–40 lb braid + 12" wire or 60 lb fluoro leader.',
        flyRig: '8–9 wt fly rod + 12" 20–30 lb knotable wire bite tippet.',
      },
      {
        species: 'bass',
        abundance: isLower ? 'Strong' : 'Seasonal / Lower Reach',
        bestLocations: 'Rocky runs below Mio, Alcona & Foote dams and warm cobble flats.',
        bestMonths: 'Jun–Sep',
        liveBait: 'Nightcrawlers, leeches & live crayfish.',
        lures: 'Green-pumpkin tube jigs, 1/8 oz Ned rigs, crayfish crankbaits & topwater poppers.',
        flyTackle: 'Olive/rust crayfish streamers, Clouser Minnows & deer-hair poppers.',
        liveBaitRig: 'Light split-shot drift rig (#2 octopus hook) along gravel seams.',
        lureRig: '1/8–1/4 oz Ned or tube jig on 8 lb fluorocarbon leader.',
        flyRig: '6–7 wt floating line + 9 ft 8–10 lb fluoro leader.',
      },
      ...(isLower
        ? [
            {
              species: 'catfish' as const,
              abundance: 'Strong' as const,
              bestLocations: 'Deep holes & current seams below Foote Dam down to Oscoda.',
              bestMonths: 'Jun–Sep (dusk & night)',
              liveBait: 'Fresh cut sucker/shad, nightcrawlers, or chicken liver.',
              lures: 'Deep-diving rattle crankbaits & 1/2 oz blade baits bumped through tailwater seams.',
              flyTackle: 'Heavy weighted black/brown bunny leeches swung slowly on sink-tip.',
              liveBaitRig: 'Carolina 1–2 oz no-roll slip-sinker rig with 5/0 circle hook on 20–30 lb leader.',
              lureRig: 'MH spinning/casting rod, 20 lb braid + 15 lb fluoro leader.',
              flyRig: '8 wt sink-tip line + 15 lb fluorocarbon tippet.',
            },
            {
              species: 'perch' as const,
              abundance: 'Seasonal / Lower Reach' as const,
              bestLocations: 'Foote/Cooke Pond weed edges & lower river mouth near Oscoda.',
              bestMonths: 'May–Jun & Sep–Oct',
              liveBait: 'Emerald shiners, fathead minnows & wigglers.',
              lures: '1/16 oz tungsten jigs, small blade baits & micro-plastics.',
              flyTackle: '#10–#12 olive/white mini Clousers & bead-head nymphs.',
              liveBaitRig: 'Drop-shot or slip-bobber minnow rig 6"–12" off bottom.',
              lureRig: 'UL spinning rod (4–6 lb mono/fluoro) jigged along sand/weed edges.',
              flyRig: '4–5 wt intermediate line + 5X–4X tippet.',
            },
          ]
        : []),
    ];
  } else if (/manistee|muskegon|pere\s*marquette|dead\s*stream|betsie|big\s*sable|white\s*river/i.test(hay)) {
    const isLowerOrBig = isType3Or4 || /muskegon|dead\s*stream|white\s*river/i.test(hay);
    isTrophyPikeWater = isLowerOrBig;
    trophyPikeNote = isLowerOrBig
      ? 'Impoundments, floodings & lower bayous (Croton/Hardy Pond, Dead Stream Flooding, Hodenpyl/Tippy backwaters, White/PM/Manistee Lake mouths) hold Master Angler 36"–42" northern pike.'
      : null;
    riverContext = isLowerOrBig
      ? 'Lake Michigan river/flooding system — beyond trout/steelhead, its impoundments, wildlife floodings, and lower bayous support trophy northern pike, smallmouth bass, slab crappie in timber coves, and summer catfish (Muskegon).'
      : 'Upper coldwater reach — trout dominate the main flow; target northern pike, crappie, and perch in slow oxbows, beaver ponds, Grass Lake / Dead Stream floodings, and downstream impoundments.';
    rawProfiles = [
      {
        species: 'pike',
        abundance: isLowerOrBig ? 'Trophy / Prime' : 'Seasonal / Lower Reach',
        bestLocations:
          'Slow river bayous, Croton/Hardy/Hodenpyl/Tippy/Dead Stream backwater weedlines, and creek-mouth eddies.',
        bestMonths: 'May–Jun & Sep–Nov',
        liveBait: 'Live white suckers (6"–9") & large golden shiners.',
        lures: '5/8 oz Daredevle spoons, weedless Johnson Silver Minnow, suspending jerkbaits, 1/2 oz white spinnerbaits.',
        flyTackle: '6"–8" white/chartreuse pike streamers & weedguard foam divers.',
        liveBaitRig: 'Quick-strike twin-treble sucker rig with 60–80 lb fluoro/wire leader under a large slip-float.',
        lureRig: 'MH casting rod, 30–50 lb braid + 12" wire or 60 lb fluoro leader.',
        flyRig: '8–9 wt fly rod + 12" 25–30 lb knotable wire tippet.',
      },
      {
        species: 'bass',
        abundance: isLowerOrBig ? 'Strong' : 'Seasonal / Lower Reach',
        bestLocations: 'Gravel/cobble tailwaters (Croton, Tippy, Hamlin), undercut wood, and flooding points.',
        bestMonths: 'Jun–Sep',
        liveBait: 'Nightcrawlers, leeches & live creek chubs.',
        lures: '3" green-pumpkin tubes, Ned rigs, wacky Senkos, and squarebill crankbaits.',
        flyTackle: 'Crayfish/sculpin streamers, Clousers & deer-hair poppers.',
        liveBaitRig: 'Split-shot drift rig or slip-bobber along gravel breaks.',
        lureRig: '1/8–1/4 oz mushroom Ned head or tube jig on 8–10 lb fluoro.',
        flyRig: '6–7 wt floating line + 8–10 lb fluorocarbon leader.',
      },
      ...(isLowerOrBig
        ? [
            {
              species: 'crappie' as const,
              abundance: 'Strong' as const,
              bestLocations: 'Flooded timber coves, Dead Stream/Grass Lake stumps, and slow bayou brushpiles.',
              bestMonths: 'Apr–Jun & Sep–Oct',
              liveBait: 'Live crappie minnows & waxworms.',
              lures: '1/32–1/16 oz chartreuse/white tubes, Bobby Garland Baby Shad & hair jigs.',
              flyTackle: '#10–#12 marabou micro-jigs & chartreuse Woolly Buggers.',
              liveBaitRig: 'Slip-bobber minnow rig (#6 Aberdeen hook) set 2–6 ft down over brush.',
              lureRig: 'UL spinning rod (4 lb mono) swimming 1/16 oz jig past submerged timber.',
              flyRig: '4–5 wt floating line + 4X tippet under a tiny indicator.',
            },
            {
              species: 'catfish' as const,
              abundance: /muskegon/i.test(hay) ? ('Strong' as const) : ('Seasonal / Lower Reach' as const),
              bestLocations: 'Deep outside bends, submerged logjams, and lower river holes near mouth lakes.',
              bestMonths: 'Jun–Sep (evening/night)',
              liveBait: 'Fresh cut sucker/shad, nightcrawlers, or live bluegill (lower Muskegon flatheads).',
              lures: '1/2 oz vibrating blade baits & deep crankbaits worked along outside timber bends.',
              flyTackle: 'Weighted black/olive bunny leeches drifted deep at dusk.',
              liveBaitRig: '1–3 oz no-roll slip-sinker Carolina rig with 6/0 circle hook.',
              lureRig: 'MH casting rod, 30 lb braid + 15–20 lb fluoro leader.',
              flyRig: '8 wt sink-tip + 15 lb fluoro tippet.',
            },
            {
              species: 'perch' as const,
              abundance: 'Seasonal / Lower Reach' as const,
              bestLocations: 'Lower river mouths (Muskegon, Manistee, White, Hamlin/PM Lakes) and flooding flats.',
              bestMonths: 'May & Sep–Nov',
              liveBait: 'Fathead minnows, emerald shiners & wigglers.',
              lures: 'Small 1/16 oz tungsten jigs, mini spoons & twister tails.',
              flyTackle: '#10 mini Clousers & bead-head leeches.',
              liveBaitRig: 'Two-hook perch spreader or 1/4 oz drop-shot rig.',
              lureRig: 'UL spinning rod (4–6 lb line) hopped right off sand/weed transitions.',
              flyRig: '4–5 wt intermediate line.',
            },
          ]
        : []),
    ];
  } else if (
    /grand|rogue|kalamazoo|st\.?\s*joseph|huron|shiawassee|flint|cass|tittabawassee|saginaw|thornapple|flat|maple|raisin|portage|looking\s*glass|red\s*cedar|sycamore|paw\s*paw|chippewa|pine\s*river/i.test(
      hay
    ) ||
    isSouthern
  ) {
    isTrophyPikeWater = /grand|kalamazoo|tittabawassee|saginaw/i.test(hay);
    trophyPikeNote = isTrophyPikeWater
      ? 'Bayous, oxbows, and impoundments along this watershed produce 36"+ Master Angler northern pike alongside trophy catfish.'
      : null;
    riverContext =
      'Fertile southern/central Michigan river & tributary corridor — prime warmwater multi-species water for smallmouth & largemouth bass, channel & flathead catfish, creek/bayou northern pike, slab crappie, and river-mouth yellow perch.' +
      grNote;
    rawProfiles = [
      {
        species: 'bass',
        abundance: 'Trophy / Prime',
        bestLocations: 'Bridge pilings, rocky riffle seams, dam tailwaters (smallmouth) & weedy bayous/creek bends (largemouth).',
        bestMonths: 'May–Oct (Peak: Jun–Sep)',
        liveBait: 'Live crayfish, hellgrammites, nightcrawlers & creek chubs.',
        lures: 'Green-pumpkin tubes, 1/8 oz Ned rigs, 3/8 oz chatterbaits, wacky Senkos & Whopper Ploppers.',
        flyTackle: 'NearNuff Crayfish, Clouser Minnows, olive Woolly Buggers & Boogle Bug poppers.',
        liveBaitRig: 'Free-lined or light split-shot rig drifted into rocky seams & bridge eddies.',
        lureRig: '1/8–1/4 oz Ned/tube jig on 8 lb fluoro for current seams; Texas-rigged plastic around wood.',
        flyRig: '6–7 wt floating line + 9 ft 8–10 lb fluoro leader.',
      },
      {
        species: 'catfish',
        abundance: /st\.?\s*joseph|grand|kalamazoo|saginaw|tittabawassee/i.test(hay)
          ? 'Trophy / Prime'
          : 'Strong',
        bestLocations: 'Deep outside bends, rootballs/logjams, and scour holes below dams.',
        bestMonths: 'May–Sep (Peak: warm dusk & night)',
        liveBait: 'Live bluegill or creek chubs (trophy flatheads); fresh cut sucker/shad, shrimp, or dipbait (channel cats).',
        lures: 'Deep squarebill crankbaits & 1/2 oz rattle baits bumped past logjams (incidental channels).',
        flyTackle: 'Heavy weighted black/brown marabou leeches slowly swung in deep dusk holes.',
        liveBaitRig:
          'Carolina slip-sinker (1–3 oz no-roll weight) or Santee Cooper float rig with 5/0–8/0 circle hook on 30–50 lb leader.',
        lureRig: 'MH rod + 20–30 lb braid for deep crankbaits along rocky dam tailwaters.',
        flyRig: '8 wt sink-tip line + 15–20 lb fluorocarbon leader.',
      },
      {
        species: 'pike',
        abundance: isTrophyPikeWater ? 'Trophy / Prime' : 'Strong',
        bestLocations: 'Slack-water bayous, tributary creeks (Portage, Looking Glass, Sycamore, Maple), weeded backwaters & impoundments.',
        bestMonths: 'Apr–Jun & Sep–Nov',
        liveBait: 'Live suckers, large golden shiners & 4"–6" creek chubs.',
        lures: '1/2 oz white/chartreuse spinnerbaits, #3–#5 Mepps inline spinners, 5/8 oz spoons & suspending jerkbaits.',
        flyTackle: '5"–7" white/chartreuse deceivers, pike bunnies & weedguard divers.',
        liveBaitRig: 'Quick-strike sucker/chub rig under slip-float with 12" 40–60 lb wire/fluoro leader.',
        lureRig: 'MH casting or M spinning rod (creeks), 20–40 lb braid + 12" wire or 60 lb fluoro leader.',
        flyRig: '7–8 wt fly rod + 12" 20–30 lb knotable wire bite tippet.',
      },
      {
        species: 'crappie',
        abundance: 'Strong',
        bestLocations: 'Quiet oxbows, submerged brushpiles, Maple River/Bayou timber, and impoundment laydowns.',
        bestMonths: 'Apr–Jun (spawn) & Sep–Nov',
        liveBait: 'Live crappie minnows & red worms.',
        lures: '1/32–1/16 oz chartreuse/white tube jigs, Road Runners & Bobby Garland Baby Shad.',
        flyTackle: '#10–#12 marabou crappie jigs & small bead-head Woolly Buggers.',
        liveBaitRig: 'Light slip-bobber rig (4–6 lb mono, #6 Aberdeen hook) suspended just above submerged brush.',
        lureRig: 'UL spinning rod (4 lb mono) pitching 1/16 oz jigs tight to creek logjams.',
        flyRig: '4–5 wt floating line + 4X tippet.',
      },
      {
        species: 'perch',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'Lower river mouths, harbor channels, and impoundment sand/weed breaks.',
        bestMonths: 'Apr–May & Sep–Nov',
        liveBait: 'Emerald shiners, fathead minnows & red worms.',
        lures: '1/16 oz tungsten jigs, small blade baits & mini twister tails.',
        flyTackle: '#10–#12 mini Clousers & olive scud/nymph patterns.',
        liveBaitRig: 'Two-hook perch spreader or 1/4 oz drop-shot rig right off the bottom.',
        lureRig: 'UL spinning rod (4–6 lb line) vertical-jigged or hopped along mouth drop-offs.',
        flyRig: '4–5 wt intermediate line.',
      },
    ];
  } else if (
    /menominee|tahquamenon|manistique|escanaba|st\.?\s*marys|michigamme|paint|brule|thunder\s*bay|cheboygan|indian|black|blind\s*sucker|dollarville|au\s*train|sturgeon|ford|cedar/i.test(
      hay
    ) ||
    isUP
  ) {
    isTrophyPikeWater =
      /menominee|tahquamenon|manistique|escanaba|st\.?\s*marys|thunder\s*bay|cheboygan|indian|blind\s*sucker|dollarville|sturgeon/i.test(
        hay
      );
    trophyPikeNote = isTrophyPikeWater
      ? 'Renowned northern/UP predator river or wildlife flooding — dark tannin oxbows, sloughs, and Great Lakes mouths produce 36"–44"+ northern pike.'
      : null;
    riverContext = isColdHeadwater
      ? 'Coldwater northern/UP reach — resident brook & brown trout hold the swift cold water, while northern pike and occasional smallmouth/perch occupy slower beaver ponds, wildlife floodings, oxbows, and downstream flowages.'
      : 'Northern Michigan / UP coolwater river or flooding — strong northern pike and smallmouth bass in flowages, limestone runs & bends, with yellow perch and crappie in sheltered sloughs and mouths.';
    rawProfiles = [
      {
        species: 'pike',
        abundance: isTrophyPikeWater ? 'Trophy / Prime' : 'Strong',
        bestLocations: 'Dark-water oxbow bends, wildlife floodings (Blind Sucker, Dollarville, Sturgeon Sloughs), beaver ponds & Great Lakes river mouths.',
        bestMonths: 'May–Jun & Sep–Nov',
        liveBait: '6"–9" live suckers & large golden shiners.',
        lures: '#5 Mepps Bucktails, Jointed Rapala J13 (firetiger/perch), 5/8 oz red/white Daredevles & weedless Johnson Silver Minnow.',
        flyTackle: '6"–8" firetiger, perch & red/white pike bunnies and articulated deceivers.',
        liveBaitRig: 'Quick-strike sucker rig under heavy slip-float in slow sloughs & old flooded creek channels.',
        lureRig: 'MH/H casting rod with 30–50 lb braid + 12" titanium/steel leader.',
        flyRig: '8–9 wt rod + floating or intermediate line with 25–30 lb wire bite tippet.',
      },
      {
        species: 'bass',
        abundance: /menominee|michigamme|paint|cheboygan|indian|escanaba|ford/i.test(hay) ? 'Trophy / Prime' : 'Strong',
        bestLocations: 'Rocky dam tailwaters, limestone ledges (Ford/Cedar), boulder eddies, and warm flowage shorelines.',
        bestMonths: 'Jun–Sep',
        liveBait: 'Nightcrawlers, leeches & live minnows.',
        lures: 'Crayfish tubes, 1/8 oz Ned rigs, #3 Mepps inline spinners & topwater poppers.',
        flyTackle: 'Olive/rust crayfish patterns, Clouser Minnows & foam poppers.',
        liveBaitRig: 'Light split-shot drift rig or slip-bobber along rock shelves.',
        lureRig: '1/8–1/4 oz tube or Ned jig on 8 lb fluoro drifted across cobble/boulder seams.',
        flyRig: '6–7 wt floating line + 8–10 lb fluoro leader.',
      },
      {
        species: 'perch',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'River-mouth bays (Bay de Noc, St. Marys, Inland Waterway), Au Train Basin & Blind Sucker Flooding flats.',
        bestMonths: 'May–Jun & Sep–Nov',
        liveBait: 'Emerald shiners, fathead minnows & nightcrawler pieces.',
        lures: '1/16 oz tungsten jigs, small jigging raps & micro twister tails.',
        flyTackle: '#10 mini Clousers & bead-head leeches.',
        liveBaitRig: 'Light slip-bobber or drop-shot minnow rig along weedlines & stumps.',
        lureRig: 'UL spinning rod (4–6 lb line) hopped along sand/weed transitions.',
        flyRig: '4–5 wt intermediate line.',
      },
    ];
  } else {
    riverContext = isColdHeadwater
      ? 'Coldwater Michigan trout reach — trout dominate the fast shaded current; check slower oxbows, beaver ponds, warm backwaters, and downstream impoundments for northern pike, smallmouth bass, and panfish.' +
        grNote
      : 'Mixed-water Michigan creek/river reach — holds trout in cold feeder sections plus smallmouth bass, northern pike, crappie, and channel catfish in slower pools and downstream stretches.' +
        grNote;
    rawProfiles = [
      {
        species: 'pike',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'Slow oxbow bends, weeded backwaters, beaver ponds, and tributary confluences.',
        bestMonths: 'May–Jun & Sep–Nov',
        liveBait: '4"–7" live suckers, golden shiners & creek chubs.',
        lures: 'Inline spinners (#3–#5), 3/8 oz white spinnerbaits, 1/2 oz spoons & suspending jerkbaits.',
        flyTackle: '5"–6" white/chartreuse pike streamers & Woolly Buggers.',
        liveBaitRig: 'Quick-strike float rig with 12" wire or 60 lb fluoro leader in slow bends.',
        lureRig: 'M/MH rod, 20–30 lb braid + 12" wire or 40–60 lb fluoro leader.',
        flyRig: '7–8 wt fly rod + 12" wire bite tippet.',
      },
      {
        species: 'bass',
        abundance: 'Strong',
        bestLocations: 'Rocky seams, bridge pilings, and downstream warmer riffles.',
        bestMonths: 'Jun–Sep',
        liveBait: 'Nightcrawlers, hellgrammites & small creek chubs.',
        lures: 'Green-pumpkin tubes, 1/8 oz Ned rigs, small crankbaits & inline spinners.',
        flyTackle: 'Crayfish/minnow streamers & deer-hair poppers.',
        liveBaitRig: 'Light split-shot rig drifted along rock/gravel runs.',
        lureRig: '1/8 oz Ned rig or 3" tube on 8 lb fluorocarbon.',
        flyRig: '6 wt floating line + 8 lb fluoro leader.',
      },
      {
        species: 'crappie',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'Slack-water timber jams, backwater sloughs, and impoundment coves.',
        bestMonths: 'Apr–Jun & Sep–Oct',
        liveBait: 'Live crappie minnows & waxworms.',
        lures: '1/32–1/16 oz chartreuse/white tube jigs & hair jigs.',
        flyTackle: '#10 marabou micro-jigs & small Woolly Buggers.',
        liveBaitRig: 'Slip-bobber minnow rig (#6 Aberdeen hook) suspended around wood.',
        lureRig: 'UL spinning rod (4 lb mono) swimming tiny jigs past laydowns.',
        flyRig: '4–5 wt floating line + 4X tippet.',
      },
    ];
  }

  return {
    riverContext,
    isTrophyPikeWater,
    trophyPikeNote,
    isGearRestrictedTroutReach: isGR,
    tacklePreference,
    speciesProfiles: rawProfiles
      .filter((p) => activeSet.has(p.species))
      .map((seed) => resolveProfileForTackle(seed, tacklePreference, isGR)),
    sourceNote:
      'Compiled from MI DNR Master Angler records, MDNR Status of the Fishery reports, MI DNR Wildlife Flooding guides & Weekly Fishing Reports.',
  };
}
