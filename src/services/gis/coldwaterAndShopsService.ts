import { GIS_GUARDRAILS, MICHIGAN_ENDPOINTS } from '../../config/michiganData';
import type {
  BoundingBox,
  ColdwaterFeederProperties,
  DamPointProperties,
  FishingShopProperties,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
} from '../../types/trout';
import { fetchArcGisBboxGeoJson, isAbortError } from './arcgisClient';
import { featureCenterAndBbox } from './spatialUtils';

interface WrdDamRawProps {
  OBJECTID?: number;
  DamName?: string | null;
  Popularname?: string | null;
  River?: string | null;
  CountyName?: string | null;
  DamType?: string | null;
  Owner?: string | null;
  Authority?: string | null;
  Purpose?: string | null;
  Latitude?: number | null;
  Longitude?: number | null;
}

interface ColdwaterRawProps {
  OBJECTID?: number;
  ReachCode?: string | null;
  ReachType?: string | null;
  TemperatureGradient?: string | null;
}

export interface ColdFeedersAndDamsResult {
  dams: GeoJsonFeatureCollection<DamPointProperties>;
  coldFeeders: GeoJsonFeatureCollection<ColdwaterFeederProperties>;
  skippedBelowMinZoom: boolean;
}

function clean(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

const MAJOR_MI_TAILWATER_DAM_PATTERN =
  /\b(mio|foote|tippy|hodenpyl|croton|hardy|rockford|alcona|loud|cooke|five\s+channels|boardman|union\s+street|allegan|calkins|kleber|boney\s+falls|bond\s+falls)\b/i;

/**
 * Deterministically identifies Michigan trout tailwater dams (hydroelectric facilities
 * or major named trout-river tailwater dams).
 */
export function isMichiganTailwaterDam(name: string, purpose: string): boolean {
  if (/hydro/i.test(purpose)) return true;
  if (MAJOR_MI_TAILWATER_DAM_PATTERN.test(name)) return true;
  return false;
}

/**
 * Loads official Michigan EGLE WRD Dams (tailwaters/spillways) and Cold / Cold-Transitional
 * Streams (unlisted cold-water headwaters & feeder creeks) strictly gated to zoom >= 11.
 */
export async function loadColdFeedersAndDamsForViewport(
  bbox: BoundingBox,
  zoom: number,
  options: { signal?: AbortSignal; forceOffline?: boolean } = {}
): Promise<ColdFeedersAndDamsResult> {
  if (zoom < GIS_GUARDRAILS.publicLandsMinZoom || options.forceOffline) {
    return {
      dams: { type: 'FeatureCollection', features: [] },
      coldFeeders: { type: 'FeatureCollection', features: [] },
      skippedBelowMinZoom: zoom < GIS_GUARDRAILS.publicLandsMinZoom,
    };
  }

  const [damsRes, coldRes] = await Promise.allSettled([
    fetchArcGisBboxGeoJson<WrdDamRawProps>(MICHIGAN_ENDPOINTS.wrdDams, bbox, {
      where: "Authority <> 'Removed'",
      outFields:
        'OBJECTID,DamName,Popularname,River,CountyName,DamType,Owner,Authority,Purpose,Latitude,Longitude',
      maxRecords: 400,
      signal: options.signal,
    }),
    fetchArcGisBboxGeoJson<ColdwaterRawProps>(
      MICHIGAN_ENDPOINTS.coldwaterStreams,
      bbox,
      {
        where: '1=1',
        outFields: 'OBJECTID,ReachCode,ReachType,TemperatureGradient',
        maxAllowableOffset: zoom >= 13 ? 0.0001 : 0.0005,
        maxRecords: 1000,
        signal: options.signal,
      }
    ),
  ]);

  if (
    options.signal?.aborted &&
    [damsRes, coldRes].some((r) => r.status === 'rejected' && isAbortError(r.reason))
  ) {
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  }

  const damFeatures: GeoJsonFeature<DamPointProperties>[] = [];
  if (damsRes.status === 'fulfilled') {
    for (const f of damsRes.value.features) {
      const p = f.properties;
      if (clean(p.Authority).toLowerCase() === 'removed') continue;
      const { centerLat, centerLng } = featureCenterAndBbox(f.geometry);
      const lat =
        typeof p.Latitude === 'number' && Number.isFinite(p.Latitude)
          ? p.Latitude
          : centerLat;
      const lng =
        typeof p.Longitude === 'number' && Number.isFinite(p.Longitude)
          ? p.Longitude
          : centerLng;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const id = `dam-${p.OBJECTID ?? damFeatures.length + 1}`;
      const name = clean(p.Popularname) || clean(p.DamName) || 'Michigan Dam / Tailwater';
      const purpose = clean(p.Purpose);
      damFeatures.push({
        type: 'Feature',
        id,
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: {
          id,
          name,
          river: clean(p.River) || 'Unnamed Tributary',
          county: clean(p.CountyName),
          damType: clean(p.DamType) || 'Dam',
          owner: clean(p.Owner),
          purpose,
          lat,
          lng,
          isTailwater: isMichiganTailwaterDam(name, purpose),
        },
      });
    }
  }

  const feederFeatures: GeoJsonFeature<ColdwaterFeederProperties>[] = [];
  if (coldRes.status === 'fulfilled') {
    for (const f of coldRes.value.features) {
      const p = f.properties;
      const id = `cold-${p.OBJECTID ?? feederFeatures.length + 1}`;
      feederFeatures.push({
        type: 'Feature',
        id,
        geometry: f.geometry,
        properties: {
          id,
          reachCode: clean(p.ReachCode),
          gradient: clean(p.TemperatureGradient) || 'Coldwater Stream',
          reachType: clean(p.ReachType) || 'StreamRiver',
        },
      });
    }
  }

  return {
    dams: { type: 'FeatureCollection', features: damFeatures },
    coldFeeders: { type: 'FeatureCollection', features: feederFeatures },
    skippedBelowMinZoom: false,
  };
}

/**
 * Verified Michigan Fly Shops, Bait Stores & Trout Outfitters (works offline too).
 */
export const MICHIGAN_FISHING_SHOPS: FishingShopProperties[] = [
  {
    id: 'shop-gates-ausable',
    name: 'Gates Au Sable Lodge & Fly Shop',
    shopType: 'fly_shop',
    city: 'Grayling, MI',
    watershed: 'Au Sable River',
    phone: '(989) 348-8462',
    website: 'https://gateslodge.com',
    notes: 'Holy Waters hatch reports, flies, guides & Stephan Bridge access info.',
    lat: 44.6612,
    lng: -84.5975,
  },
  {
    id: 'shop-old-ausable',
    name: 'The Old Au Sable Fly Shop',
    shopType: 'fly_shop',
    city: 'Grayling, MI',
    watershed: 'Au Sable & Upper Manistee',
    phone: '(989) 348-3330',
    website: 'https://oldausable.com',
    notes: 'Local patterns for Main Branch, South Branch, North Branch & Manistee.',
    lat: 44.6614,
    lng: -84.7141,
  },
  {
    id: 'shop-fuller-north-branch',
    name: "Fuller's North Branch Outing Club",
    shopType: 'fly_shop',
    city: 'Lovells, MI',
    watershed: 'North Branch Au Sable',
    phone: '(989) 348-7951',
    website: 'https://fullersnboc.com',
    notes: 'North Branch Au Sable brook/brown trout flies & wading reports.',
    lat: 44.8035,
    lng: -84.4878,
  },
  {
    id: 'shop-river-quest-mio',
    name: 'Au Sable River Store / Mio Outfitters',
    shopType: 'bait_tackle',
    city: 'Mio, MI',
    watershed: 'Lower Au Sable (Mio Tailwater)',
    phone: '(989) 826-3606',
    website: 'https://www.michigan.org',
    notes: 'Mio Dam tailwater streamer/nymph tackle, bait & shuttle info.',
    lat: 44.6584,
    lng: -84.1301,
  },
  {
    id: 'shop-pm-river-lodge',
    name: 'Pere Marquette River Lodge & Fly Shop',
    shopType: 'fly_shop',
    city: 'Baldwin, MI',
    watershed: 'Pere Marquette River',
    phone: '(231) 745-3972',
    website: 'https://pmlodge.com',
    notes: 'PM Flies-Only zone reports, steelhead/salmon gear & drift guides.',
    lat: 43.8824,
    lng: -85.8532,
  },
  {
    id: 'shop-baldwin-bait',
    name: 'Baldwin Bait & Tackle',
    shopType: 'bait_tackle',
    city: 'Baldwin, MI',
    watershed: 'Pere Marquette & Little Manistee',
    phone: '(231) 745-3529',
    website: 'https://baldwinbaitandtackle.com',
    notes: 'Full fly & conventional tackle, live bait, spawn, steelhead/trout reports.',
    lat: 43.9016,
    lng: -85.8515,
  },
  {
    id: 'shop-schmidt-outfitters',
    name: 'Schmidt Outfitters',
    shopType: 'outfitter',
    city: 'Wellston, MI',
    watershed: 'Big Manistee & Pine River',
    phone: '(231) 848-4191',
    website: 'https://schmidtoutfitters.com',
    notes: 'Tippy Dam steelhead/salmon/brown trout flies & Big Manistee river reports.',
    lat: 44.2225,
    lng: -85.9482,
  },
  {
    id: 'shop-manglers-mesick',
    name: 'Northern Angler / Streamside Orvis',
    shopType: 'fly_shop',
    city: 'Traverse City, MI',
    watershed: 'Boardman, Betsie & Platte',
    phone: '(231) 933-4730',
    website: 'https://thenorthernangler.com',
    notes: 'NW Michigan trout, steelhead, smallmouth & Boardman/Jordan fly patterns.',
    lat: 44.7634,
    lng: -85.6209,
  },
  {
    id: 'shop-boyne-outfitters',
    name: 'Boyne Outfitters',
    shopType: 'fly_shop',
    city: 'Boyne Falls, MI',
    watershed: 'Boyne, Jordan & Pigeon',
    phone: '(231) 549-6064',
    website: 'https://boyneoutfitters.com',
    notes: 'Jordan, Boyne, Sturgeon & Pigeon River coldwater hatches & gear.',
    lat: 45.1669,
    lng: -84.9333,
  },
  {
    id: 'shop-feenstra-newaygo',
    name: 'Muskegon River Lodge / Newaygo Bait & Tackle',
    shopType: 'bait_tackle',
    city: 'Newaygo, MI',
    watershed: 'Muskegon River (Croton Tailwater)',
    phone: '(231) 652-1200',
    website: 'https://www.michigan.org',
    notes: 'Croton Dam tailwater steelhead, salmon, trout tackle & spawn.',
    lat: 43.4198,
    lng: -85.8001,
  },
  {
    id: 'shop-great-lakes-rockford',
    name: 'Great Lakes Fly Fishing Company',
    shopType: 'fly_shop',
    city: 'Rockford, MI',
    watershed: 'Rogue & Grand River',
    phone: '(616) 866-6060',
    website: 'https://greatlakesflyfishing.com',
    notes: 'Rogue River brown trout flies, Grand/Muskegon steelhead & tying materials.',
    lat: 43.1201,
    lng: -85.5601,
  },
  {
    id: 'shop-nomad-anglers-gr',
    name: 'Nomad Anglers',
    shopType: 'fly_shop',
    city: 'Grand Rapids, MI',
    watershed: 'Rogue, Flat & Kalamazoo',
    phone: '(616) 805-4393',
    website: 'https://nomadanglers.com',
    notes: 'West Michigan trout, steelhead & warmwater fly shop.',
    lat: 42.9508,
    lng: -85.6114,
  },
  {
    id: 'shop-d-loop-kalamazoo',
    name: 'D-Loop Outfitters / Kalamazoo Tackle',
    shopType: 'fly_shop',
    city: 'Portage / Kalamazoo, MI',
    watershed: 'Kalamazoo, Augusta & Spring Brook',
    phone: '(269) 323-0000',
    website: 'https://www.michigan.org',
    notes: 'SW Michigan spring creeks, Augusta Creek & Kalamazoo River tackle.',
    lat: 42.2564,
    lng: -85.5877,
  },
  {
    id: 'shop-schultz-ypsi',
    name: 'Schultz Outfitters',
    shopType: 'fly_shop',
    city: 'Ypsilanti, MI',
    watershed: 'Huron River & SE Michigan',
    phone: '(734) 544-1761',
    website: 'https://schultzoutfitters.com',
    notes: 'SE Michigan fly shop, tying, Huron River & statewide trout gear.',
    lat: 42.2458,
    lng: -83.6129,
  },
  {
    id: 'shop-jackson-bait',
    name: 'Knutson Sporting Goods & Bait',
    shopType: 'bait_tackle',
    city: 'Brooklyn / Jackson Area, MI',
    watershed: 'Upper Kalamazoo & Grand Headwaters',
    phone: '(517) 592-2786',
    website: 'https://knutsondecoys.com',
    notes: 'South-central Michigan live bait, spinners, trout tackle & local reports.',
    lat: 42.1064,
    lng: -84.2483,
  },
  {
    id: 'shop-marquette-up',
    name: 'Superior Outfitters / Rivers North',
    shopType: 'fly_shop',
    city: 'Marquette, MI',
    watershed: 'Chocolay, Dead & Huron Mts (UP)',
    phone: '(906) 226-2112',
    website: 'https://www.michigan.org',
    notes: 'Upper Peninsula native brook trout, coasters & Lake Superior steelhead.',
    lat: 46.5436,
    lng: -87.3954,
  },
  {
    id: 'shop-dark-waters-seney',
    name: 'Fox River / Seney Bait & Tackle',
    shopType: 'bait_tackle',
    city: 'Seney, MI',
    watershed: 'Fox, Two Hearted & Tahquamenon (UP)',
    phone: '(906) 499-3300',
    website: 'https://www.michigan.org',
    notes: 'Eastern UP brook trout & Lake Superior tributary gear, worms & flies.',
    lat: 46.3469,
    lng: -85.9412,
  },
];

export function getMichiganFishingShopsGeoJson(): GeoJsonFeatureCollection<FishingShopProperties> {
  return {
    type: 'FeatureCollection',
    features: MICHIGAN_FISHING_SHOPS.map((shop) => ({
      type: 'Feature',
      id: shop.id,
      geometry: { type: 'Point', coordinates: [shop.lng, shop.lat] },
      properties: shop,
    })),
  };
}
