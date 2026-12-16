import { describe, expect, it, vi } from 'vitest';
import {
  isExcludedPrivateEasement,
  normalizeEglePublicLands,
} from '../services/gis/accessService';
import {
  getMichiganFishingShopsGeoJson,
  isMichiganTailwaterDam,
  loadColdFeedersAndDamsForViewport,
} from '../services/gis/coldwaterAndShopsService';
import {
  getCurrentFishingSeason,
  getStreamFieldGuide,
  scoreAccessPointTier,
} from '../config/michiganFieldGuide';
import { MICHIGAN_ENDPOINTS } from '../config/michiganData';
import { getSolunarSnapshot } from '../utils/solunar';
import type {
  GeoJsonFeatureCollection,
  StreamFeatureProperties,
  TroutTrailPointProperties,
} from '../types/trout';

function makeStream(overrides: Partial<StreamFeatureProperties>): StreamFeatureProperties {
  return {
    id: 's-test',
    objectId: 1,
    comId: null,
    name: 'Au Sable River',
    watershed: 'Au Sable Watershed',
    huc8: '04070007',
    reachCode: '040700070001',
    regCode: 'Type 1',
    baseStreamType: 'Type 1',
    regDescription: 'Type 1',
    designated: true,
    isBlueRibbon: false,
    isTroutTrail: false,
    hasPublicAccess: true,
    qualityTier: 'designated',
    lengthKm: 5.0,
    centerLat: 44.66,
    centerLng: -84.65,
    ...overrides,
  };
}

describe('Private Conservation Easement Safety Filter (FSA/FmHA & MDARD)', () => {
  it('excludes USDA FSA / FmHA wetland easements (OBJECTID 15512)', () => {
    expect(
      isExcludedPrivateEasement({
        OBJECTID: 15512,
        SiteName: 'FARM SERVICE AGENCY INTEREST OF MICHIGAN',
        Ownership: 'Federal',
        OwnershipDetail: 'U.S. Fish and Wildlife Service',
        Manager: 'Federal',
        ManagerDetail: 'U.S. Fish and Wildlife Service',
        ProtectionMechanism: 'Owned',
        Comments: 'FmHA - Shiawassee NWR',
      })
    ).toBe(true);
  });

  it('excludes MDARD farmland preservation parcels (OBJECTID 16014)', () => {
    expect(
      isExcludedPrivateEasement({
        OBJECTID: 16014,
        SiteName: 'Cunningham, parcel e',
        Manager: 'State',
        ManagerDetail: 'MI Dept of Agriculture and Rural Development',
        PublicAccess: 'Unknown',
      })
    ).toBe(true);
  });

  it('keeps genuine Michigan State Forest and County Park public land', () => {
    const res = normalizeEglePublicLands({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [[[-84.7, 44.6], [-84.6, 44.6], [-84.6, 44.7], [-84.7, 44.6]]],
          },
          properties: {
            OBJECTID: 1,
            SiteName: 'Au Sable State Forest',
            Ownership: 'State',
            Manager: 'MI DNR',
            ProtectionMechanism: 'Owned',
            PublicAccess: 'Open',
          },
        },
        {
          type: 'Feature',
          geometry: {
            type: 'Polygon',
            coordinates: [[[-84.7, 42.1], [-84.6, 42.1], [-84.6, 42.2], [-84.7, 42.1]]],
          },
          properties: {
            OBJECTID: 15512,
            SiteName: 'FARM SERVICE AGENCY INTEREST OF MICHIGAN',
            Ownership: 'Federal',
            Comments: 'FmHA - Shiawassee NWR',
          },
        },
      ],
    });
    expect(res).toHaveLength(1);
    expect(res[0].properties.siteName).toBe('Au Sable State Forest');
  });
});

