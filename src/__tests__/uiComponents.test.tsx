import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface MockMapInstance {
  handlers: Map<string, Array<(e?: unknown) => void>>;
  sources: Map<string, { setData: ReturnType<typeof vi.fn> }>;
  layers: Set<string>;
  layerSpecs: Map<string, Record<string, unknown>>;
  images: Set<string>;
  paintCalls: Array<{ layerId: string; prop: string; value: unknown }>;
  layoutCalls: Array<{ layerId: string; prop: string; value: unknown }>;
  remove: ReturnType<typeof vi.fn>;
}

const mockMapState = vi.hoisted(() => ({
  instances: [] as MockMapInstance[],
  addProtocol: vi.fn(),
}));

vi.mock('maplibre-gl', () => {
  class MockMap {
    handlers = new Map<string, Array<(e?: unknown) => void>>();
    sources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();
    layers = new Set<string>();
    layerSpecs = new Map<string, Record<string, unknown>>();
    images = new Set<string>();
    paintCalls: Array<{ layerId: string; prop: string; value: unknown }> = [];
    layoutCalls: Array<{ layerId: string; prop: string; value: unknown }> = [];
    canvas = { style: { cursor: '' } };

    constructor() {
      mockMapState.instances.push(this);
      queueMicrotask(() => {
        for (const cb of this.handlers.get('load') ?? []) {
          cb();
        }
      });
    }

    on(event: string, cb: (e?: unknown) => void): void {
      const list = this.handlers.get(event) ?? [];
      list.push(cb);
      this.handlers.set(event, list);
    }

    getBounds() {
      return {
        getWest: () => -85.0,
        getSouth: () => 44.5,
        getEast: () => -84.4,
        getNorth: () => 44.8,
      };
    }

    getCenter() {
      return { lng: -84.7, lat: 44.65 };
    }

    getZoom(): number {
      return 6.6;
    }

    getCanvas() {
      return this.canvas;
    }

    hasImage(id: string): boolean {
      return this.images.has(id);
    }

    addImage(id: string): void {
      this.images.add(id);
    }

    addSource(id: string): void {
      this.sources.set(id, { setData: vi.fn() });
    }

    getSource(id: string) {
      return this.sources.get(id);
    }

    addLayer(layer: { id: string } & Record<string, unknown>): void {
      this.layers.add(layer.id);
      this.layerSpecs.set(layer.id, layer);
    }

    getLayer(id: string): boolean {
      return this.layers.has(id);
    }

    setLayoutProperty(layerId: string, prop: string, value: unknown): void {
      this.layoutCalls.push({ layerId, prop, value });
    }

    setPaintProperty(layerId: string, prop: string, value: unknown): void {
      this.paintCalls.push({ layerId, prop, value });
    }

    setFilter(): void {}

    queryRenderedFeatures() {
      return [];
    }

    flyTo(): void {}

    zoomIn(): void {}

    zoomOut(): void {}

    remove = vi.fn();
  }

  return {
    default: {
      Map: MockMap,
      addProtocol: mockMapState.addProtocol,
    },
    Map: MockMap,
    addProtocol: mockMapState.addProtocol,
  };
});

import App from '../App';
import { FieldToolsDrawer } from '../components/drawer/FieldToolsDrawer';
import { StreamDetailDrawer } from '../components/drawer/StreamDetailDrawer';
import { FilterPanel } from '../components/filters/FilterPanel';
import { MapLegend } from '../components/map/MapLegend';
import {
  MAP_SYMBOL_IDS,
  registerMapIcons,
  registerSingleMapIcon,
} from '../components/map/mapIcons';
import { ModeSwitcherBar } from '../components/map/ModeSwitcherBar';
import {
  DNR_REGULATION_META,
  FO200_REGULATIONS,
  MICHIGAN_ENDPOINTS,
  QUALITY_TIER_COLORS,
} from '../config/michiganData';
import { setForcedOfflineMode } from '../pwa/offlineTileProtocol';
import { clearFallbackBundleCache } from '../services/gis/fallbackLoader';
import { clearStreamServiceCaches } from '../services/gis/streamService';
import { db } from '../storage/db';
import type {
  BoatingAccessProperties,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  StreamCrossingProperties,
  StreamFeatureProperties,
  StreamFilterState,
  UsgsGaugeReading,
  UsgsGaugeTrend,
} from '../types/trout';

