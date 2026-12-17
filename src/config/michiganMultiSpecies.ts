import type {
  GeoJsonFeatureCollection,
  MultiSpeciesFilterState,
  MultiSpeciesHotspotProperties,
  MultiSpeciesId,
  StreamFeatureProperties,
} from '../types/trout';

export interface MultiSpeciesMeta {
  id: MultiSpeciesId;
  label: string;
  shortLabel: string;
  color: string;
  darkColor: string;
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

export const DEFAULT_MULTI_SPECIES_FILTER: MultiSpeciesFilterState = {
  enabled: false,
  species: [...ALL_MULTI_SPECIES],
  trophyPikeOnly: false,
};

export const MULTI_SPECIES_META: Record<MultiSpeciesId, MultiSpeciesMeta> = {
  pike: {
    id: 'pike',
    label: 'Northern Pike',
    shortLabel: 'Pike',
    color: '#15803d',
    darkColor: '#4ade80',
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
  baitsAndLures: string;
  recommendedRig: string;
}

export interface RiverMultiSpeciesGuide {
  riverContext: string;
  isTrophyPikeWater: boolean;
  trophyPikeNote: string | null;
  isGearRestrictedTroutReach: boolean;
  speciesProfiles: RiverSpeciesProfile[];
  sourceNote: string;
}

/**
 * Researched Michigan Trophy Pike & Multi-Species River/Impoundment Hotspots.
 * Grounded in Michigan DNR Master Angler records, MDNR Status of the Fishery reports,
 * and MDNR Weekly Fishing Reports.
 */
export const MICHIGAN_MULTISPECIES_HOTSPOTS: MultiSpeciesHotspotProperties[] = [
  {
    id: 'ms-stmarys-pike',
    name: 'St. Marys River (Ashmun & Munuscong Bays)',
    river: 'St. Marys River',
    county: 'Chippewa',
    region: 'Upper Peninsula',
    isTrophyPike: true,
    trophyRecordNote:
      'Premier MI DNR Master Angler 40"+ northern pike river; huge weedbeds & cold Great Lakes forage produce 15–22+ lb gators.',
    species: ['pike', 'perch', 'bass'],
    speciesCsv: 'pike,perch,bass',
    bestLocations:
      'Ashmun Bay, Munuscong River mouth, Raber Bay weed edges, and drop-offs near Sugar & Neebish islands.',
    bestSeasons: 'May–Jun (post-spawn weedlines) & Sep–Nov (massive fall feed)',
    baits: '6"–9" live suckers, #5 Mepps Bucktails, large Husky Jerks/X-Raps, 1 oz red/white Daredevle spoons, large swimbaits.',
    rigs: 'Quick-strike sucker rig under heavy slip-float (50 lb braid + 18" 80 lb fluoro/wire leader); heavy casting rod for spoons/jerkbaits.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Site of Michigan’s 2025 #1 Master Angler Northern Pike (48 inches, Delta County) — vast weedlines & river-mouth drop-offs.',
    species: ['pike', 'perch', 'bass'],
    speciesCsv: 'pike,perch,bass',
    bestLocations:
      'Rapid River & Kipling shorelines, Ogontz & Martin Bays, Escanaba River mouth flats, and Nahma/Fayette drop-offs.',
    bestSeasons: 'May–Jun, Sep–Nov, and first/late ice on tip-ups',
    baits: 'Large golden shiners/suckers, 6"–8" paddle-tail swimbaits, Johnson Silver Minnow, big rattling crankbaits; emerald shiners for jumbo perch.',
    rigs: 'Quick-strike live-bait rig with wire/heavy fluoro leader; 1/4 oz drop-shot or two-hook perch rig along sand/weed edges.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Documented 40"+ northern pike & muskellunge water in dark tannin river bends, submerged logs, and river-mouth bays.',
    species: ['pike', 'bass', 'perch'],
    speciesCsv: 'pike,bass,perch',
    bestLocations:
      'Slow oxbow bends below Lower Falls, Rivermouth State Park sloughs, and timber-lined channel edges.',
    bestSeasons: 'May–Jun & Sep–Oct (peak trophy predator window)',
    baits: '6" Husky Jerk / Jointed Rapala J13 (firetiger/perch), 3/4 oz white/chartreuse spinnerbaits, large weedless spoons, live suckers.',
    rigs: 'Medium-heavy casting setup with 40 lb braid + 12" steel/titanium leader; slow-trolled jointed minnows along 8–14 ft bends.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Premier UP river for trophy 2–4 lb smallmouth bass plus 36"–42" northern pike and walleye across power-company flowages.',
    species: ['pike', 'bass', 'catfish', 'crappie', 'perch'],
    speciesCsv: 'pike,bass,catfish,crappie,perch',
    bestLocations:
      'Below Hattie Street Dam, Chalk Hills & Grand Rapids flowages, and Michigamme/Brule confluence eddies.',
    bestSeasons: 'May–Oct (Peak smallmouth Jun–Sep; trophy pike May & Oct)',
    baits: 'Green-pumpkin tubes & Ned rigs (smallmouth); large spinnerbaits, bucktails & suckers (pike); cutbait (channel cats).',
    rigs: '1/4 oz tube jig on 8 lb fluoro for rock seams; 50 lb braid + wire leader for big flowage pike.',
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
    isTrophyPike: true,
    trophyRecordNote:
      '1,380-acre Muskegon River impoundment packed with white & redhorse suckers — famous MI DNR Master Angler trophy pike factory.',
    species: ['pike', 'bass', 'catfish', 'crappie', 'perch'],
    speciesCsv: 'pike,bass,catfish,crappie,perch',
    bestLocations:
      'Croton Pond stump flats & Little Muskegon arm, Hardy Pond weed breaks, and lower Muskegon bayous near Bridgeton & Muskegon Lake.',
    bestSeasons: 'May–Jun & Sep–Nov (open water) + Jan–Feb tip-ups',
    baits: '6"–9" live suckers/chubs, 1 oz spoons, large suspending jerkbaits; crawdad tubes for river smallmouth; cut sucker for catfish.',
    rigs: 'Quick-strike sucker rig with 60–80 lb fluoro leader; Carolina slip-sinker rig below Croton Dam for summer channel/flathead cats.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Fertile river-fed flowages below Mio hold massive northern pike, smallmouth bass, walleye, and channel catfish below Foote Dam.',
    species: ['pike', 'bass', 'catfish', 'perch', 'crappie'],
    speciesCsv: 'pike,bass,catfish,perch,crappie',
    bestLocations:
      'Alcona & Cooke Pond flooded timber/weed flats, Foote Pond bayous, and lower river below Foote Dam (channel cats & smallmouth).',
    bestSeasons: 'May–Oct (midsummer flow keeps flowages cooler and more active than natural lakes)',
    baits: 'Spinnerbaits, large Daredevles, live suckers (pike); crawfish crankbaits & tubes (smallmouth); crawlers/cutbait (lower river cats).',
    rigs: 'Wire-leader casting/trolling rig along flooded river channel edges; 1/8–1/4 oz Ned/tube rigs for flowage smallmouth.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Deep flooded river channels and weedy backwaters produce Master Angler 36"–42" northern pike alongside walleye, smallmouth, and slab crappie.',
    species: ['pike', 'bass', 'crappie', 'perch'],
    speciesCsv: 'pike,bass,crappie,perch',
    bestLocations:
      'Hodenpyl Pond submerged stumps & creek arms, Tippy Pond weed bays, and Manistee Lake mouth flats.',
    bestSeasons: 'May–Jun & Sep–Nov (pike/crappie); Jun–Sep (smallmouth)',
    baits: 'Live suckers, 6" swimbaits, Suspending X-Raps (pike); 1/16 oz crappie tubes & minnows around flooded timber.',
    rigs: 'Slip-bobber + quick-strike sucker rig on channel drop-offs; ultralight slip-bobber minnow rig in brushy coves.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Massive warmwater river system — trophy flathead & channel catfish, big bayou northern pike, smallmouth bass, crappie, and spring perch.',
    species: ['pike', 'bass', 'catfish', 'crappie', 'perch'],
    speciesCsv: 'pike,bass,catfish,crappie,perch',
    bestLocations:
      'Eastmanville Bayou, Stearns & Pottawattomie Bayous (pike/crappie/perch), 6th St. Dam tailwater & deep outside logjam bends (flatheads/smallmouth).',
    bestSeasons: 'Apr–Jun (crappie/pike/smallmouth), Jun–Sep (flathead/channel catfish nights), Oct–Nov (fall pike)',
    baits: 'Live bluegill/chubs (flatheads); cut sucker/shad (channels); white spinnerbaits & suckers (bayou pike); minnows/jigs (crappie).',
    rigs: 'Santee Cooper or Carolina 2–3 oz no-roll sinker rig with 7/0 circle hook for flatheads; slip-bobber minnow rigs in bayou timber.',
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
    isTrophyPike: false,
    trophyRecordNote:
      'Home to Michigan’s 2025 #1 Master Angler Flathead Catfish (47.80 inches, Berrien County) plus strong channel catfish, smallmouth & backwater pike.',
    species: ['catfish', 'bass', 'pike', 'crappie', 'perch'],
    speciesCsv: 'catfish,bass,pike,crappie,perch',
    bestLocations:
      'Deep timber holes below Berrien Springs & Buchanan dams (trophy flatheads), rocky runs (smallmouth), and slack oxbow pockets (pike/crappie).',
    bestSeasons: 'May–Sep (flathead & channel catfish peak at dusk/night); Apr–Oct (smallmouth)',
    baits: 'Live bluegill, creek chubs or bullheads (trophy flatheads); cut shad/sucker & dipbait (channels); crayfish tubes & crankbaits (smallmouth).',
    rigs: 'Heavy 8\' MH/H catfish rod, 50–65 lb braid, 2–4 oz no-roll slip-sinker Carolina rig with 8/0 circle hook.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Proven big-water fishery for 30+ lb flathead & channel catfish, big northern pike in Morrow/Allegan weedbeds, smallmouth bass, and slab crappie.',
    species: ['pike', 'catfish', 'bass', 'crappie', 'perch'],
    speciesCsv: 'pike,catfish,bass,crappie,perch',
    bestLocations:
      'Below Allegan Dam (catfish & smallmouth), Morrow Lake stump flats & Swan Creek backwaters (pike & crappie), and Saugatuck lower bayous.',
    bestSeasons: 'Apr–Jun (crappie/pike), Jun–Sep (catfish & smallmouth), Sep–Nov (fall pike)',
    baits: 'Live bluegill/cut sucker (catfish); 1/2 oz chatterbaits & live suckers (pike); 1/16 oz crappie jigs & minnows.',
    rigs: 'Carolina slip-sinker catfish rig in deep bends; wire-leader swimbait/spinnerbait casting in Lake Allegan & Morrow flats.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'MI DNR-cited underutilized northern pike system rich in redhorse/white suckers, plus big channel catfish, smallmouth bass, and fall/spring perch.',
    species: ['pike', 'catfish', 'bass', 'perch', 'crappie'],
    speciesCsv: 'pike,catfish,bass,perch,crappie',
    bestLocations:
      'Free-flowing Tittabawassee rock runs (smallmouth), below Dow Dam & Zilwaukee Bridge (channel cats & walleye), and river-mouth bayous (pike/perch).',
    bestSeasons: 'Apr–Jun & Sep–Nov (pike/perch); Jun–Sep (smallmouth & channel catfish)',
    baits: 'White/chartreuse spinnerbaits, jointed minnows & live suckers (pike); cut shad/shrimp/crawlers (channel cats); emerald shiners (perch).',
    rigs: '1–2 oz slip-sinker catfish rig; heavy casting leader for pike; perch two-hook spreader rig near Saginaw River mouth.',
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
    isTrophyPike: false,
    trophyRecordNote:
      'Premier SE Michigan smallmouth river with strong northern pike & crappie in impoundments and seasonal yellow perch runs at Lake Erie mouth.',
    species: ['bass', 'pike', 'crappie', 'perch', 'catfish'],
    speciesCsv: 'bass,pike,crappie,perch,catfish',
    bestLocations:
      'Dexter-to-Ann Arbor gravel riffles (smallmouth), Kent/Barton/Belleville Lake weedlines (pike & crappie), and Lake Erie mouth (yellow perch).',
    bestSeasons: 'May–Oct (smallmouth & pike); Apr–May & Oct (crappie & mouth perch)',
    baits: 'Green-pumpkin Ned rigs & topwater poppers (smallmouth); inline spinners & chatterbaits (pike); emerald shiners (perch).',
    rigs: '1/8 oz Ned rig on 8 lb fluoro for wading smallmouth; light slip-bobber minnow rig for crappie/perch.',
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
    isTrophyPike: true,
    trophyRecordNote:
      '9,000-acre flooded timber impoundment on the South Branch Thunder Bay River — legendary northern pike, largemouth bass & slab crappie water.',
    species: ['pike', 'bass', 'crappie', 'perch'],
    speciesCsv: 'pike,bass,crappie,perch',
    bestLocations:
      'Flooded stump fields & old river channels of Fletcher Pond, plus 7th/9th Street Pond & Four Mile Dam impoundments.',
    bestSeasons: 'May–Jun & Sep–Oct (pike/bass/crappie)',
    baits: 'Weedless Johnson Silver Minnow spoons, 1/2 oz spinnerbaits, frog/buzzbaits, live suckers; 1/16 oz crappie jigs around stumps.',
    rigs: '30–50 lb braid + 12" wire leader for weedless spoons & spinnerbaits through heavy timber; slip-bobber minnow rig for crappie.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Connected river-lake chain holding trophy 38"+ northern pike, jumbo yellow perch, walleye, and clear-water smallmouth bass.',
    species: ['pike', 'perch', 'bass', 'crappie'],
    speciesCsv: 'pike,perch,bass,crappie',
    bestLocations:
      'Indian River spread/weedbeds, Pigeon & Sturgeon River mouths entering Burt/Mullett Lakes, and Cheboygan River below the lock.',
    bestSeasons: 'May–Jun & Sep–Nov (trophy pike & jumbo perch)',
    baits: 'Large jerkbaits, live suckers & #5 bucktails (pike); emerald shiners on drop-shots/spreaders (jumbo perch); tubes (smallmouth).',
    rigs: 'Quick-strike sucker rig on river-mouth drop-offs; 1/4 oz drop-shot rig with minnow for deep channel perch.',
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
    isTrophyPike: true,
    trophyRecordNote:
      'Remote dark-water UP river with miles of quiet oxbow sloughs holding 36"–42" northern pike, walleye, and smallmouth bass.',
    species: ['pike', 'bass', 'perch'],
    speciesCsv: 'pike,bass,perch',
    bestLocations:
      'Oxbow bayous between Germfask and Mead Creek, Seney Wildlife Refuge boundary reaches, and lower river above Manistique dam.',
    bestSeasons: 'May–Jun & Sep–Oct',
    baits: 'Firetiger/gold Husky Jerks, #4–#5 Mepps spinners, weedless spoons, live suckers.',
    rigs: 'Medium-heavy casting rod with 30 lb braid + steel/titanium leader for timber-lined oxbows.',
    accessTip: 'DNR launches at Mead Creek State Forest Campground, Germfask, and Manistique.',
    sourceAttribution: 'MI DNR Northern Lake Michigan / UP Fisheries Unit',
    lat: 46.1545,
    lng: -86.0545,
  },
];

export function getMultiSpeciesHotspotsGeoJson(
  filter: MultiSpeciesFilterState
): GeoJsonFeatureCollection<MultiSpeciesHotspotProperties> {
  const activeSet = new Set(filter.species);
  const filtered = MICHIGAN_MULTISPECIES_HOTSPOTS.filter((spot) => {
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

/**
 * Resolves a location-accurate Multi-Species River Guide (Pike, Bass, Catfish, Perch, Crappie)
 * for any tapped stream/river in Michigan, respecting coldwater headwaters vs. warmwater/lower
 * rivers and strictly warning on Gear Restricted (Artificial Flies Only) trout stretches.
 */
export function getRiverMultiSpeciesGuide(
  stream: StreamFeatureProperties,
  selectedSpecies: MultiSpeciesId[] = ALL_MULTI_SPECIES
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
    ? ' (Note: This reach is Gear Restricted — Artificial Flies Only; use wire-tipped streamer flies here and save conventional baits/rigs for non-GR sections!)'
    : '';

  // Match watershed-specific multi-species profile
  let riverContext = '';
  let isTrophyPikeWater = false;
  let trophyPikeNote: string | null = null;
  let profiles: RiverSpeciesProfile[] = [];

  if (/au\s*sable/i.test(hay)) {
    const isLower = stream.centerLng > -84.15 || isType3Or4;
    isTrophyPikeWater = isLower;
    trophyPikeNote = isLower
      ? 'Lower Au Sable impoundments (Alcona, Cooke, Foote Ponds) hold 36"+ northern pike around flooded timber and weed edges.'
      : null;
    riverContext = isLower
      ? 'Lower Au Sable & impoundment tailwaters transition from trout into strong smallmouth bass, trophy impoundment northern pike, channel catfish below Foote Dam, and panfish in backwaters.'
      : 'Upper Au Sable is primarily coldwater trout habitat — northern pike and smallmouth bass appear mostly in slower backwaters, oxbows, and downstream toward Mio/Alcona impoundments.';
    profiles = [
      {
        species: 'pike',
        abundance: isLower ? 'Trophy / Prime' : 'Seasonal / Lower Reach',
        bestLocations: isLower
          ? 'Alcona, Cooke & Foote Pond weedbeds, flooded timber, and slow eddies below Mio/Foote dams.'
          : 'Slow warm sloughs, Wakeley/Mio backwaters, and downstream impoundments.',
        bestMonths: 'May–Jun & Sep–Nov',
        baitsAndLures: isGR
          ? 'Large 5"–7" pike/deceiver streamers on wire bite tippet (Flies-Only reach).'
          : '6"–8" live suckers, #5 Mepps spinners, red/white Daredevles, white spinnerbaits, 6" Husky Jerks.',
        recommendedRig: isGR
          ? '8–9 wt fly rod + 20–30 lb wire bite tippet.'
          : 'Quick-strike sucker rig under slip-float or MH casting rod with 30 lb braid + 12" 60–80 lb fluoro/wire leader.',
      },
      {
        species: 'bass',
        abundance: isLower ? 'Strong' : 'Seasonal / Lower Reach',
        bestLocations: 'Rocky runs below Mio, Alcona & Foote dams and warm cobble flats.',
        bestMonths: 'Jun–Sep',
        baitsAndLures: isGR
          ? 'Crayfish streamers, Clouser Minnows & deer-hair poppers.'
          : 'Green-pumpkin tube jigs, Ned rigs, crayfish crankbaits & topwater poppers.',
        recommendedRig: '1/8–1/4 oz Ned or tube jig on 8 lb fluorocarbon leader.',
      },
      ...(isLower
        ? [
            {
              species: 'catfish' as const,
              abundance: 'Strong' as const,
              bestLocations: 'Deep holes & current seams below Foote Dam down to Oscoda.',
              bestMonths: 'Jun–Sep (dusk & night)',
              baitsAndLures: 'Fresh cut sucker/shad, nightcrawlers, or chicken liver.',
              recommendedRig: 'Carolina 1–2 oz no-roll slip-sinker rig with 5/0 circle hook on 20–30 lb leader.',
            },
            {
              species: 'perch' as const,
              abundance: 'Seasonal / Lower Reach' as const,
              bestLocations: 'Foote/Cooke Pond weed edges & lower river mouth near Oscoda.',
              bestMonths: 'May–Jun & Sep–Oct',
              baitsAndLures: 'Emerald shiners, fathead minnows, small 1/16 oz jigs.',
              recommendedRig: 'Drop-shot or slip-bobber minnow rig 6"–12" off bottom.',
            },
          ]
        : []),
    ];
  } else if (/manistee|muskegon|pere\s*marquette/i.test(hay)) {
    const isLowerOrBig = isType3Or4 || /muskegon/i.test(hay);
    isTrophyPikeWater = isLowerOrBig;
    trophyPikeNote = isLowerOrBig
      ? 'Impoundments & lower bayous (Croton/Hardy Pond, Hodenpyl/Tippy backwaters, PM/Manistee Lake mouths) hold Master Angler 36"–42" northern pike feeding on suckers.'
      : null;
    riverContext = isLowerOrBig
      ? 'Major Lake Michigan river system — beyond trout/steelhead, its impoundments and lower bayous support trophy northern pike, quality smallmouth bass, crappie in timber coves, and summer channel/flathead catfish (Muskegon).'
      : 'Upper coldwater reach — trout dominate the main flow; target northern pike and panfish in slow oxbows, beaver ponds, and downstream impoundments.';
    profiles = [
      {
        species: 'pike',
        abundance: isLowerOrBig ? 'Trophy / Prime' : 'Seasonal / Lower Reach',
        bestLocations:
          'Slow river bayous, Croton/Hardy/Hodenpyl/Tippy backwater weedlines, and creek-mouth eddies.',
        bestMonths: 'May–Jun & Sep–Nov',
        baitsAndLures: isGR
          ? 'Large white/chartreuse pike streamers with wire bite tippet (Flies-Only reach).'
          : 'Live white suckers (6"–9"), 5/8 oz Daredevle spoons, suspending jerkbaits, 1/2 oz white spinnerbaits.',
        recommendedRig: isGR
          ? '8–9 wt fly rod + 12" knotable wire tippet.'
          : 'Quick-strike twin-treble sucker rig with 60–80 lb fluoro/wire leader under a large slip-float.',
      },
      {
        species: 'bass',
        abundance: isLowerOrBig ? 'Strong' : 'Seasonal / Lower Reach',
        bestLocations: 'Gravel/cobble tailwaters (Croton, Tippy), undercut wood, and impoundment points.',
        bestMonths: 'Jun–Sep',
        baitsAndLures: isGR
          ? 'Crayfish/sculpin streamers & poppers.'
          : '3" green-pumpkin tubes, Ned rigs, wacky Senkos, and squarebill crankbaits.',
        recommendedRig: '1/8–1/4 oz mushroom Ned head or tube jig on 8–10 lb fluoro.',
      },
      ...(isLowerOrBig
        ? [
            {
              species: 'crappie' as const,
              abundance: 'Strong' as const,
              bestLocations: 'Flooded timber coves, oxbow laydowns, and slow bayou brushpiles.',
              bestMonths: 'Apr–Jun & Sep–Oct',
              baitsAndLures: 'Live crappie minnows, 1/16 oz chartreuse/white tubes or hair jigs.',
              recommendedRig: 'Slip-bobber minnow rig (#6 Aberdeen hook) set 2–6 ft down over brush.',
            },
            {
              species: 'catfish' as const,
              abundance: /muskegon/i.test(hay) ? ('Strong' as const) : ('Seasonal / Lower Reach' as const),
              bestLocations: 'Deep outside bends, submerged logjams, and lower river holes near mouth lakes.',
              bestMonths: 'Jun–Sep (evening/night)',
              baitsAndLures: 'Cut sucker/shad, nightcrawlers, or live bluegill (lower Muskegon flatheads).',
              recommendedRig: '1–3 oz no-roll slip-sinker Carolina rig with 6/0 circle hook.',
            },
            {
              species: 'perch' as const,
              abundance: 'Seasonal / Lower Reach' as const,
              bestLocations: 'Lower river mouths (Muskegon Lake, Manistee Lake, PM Lake) and impoundment flats.',
              bestMonths: 'May & Sep–Nov',
              baitsAndLures: 'Fathead minnows, emerald shiners, small tungsten jigs tipped with wigglers.',
              recommendedRig: 'Two-hook perch spreader or 1/4 oz drop-shot rig.',
            },
          ]
        : []),
    ];
  } else if (/grand|rogue|kalamazoo|st\.?\s*joseph|huron|shiawassee|flint|cass|tittabawassee|saginaw|thornapple|flat|maple|raisin/i.test(hay) || isSouthern) {
    isTrophyPikeWater = /grand|kalamazoo|tittabawassee|saginaw/i.test(hay);
    trophyPikeNote = isTrophyPikeWater
      ? 'Bayous, oxbows, and impoundments along this watershed produce 36"+ Master Angler northern pike alongside trophy catfish.'
      : null;
    riverContext =
      'Fertile southern/central Michigan river corridor — prime warmwater multi-species water for smallmouth & largemouth bass, channel & flathead catfish, bayou northern pike, slab crappie, and river-mouth yellow perch.' +
      grNote;
    profiles = [
      {
        species: 'bass',
        abundance: 'Trophy / Prime',
        bestLocations: 'Bridge pilings, rocky riffle seams, dam tailwaters (smallmouth) & weedy bayous (largemouth).',
        bestMonths: 'May–Oct (Peak: Jun–Sep)',
        baitsAndLures: isGR
          ? 'Crayfish patterns, Clousers & topwater poppers.'
          : 'Green-pumpkin tubes, Ned rigs, 3/8 oz chatterbaits, wacky Senkos, Whopper Ploppers.',
        recommendedRig: '1/8–1/4 oz Ned/tube jig for current seams; Texas-rigged creature bait around wood.',
      },
      {
        species: 'catfish',
        abundance: /st\.?\s*joseph|grand|kalamazoo|saginaw|tittabawassee/i.test(hay)
          ? 'Trophy / Prime'
          : 'Strong',
        bestLocations: 'Deep outside bends, rootballs/logjams, and scour holes below dams.',
        bestMonths: 'May–Sep (Peak: warm dusk & night)',
        baitsAndLures:
          'Live bluegill or creek chubs (trophy flatheads); fresh cut sucker/shad, shrimp, or dipbait (channel cats).',
        recommendedRig:
          'Carolina slip-sinker (1–3 oz no-roll weight) or Santee Cooper float rig with 5/0–8/0 circle hook on 30–50 lb leader.',
      },
      {
        species: 'pike',
        abundance: isTrophyPikeWater ? 'Trophy / Prime' : 'Strong',
        bestLocations: 'Slack-water bayous, tributary mouths, weeded backwaters, and impoundment flats.',
        bestMonths: 'Apr–Jun & Sep–Nov',
        baitsAndLures:
          'Live suckers/large shiners, 1/2 oz white/chartreuse spinnerbaits, 5/8 oz spoons, suspending jerkbaits.',
        recommendedRig:
          'Quick-strike sucker rig under slip-float or MH casting setup with 30–50 lb braid + 12" wire/80 lb fluoro leader.',
      },
      {
        species: 'crappie',
        abundance: 'Strong',
        bestLocations: 'Quiet oxbows, submerged brushpiles, marina slips, and impoundment laydowns.',
        bestMonths: 'Apr–Jun (spawn) & Sep–Nov',
        baitsAndLures: 'Live crappie minnows, 1/32–1/16 oz chartreuse/white tube jigs or Bobby Garland Baby Shad.',
        recommendedRig: 'Light slip-bobber rig (4–6 lb mono, #6 Aberdeen hook) suspended just above submerged brush.',
      },
      {
        species: 'perch',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'Lower river mouths, harbor channels, and impoundment sand/weed breaks.',
        bestMonths: 'Apr–May & Sep–Nov',
        baitsAndLures: 'Emerald shiners, fathead minnows, red worms, small blade baits.',
        recommendedRig: 'Two-hook perch spreader or 1/4 oz drop-shot rig right off the bottom.',
      },
    ];
  } else if (/menominee|tahquamenon|manistique|escanaba|st\.?\s*marys|michigamme|paint|brule|thunder\s*bay|cheboygan|indian|black/i.test(hay) || isUP) {
    isTrophyPikeWater = /menominee|tahquamenon|manistique|escanaba|st\.?\s*marys|thunder\s*bay|cheboygan|indian/i.test(hay);
    trophyPikeNote = isTrophyPikeWater
      ? 'Renowned northern/UP predator river — dark tannin oxbows, flowages, and Great Lakes mouths produce 36"–44"+ northern pike.'
      : null;
    riverContext = isColdHeadwater
      ? 'Coldwater northern/UP reach — resident brook & brown trout hold the swift cold water, while northern pike and occasional smallmouth/perch occupy slower beaver ponds, oxbows, and downstream flowages.'
      : 'Northern Michigan / UP coolwater river — strong northern pike and smallmouth bass in flowages & bends, with yellow perch and crappie in sheltered backwaters and mouths.';
    profiles = [
      {
        species: 'pike',
        abundance: isTrophyPikeWater ? 'Trophy / Prime' : 'Strong',
        bestLocations: 'Dark-water oxbow bends, beaver ponds, submerged wood, and Great Lakes river-mouth weedbeds.',
        bestMonths: 'May–Jun & Sep–Nov',
        baitsAndLures:
          '6"–9" live suckers, #5 Mepps Bucktails, Jointed Rapala J13 (firetiger/perch), weedless Johnson Silver Minnow.',
        recommendedRig:
          'MH/H casting rod with 40 lb braid + 12" titanium/steel leader; quick-strike sucker rig under heavy float in slow sloughs.',
      },
      {
        species: 'bass',
        abundance: /menominee|michigamme|paint|cheboygan|indian|escanaba/i.test(hay) ? 'Trophy / Prime' : 'Strong',
        bestLocations: 'Rocky dam tailwaters, boulder eddies, and warm flowage shorelines.',
        bestMonths: 'Jun–Sep',
        baitsAndLures: 'Crayfish tubes, Ned rigs, #3 Mepps inline spinners, topwater poppers.',
        recommendedRig: '1/8–1/4 oz tube or Ned jig on 8 lb fluoro drifted across cobble/boulder seams.',
      },
      {
        species: 'perch',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'River-mouth bays (Bay de Noc, St. Marys, Inland Waterway) and flowage sand flats.',
        bestMonths: 'May–Jun & Sep–Nov',
        baitsAndLures: 'Minnows, nightcrawler pieces, small 1/16 oz jigs.',
        recommendedRig: 'Light slip-bobber or drop-shot minnow rig along weedlines.',
      },
    ];
  } else {
    riverContext = isColdHeadwater
      ? 'Coldwater Michigan trout reach — trout dominate the fast shaded current; check slower oxbows, warm backwaters, and downstream impoundments for northern pike, smallmouth bass, and panfish.' +
        grNote
      : 'Mixed-water Michigan river reach — holds trout in cold feeder sections plus smallmouth bass, northern pike, panfish, and channel catfish in slower pools and downstream stretches.' +
        grNote;
    profiles = [
      {
        species: 'pike',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'Slow oxbow bends, weeded backwaters, and tributary confluences.',
        bestMonths: 'May–Jun & Sep–Nov',
        baitsAndLures: isGR
          ? 'Large pike streamers on wire tippet (Flies-Only reach).'
          : 'Inline spinners (#4–#5), 3/8 oz white spinnerbaits, spoons, or live suckers.',
        recommendedRig: isGR
          ? '8 wt fly rod + wire bite tippet.'
          : '30 lb braid + 12" wire or 60 lb fluoro leader; quick-strike float rig in slow bends.',
      },
      {
        species: 'bass',
        abundance: 'Strong',
        bestLocations: 'Rocky seams, bridge pilings, and downstream warmer riffles.',
        bestMonths: 'Jun–Sep',
        baitsAndLures: isGR
          ? 'Crayfish/minnow streamers & poppers.'
          : 'Green-pumpkin tubes, Ned rigs, small crankbaits & inline spinners.',
        recommendedRig: '1/8 oz Ned rig or 3" tube on 8 lb fluorocarbon.',
      },
      {
        species: 'crappie',
        abundance: 'Seasonal / Lower Reach',
        bestLocations: 'Slack-water timber jams, backwater sloughs, and impoundment coves.',
        bestMonths: 'Apr–Jun & Sep–Oct',
        baitsAndLures: 'Live crappie minnows or 1/16 oz chartreuse/white tube jigs.',
        recommendedRig: 'Slip-bobber minnow rig (#6 Aberdeen hook) suspended around wood.',
      },
    ];
  }

  return {
    riverContext,
    isTrophyPikeWater,
    trophyPikeNote,
    isGearRestrictedTroutReach: isGR,
    speciesProfiles: profiles.filter((p) => activeSet.has(p.species)),
    sourceNote:
      'Compiled from MI DNR Master Angler records, MDNR Status of the Fishery reports, and MDNR Weekly Fishing Reports.',
  };
}
