import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MULTI_SPECIES_FILTER,
  getMultiSpeciesHotspotsGeoJson,
  getRiverMultiSpeciesGuide,
  MICHIGAN_MULTISPECIES_HOTSPOTS,
} from '../config/michiganMultiSpecies';
import type { StreamFeatureProperties } from '../types/trout';

describe('Michigan Multi-Species & Trophy Pike River Guide', () => {
  it('provides 15 researched Michigan hotspots with valid MI coordinates, baits, and rigs', () => {
    expect(MICHIGAN_MULTISPECIES_HOTSPOTS.length).toBeGreaterThanOrEqual(15);
    for (const spot of MICHIGAN_MULTISPECIES_HOTSPOTS) {
      expect(spot.lat).toBeGreaterThan(41.5);
      expect(spot.lat).toBeLessThan(48.5);
      expect(spot.lng).toBeGreaterThan(-90.6);
      expect(spot.lng).toBeLessThan(-82.0);
      expect(spot.baits.length).toBeGreaterThan(10);
      expect(spot.rigs.length).toBeGreaterThan(10);
      expect(spot.sourceAttribution).toMatch(/MI DNR/i);
    }
  });

  it('filters Trophy Pike waters accurately and includes St. Marys, Bay de Noc & Croton Pond', () => {
    const trophyFc = getMultiSpeciesHotspotsGeoJson({
      ...DEFAULT_MULTI_SPECIES_FILTER,
      enabled: true,
      trophyPikeOnly: true,
    });
    expect(trophyFc.features.length).toBeGreaterThanOrEqual(10);
    expect(trophyFc.features.every((f) => f.properties.isTrophyPike)).toBe(true);
    const names = trophyFc.features.map((f) => f.properties.name).join(' ');
    expect(names).toMatch(/St\. Marys/i);
    expect(names).toMatch(/Bay de Noc/i);
    expect(names).toMatch(/Croton Dam Pond/i);
  });

  it('filters hotspots by individual species (e.g. catfish only)', () => {
    const catFc = getMultiSpeciesHotspotsGeoJson({
      enabled: true,
      species: ['catfish'],
      trophyPikeOnly: false,
    });
    expect(catFc.features.length).toBeGreaterThanOrEqual(5);
    expect(catFc.features.every((f) => f.properties.species.includes('catfish'))).toBe(true);
  });

  it('provides river-accurate multi-species profiles and respects Gear Restricted trout reaches', () => {
    const grandRiver: StreamFeatureProperties = {
      id: 'grand-1',
      objectId: 1,
      comId: null,
      name: 'Grand River',
      watershed: 'Grand River Watershed',
      huc8: '04050006',
      reachCode: '040500060001',
      regCode: 'Type 4',
      baseStreamType: 'Type 4',
      regDescription: 'Type 4',
      designated: true,
      qualityTier: 'designated',
      isBlueRibbon: false,
      isTroutTrail: false,
      hasPublicAccess: true,
      lengthKm: 12,
      centerLat: 43.01,
      centerLng: -85.85,
    };

    const grandGuide = getRiverMultiSpeciesGuide(grandRiver);
    expect(grandGuide.isTrophyPikeWater).toBe(true);
    expect(grandGuide.speciesProfiles.some((s) => s.species === 'catfish')).toBe(true);
    expect(grandGuide.speciesProfiles.some((s) => s.species === 'pike')).toBe(true);
    expect(grandGuide.speciesProfiles.some((s) => s.species === 'crappie')).toBe(true);

    const grAuSable: StreamFeatureProperties = {
      ...grandRiver,
      id: 'ausable-gr',
      name: 'Au Sable River',
      watershed: 'Au Sable Watershed',
      regCode: 'GR',
      centerLat: 44.66,
      centerLng: -84.6,
    };
    const grGuide = getRiverMultiSpeciesGuide(grAuSable, ['pike']);
    expect(grGuide.isGearRestrictedTroutReach).toBe(true);
    expect(grGuide.speciesProfiles[0].baitsAndLures).toMatch(/Flies-Only|streamers/i);
  });
});
