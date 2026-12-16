import { describe, expect, it } from 'vitest';
import {
  isExcludedPrivateEasement,
  normalizeEglePublicLands,
} from '../services/gis/accessService';
import { getMichiganFishingShopsGeoJson } from '../services/gis/coldwaterAndShopsService';
import {
  getStreamFieldGuide,
  scoreAccessPointTier,
} from '../config/michiganFieldGuide';
import { getSolunarSnapshot } from '../utils/solunar';
import type { StreamFeatureProperties } from '../types/trout';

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
  const sampleStream: StreamFeatureProperties = {
    id: 's1',
    objectId: 1,
    comId: null,
    name: 'Au Sable River',
    watershed: 'Au Sable Watershed',
    huc8: '04070007',
    reachCode: '040700070001',
    regCode: 'GR',
    baseStreamType: 'Type 1',
    regDescription: 'Gear Restricted',
    designated: true,
    isBlueRibbon: true,
    isTroutTrail: true,
    hasPublicAccess: true,
    qualityTier: 'blue_ribbon',
    lengthKm: 5.0,
    centerLat: 44.66,
    centerLng: -84.65,
  };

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
