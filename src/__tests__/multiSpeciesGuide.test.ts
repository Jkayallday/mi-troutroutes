import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MULTI_SPECIES_FILTER,
  getHotspotCountsBySpecies,
  getMultiSpeciesHotspotsGeoJson,
  getRiverMultiSpeciesGuide,
  MICHIGAN_MULTISPECIES_HOTSPOTS,
} from '../config/michiganMultiSpecies';
import type { StreamFeatureProperties } from '../types/trout';

describe('Michigan Multi-Species, Lesser-Known Creeks & Tackle Guide', () => {
  it('provides 30+ researched Michigan hotspots (major rivers + lesser-known creeks & floodings) with valid MI coordinates and structured tackle data', () => {
    expect(MICHIGAN_MULTISPECIES_HOTSPOTS.length).toBeGreaterThanOrEqual(30);
    for (const spot of MICHIGAN_MULTISPECIES_HOTSPOTS) {
      expect(spot.lat).toBeGreaterThan(41.5);
      expect(spot.lat).toBeLessThan(48.5);
      expect(spot.lng).toBeGreaterThan(-90.6);
      expect(spot.lng).toBeLessThan(-82.0);
      expect(spot.liveBait.length).toBeGreaterThan(8);
      expect(spot.lures.length).toBeGreaterThan(8);
      expect(spot.flyTackle.length).toBeGreaterThan(8);
      expect(spot.liveBaitRig.length).toBeGreaterThan(8);
      expect(spot.lureRig.length).toBeGreaterThan(8);
      expect(spot.flyRig.length).toBeGreaterThan(8);
      expect(spot.sourceAttribution).toMatch(/MI DNR/i);
    }
  });

  it('filters lesser-known creeks & floodings accurately (Portage River Jackson, Blind Sucker Flooding, Dead Stream Flooding)', () => {
    const creeksFc = getMultiSpeciesHotspotsGeoJson({
      ...DEFAULT_MULTI_SPECIES_FILTER,
      enabled: true,
      waterbodyFilter: 'hidden_creeks',
    });
    expect(creeksFc.features.length).toBeGreaterThanOrEqual(15);
    expect(
      creeksFc.features.every(
        (f) =>
          f.properties.waterbodyCategory === 'hidden_creek' ||
          f.properties.waterbodyCategory === 'flooding_slough',
      ),
    ).toBe(true);
    const names = creeksFc.features.map((f) => f.properties.name).join(' ');
    expect(names).toMatch(/Portage River/i);
    expect(names).toMatch(/Blind Sucker Flooding/i);
    expect(names).toMatch(/Dead Stream Flooding/i);
    expect(names).toMatch(/Looking Glass River/i);
  });

  it('filters Trophy Pike waters accurately and includes St. Marys, Bay de Noc, Croton Pond & Blind Sucker Flooding', () => {
    const trophyFc = getMultiSpeciesHotspotsGeoJson({
      ...DEFAULT_MULTI_SPECIES_FILTER,
      enabled: true,
      trophyPikeOnly: true,
    });
    expect(trophyFc.features.length).toBeGreaterThanOrEqual(14);
    expect(trophyFc.features.every((f) => f.properties.isTrophyPike)).toBe(true);
    const names = trophyFc.features.map((f) => f.properties.name).join(' ');
    expect(names).toMatch(/St\. Marys/i);
    expect(names).toMatch(/Bay de Noc/i);
    expect(names).toMatch(/Croton Dam Pond/i);
    expect(names).toMatch(/Blind Sucker Flooding/i);
  });

  it('filters hotspots by individual species (e.g. catfish only) and computes live per-species counts', () => {
    const catFc = getMultiSpeciesHotspotsGeoJson({
      ...DEFAULT_MULTI_SPECIES_FILTER,
      enabled: true,
      species: ['catfish'],
      trophyPikeOnly: false,
    });
    expect(catFc.features.length).toBeGreaterThanOrEqual(10);
    expect(catFc.features.every((f) => f.properties.species.includes('catfish'))).toBe(true);

    const counts = getHotspotCountsBySpecies('hidden_creeks');
    expect(counts.pike).toBeGreaterThanOrEqual(15);
    expect(counts.crappie).toBeGreaterThanOrEqual(10);
    expect(counts.bass).toBeGreaterThanOrEqual(12);
  });

  it('tailors baits & rigs to tacklePreference (live_bait vs lures vs fly) and strictly enforces Flies-Only on GR trout reaches', () => {
    const portageCreek: StreamFeatureProperties = {
      id: 'portage-1',
      objectId: 1,
      comId: null,
      name: 'Portage River',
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
      centerLat: 42.32,
      centerLng: -84.35,
    };

    const liveGuide = getRiverMultiSpeciesGuide(portageCreek, ['pike'], 'live_bait');
    expect(liveGuide.speciesProfiles[0].baitsAndLures).toMatch(/suckers|chubs|shiners/i);
    expect(liveGuide.speciesProfiles[0].recommendedRig).toMatch(/float|quick-strike/i);

    const lureGuide = getRiverMultiSpeciesGuide(portageCreek, ['pike'], 'lures');
    expect(lureGuide.speciesProfiles[0].baitsAndLures).toMatch(/spinnerbaits|spoons|Mepps/i);

    const flyGuide = getRiverMultiSpeciesGuide(portageCreek, ['pike'], 'fly');
    expect(flyGuide.speciesProfiles[0].baitsAndLures).toMatch(/deceivers|bunnies|divers/i);
    expect(flyGuide.speciesProfiles[0].recommendedRig).toMatch(/wt fly rod/i);

    const grAuSable: StreamFeatureProperties = {
      ...portageCreek,
      id: 'ausable-gr',
      name: 'Au Sable River',
      watershed: 'Au Sable Watershed',
      regCode: 'GR',
      centerLat: 44.66,
      centerLng: -84.6,
    };
    const grGuide = getRiverMultiSpeciesGuide(grAuSable, ['pike'], 'live_bait');
    expect(grGuide.isGearRestrictedTroutReach).toBe(true);
    expect(grGuide.speciesProfiles[0].baitsAndLures).toMatch(/Flies-Only/i);
    expect(grGuide.speciesProfiles[0].liveBait).toMatch(/Not permitted/i);
  });
});
