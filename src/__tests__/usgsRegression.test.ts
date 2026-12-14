import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GIS_GUARDRAILS, MICHIGAN_ENDPOINTS } from '../config/michiganData';
import { clearFallbackBundleCache } from '../services/gis/fallbackLoader';
import {
  fetchGauge7DaySparkline,
  fetchMichiganLiveGauges,
  findNearestGaugeForStream,
  parseUsgsIvResponse,
  parseUsgsOgcDailySparkline,
} from '../services/usgs/usgsService';
import type { UsgsGaugeReading } from '../types/trout';

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  });
}

function makeFallbackBundlePayload() {
  return {
    generatedAt: '2026-12-14T00:00:00Z',
    sourceNote: 'test fallback',
    streams: { type: 'FeatureCollection', features: [] },
    publicLands: { type: 'FeatureCollection', features: [] },
    boatingAccess: { type: 'FeatureCollection', features: [] },
    crossings: { type: 'FeatureCollection', features: [] },
    troutTrails: { type: 'FeatureCollection', features: [] },
    gauges: [
      {
        siteCode: '04136500',
        siteName: 'AU SABLE RIVER AT MIO, MI',
        lat: 44.66,
        lng: -84.131,
        dischargeCfs: 910,
        gageHeightFt: 3.9,
        waterTempF: 39.2,
        waterTempC: 4.0,
        observedAt: '2026-12-14T12:00:00Z',
        fetchedAt: Date.now(),
        isStale: true,
        sourceStatus: 'fallback',
      },
    ],
  };
}

