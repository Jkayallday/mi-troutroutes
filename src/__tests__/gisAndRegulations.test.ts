import { describe, expect, it, vi } from 'vitest';
import {
  loadAccessPointsForViewport,
  loadPublicLandsForViewport,
} from '../services/gis/accessService';
import {
  fetchArcGisBboxGeoJson,
  getStreamSimplificationOffset,
  getStreamWhereClause,
} from '../services/gis/arcgisClient';
import { computePolylineMiles, haversineMiles } from '../services/gis/spatialUtils';
import { normalizeRegulationCode } from '../services/gis/streamService';
import type { BoundingBox } from '../types/trout';

const AU_SABLE_BBOX: BoundingBox = [-84.78, 44.62, -84.52, 44.71];

describe('GIS adapters, FO-200 regulation normalization, and zoom guardrails', () => {
  it('normalizes all EGLE and MDNR RegulationType variants accurately', () => {
    expect(normalizeRegulationCode('Type 1')).toBe('Type 1');
    expect(normalizeRegulationCode('Type 2 Designated')).toBe('Type 2');
    expect(normalizeRegulationCode('Type 3 Non Designated')).toBe('Type 3');
    expect(normalizeRegulationCode('Type 4')).toBe('Type 4');
    expect(
      normalizeRegulationCode({
        RegulationType: 'GR Type 1',
        StreamType1: 'GR',
        StreamType2: 'Type 1',
      }),
    ).toBe('GR');
    expect(
      normalizeRegulationCode({
        RegulationType: 'Type 4',
        GearRestriction: 'GR11',
      }),
    ).toBe('GR');
    expect(
      normalizeRegulationCode({
        RegulationType: 'Type 1 BTRA',
        StreamType1: 'Type 1',
        StreamType2: 'BTRA',
      }),
    ).toBe('BTRA');
    expect(
      normalizeRegulationCode({
        RegulationType: 'RA',
        RegulationTypeDescription: 'Research Area',
      }),
    ).toBe('RA');
  });

  it('always issues esriGeometryEnvelope bbox queries with EPSG:4326 and GeoJSON format', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ type: 'FeatureCollection', features: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await fetchArcGisBboxGeoJson(
      'https://example.org/arcgis/rest/services/Test/FeatureServer/0',
      AU_SABLE_BBOX,
      { where: '1=1', maxAllowableOffset: 0.0005 },
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const requestedUrl = String(fetchSpy.mock.calls[0]?.[0]);
    expect(requestedUrl).toContain(`geometry=${AU_SABLE_BBOX.join(',')}`);
    expect(requestedUrl).toContain('geometryType=esriGeometryEnvelope');
    expect(requestedUrl).toContain('inSR=4326');
    expect(requestedUrl).toContain('outSR=4326');
    expect(requestedUrl).toContain('f=geojson');
    expect(requestedUrl).toContain('maxAllowableOffset=0.0005');
  });

  it('strictly blocks public land polygon fetches below zoom 11 and fetches via bbox at zoom 11+', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 1,
              properties: {
                OBJECTID: 101,
                SiteName: 'Au Sable State Forest',
                Ownership: 'State',
                Manager: 'MDNR',
                ManagementDescription: 'State Forest',
                PublicAccess: 'Open',
                Acres: 1200,
              },
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [-84.72, 44.65],
                    [-84.68, 44.65],
                    [-84.68, 44.68],
                    [-84.72, 44.68],
                    [-84.72, 44.65],
                  ],
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    // Zoom 10.9 MUST trigger ZERO network calls
    const belowGate = await loadPublicLandsForViewport(AU_SABLE_BBOX, 10.9);
    expect(belowGate.skippedBelowMinZoom).toBe(true);
    expect(belowGate.publicLands.features).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Zoom 11.2 MUST query public lands via bbox
    const atGate = await loadPublicLandsForViewport(AU_SABLE_BBOX, 11.2);
    expect(atGate.skippedBelowMinZoom).toBe(false);
    expect(fetchSpy).toHaveBeenCalled();
    expect(
      fetchSpy.mock.calls.some(([u]) => String(u).includes('geometryType=esriGeometryEnvelope')),
    ).toBe(true);
    expect(
      atGate.publicLands.features.some((f) => f.properties.category === 'state_forest'),
    ).toBe(true);
  });

  it('gates 34,790 statewide stream crossings below zoom 10.5 and loads them at 10.5+', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      new Response(
        JSON.stringify({ type: 'FeatureCollection', features: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const lowZoom = await loadAccessPointsForViewport(AU_SABLE_BBOX, 9.5);
    expect(lowZoom.crossingsSkippedBelowMinZoom).toBe(true);
    // Only Boating Access Sites fetched (1 call), NOT crossings
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fetchSpy.mockClear();
    const highZoom = await loadAccessPointsForViewport(AU_SABLE_BBOX, 11.5);
    expect(highZoom.crossingsSkippedBelowMinZoom).toBe(false);
    // Both Boating Access Sites AND Crossings fetched (2 calls)
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('generalizes stream queries at statewide zoom and restores full detail on zoom-in', () => {
    expect(getStreamWhereClause(6.5)).toContain('Shape__Length > 3500');
    expect(getStreamWhereClause(9.5)).toContain('Shape__Length > 1200');
    expect(getStreamWhereClause(11.5)).toBe('1=1');
    expect(getStreamSimplificationOffset(6.5)).toBeGreaterThan(
      getStreamSimplificationOffset(12),
    );
  });

  it('computes accurate Michigan distances and polyline river mileage', () => {
    // Grayling to Mio ~31 miles straight-line
    const dist = haversineMiles(44.6614, -84.7148, 44.6522, -84.1297);
    expect(dist).toBeGreaterThan(25);
    expect(dist).toBeLessThan(35);

    const stretchMiles = computePolylineMiles([
      [-84.7148, 44.6614],
      [-84.6148, 44.6614],
    ]);
    expect(stretchMiles).toBeGreaterThan(4.5);
    expect(stretchMiles).toBeLessThan(5.5);
  });
});
