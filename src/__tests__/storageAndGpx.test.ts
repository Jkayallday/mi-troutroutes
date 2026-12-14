import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../storage/db';
import {
  cacheViewportData,
  deleteOfflineRegion,
  downloadOfflineRegion,
  estimateOfflineRegion,
  listOfflineRegions,
  loadCachedViewportData,
} from '../storage/offlineRegionManager';
import {
  deleteWaypoint,
  listWaypoints,
  saveWaypoint,
} from '../storage/waypointStore';
import type { BoundingBox, GeoJsonFeature, StreamFeatureProperties } from '../types/trout';
import { generateGpxXml, generateWaypointsJson } from '../utils/gpx';

const TEST_BBOX: BoundingBox = [-84.75, 44.64, -84.65, 44.7];

const SAMPLE_STREAM: GeoJsonFeature<StreamFeatureProperties> = {
  type: 'Feature',
  id: 'egle-1001',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-84.72, 44.66],
      [-84.68, 44.67],
    ],
  },
  properties: {
    id: 'egle-1001',
    objectId: 1001,
    comId: 83971213,
    name: 'Au Sable River',
    watershed: 'Au Sable',
    huc8: '04070007',
    reachCode: '04070007000166',
    regCode: 'GR',
    baseStreamType: 'Type 1',
    regDescription: 'GR Designated',
    designated: true,
    qualityTier: 'blue_ribbon',
    isBlueRibbon: true,
    isTroutTrail: true,
    hasPublicAccess: true,
    lengthKm: 3.4,
    centerLat: 44.665,
    centerLng: -84.7,
  },
};

describe('IndexedDB persistence, Offline Region Manager, and GPX 1.1 export', () => {
  beforeEach(async () => {
    await Promise.all([
      db.waypoints.clear(),
      db.cachedStreams.clear(),
      db.cachedPublicLands.clear(),
      db.cachedBoatingAccess.clear(),
      db.cachedCrossings.clear(),
      db.cachedTroutTrails.clear(),
      db.cachedGauges.clear(),
      db.offlineRegions.clear(),
      db.offlineTiles.clear(),
    ]);
  });

  it('persists custom waypoints in IndexedDB and exports valid GPX 1.1 XML', async () => {
    const saved = await saveWaypoint({
      category: 'Fish Caught',
      title: 'Brown Trout @ Wakeley & Bend',
      lat: 44.664123,
      lng: -84.531456,
      streamName: 'Au Sable River <Holy Waters>',
      flyPattern: 'Size 14 Hendrickson',
      waterTempF: 54.2,
      fishSpecies: 'Brown Trout',
      fishLengthIn: 17.5,
      notes: 'Rising softly along cedar sweepers & bank',
      photoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });

    const loaded = await listWaypoints();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.id).toBe(saved.id);
    expect(loaded[0]?.flyPattern).toBe('Size 14 Hendrickson');

    const gpx = generateGpxXml(loaded);
    expect(gpx).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(gpx).toContain('<gpx version="1.1" creator="MI TroutRoutes"');
    expect(gpx).toContain('<wpt lat="44.664123" lon="-84.531456">');
    expect(gpx).toContain('<name>Brown Trout @ Wakeley &amp; Bend</name>');
    expect(gpx).toContain('Au Sable River &lt;Holy Waters&gt;');
    expect(gpx).toContain('Size 14 Hendrickson');
    expect(gpx).toContain('</gpx>');

    const json = JSON.parse(generateWaypointsJson(loaded)) as unknown[];
    expect(json).toHaveLength(1);

    await deleteWaypoint(saved.id);
    expect(await listWaypoints()).toHaveLength(0);
  });

  it('estimates tiles and downloads + loads cached offline region vectors cleanly', async () => {
    const est = estimateOfflineRegion(TEST_BBOX, 8, 12);
    expect(est.tileCount).toBeGreaterThan(0);
    expect(est.estimatedBytes).toBeGreaterThan(350 * 1024);

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      }),
    );

    await cacheViewportData({
      streams: [SAMPLE_STREAM],
      gauges: [
        {
          siteCode: '04136500',
          siteName: 'AU SABLE RIVER AT MIO, MI',
          lat: 44.66,
          lng: -84.68,
          dischargeCfs: 950,
          gageHeightFt: 4.1,
          waterTempF: 44.5,
          waterTempC: 6.9,
          observedAt: '2026-12-13T18:00:00Z',
          fetchedAt: Date.now(),
          isStale: false,
          sourceStatus: 'live',
        },
      ],
    });

    const region = await downloadOfflineRegion({
      name: 'Au Sable Grayling Pack',
      bbox: TEST_BBOX,
      baseLayer: 'topo',
      tileUrlTemplate: 'https://example.org/tiles/{z}/{y}/{x}',
      minZoom: 8,
      maxZoom: 10,
      streams: [SAMPLE_STREAM],
      publicLands: [],
      boatingAccess: [],
      crossings: [],
      troutTrails: [],
      gauges: [],
    });

    expect(region.name).toBe('Au Sable Grayling Pack');
    expect(region.streamCount).toBe(1);
    expect(region.tileCount).toBeGreaterThan(0);

    const regions = await listOfflineRegions();
    expect(regions).toHaveLength(1);

    const offlineViewport = await loadCachedViewportData(TEST_BBOX, 11);
    expect(offlineViewport.streams).toHaveLength(1);
    expect(offlineViewport.streams[0]?.properties.name).toBe('Au Sable River');
    expect(offlineViewport.gauges[0]?.sourceStatus).toBe('cached');
    expect(offlineViewport.gauges[0]?.isStale).toBe(true);

    await deleteOfflineRegion(region.id);
    expect(await listOfflineRegions()).toHaveLength(0);
    expect(await db.offlineTiles.count()).toBe(0);
  });
});