describe('USGS telemetry, OGC Daily recency, gauge priority, and /api/usgs degradation tests', () => {
  beforeEach(() => {
    clearFallbackBundleCache();
  });

  it('requests OGC Daily with time=YYYY-MM-DD/.. and limit=50 and rejects stale 1993 / Apr-2026 rows via maxAgeDays: 21', async () => {
    const requestedUrls: string[] = [];
    const expectedStartIso = new Date(
      Date.now() - GIS_GUARDRAILS.usgsOgcLookbackDays * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      requestedUrls.push(url);

      if (url.startsWith(MICHIGAN_ENDPOINTS.usgsOgcDailyValues)) {
        return jsonResponse({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: {
                monitoring_location_id: 'USGS-04135500',
                time: '1993-09-29',
                parameter_code: '00060',
                value: '72.0',
              },
            },
            {
              type: 'Feature',
              properties: {
                monitoring_location_id: 'USGS-04127200',
                time: '2026-04-13',
                parameter_code: '00060',
                value: '144.0',
              },
            },
          ],
        });
      }

      if (url.includes('/nwis/dv/')) {
        return jsonResponse({ value: { timeSeries: [] } });
      }

      throw new Error(`Unexpected URL: ${url}`);
    });

    const trend = await fetchGauge7DaySparkline('04135500');
    const ogcUrl = requestedUrls.find((u) =>
      u.startsWith(MICHIGAN_ENDPOINTS.usgsOgcDailyValues),
    );
    expect(ogcUrl).toBeDefined();
    expect(ogcUrl).toContain(`time=${expectedStartIso}/..`);
    expect(ogcUrl).toContain('limit=50');
    expect(ogcUrl).toContain('monitoring_location_id=USGS-04135500');
    expect(trend.points).toEqual([]);
  });

  it('rejects stale historical rows with maxAgeDays: 21 while keeping 1-arg parseUsgsOgcDailySparkline backwards compatible', () => {
    const nowMs = Date.parse('2026-12-14T12:00:00Z');
    const payload = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            monitoring_location_id: 'USGS-04137020',
            time: '1993-09-29',
            parameter_code: '00010',
            value: '9.5',
            unit_of_measure: 'degC',
          },
        },
        {
          type: 'Feature',
          properties: {
            monitoring_location_id: 'USGS-04137020',
            time: '2026-04-13',
            parameter_code: '00010',
            value: '6.0',
            unit_of_measure: 'degC',
          },
        },
        {
          type: 'Feature',
          properties: {
            monitoring_location_id: 'USGS-04137020',
            time: '2026-12-12',
            parameter_code: '00010',
            value: '2.5',
            unit_of_measure: 'degC',
          },
        },
        {
          type: 'Feature',
          properties: {
            monitoring_location_id: 'USGS-04137020',
            time: '2026-12-13',
            parameter_code: '00010',
            value: '3.0',
            unit_of_measure: 'degC',
          },
        },
      ],
    };

    const filtered = parseUsgsOgcDailySparkline(payload, '04137020', {
      maxAgeDays: 21,
      nowMs,
    });
    expect(filtered).toEqual([
      { date: '2026-12-12', dischargeCfs: null, waterTempF: 36.5 },
      { date: '2026-12-13', dischargeCfs: null, waterTempF: 37.4 },
    ]);

    // 1-arg call retains backwards compatibility without rejecting older fixture rows
    const legacyCall = parseUsgsOgcDailySparkline({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            time: '2025-05-01',
            parameter_code: '00060',
            value: '310',
          },
        },
      ],
    });
    expect(legacyCall).toEqual([
      { date: '2025-05-01', dischargeCfs: 310, waterTempF: null },
    ]);
  });

  it('marks gauges with all -999999 sentinel values (observedAt === null) as isStale: true and triggers fallback when no live reading exists', async () => {
    const sentinelPayload = {
      value: {
        timeSeries: [
          {
            sourceInfo: {
              siteName: 'NO DATA GAUGE MI',
              siteCode: [{ value: '04139999' }],
              geoLocation: { geogLocation: { latitude: 44.5, longitude: -84.5 } },
            },
            variable: { variableCode: [{ value: '00060' }], noDataValue: -999999 },
            values: [{ value: [{ value: '-999999', dateTime: '2026-12-14T12:00:00Z' }] }],
          },
          {
            sourceInfo: {
              siteName: 'NO DATA GAUGE MI',
              siteCode: [{ value: '04139999' }],
              geoLocation: { geogLocation: { latitude: 44.5, longitude: -84.5 } },
            },
            variable: { variableCode: [{ value: '00010' }], noDataValue: -999999 },
            values: [{ value: [{ value: '-999999', dateTime: '2026-12-14T12:00:00Z' }] }],
          },
        ],
      },
    };

    const parsed = parseUsgsIvResponse(sentinelPayload, 'live');
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.observedAt).toBeNull();
    expect(parsed[0]?.dischargeCfs).toBeNull();
    expect(parsed[0]?.waterTempF).toBeNull();
    expect(parsed[0]?.isStale).toBe(true);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('fallback-mi-watersheds.json')) {
        return jsonResponse(makeFallbackBundlePayload());
      }
      return jsonResponse(sentinelPayload);
    });

    const liveResult = await fetchMichiganLiveGauges();
    expect(liveResult.isFallback).toBe(true);
    expect(liveResult.gauges[0]?.siteCode).toBe('04136500');
  });

  it('prefers a nearby flow/temp gauge over a 00065-only gage-height gauge within threshold', () => {
    const heightOnlyGauge: UsgsGaugeReading = {
      siteCode: '04136000',
      siteName: 'AU SABLE RIVER NEAR LOVELLS, MI',
      lat: 44.662,
      lng: -84.715,
      dischargeCfs: null,
      gageHeightFt: 2.34,
      waterTempF: null,
      waterTempC: null,
      observedAt: '2026-12-14T14:00:00Z',
      fetchedAt: Date.now(),
      isStale: false,
      sourceStatus: 'live',
    };

    const flowTempGauge: UsgsGaugeReading = {
      siteCode: '04136500',
      siteName: 'AU SABLE RIVER AT MIO, MI',
      lat: 44.662,
      lng: -84.61, // ~5.1 miles away, within +10 score & <= 25 mi threshold
      dischargeCfs: 880,
      gageHeightFt: 3.9,
      waterTempF: 40.1,
      waterTempC: 4.5,
      observedAt: '2026-12-14T14:00:00Z',
      fetchedAt: Date.now(),
      isStale: false,
      sourceStatus: 'live',
    };

    const distantFlowGauge: UsgsGaugeReading = {
      ...flowTempGauge,
      siteCode: '04199999',
      lat: 45.1, // > 30 miles away (outside 25-mile / +10 score threshold)
      lng: -84.715,
    };

    const matched = findNearestGaugeForStream(
      44.662,
      -84.715,
      'Au Sable River',
      [heightOnlyGauge, flowTempGauge],
    );
    expect(matched).not.toBeNull();
    expect(matched!.gauge.siteCode).toBe('04136500');

    const isolatedMatch = findNearestGaugeForStream(
      44.662,
      -84.715,
      'Au Sable River',
      [heightOnlyGauge, distantFlowGauge],
    );
    expect(isolatedMatch).not.toBeNull();
    expect(isolatedMatch!.gauge.siteCode).toBe('04136000');
  });

  it('handles degraded /api/usgs X-Usgs-Upstream-Status response cleanly (fast fallthrough vs slow timeout skip)', async () => {
    const recentIso = new Date().toISOString();
    const validIvPayload = {
      value: {
        timeSeries: [
          {
            sourceInfo: {
              siteName: 'MANISTEE RIVER AT SHERMAN, MI',
              siteCode: [{ value: '04124000' }],
              geoLocation: { geogLocation: { latitude: 44.43, longitude: -85.7 } },
            },
            variable: { variableCode: [{ value: '00060' }], noDataValue: -999999 },
            values: [{ value: [{ value: '1240', dateTime: recentIso }] }],
          },
        ],
      },
    };

    const seenUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      seenUrls.push(url);
      if (url.startsWith('/api/usgs')) {
        return jsonResponse(
          { value: { timeSeries: [] } },
          200,
          { 'X-Usgs-Upstream-Status': '503' },
        );
      }
      if (url.startsWith(MICHIGAN_ENDPOINTS.usgsInstantaneousValues)) {
        return jsonResponse(validIvPayload);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const fastFallthrough = await fetchMichiganLiveGauges();
    expect(seenUrls[0]).toMatch(/^\/api\/usgs\/nwis\/iv\//);
    expect(seenUrls[1]).toContain('waterservices.usgs.gov/nwis/iv/');
    expect(fastFallthrough.isFallback).toBe(false);
    expect(fastFallthrough.gauges[0]?.siteCode).toBe('04124000');
    expect(fastFallthrough.gauges[0]?.dischargeCfs).toBe(1240);

    // Now test slow timeout (matching USGS_PROXY_TIMEOUT_MS = 10_000ms): skips double-stalling on direct URL and uses fallback
    clearFallbackBundleCache();
    const slowUrls: string[] = [];
    let tick = 100_000;
    vi.spyOn(Date, 'now').mockImplementation(() => tick);

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      slowUrls.push(url);
      if (url.startsWith('/api/usgs')) {
        tick += 10_000;
        return jsonResponse(
          { value: { timeSeries: [] } },
          200,
          { 'X-Usgs-Upstream-Status': 'request timeout' },
        );
      }
      if (url.includes('fallback-mi-watersheds.json')) {
        return jsonResponse(makeFallbackBundlePayload());
      }
      throw new Error(`Direct URL should not be called after >=9.5s proxy timeout: ${url}`);
    });

    const timeoutResult = await fetchMichiganLiveGauges();
    expect(slowUrls.some((u) => u.startsWith('/api/usgs'))).toBe(true);
    expect(slowUrls.some((u) => u.includes('waterservices.usgs.gov'))).toBe(false);
    expect(timeoutResult.isFallback).toBe(true);

    // Also test 8,700ms degraded timeout window (8_500 <= elapsed < 9_500)
    clearFallbackBundleCache();
    const midSlowUrls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      midSlowUrls.push(url);
      if (url.startsWith('/api/usgs')) {
        tick += 8_700;
        return jsonResponse(
          { value: { timeSeries: [] } },
          200,
          { 'X-Usgs-Upstream-Status': 'upstream aborted' },
        );
      }
      if (url.includes('fallback-mi-watersheds.json')) {
        return jsonResponse(makeFallbackBundlePayload());
      }
      throw new Error(`Direct URL should not be called after >=8.5s degraded timeout: ${url}`);
    });

    const midTimeoutResult = await fetchMichiganLiveGauges();
    expect(midSlowUrls.some((u) => u.startsWith('/api/usgs'))).toBe(true);
    expect(midSlowUrls.some((u) => u.includes('waterservices.usgs.gov'))).toBe(false);
    expect(midTimeoutResult.isFallback).toBe(true);
  });
});