describe('Michigan Field Guide, Solunar, Access Tiers & Fly Shops', () => {
  const sampleStream: StreamFeatureProperties = makeStream({
    id: 's1',
    regCode: 'GR',
    regDescription: 'Gear Restricted',
    isBlueRibbon: true,
    isTroutTrail: true,
    qualityTier: 'blue_ribbon',
    centerLat: 44.66,
    centerLng: -84.65,
  });

  it('builds Au Sable field guide respecting GR flies-only rules and thermal stress temp', () => {
    const guide = getStreamFieldGuide(sampleStream, {
      siteCode: '04136500',
      siteName: 'Au Sable at Mio',
      lat: 44.66,
      lng: -84.13,
      dischargeCfs: 800,
      gageHeightFt: 4.1,
      waterTempF: 69.2,
      waterTempC: 20.7,
      observedAt: new Date().toISOString(),
      fetchedAt: Date.now(),
      isStale: false,
      sourceStatus: 'live',
    });
    expect(guide.isFliesOnly).toBe(true);
    expect(guide.species.some((s) => s.species === 'Brown Trout')).toBe(true);
    expect(guide.tempVerdict?.tone).toBe('stress');
    expect(guide.topBaitsOrLures[0]).toMatch(/Artificial flies only/i);
    expect(guide.seasonalFlies).toHaveLength(4);
  });

  it('returns Brown Trout ONLY on South Branch Kalamazoo River with zero cross-river dams and closed Winter', () => {
    const sbKzoo = makeStream({
      name: 'South Branch Kalamazoo River',
      watershed: 'Kalamazoo',
      huc8: '04050003',
      regCode: 'Type 1',
      centerLat: 42.24,
      centerLng: -84.88,
    });
    const guide = getStreamFieldGuide(sbKzoo, null);

    expect(guide.profileSource).toBe('river_profile');
    expect(guide.hasMigratoryAccess).toBe(false);
    expect(guide.species.map((s) => s.species)).toEqual(['Brown Trout']);

    const serialized = JSON.stringify(guide);
    expect(serialized).not.toMatch(/Croton|Rockford|6th St|Steelhead|Salmon|Brook Trout/i);

    const winter = guide.seasonalFlies.find((s) => s.season === 'Winter');
    expect(winter?.isClosedSeason).toBe(true);
    expect(winter?.note).toMatch(/Closed to trout fishing/i);
    expect(winter?.patterns).toHaveLength(0);
  });

  it('splits rivers accurately at first impassable Great Lakes barrier dams', () => {
    // 1. Kalamazoo below Allegan Dam -> Migratory
    const kzooLower = getStreamFieldGuide(
      makeStream({
        name: 'Kalamazoo River',
        huc8: '04050003',
        regCode: 'Type 4',
        centerLat: 42.62,
        centerLng: -86.05,
      }),
      null
    );
    expect(kzooLower.hasMigratoryAccess).toBe(true);
    expect(kzooLower.species.some((s) => s.species === 'Steelhead')).toBe(true);
    expect(kzooLower.species.some((s) => s.species === 'Salmon (Chinook / Coho)')).toBe(true);

    // 2. Au Sable Holy Waters vs Below Foote Dam
    const ausableHoly = getStreamFieldGuide(
      makeStream({
        name: 'Au Sable River',
        huc8: '04070007',
        regCode: 'GR',
        centerLat: 44.66,
        centerLng: -84.65,
      }),
      null
    );
    expect(ausableHoly.hasMigratoryAccess).toBe(false);
    expect(ausableHoly.species.some((s) => s.species === 'Steelhead')).toBe(false);
    expect(ausableHoly.species.some((s) => s.species === 'Salmon (Chinook / Coho)')).toBe(false);

    const ausableFoote = getStreamFieldGuide(
      makeStream({
        name: 'Au Sable River',
        huc8: '04070007',
        regCode: 'Type 3',
        centerLat: 44.43,
        centerLng: -83.40,
      }),
      null
    );
    expect(ausableFoote.hasMigratoryAccess).toBe(true);
    expect(ausableFoote.species.some((s) => s.species === 'Steelhead')).toBe(true);
    expect(ausableFoote.species.some((s) => s.species === 'Atlantic Salmon')).toBe(true);

    // 3. Manistee Upper vs Below Tippy Dam
    const manisteeUpper = getStreamFieldGuide(
      makeStream({
        name: 'Manistee River',
        huc8: '04060103',
        regCode: 'GR',
        centerLat: 44.71,
        centerLng: -84.89,
      }),
      null
    );
    expect(manisteeUpper.hasMigratoryAccess).toBe(false);
    expect(manisteeUpper.species.map((s) => s.species)).toEqual(['Brown Trout', 'Brook Trout']);

    const manisteeLower = getStreamFieldGuide(
      makeStream({
        name: 'Manistee River',
        huc8: '04060103',
        regCode: 'Type 4',
        centerLat: 44.25,
        centerLng: -85.98,
      }),
      null
    );
    expect(manisteeLower.hasMigratoryAccess).toBe(true);
    expect(manisteeLower.species.some((s) => s.species === 'Steelhead')).toBe(true);

    // 4. Boardman Above vs Below Union St Dam
    const boardmanAbove = getStreamFieldGuide(
      makeStream({
        name: 'Boardman River',
        huc8: '04060105',
        regCode: 'Type 1',
        centerLat: 44.68,
        centerLng: -85.56,
      }),
      null
    );
    expect(boardmanAbove.hasMigratoryAccess).toBe(false);
    expect(boardmanAbove.species.some((s) => s.species === 'Steelhead')).toBe(false);

    const boardmanBelow = getStreamFieldGuide(
      makeStream({
        name: 'Boardman River',
        huc8: '04060105',
        regCode: 'Type 3',
        centerLat: 44.765,
        centerLng: -85.62,
      }),
      null
    );
    expect(boardmanBelow.hasMigratoryAccess).toBe(true);
    expect(boardmanBelow.species.some((s) => s.species === 'Steelhead')).toBe(true);

    // 5. Rogue Above vs Below Rockford Dam
    const rogueAbove = getStreamFieldGuide(
      makeStream({
        name: 'Rogue River',
        huc8: '04050006',
        regCode: 'Type 1',
        centerLat: 43.16,
        centerLng: -85.57,
      }),
      null
    );
    expect(rogueAbove.hasMigratoryAccess).toBe(false);
    expect(rogueAbove.species.some((s) => s.species === 'Steelhead')).toBe(false);

    const rogueBelow = getStreamFieldGuide(
      makeStream({
        name: 'Rogue River',
        huc8: '04050006',
        regCode: 'Type 4',
        centerLat: 43.09,
        centerLng: -85.57,
      }),
      null
    );
    expect(rogueBelow.hasMigratoryAccess).toBe(true);
    expect(rogueBelow.species.some((s) => s.species === 'Steelhead')).toBe(true);
  });

  it('disambiguates duplicate Michigan river names by HUC-8 watershed', () => {
    const blackCheboygan = getStreamFieldGuide(
      makeStream({
        name: 'Black River',
        huc8: '04070005',
        regCode: 'BTRA',
        centerLat: 45.18,
        centerLng: -84.33,
      }),
      null
    );
    expect(blackCheboygan.hasMigratoryAccess).toBe(false);
    expect(blackCheboygan.species[0].species).toBe('Brook Trout');

    const blackGogebic = getStreamFieldGuide(
      makeStream({
        name: 'Black River',
        huc8: '04020101',
        regCode: 'Type 4',
        centerLat: 46.63,
        centerLng: -90.04,
      }),
      null
    );
    expect(blackGogebic.hasMigratoryAccess).toBe(true);
    expect(blackGogebic.species.some((s) => s.species === 'Steelhead')).toBe(true);

    const blackVanBuren = getStreamFieldGuide(
      makeStream({
        name: 'Black River',
        huc8: '04050002',
        regCode: 'Type 3',
        centerLat: 42.41,
        centerLng: -86.26,
      }),
      null
    );
    expect(blackVanBuren.hasMigratoryAccess).toBe(true);
    expect(blackVanBuren.species.some((s) => s.species === 'Salmon (Chinook / Coho)')).toBe(true);

    const springBrookKzoo = getStreamFieldGuide(
      makeStream({
        name: 'Spring Brook',
        huc8: '04050003',
        regCode: 'Type 2',
        centerLat: 42.36,
        centerLng: -85.54,
      }),
      null
    );
    expect(springBrookKzoo.species.map((s) => s.species)).toEqual(['Brown Trout']);

    const springBrookKent = getStreamFieldGuide(
      makeStream({
        name: 'Spring Brook',
        huc8: '04050006',
        regCode: 'Type 1',
        centerLat: 43.08,
        centerLng: -85.55,
      }),
      null
    );
    expect(springBrookKent.species.map((s) => s.species)).toEqual(['Brook Trout', 'Rainbow Trout']);
  });

  it('does not cross-match duplicate Michigan river names when huc8 is empty', () => {
    const blackCheboyganEmptyHuc = getStreamFieldGuide(
      makeStream({
        name: 'Black River',
        huc8: '',
        regCode: 'BTRA',
        centerLat: 45.18,
        centerLng: -84.33,
      }),
      null
    );
    expect(blackCheboyganEmptyHuc.profileSource).not.toBe('river_profile');
    expect(blackCheboyganEmptyHuc.reachLabel).not.toMatch(/Van Buren/i);
    expect(blackCheboyganEmptyHuc.hasMigratoryAccess).toBe(false);
    expect(blackCheboyganEmptyHuc.species.map((s) => s.species)).toEqual(['Brook Trout']);
    expect(
      blackCheboyganEmptyHuc.species.some((s) => /Salmon|Steelhead/i.test(s.species))
    ).toBe(false);

    const pineEmptyHuc = getStreamFieldGuide(
      makeStream({
        name: 'Pine River',
        huc8: '',
        regCode: 'Type 1',
        centerLat: 46.15,
        centerLng: -84.66,
      }),
      null
    );
    expect(pineEmptyHuc.profileSource).not.toBe('river_profile');
    expect(pineEmptyHuc.reachLabel).not.toMatch(/Wexford|Tippy/i);
    expect(pineEmptyHuc.hasMigratoryAccess).toBe(false);
    expect(pineEmptyHuc.species.some((s) => /Salmon|Steelhead/i.test(s.species))).toBe(false);

    const springBrookEmptyHuc = getStreamFieldGuide(
      makeStream({
        name: 'Spring Brook',
        huc8: '',
        regCode: 'Type 1',
        centerLat: 43.08,
        centerLng: -85.55,
      }),
      null
    );
    expect(springBrookEmptyHuc.profileSource).not.toBe('river_profile');
    expect(springBrookEmptyHuc.reachLabel).not.toMatch(/Kalamazoo/i);
    expect(springBrookEmptyHuc.hasMigratoryAccess).toBe(false);
    expect(springBrookEmptyHuc.species.some((s) => /Salmon|Steelhead/i.test(s.species))).toBe(false);

    const bearCreekEmptyHuc = getStreamFieldGuide(
      makeStream({
        name: 'Bear Creek',
        huc8: '',
        regCode: 'Type 1',
        centerLat: 44.36,
        centerLng: -86.05,
      }),
      null
    );
    expect(bearCreekEmptyHuc.profileSource).not.toBe('river_profile');
    expect(bearCreekEmptyHuc.reachLabel).not.toMatch(/Kalamazoo/i);
    expect(bearCreekEmptyHuc.hasMigratoryAccess).toBe(false);
    expect(bearCreekEmptyHuc.species.some((s) => /Salmon|Steelhead/i.test(s.species))).toBe(false);

    const sturgeonEmptyHuc = getStreamFieldGuide(
      makeStream({
        name: 'Sturgeon River',
        huc8: '',
        regCode: 'Type 1',
        centerLat: 46.65,
        centerLng: -88.55,
      }),
      null
    );
    expect(sturgeonEmptyHuc.profileSource).not.toBe('river_profile');
    expect(sturgeonEmptyHuc.reachLabel).not.toMatch(/Cheboygan/i);
    expect(sturgeonEmptyHuc.hasMigratoryAccess).toBe(false);
    expect(sturgeonEmptyHuc.species.some((s) => /Salmon|Steelhead/i.test(s.species))).toBe(false);
  });

  it('splits Menominee River at Hattie St. Dam (landlocked upstream vs migratory downstream)', () => {
    const menomineeUpstream = getStreamFieldGuide(
      makeStream({
        name: 'Menominee River',
        huc8: '04030108',
        regCode: 'Type 1',
        centerLat: 45.80,
        centerLng: -88.05,
      }),
      null
    );
    expect(menomineeUpstream.hasMigratoryAccess).toBe(false);
    expect(menomineeUpstream.reachLabel).not.toMatch(/Below Hattie St/i);
    expect(menomineeUpstream.species.some((s) => /Salmon|Steelhead/i.test(s.species))).toBe(false);

    const menomineeDownstream = getStreamFieldGuide(
      makeStream({
        name: 'Menominee River',
        huc8: '04030108',
        regCode: 'Type 3',
        centerLat: 45.09,
        centerLng: -87.61,
      }),
      null
    );
    expect(menomineeDownstream.profileSource).toBe('river_profile');
    expect(menomineeDownstream.hasMigratoryAccess).toBe(true);
    expect(menomineeDownstream.reachLabel).toMatch(/Below Hattie St/i);
    expect(menomineeDownstream.species.some((s) => s.species === 'Steelhead')).toBe(true);
    expect(menomineeDownstream.species.some((s) => s.species === 'Salmon (Chinook / Coho)')).toBe(
      true
    );
  });

  it('applies live DNR Trout Trails biologist overlay and filters out lake-only Lake Trout / Splake on inland creeks', () => {
    const trails: GeoJsonFeatureCollection<TroutTrailPointProperties> = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 'tt-1',
          geometry: { type: 'Point', coordinates: [-85.34, 42.35] },
          properties: {
            id: 'tt-1',
            locationName: 'Unnamed Cold Creek DNR Access',
            county: 'Kalamazoo',
            designation: 'Managed coldwater stream',
            species: 'Brown Trout, Lake Trout, Rainbow Trout, Splake',
            description: 'DNR biologist-verified creek.',
            directions: 'Park at county bridge.',
            url: 'https://michigan.gov/dnr',
            lat: 42.35,
            lng: -85.34,
          },
        },
      ],
    };

    const creek = makeStream({
      name: 'Unnamed Cold Creek',
      huc8: '04050003',
      regCode: 'Type 1',
      centerLat: 42.352,
      centerLng: -85.341,
    });

    const guide = getStreamFieldGuide(creek, null, { troutTrails: trails });
    expect(guide.profileSource).toBe('dnr_trout_trail');
    expect(guide.species.map((s) => s.species)).toEqual(['Brown Trout', 'Rainbow Trout']);
    expect(guide.dnrTroutTrailNote).toContain('Unnamed Cold Creek DNR Access');
    expect(guide.hasMigratoryAccess).toBe(false);
  });

  it('uses conservative Tier 3 fallback (South LP Brown-only, BTRA Brook-only, no migratory on Type 1/2/BTRA)', () => {
    const southUnknown = getStreamFieldGuide(
      makeStream({
        name: 'Unnamed Branch',
        huc8: '04050003',
        regCode: 'Type 1',
        centerLat: 42.20,
        centerLng: -85.10,
      }),
      null
    );
    expect(southUnknown.profileSource).toBe('watershed_estimate');
    expect(southUnknown.species.map((s) => s.species)).toEqual(['Brown Trout']);
    expect(southUnknown.hasMigratoryAccess).toBe(false);

    const btraUnknown = getStreamFieldGuide(
      makeStream({
        name: 'Remote Creek',
        huc8: '04020201',
        regCode: 'BTRA',
        centerLat: 46.50,
        centerLng: -86.20,
      }),
      null
    );
    expect(btraUnknown.species.map((s) => s.species)).toEqual(['Brook Trout']);
    expect(btraUnknown.hasMigratoryAccess).toBe(false);
    expect(btraUnknown.seasonalFlies.find((s) => s.season === 'Winter')?.isClosedSeason).toBe(true);
  });

  it('maps calendar dates to the correct Michigan fishing season', () => {
    expect(getCurrentFishingSeason(new Date('2026-04-15T12:00:00Z'))).toBe('Spring');
    expect(getCurrentFishingSeason(new Date('2026-07-15T12:00:00Z'))).toBe('Summer');
    expect(getCurrentFishingSeason(new Date('2026-10-15T12:00:00Z'))).toBe('Fall');
    expect(getCurrentFishingSeason(new Date('2026-01-15T12:00:00Z'))).toBe('Winter');
  });

  it('tags hydro and major Michigan trout tailwater dams with isTailwater: true', async () => {
    expect(isMichiganTailwaterDam('Croton Dam', 'Recreation')).toBe(true);
    expect(isMichiganTailwaterDam('Tippy Dam', '')).toBe(true);
    expect(isMichiganTailwaterDam('Mio Pond Dam', '')).toBe(true);
    expect(isMichiganTailwaterDam('Small Creek Dam', 'Hydroelectric')).toBe(true);
    expect(isMichiganTailwaterDam('Farm Pond Spillway', 'Recreation')).toBe(false);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith(MICHIGAN_ENDPOINTS.wrdDams)) {
        return new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 1,
                geometry: { type: 'Point', coordinates: [-85.664, 43.437] },
                properties: {
                  OBJECTID: 1,
                  Popularname: 'Croton Dam',
                  River: 'Muskegon River',
                  CountyName: 'Newaygo',
                  DamType: 'Earth',
                  Owner: 'Consumers Energy',
                  Authority: 'FERC',
                  Purpose: 'Hydroelectric',
                  Latitude: 43.437,
                  Longitude: -85.664,
                },
              },
              {
                type: 'Feature',
                id: 2,
                geometry: { type: 'Point', coordinates: [-85.62, 43.41] },
                properties: {
                  OBJECTID: 2,
                  DamName: 'Private Pond Dam',
                  River: 'Unnamed Tributary',
                  CountyName: 'Newaygo',
                  DamType: 'Earth',
                  Owner: 'Private',
                  Authority: 'State',
                  Purpose: 'Recreation',
                  Latitude: 43.41,
                  Longitude: -85.62,
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await loadColdFeedersAndDamsForViewport([-85.8, 43.3, -85.5, 43.5], 12);
    expect(result.dams.features).toHaveLength(2);
    expect(result.dams.features[0].properties.isTailwater).toBe(true);
    expect(result.dams.features[1].properties.isTailwater).toBe(false);
    vi.restoreAllMocks();
  });

  it('calculates valid moon phase & solunar snapshot', () => {
    const snap = getSolunarSnapshot(new Date('2026-06-15T12:00:00Z'));
    expect(snap.illuminationPct).toBeGreaterThanOrEqual(0);
    expect(snap.illuminationPct).toBeLessThanOrEqual(100);
    expect(snap.phaseName.length).toBeGreaterThan(0);
  });

  it('scores DNR launches & public crossings into Tier A/B/C', () => {
    const tierA = scoreAccessPointTier({
      kind: 'launch',
      distanceMiles: 0.6,
      data: {
        id: 'b1',
        name: 'Stephan Bridge',
        waterbody: 'Au Sable',
        basType: 'Ramp',
        description: '',
        rampCode: 4,
        rampLabel: 'Carry-down',
        recPassportRequired: true,
        lat: 44.66,
        lng: -84.6,
      },
    });
    expect(tierA.tier).toBe('Tier A');

    const tierC = scoreAccessPointTier({
      kind: 'crossing',
      distanceMiles: 3.2,
      data: {
        id: 'c1',
        streamName: 'Creek',
        crossingName: 'Private Rd',
        accessStatus: 'private',
        adjacentLandowner: 'Private',
        managingDivision: '',
        roadSurface: '',
        roadType: '',
        passability: '',
        lat: 44.66,
        lng: -84.6,
      },
    });
    expect(tierC.tier).toBe('Tier C');
  });

  it('provides verified Michigan fly & bait shops GeoJSON', () => {
    const shops = getMichiganFishingShopsGeoJson();
    expect(shops.features.length).toBeGreaterThanOrEqual(15);
    expect(shops.features[0].geometry.type).toBe('Point');
  });
});
