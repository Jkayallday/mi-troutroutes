import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BASEMAP_CONFIGS,
  DNR_REGULATION_META,
  FO200_REGULATIONS,
  GIS_GUARDRAILS,
  MICHIGAN_DEFAULT_VIEW,
  MICHIGAN_ENDPOINTS,
} from '../config/michiganData';
import type { RegulationCode } from '../types/trout';

describe('GEMINI.md and michiganData.ts single-file config rules', () => {
  it('persists GEMINI.md at repository root with GIS bbox, zoom-11, and config guardrails', () => {
    const geminiPath = path.resolve(process.cwd(), 'GEMINI.md');
    expect(fs.existsSync(geminiPath)).toBe(true);
    const content = fs.readFileSync(geminiPath, 'utf8');
    expect(content).toMatch(/bbox/i);
    expect(content).toMatch(/zoom\s*(level\s*)?11/i);
    expect(content).toContain('src/config/michiganData.ts');
    expect(content).toContain('00010');
  });

  it('defines Michigan center coordinates and zoom guardrails accurately', () => {
    expect(MICHIGAN_DEFAULT_VIEW.lat).toBeCloseTo(44.3148, 4);
    expect(MICHIGAN_DEFAULT_VIEW.lng).toBeCloseTo(-85.6024, 4);
    expect(GIS_GUARDRAILS.publicLandsMinZoom).toBe(11);
    expect(GIS_GUARDRAILS.crossingsMinZoom).toBeGreaterThanOrEqual(10);
    expect(GIS_GUARDRAILS.bboxDebounceMs).toBeGreaterThanOrEqual(250);
  });

  it('centralizes all 7 FO-200 regulation codes and lastVerifiedYear', () => {
    const expectedCodes: RegulationCode[] = [
      'Type 1',
      'Type 2',
      'Type 3',
      'Type 4',
      'GR',
      'BTRA',
      'RA',
    ];
    for (const code of expectedCodes) {
      const rule = FO200_REGULATIONS[code];
      expect(rule).toBeDefined();
      expect(rule.code).toBe(code);
      expect(rule.fishingSeason.length).toBeGreaterThan(5);
      expect(rule.gearRestriction.length).toBeGreaterThan(5);
      expect(rule.dailyPossessionLimit.length).toBeGreaterThan(5);
    }
    expect(DNR_REGULATION_META.lastVerifiedYear).toBeGreaterThanOrEqual(2026);
    expect(DNR_REGULATION_META.officialGuideUrl).toMatch(/^https:\/\/www\.michigan\.gov\/dnr/);
  });

  it('provides no-key basemap URLs and authoritative MI GIS / USGS endpoints', () => {
    expect(BASEMAP_CONFIGS.topo.tiles[0]).toMatch(/^https:\/\//);
    expect(BASEMAP_CONFIGS.satellite.tiles[0]).toMatch(/^https:\/\//);
    expect(BASEMAP_CONFIGS.outdoors.tiles[0]).toMatch(/^https:\/\//);
    expect(MICHIGAN_ENDPOINTS.egleDesignatedTroutStreams).toContain('FeatureServer/32');
    expect(MICHIGAN_ENDPOINTS.usgsInstantaneousValues).toContain('waterservices.usgs.gov/nwis/iv');
  });
});
