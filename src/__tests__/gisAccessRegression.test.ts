import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MICHIGAN_ENDPOINTS, MICHIGAN_STATE_BBOX } from '../config/michiganData';
import {
  loadAccessPointsForViewport,
  loadPublicLandsForViewport,
  normalizeStreamCrossings,
} from '../services/gis/accessService';
import { clearFallbackBundleCache } from '../services/gis/fallbackLoader';
import {
  clearStreamServiceCaches,
  loadStreamsForViewport,
} from '../services/gis/streamService';
import type { BoundingBox } from '../types/trout';

const AU_SABLE_BBOX: BoundingBox = [-84.78, 44.62, -84.52, 44.71];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('GIS & Access regression tests (streamService & accessService)', () => {
  beforeEach(() => {
    clearStreamServiceCaches();
    clearFallbackBundleCache();
  });

  it('deduplicates MDNR GR reaches by OBJECTID, preserves multiple GR4 reaches, parses GRPSeasonStart/End, queries HUC-8 with returnGeometry=false, and forwards AbortSignal', async () => {
    const capturedSignals: Array<{ url: string; signal: AbortSignal | undefined }> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      capturedSignals.push({ url, signal: init?.signal ?? undefined });

      if (url.startsWith(MICHIGAN_ENDPOINTS.egleDesignatedTroutStreams)) {
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 1,
              properties: {
                OBJECTID: 1001,
                ComID: 83971213,
                GNISName: 'Au Sable River',
                ReachCode: '04070007000166',
                Designated: 1,
                StreamType1: 'Type 1',
                StreamType2: null,
                RegulationType: 'Type 1',
                RegulationTypeDescription: 'Type 1 Designated',
                Shape__Length: 4200,
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-84.72, 44.66],
                  [-84.68, 44.665],
                ],
              },
            },
          ],
        });
      }

      if (url.startsWith(MICHIGAN_ENDPOINTS.blueRibbonStreams)) {
        return jsonResponse({ type: 'FeatureCollection', features: [] });
      }

      if (url.startsWith(MICHIGAN_ENDPOINTS.mdnrTroutRegsStreams)) {
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 401,
              properties: {
                OBJECTID: 401,
                DNRName: 'Au Sable River',
                WaterID: 1,
                PermanentIdentifier: '999001',
                StreamType: 'GR',
                GearRestriction: 'GR4',
                RegulationDesc: 'Flies Only',
                GRFSeasonStart: 'Jan 1',
                GRFSeasonEnd: 'Dec 31',
                GRPSeasonStart: 'Last Sat in Apr',
                GRPSeasonEnd: 'Sep 30',
                GRDPL: '2 trout',
                GRTackle: 'Artificial flies only',
                GRSL: '12" min',
                GRLocDesc: 'Burton Landing to Wakeley Bridge',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-84.719, 44.66],
                  [-84.681, 44.665],
                ],
              },
            },
            {
              type: 'Feature',
              id: 401,
              properties: {
                OBJECTID: 401,
                DNRName: 'Au Sable River',
                WaterID: 1,
                PermanentIdentifier: '999001',
                StreamType: 'GR',
                GearRestriction: 'GR4',
                RegulationDesc: 'Flies Only',
                GRFSeasonStart: 'Jan 1',
                GRFSeasonEnd: 'Dec 31',
                GRPSeasonStart: 'Last Sat in Apr',
                GRPSeasonEnd: 'Sep 30',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-84.719, 44.66],
                  [-84.681, 44.665],
                ],
              },
            },
            {
              type: 'Feature',
              id: 402,
              properties: {
                OBJECTID: 402,
                DNRName: 'Upper Manistee Special Reach',
                WaterID: 2,
                PermanentIdentifier: '999002',
                StreamType: 'GR',
                GearRestriction: 'GR4',
                RegulationDesc: 'Flies Only',
                GRFSeasonStart: '',
                GRFSeasonEnd: '',
                GRPSeasonStart: 'Last Sat in Apr',
                GRPSeasonEnd: 'Sep 30',
                GRDPL: '0 trout (C&R)',
                GRTackle: 'Artificial flies only',
                GRSL: 'Catch & Release',
                GRLocDesc: 'Yellowtrees to CCC Bridge',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-84.62, 44.68],
                  [-84.59, 44.69],
                ],
              },
            },
          ],
        });
      }

      if (url.startsWith(MICHIGAN_ENDPOINTS.huc8Watersheds)) {
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {
                OBJECTID: 12,
                HUC_8: '04070007',
                Name: 'Au Sable',
              },
            },
          ],
        });
      }

      if (url.startsWith(MICHIGAN_ENDPOINTS.troutTrailPoints)) {
        return jsonResponse({ type: 'FeatureCollection', features: [] });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const controller = new AbortController();
    const res = await loadStreamsForViewport(AU_SABLE_BBOX, 9.5, {
      signal: controller.signal,
    });

    expect(res.isFallback).toBe(false);

    // Both distinct GR4 OBJECTIDs preserved while duplicate OBJECTID 401 is deduplicated
    const grStreams = res.streams.features.filter((f) => f.properties.regCode === 'GR');
    expect(grStreams).toHaveLength(2);
    expect(grStreams.map((f) => f.properties.id).sort()).toEqual([
      'mdnr-gr-401',
      'mdnr-gr-402',
    ]);
    expect(grStreams.every((f) => f.properties.gearRestrictionCode === 'GR4')).toBe(true);

    const gr401 = grStreams.find((f) => f.properties.id === 'mdnr-gr-401')!;
    const gr402 = grStreams.find((f) => f.properties.id === 'mdnr-gr-402')!;

    expect(gr401.properties.specialSeason).toBe(
      'Fishing: Jan 1 – Dec 31 · Possession: Last Sat in Apr – Sep 30',
    );
    expect(gr401.properties.huc8).toBe('04070007');
    expect(gr401.properties.watershed).toBe('Au Sable');

    // Possession-only GRPSeasonStart/End formatted cleanly + single-HUC8 viewport fallback
    expect(gr402.properties.specialSeason).toBe('Possession: Last Sat in Apr – Sep 30');
    expect(gr402.properties.huc8).toBe('04070007');
    expect(gr402.properties.watershed).toBe('Au Sable');

    // HUC-8 query uses bbox envelope + geojson + returnGeometry=false
    const hucCall = capturedSignals.find((c) =>
      c.url.startsWith(MICHIGAN_ENDPOINTS.huc8Watersheds),
    );
    expect(hucCall).toBeDefined();
    expect(hucCall!.url).toContain('returnGeometry=false');
    expect(hucCall!.url).toContain('geometryType=esriGeometryEnvelope');
    expect(hucCall!.url).toContain('inSR=4326');
    expect(hucCall!.url).toContain('outSR=4326');
    expect(hucCall!.url).toContain('f=geojson');

    // Every GIS fetch (stream, blueRibbon, GR, HUC8, troutTrails) received an AbortSignal
    expect(capturedSignals.length).toBe(5);
    for (const call of capturedSignals) {
      expect(call.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('splits wide statewide MDNR GR queries into 2x2 quadrants and deduplicates overlapping OBJECTIDs', async () => {
    const grCalls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith(MICHIGAN_ENDPOINTS.mdnrTroutRegsStreams)) {
        grCalls.push(url);
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 501,
              properties: {
                OBJECTID: 501,
                DNRName: 'Pere Marquette River',
                GearRestriction: 'GR4',
                GRFSeasonStart: 'Last Sat in Apr',
                GRFSeasonEnd: 'Sep 30',
                GRPSeasonStart: 'Last Sat in Apr',
                GRPSeasonEnd: 'Sep 30',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-85.85, 43.9],
                  [-85.82, 43.91],
                ],
              },
            },
          ],
        });
      }
      return jsonResponse({ type: 'FeatureCollection', features: [] });
    });

    const result = await loadStreamsForViewport(MICHIGAN_STATE_BBOX, 6.6);
    expect(result.isFallback).toBe(false);
    expect(grCalls).toHaveLength(4);
    const gr501 = result.streams.features.filter((f) => f.properties.id === 'mdnr-gr-501');
    expect(gr501).toHaveLength(1);
    expect(gr501[0]?.properties.specialSeason).toBe('Last Sat in Apr – Sep 30');
    expect(gr501[0]?.properties.huc8).toBe('');
    expect(gr501[0]?.properties.watershed).toBe('Michigan');
  });

  it('propagates AbortSignal across stream, index, and HUC-8 fetches and rejects with AbortError without fallback', async () => {
    const seenSignals: AbortSignal[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('fallback-mi-watersheds.json')) {
        throw new Error('Fallback bundle must NOT load on external abort');
      }
      if (init?.signal) {
        seenSignals.push(init.signal);
      }
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true },
        );
      });
    });

    const controller = new AbortController();
    const pending = loadStreamsForViewport(AU_SABLE_BBOX, 9.5, {
      signal: controller.signal,
    });

    await Promise.resolve();
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(seenSignals.length).toBeGreaterThanOrEqual(5);
    expect(seenSignals.every((s) => s.aborted)).toBe(true);
  });

  it('normalizes RoadSurface placeholders and classifies DNR ManagingDivision codes as public access', async () => {
    const normalized = normalizeStreamCrossings({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 1,
          geometry: { type: 'Point', coordinates: [-84.71, 44.66] },
          properties: {
            OBJECTID: 1,
            StreamName: 'Au Sable River',
            CrossingName: 'M-72 Bridge',
            AdjacentLandowner: '',
            ManagingDivision: 'PRD',
            RoadSurface: '0',
            RoadType: 'State',
            Passability: 'Passable',
          },
        },
        {
          type: 'Feature',
          id: 2,
          geometry: { type: 'Point', coordinates: [-84.7, 44.67] },
          properties: {
            OBJECTID: 2,
            StreamName: 'North Branch',
            CrossingName: 'Forest Trail Crossing',
            AdjacentLandowner: 'Unknown',
            ManagingDivision: 'FRD',
            RoadSurface: 'unknown',
            RoadType: 'County',
          },
        },
        {
          type: 'Feature',
          id: 3,
          geometry: { type: 'Point', coordinates: [-84.69, 44.68] },
          properties: {
            OBJECTID: 3,
            StreamName: 'Big Creek',
            CrossingName: 'Wildlife Access',
            AdjacentLandowner: '',
            ManagingDivision: 'WLD',
            RoadSurface: '1',
            RoadType: 'Local',
          },
        },
        {
          type: 'Feature',
          id: 4,
          geometry: { type: 'Point', coordinates: [-84.68, 44.69] },
          properties: {
            OBJECTID: 4,
            StreamName: 'South Branch',
            CrossingName: 'Fisheries Footpath',
            AdjacentLandowner: '',
            ManagingDivision: 'Fish',
            RoadSurface: 'NA',
            RoadType: 'Trail',
          },
        },
        {
          type: 'Feature',
          id: 5,
          geometry: { type: 'Point', coordinates: [-84.67, 44.695] },
          properties: {
            OBJECTID: 5,
            StreamName: 'Private Tributary',
            CrossingName: 'Posted Drive',
            AdjacentLandowner: 'Private',
            ManagingDivision: 'PRD',
            RoadSurface: '2',
            RoadType: 'Private',
          },
        },
      ],
    });

    expect(normalized.features).toHaveLength(5);
    expect(normalized.features[0]?.properties.roadSurface).toBe('');
    expect(normalized.features[0]?.properties.accessStatus).toBe('public');

    expect(normalized.features[1]?.properties.roadSurface).toBe('');
    expect(normalized.features[1]?.properties.accessStatus).toBe('public');

    expect(normalized.features[2]?.properties.roadSurface).toBe('Gravel');
    expect(normalized.features[2]?.properties.accessStatus).toBe('public');

    expect(normalized.features[3]?.properties.roadSurface).toBe('');
    expect(normalized.features[3]?.properties.accessStatus).toBe('public');

    // Explicit Private landowner overrides DNR division fallback
    expect(normalized.features[4]?.properties.roadSurface).toBe('Sand');
    expect(normalized.features[4]?.properties.accessStatus).toBe('private');

    // Also verify offline/fallback bundle sanitization strips '0' and reclassifies DNR division
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        generatedAt: '2026-12-14T00:00:00Z',
        sourceNote: 'test bundle',
        streams: { type: 'FeatureCollection', features: [] },
        publicLands: { type: 'FeatureCollection', features: [] },
        boatingAccess: { type: 'FeatureCollection', features: [] },
        crossings: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 'cross-99',
              geometry: { type: 'Point', coordinates: [-84.65, 44.66] },
              properties: {
                id: 'cross-99',
                streamName: 'Au Sable',
                crossingName: 'Rayburn foot bridge',
                accessStatus: 'unknown',
                adjacentLandowner: 'Road Right-of-Way / Unknown',
                managingDivision: 'FRD',
                roadSurface: '0',
                roadType: 'Trail',
                passability: 'Passable',
                lat: 44.66,
                lng: -84.65,
              },
            },
          ],
        },
        troutTrails: { type: 'FeatureCollection', features: [] },
        gauges: [],
      }),
    );

    const offlineAccess = await loadAccessPointsForViewport(AU_SABLE_BBOX, 11.5, {
      forceOffline: true,
    });
    expect(offlineAccess.crossings.features).toHaveLength(1);
    expect(offlineAccess.crossings.features[0]?.properties.roadSurface).toBe('');
    expect(offlineAccess.crossings.features[0]?.properties.accessStatus).toBe('public');
  });

  it('passes maxAllowableOffset to usfsNationalForests at zoom >= 11 while blocking below zoom 11', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      jsonResponse({
        type: 'FeatureCollection',
        features: [],
      }),
    );

    const below = await loadPublicLandsForViewport(AU_SABLE_BBOX, 10.9);
    expect(below.skippedBelowMinZoom).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    await loadPublicLandsForViewport(AU_SABLE_BBOX, 11.4);
    const usfs11 = fetchSpy.mock.calls
      .map(([u]) => String(u))
      .find((u) => u.startsWith(MICHIGAN_ENDPOINTS.usfsNationalForests));
    expect(usfs11).toBeDefined();
    expect(usfs11).toContain('maxAllowableOffset=0.001');
    expect(usfs11).toContain('geometryType=esriGeometryEnvelope');
    expect(usfs11).toContain('f=geojson');

    fetchSpy.mockClear();
    await loadPublicLandsForViewport(AU_SABLE_BBOX, 13.4);
    const usfs13 = fetchSpy.mock.calls
      .map(([u]) => String(u))
      .find((u) => u.startsWith(MICHIGAN_ENDPOINTS.usfsNationalForests));
    expect(usfs13).toBeDefined();
    expect(usfs13).toContain('maxAllowableOffset=0.0003');
  });

  it('retains fine-detail Blue Ribbon query, accurate HUC-8 watershedEntries, and unmatched GR supplementation at zoom >= 11 after statewide boot', async () => {
    const brOffsets: Array<{ zoom: string; offset: string }> = [];
    let hucCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith(MICHIGAN_ENDPOINTS.blueRibbonStreams)) {
        const parsed = new URL(url);
        const offset = parsed.searchParams.get('maxAllowableOffset') ?? '';
        brOffsets.push({ zoom: String(brOffsets.length), offset });
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 77,
              properties: {
                OBJECTID: 77,
                COMID: 83971213,
                GNISName: 'Au Sable River',
                ReachCode: '04070007000166',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-84.72, 44.66],
                  [-84.68, 44.665],
                ],
              },
            },
          ],
        });
      }

      if (url.startsWith(MICHIGAN_ENDPOINTS.huc8Watersheds)) {
        hucCalls += 1;
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {
                OBJECTID: 12,
                HUC_8: '04070007',
                Name: 'Au Sable',
              },
            },
          ],
        });
      }

      if (url.startsWith(MICHIGAN_ENDPOINTS.mdnrTroutRegsStreams)) {
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 801,
              properties: {
                OBJECTID: 801,
                DNRName: 'North Branch Au Sable',
                StreamType: 'GR',
                GearRestriction: 'GR4',
                RegulationDesc: 'Flies Only',
                GRFSeasonStart: 'Jan 1',
                GRFSeasonEnd: 'Dec 31',
                GRPSeasonStart: 'Last Sat in Apr',
                GRPSeasonEnd: 'Sep 30',
              },
              geometry: {
                type: 'LineString',
                coordinates: [
                  [-84.65, 44.68],
                  [-84.6, 44.69],
                ],
              },
            },
          ],
        });
      }

      return jsonResponse({ type: 'FeatureCollection', features: [] });
    });

    // 1. Statewide boot (coarse tier)
    await loadStreamsForViewport(MICHIGAN_STATE_BBOX, 6.6);
    expect(brOffsets.some((b) => b.offset === '0.008')).toBe(true);

    // 2. Zoomed-in watershed (z = 11.4, fine tier) must still query Blue Ribbon @ 0.0005,
    // query local HUC-8 viewportEntries, and supplement unmatched GR reach at zoom >= 11
    const zoomed = await loadStreamsForViewport(AU_SABLE_BBOX, 11.4);
    expect(brOffsets.some((b) => b.offset === '0.0005')).toBe(true);
    expect(hucCalls).toBe(2);
    const grStream = zoomed.streams.features.find((f) => f.properties.id === 'mdnr-gr-801');
    expect(grStream).toBeDefined();
    expect(grStream?.properties.huc8).toBe('04070007');
    expect(grStream?.properties.watershed).toBe('Au Sable');
  });
});