const SAMPLE_STREAM: GeoJsonFeature<StreamFeatureProperties> = {
  type: 'Feature',
  id: 'egle-1001',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-84.72, 44.66],
      [-84.68, 44.665],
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
    isTroutTrail: false,
    hasPublicAccess: true,
    gearRestrictionCode: 'GR4',
    specialGearRule: 'Artificial flies only',
    specialReachLimits: 'Burton Landing to Wakeley Bridge',
    lengthKm: 3.4,
    centerLat: 44.6625,
    centerLng: -84.7,
  },
};

const EMPTY_BOATING: GeoJsonFeatureCollection<BoatingAccessProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const SAMPLE_CROSSINGS: GeoJsonFeatureCollection<StreamCrossingProperties> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'cross-1',
      geometry: { type: 'Point', coordinates: [-84.702, 44.662] },
      properties: {
        id: 'cross-1',
        streamName: 'Au Sable River',
        crossingName: 'Stephan Bridge Crossing',
        accessStatus: 'public',
        adjacentLandowner: 'State Forest',
        managingDivision: 'FRD',
        roadSurface: '0',
        roadType: 'County',
        passability: 'Passable',
        lat: 44.662,
        lng: -84.702,
      },
    },
  ],
};

function makeGauge(overrides: Partial<UsgsGaugeReading> = {}): UsgsGaugeReading {
  return {
    siteCode: '04137020',
    siteName: 'AU SABLE RIVER AT STEPHAN BRIDGE, MI',
    lat: 44.663,
    lng: -84.699,
    dischargeCfs: null,
    gageHeightFt: null,
    waterTempF: null,
    waterTempC: null,
    observedAt: '2026-12-14T14:00:00Z',
    fetchedAt: Date.now(),
    isStale: false,
    sourceStatus: 'live',
    ...overrides,
  };
}

