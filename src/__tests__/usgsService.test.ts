import { describe, expect, it, vi } from 'vitest';
import { MICHIGAN_ENDPOINTS } from '../config/michiganData';
import { clearFallbackBundleCache } from '../services/gis/fallbackLoader';
import {
  celsiusToFahrenheit,
  fetchGauge7DaySparkline,
  findNearestGaugeForStream,
  parseUsgsDvSparkline,
  parseUsgsIvResponse,
  parseUsgsOgcDailySparkline,
} from '../services/usgs/usgsService';

describe('USGS telemetry parsing, deg C -> F conversion, and gauge matching', () => {
  it('converts parameter 00010 deg C to Fahrenheit accurately', () => {
    expect(celsiusToFahrenheit(0)).toBe(32);
    expect(celsiusToFahrenheit(3.4)).toBe(38.1);
    expect(celsiusToFahrenheit(20)).toBe(68);
  });

  it('parses NWIS IV JSON, converts water temp, and ignores -999999 sentinel values', () => {
    const samplePayload = {
      value: {
        timeSeries: [
          {
            sourceInfo: {
              siteName: 'AU SABLE RIVER AT MIO, MI',
              siteCode: [{ value: '04136500' }],
              geoLocation: {
                geogLocation: { latitude: 44.66001, longitude: -84.13112 },
              },
            },
            variable: {
              variableCode: [{ value: '00010' }],
              noDataValue: -999999,
            },
            values: [
              {
                value: [
                  { value: '-999999', dateTime: '2026-12-13T23:00:00.000-05:00' },
                  { value: '3.4', dateTime: '2026-12-13T22:45:00.000-05:00' },
                ],
              },
            ],
          },
          {
            sourceInfo: {
              siteName: 'AU SABLE RIVER AT MIO, MI',
              siteCode: [{ value: '04136500' }],
              geoLocation: {
                geogLocation: { latitude: 44.66001, longitude: -84.13112 },
              },
            },
            variable: {
              variableCode: [{ value: '00060' }],
              noDataValue: -999999,
            },
            values: [
              {
                value: [{ value: '985', dateTime: '2026-12-13T23:00:00.000-05:00' }],
              },
            ],
          },
          {
            sourceInfo: {
              siteName: 'AU SABLE RIVER AT MIO, MI',
              siteCode: [{ value: '04136500' }],
              geoLocation: {
                geogLocation: { latitude: 44.66001, longitude: -84.13112 },
              },
            },
            variable: {
              variableCode: [{ value: '00065' }],
              noDataValue: -999999,
            },
            values: [
              {
                value: [{ value: '4.12', dateTime: '2026-12-13T23:00:00.000-05:00' }],
              },
            ],
          },
        ],
      },
    };

    const readings = parseUsgsIvResponse(samplePayload, 'live');
    expect(readings).toHaveLength(1);
    const mio = readings[0]!;
    expect(mio.siteCode).toBe('04136500');
    expect(mio.dischargeCfs).toBe(985);
    expect(mio.gageHeightFt).toBe(4.12);
    expect(mio.waterTempC).toBe(3.4);
    expect(mio.waterTempF).toBe(38.1);
    expect(mio.sourceStatus).toBe('live');
  });

  it('parses 7-day DV sparkline daily series with temperature conversion', () => {
    const dvPayload = {
      value: {
        timeSeries: [
          {
            variable: { variableCode: [{ value: '00060' }], noDataValue: -999999 },
            values: [
              {
                value: [
                  { value: '920', dateTime: '2026-12-11T00:00:00.000' },
                  { value: '955', dateTime: '2026-12-12T00:00:00.000' },
                ],
              },
            ],
          },
          {
            variable: { variableCode: [{ value: '00010' }], noDataValue: -999999 },
            values: [
              {
                value: [
                  { value: '3.0', dateTime: '2026-12-11T00:00:00.000' },
                  { value: '4.0', dateTime: '2026-12-12T00:00:00.000' },
                ],
              },
            ],
          },
        ],
      },
    };

    const pts = parseUsgsDvSparkline(dvPayload);
    expect(pts).toHaveLength(2);
    expect(pts[0]).toEqual({ date: '2026-12-11', dischargeCfs: 920, waterTempF: 37.4 });
    expect(pts[1]).toEqual({ date: '2026-12-12', dischargeCfs: 955, waterTempF: 39.2 });
  });

  it('prefers an active same-river gauge within proximity when matching a stream', () => {
    const gauges = [
      {
        siteCode: '04124000',
        siteName: 'MANISTEE RIVER NEAR GRAYLING, MI',
        lat: 44.685,
        lng: -84.848,
        dischargeCfs: 195,
        gageHeightFt: 2.1,
        waterTempF: 41.2,
        waterTempC: 5.1,
        observedAt: null,
        fetchedAt: Date.now(),
        isStale: false,
        sourceStatus: 'live' as const,
      },
      {
        siteCode: '04135500',
        siteName: 'AU SABLE RIVER AT GRAYLING, MI',
        lat: 44.661,
        lng: -84.715,
        dischargeCfs: 78,
        gageHeightFt: 1.8,
        waterTempF: 40.5,
        waterTempC: 4.7,
        observedAt: null,
        fetchedAt: Date.now(),
        isStale: false,
        sourceStatus: 'live' as const,
      },
    ];

    const match = findNearestGaugeForStream(
      44.662,
      -84.75,
      'Au Sable River',
      gauges,
    );
    expect(match).not.toBeNull();
    expect(match!.gauge.siteCode).toBe('04135500');
  });

  it('parses USGS OGC API daily features into ascending 7-day points with degC -> F', () => {
    const feature = (time: string, code: string, value: string, unit: string) => ({
      type: 'Feature',
      properties: { time, parameter_code: code, value, unit_of_measure: unit },
    });
    const features = [];
    for (let d = 12; d >= 3; d -= 1) {
      const day = `2026-12-${String(d).padStart(2, '0')}`;
      features.push(feature(day, '00060', String(180 + d), 'ft^3/s'));
      features.push(feature(day, '00010', '4.8', 'degC'));
    }
    features.push(feature('2026-12-11', '00010', '-999999', 'degC'));

    const points = parseUsgsOgcDailySparkline({ type: 'FeatureCollection', features });
    expect(points).toHaveLength(7);
    expect(points[0].date).toBe('2026-12-06');
    expect(points[6].date).toBe('2026-12-12');
    expect(points[6].dischargeCfs).toBe(192);
    expect(points[6].waterTempF).toBeCloseTo(40.6, 1);
    expect(points[5].waterTempF).toBeCloseTo(40.6, 1);
    expect(parseUsgsOgcDailySparkline({})).toEqual([]);
  });

  it('flattens multi-method WaterML ts.values arrays and uses bundle.gaugeTrends only when upstream OGC + NWIS DV fail', async () => {
    const multiMethodDv = {
      value: {
        timeSeries: [
          {
            variable: { variableCode: [{ value: '00060' }], noDataValue: -999999 },
            values: [
              { value: [] },
              {
                value: [
                  { value: '272', dateTime: '2026-12-07T00:00:00.000' },
                  { value: '194', dateTime: '2026-12-13T00:00:00.000' },
                ],
              },
            ],
          },
        ],
      },
    };
    expect(parseUsgsDvSparkline(multiMethodDv)).toEqual([
      { date: '2026-12-07', dischargeCfs: 272, waterTempF: null },
      { date: '2026-12-13', dischargeCfs: 194, waterTempF: null },
    ]);

    clearFallbackBundleCache();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes(MICHIGAN_ENDPOINTS.fallbackBundleUrl)) {
        return new Response(
          JSON.stringify({
            generatedAt: '2026-12-14T00:00:00Z',
            sourceNote: 'test bundle',
            streams: { type: 'FeatureCollection', features: [] },
            publicLands: { type: 'FeatureCollection', features: [] },
            boatingAccess: { type: 'FeatureCollection', features: [] },
            crossings: { type: 'FeatureCollection', features: [] },
            troutTrails: { type: 'FeatureCollection', features: [] },
            gauges: [],
            gaugeTrends: {
              '04123500': [
                { date: '2026-12-12', dischargeCfs: 195, waterTempF: 40.6 },
                { date: '2026-12-13', dischargeCfs: 194, waterTempF: 42.1 },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error('Upstream OGC and NWIS unreachable');
    });

    const fallbackTrend = await fetchGauge7DaySparkline('04123500');
    expect(fallbackTrend.isFallback).toBe(true);
    expect(fallbackTrend.points).toHaveLength(2);
    expect(fallbackTrend.points[1]?.dischargeCfs).toBe(194);
  });
});