describe('UI component and App DOM regression tests', () => {
  const mounted: Array<{ root: Root; container: HTMLDivElement }> = [];

  async function renderNode(element: React.ReactElement): Promise<HTMLDivElement> {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted.push({ root, container });
    await act(async () => {
      root.render(element);
    });
    return container;
  }

  beforeEach(async () => {
    mockMapState.instances.length = 0;
    setForcedOfflineMode(false);
    clearStreamServiceCaches();
    clearFallbackBundleCache();
    await Promise.all([
      db.waypoints.clear(),
      db.cachedStreams.clear(),
      db.cachedPublicLands.clear(),
      db.cachedBoatingAccess.clear(),
      db.cachedCrossings.clear(),
      db.cachedTroutTrails.clear(),
      db.cachedGauges.clear(),
      db.cachedGaugeTrends.clear(),
      db.offlineRegions.clear(),
      db.offlineTiles.clear(),
    ]);
  });

  afterEach(async () => {
    while (mounted.length > 0) {
      const item = mounted.pop()!;
      await act(async () => {
        item.root.unmount();
      });
      item.container.remove();
    }
    setForcedOfflineMode(false);
    document.documentElement.style.removeProperty('--header-drawer-top');
    delete document.documentElement.dataset.theme;
  });

  it('StreamDetailDrawer renders temp-only sparkline SVG without "No 7-day history"', async () => {
    const tempGauge = makeGauge({ waterTempF: 43.2, waterTempC: 6.2 });
    const tempTrend: UsgsGaugeTrend = {
      siteCode: '04137020',
      fetchedAt: Date.now(),
      points: [
        { date: '2026-12-12', dischargeCfs: null, waterTempF: 41.5 },
        { date: '2026-12-13', dischargeCfs: null, waterTempF: 42.4 },
        { date: '2026-12-14', dischargeCfs: null, waterTempF: 43.2 },
      ],
    };

    const el = await renderNode(
      <StreamDetailDrawer
        stream={SAMPLE_STREAM}
        gauges={[tempGauge]}
        nearestGauge={tempGauge}
        nearestGaugeTrend={tempTrend}
        loadingTrend={false}
        boatingAccess={EMPTY_BOATING}
        crossings={SAMPLE_CROSSINGS}
        onClose={() => {}}
        onDropWaypoint={() => {}}
      />,
    );

    expect(el.textContent).toContain('7-Day Water Temp Trend');
    expect(el.textContent).not.toContain('7-Day Discharge Trend');
    expect(el.textContent).not.toContain('No 7-day history');

    const svgs = el.querySelectorAll('svg[role="img"]');
    expect(svgs).toHaveLength(1);
    expect(svgs[0]?.getAttribute('aria-label')).toContain('7-Day Water Temp Trend');
  });

  it('StreamDetailDrawer renders discharge-only sparkline SVG without "No 7-day history"', async () => {
    const flowGauge = makeGauge({ siteCode: '04136500', dischargeCfs: 315 });
    const flowTrend: UsgsGaugeTrend = {
      siteCode: '04136500',
      fetchedAt: Date.now(),
      points: [
        { date: '2026-12-12', dischargeCfs: 295, waterTempF: null },
        { date: '2026-12-13', dischargeCfs: 305, waterTempF: null },
        { date: '2026-12-14', dischargeCfs: 315, waterTempF: null },
      ],
    };

    const el = await renderNode(
      <StreamDetailDrawer
        stream={SAMPLE_STREAM}
        gauges={[flowGauge]}
        nearestGauge={flowGauge}
        nearestGaugeTrend={flowTrend}
        loadingTrend={false}
        boatingAccess={EMPTY_BOATING}
        crossings={EMPTY_BOATING as unknown as GeoJsonFeatureCollection<StreamCrossingProperties>}
        onClose={() => {}}
        onDropWaypoint={() => {}}
      />,
    );

    expect(el.textContent).toContain('7-Day Discharge Trend');
    expect(el.textContent).not.toContain('7-Day Water Temp Trend');
    expect(el.textContent).not.toContain('No 7-day history');

    const svgs = el.querySelectorAll('svg[role="img"]');
    expect(svgs).toHaveLength(1);
    expect(svgs[0]?.getAttribute('aria-label')).toContain('7-Day Discharge Trend');
  });

  it('StreamDetailDrawer renders "No 7-day history", "No Data" badge, clean subtitle without trailing HUC-8, 2026 DNR badge, and Maps links', async () => {
    const emptyGauge = makeGauge({
      siteCode: '04139999',
      observedAt: null,
      dischargeCfs: null,
      gageHeightFt: null,
      waterTempF: null,
      isStale: true,
    });

    const streamNoHuc8: GeoJsonFeature<StreamFeatureProperties> = {
      ...SAMPLE_STREAM,
      properties: {
        ...SAMPLE_STREAM.properties,
        watershed: 'Au Sable Watershed',
        huc8: '',
      },
    };

    const el = await renderNode(
      <StreamDetailDrawer
        stream={streamNoHuc8}
        gauges={[emptyGauge]}
        nearestGauge={emptyGauge}
        nearestGaugeTrend={{ siteCode: '04139999', points: [], fetchedAt: Date.now() }}
        loadingTrend={false}
        boatingAccess={EMPTY_BOATING}
        crossings={SAMPLE_CROSSINGS}
        onClose={() => {}}
        onDropWaypoint={() => {}}
      />,
    );

    expect(el.textContent).toContain('No 7-day history');
    expect(el.querySelectorAll('svg[role="img"]')).toHaveLength(0);

    // observedAt === null + all-null metrics must say "No Data", NOT "Live"
    expect(el.textContent).toContain('No Data');
    expect(el.textContent).toContain('Observed: No active gauge observation');
    const badgeLabels = Array.from(el.querySelectorAll('span')).map((s) => s.textContent?.trim());
    expect(badgeLabels).not.toContain('Live');

    // Empty huc8 omits "HUC-8 " and avoids "Watershed Watershed"
    const subtitleEl = el.querySelector('#stream-detail-drawer header, #stream-detail-drawer p');
    expect(subtitleEl).not.toBeNull();
    expect(el.textContent).toContain('Au Sable Watershed · 3.4 km reach');
    expect(el.textContent).not.toContain('HUC-8');
    expect(el.textContent).not.toContain('Watershed Watershed');

    // Verification badge + reminder + DNR guide link
    const dnrBadge = el.querySelector('#dnr-verified-badge');
    expect(dnrBadge?.textContent).toContain(
      `FO-200 Rules · Verified ${DNR_REGULATION_META.lastVerifiedYear}`,
    );
    expect(dnrBadge?.textContent).toContain(
      'Confirm annual Michigan DNR Fishing Guide updates before keeping fish.',
    );
    const guideLink = dnrBadge?.querySelector('a');
    expect(guideLink?.getAttribute('href')).toBe(DNR_REGULATION_META.officialGuideUrl);

    // Google & Apple Maps links + defensive '0' roadSurface filtering
    const googleLink = Array.from(el.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Google Maps'),
    );
    const appleLink = Array.from(el.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Apple Maps'),
    );
    expect(googleLink?.getAttribute('href')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=44.662,-84.702',
    );
    expect(appleLink?.getAttribute('href')).toBe('https://maps.apple.com/?daddr=44.662,-84.702');
    expect(el.textContent).toContain('County · State Forest');
    expect(el.textContent).not.toContain('County · 0 · State Forest');
  });

  it('ModeSwitcherBar updates --header-drawer-top, renders fallback/access banners, and keeps search selection clickable across mousedown/click', async () => {
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.tagName === 'HEADER') {
          return {
            x: 0,
            y: 12,
            top: 12,
            left: 12,
            right: 1200,
            bottom: 150,
            width: 1188,
            height: 138,
            toJSON: () => ({}),
          } as DOMRect;
        }
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: 0,
          height: 0,
          toJSON: () => ({}),
        } as DOMRect;
      });

    const onSelectSearchResult = vi.fn();
    const onFlyTo = vi.fn();

    const el = await renderNode(
      <ModeSwitcherBar
        mapMode="access"
        onChangeMapMode={() => {}}
        baseLayer="topo"
        onChangeBaseLayer={() => {}}
        theme="light"
        onToggleTheme={() => {}}
        zoom={9.0}
        currentCenter={{ lat: 44.66, lng: -84.71 }}
        isFallback={true}
        isOfflineSimulated={false}
        onToggleOfflineSimulated={() => {}}
        streams={[SAMPLE_STREAM]}
        activeFilterCount={0}
        waypointCount={0}
        measureMode={false}
        onToggleMeasureMode={() => {}}
        onUndoMeasurePoint={() => {}}
        onClearMeasure={() => {}}
        onOpenFilters={() => {}}
        onOpenWaypoints={() => {}}
        onOpenOffline={() => {}}
        onSelectSearchResult={onSelectSearchResult}
        onFlyTo={onFlyTo}
      />,
    );

    expect(rectSpy).toHaveBeenCalled();
    expect(document.documentElement.style.getPropertyValue('--header-drawer-top')).toBe('158px');

    expect(el.querySelector('#fallback-status-banner')?.textContent).toContain(
      'Fallback snapshot active',
    );
    expect(el.querySelector('#access-zoom-gate-banner')?.textContent).toContain(
      'Public land parcels load at Zoom 11+',
    );

    const zoomBtn = el.querySelector('#zoom-to-11-btn') as HTMLButtonElement;
    await act(async () => {
      zoomBtn.click();
    });
    expect(onFlyTo).toHaveBeenCalledWith(44.66, -84.71, 11.5);

    const searchInput = el.querySelector('#stream-search-input') as HTMLInputElement;
    await act(async () => {
      searchInput.focus();
      const nativeSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )?.set;
      nativeSetter?.call(searchInput, 'Au Sable');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      searchInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const optionBtn = el.querySelector('#stream-search-results [role="option"]') as HTMLButtonElement;
    expect(optionBtn).not.toBeNull();

    let mouseDownEvent!: MouseEvent;
    await act(async () => {
      mouseDownEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      optionBtn.dispatchEvent(mouseDownEvent);
      optionBtn.click();
    });
    expect(mouseDownEvent.defaultPrevented).toBe(true);
    expect(onSelectSearchResult).toHaveBeenCalledTimes(1);
    expect(onSelectSearchResult.mock.calls[0]?.[0]?.properties.id).toBe('egle-1001');

    // Verify FilterPanel and FieldToolsDrawer reference --header-drawer-top to prevent header overlap
    const filterFilter: StreamFilterState = {
      regTypes: [],
      blueRibbonOnly: false,
      publicAccessOnly: false,
      maxDistanceMiles: null,
      userLocation: null,
    };
    const filterEl = await renderNode(
      <FilterPanel
        isOpen={true}
        onClose={() => {}}
        filter={filterFilter}
        onChangeFilter={() => {}}
        visibleCount={1}
        totalCount={1}
      />,
    );
    expect(filterEl.querySelector('#filter-panel')?.className).toContain(
      'sm:top-[var(--header-drawer-top,11rem)]',
    );

    const toolsEl = await renderNode(
      <FieldToolsDrawer
        isOpen={true}
        activeTab="waypoints"
        onChangeTab={() => {}}
        onClose={() => {}}
        waypoints={[]}
        mapCenter={[-84.7, 44.66]}
        dropWaypointMode={false}
        onToggleDropWaypointMode={() => {}}
        onSaveWaypoint={async () => {}}
        onDeleteWaypoint={async () => {}}
        onExportGpx={() => {}}
        onExportJson={() => {}}
        offlineRegions={[]}
        currentBbox={[-84.8, 44.6, -84.6, 44.7]}
        baseLayer="topo"
        offlineSelectMode={false}
        onToggleOfflineSelectMode={() => {}}
        offlineDraftBbox={null}
        onSetOfflineDraftBbox={() => {}}
        onDownloadOfflineRegion={async () => {}}
        onDeleteOfflineRegion={async () => {}}
        isOfflineSimulated={false}
        onToggleOfflineSimulated={() => {}}
        onFlyTo={() => {}}
      />,
    );
    expect(toolsEl.querySelector('#field-tools-drawer')?.className).toContain(
      'sm:top-[var(--header-drawer-top,11rem)]',
    );
  });

  it('App propagates usgsFallback independently to #fallback-status-banner and updates TroutMap stream colors on theme toggle', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith(MICHIGAN_ENDPOINTS.egleDesignatedTroutStreams)) {
        return new Response(
          JSON.stringify({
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
                  RegulationType: 'Type 1',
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
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (
        url.startsWith(MICHIGAN_ENDPOINTS.blueRibbonStreams) ||
        url.startsWith(MICHIGAN_ENDPOINTS.mdnrTroutRegsStreams) ||
        url.startsWith(MICHIGAN_ENDPOINTS.huc8Watersheds) ||
        url.startsWith(MICHIGAN_ENDPOINTS.troutTrailPoints) ||
        url.startsWith(MICHIGAN_ENDPOINTS.boatingAccessSites) ||
        url.startsWith(MICHIGAN_ENDPOINTS.streamCrossings) ||
        url.startsWith(MICHIGAN_ENDPOINTS.publicConservationLands) ||
        url.startsWith(MICHIGAN_ENDPOINTS.usfsNationalForests)
      ) {
        return new Response(
          JSON.stringify({ type: 'FeatureCollection', features: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.startsWith('/api/usgs') || url.startsWith(MICHIGAN_ENDPOINTS.usgsInstantaneousValues)) {
        return new Response(JSON.stringify({ value: { timeSeries: [] } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('fallback-mi-watersheds.json')) {
        return new Response(
          JSON.stringify({
            generatedAt: '2026-12-14T00:00:00Z',
            sourceNote: 'test bundle',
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
                dischargeCfs: 900,
                gageHeightFt: 3.8,
                waterTempF: 40.0,
                waterTempC: 4.4,
                observedAt: '2026-12-14T12:00:00Z',
                fetchedAt: Date.now(),
                isStale: true,
                sourceStatus: 'fallback',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      throw new Error(`Unexpected URL in App test: ${url}`);
    });

    const el = await renderNode(<App />);

    // Allow microtask map load + async fetch promises to flush
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 15));
      });
    }

    // GIS streams loaded live (gisFallback === false), yet USGS fell back -> banner MUST show
    const banner = el.querySelector('#fallback-status-banner');
    expect(banner).not.toBeNull();
    expect(banner?.textContent).toContain('Fallback snapshot active');
    expect(el.querySelector('#visible-stream-count')?.textContent).toContain('1 streams');

    // Switching theme updates TroutMap streams-main line-color from QUALITY_TIER_COLORS
    const themeBtn = el.querySelector('#theme-toggle') as HTMLButtonElement;
    await act(async () => {
      themeBtn.click();
    });

    const mapInst = mockMapState.instances[0];
    expect(mapInst).toBeDefined();
    const darkStreamPaint = mapInst!.paintCalls.filter(
      (c) => c.layerId === 'streams-main' && c.prop === 'line-color',
    );
    const lastColorExpr = darkStreamPaint[darkStreamPaint.length - 1]?.value;
    expect(JSON.stringify(lastColorExpr)).toContain(QUALITY_TIER_COLORS.blue_ribbon.darkColor);
    expect(JSON.stringify(lastColorExpr)).toContain(QUALITY_TIER_COLORS.designated.darkColor);
  });

  it('MapLegend syncs dark Regulations colors and filterOpen offset, and StreamDetailDrawer splits GR Fishing vs Possession seasons', async () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });

    try {
      const legendEl = await renderNode(
        <MapLegend
          mapMode="regulations"
          zoom={11}
          visibleStreamCount={12}
          theme="dark"
          filterOpen={true}
        />,
      );

      const legendSection = legendEl.querySelector('#map-legend');
      expect(legendSection?.className).toContain('sm:left-[414px]');

      const bodyHtml = legendEl.querySelector('#map-legend-body')?.innerHTML ?? '';
      // jsdom normalizes inline hex colors into rgb(...) strings
      expect(bodyHtml).toContain('rgb(250, 204, 21)'); // Type 4 darkColor #facc15
      expect(bodyHtml).toContain('rgb(248, 113, 113)'); // GR darkColor #f87171
      expect(bodyHtml).toContain(FO200_REGULATIONS['Type 4'].shortLabel);
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
    }

    const grStreamSplit: GeoJsonFeature<StreamFeatureProperties> = {
      ...SAMPLE_STREAM,
      properties: {
        ...SAMPLE_STREAM.properties,
        specialSeason: 'Fishing: Jan 1 – Dec 31 · Possession: Zero possession (Catch & Release)',
      },
    };

    const drawerEl = await renderNode(
      <StreamDetailDrawer
        stream={grStreamSplit}
        gauges={[]}
        boatingAccess={EMPTY_BOATING}
        crossings={SAMPLE_CROSSINGS}
        onClose={() => {}}
        onDropWaypoint={() => {}}
        theme="dark"
      />,
    );

    const dds = Array.from(drawerEl.querySelectorAll('dl dd')).map((el) =>
      el.textContent?.trim(),
    );
    expect(dds[0]).toBe('Jan 1 – Dec 31');
    expect(dds[1]).toBe('Zero possession (Catch & Release)');
  });

  it('mapIcons registers all symbol IDs via map.addImage and degrades safely when addImage is absent', () => {
    const added = new Set<string>();
    const fakeMap = {
      hasImage: (id: string) => added.has(id),
      addImage: vi.fn((id: string) => {
        added.add(id);
      }),
    };

    registerMapIcons(fakeMap as never);
    expect(added.size).toBe(MAP_SYMBOL_IDS.length);
    for (const id of MAP_SYMBOL_IDS) {
      expect(added.has(id)).toBe(true);
    }

    // Calling again should not duplicate already-registered images
    const callCountAfterFirst = fakeMap.addImage.mock.calls.length;
    registerMapIcons(fakeMap as never);
    expect(fakeMap.addImage.mock.calls.length).toBe(callCountAfterFirst);

    // Unknown ID returns false cleanly
    expect(registerSingleMapIcon(fakeMap as never, 'unknown-icon-id')).toBe(false);

    // Degrades safely when addImage is missing
    expect(() => registerMapIcons({} as never)).not.toThrow();
    expect(registerSingleMapIcon({} as never, 'sym-dam')).toBe(false);
  });

  it('TroutMap creates symbol layers for POI overlays, Regrid raster layer at minzoom 15, keeps Public Lands visible in Regulations mode, and toggles parcels via #quick-toggle-parcels-btn', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline in test')));

    const appEl = await renderNode(<App />);
    await act(async () => {
      await Promise.resolve();
    });

    const mapInst = mockMapState.instances[0];
    expect(mapInst).toBeDefined();

    // All map icons registered
    for (const id of MAP_SYMBOL_IDS) {
      expect(mapInst!.images.has(id)).toBe(true);
    }

    // All 7 POI layers + cold-feeders-symbols are type: 'symbol'
    const symbolLayerIds = [
      'boating-access-symbols',
      'crossings-symbols',
      'trout-trails-symbols',
      'cold-feeders-symbols',
      'wrd-dams-symbols',
      'fishing-shops-symbols',
      'usgs-gauges-symbols',
      'waypoints-symbols',
    ];
    for (const layerId of symbolLayerIds) {
      const spec = mapInst!.layerSpecs.get(layerId);
      expect(spec).toBeDefined();
      expect(spec?.type).toBe('symbol');
    }

    // Regrid parcel boundary raster overlay has minzoom: 15
    const regridSpec = mapInst!.layerSpecs.get('regrid-parcel-boundaries-layer');
    expect(regridSpec).toBeDefined();
    expect(regridSpec?.type).toBe('raster');
    expect(regridSpec?.minzoom).toBe(15);

    // Switch to Regulations mode — Public Lands & CFA MUST remain visible (not suppressed)
    const regBtn = appEl.querySelector('#mode-regulations') as HTMLButtonElement;
    expect(regBtn).not.toBeNull();
    await act(async () => {
      regBtn.click();
    });

    const publicFillVis = mapInst!.layoutCalls
      .filter((c) => c.layerId === 'public-lands-fill' && c.prop === 'visibility')
      .pop();
    expect(publicFillVis?.value).toBe('visible');

    const cfaVis = mapInst!.layoutCalls
      .filter((c) => c.layerId === 'public-lands-cfa-outline' && c.prop === 'visibility')
      .pop();
    expect(cfaVis?.value).toBe('visible');

    // Quick toggle Parcels button toggles privateParcels OFF and back ON
    const quickParcelsBtn = appEl.querySelector('#quick-toggle-parcels-btn') as HTMLButtonElement;
    expect(quickParcelsBtn).not.toBeNull();
    expect(quickParcelsBtn.getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      quickParcelsBtn.click();
    });
    expect(quickParcelsBtn.getAttribute('aria-pressed')).toBe('false');
    const regridOff = mapInst!.layoutCalls
      .filter((c) => c.layerId === 'regrid-parcel-boundaries-layer' && c.prop === 'visibility')
      .pop();
    expect(regridOff?.value).toBe('none');

    await act(async () => {
      quickParcelsBtn.click();
    });
    expect(quickParcelsBtn.getAttribute('aria-pressed')).toBe('true');
    const regridOn = mapInst!.layoutCalls
      .filter((c) => c.layerId === 'regrid-parcel-boundaries-layer' && c.prop === 'visibility')
      .pop();
    expect(regridOn?.value).toBe('visible');
    expect(appEl.querySelector('#parcel-status-pill')).not.toBeNull();
  });

  it('MapLegend renders crisp SVG symbol badges for dams, tailwaters, shops, gauges, launches, crossings, cold feeders, and waypoints', async () => {
    const originalWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    try {
      const legendEl = await renderNode(
        <MapLegend mapMode="guide" zoom={12} visibleStreamCount={8} theme="light" />,
      );

      const expectedSymbols = [
        'sym-dam',
        'sym-tailwater',
        'sym-fly-shop',
        'sym-gauge',
        'sym-boat-launch',
        'sym-crossing-public',
        'sym-cold-feeder',
        'sym-wp-access',
      ];

      for (const sym of expectedSymbols) {
        const svg = legendEl.querySelector(`svg[data-map-symbol="${sym}"]`);
        expect(svg).not.toBeNull();
      }
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
    }
  });
});
