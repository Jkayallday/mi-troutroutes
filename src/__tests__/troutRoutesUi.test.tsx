import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ParcelDetailCard } from '../components/drawer/ParcelDetailCard';
import { StreamDetailDrawer } from '../components/drawer/StreamDetailDrawer';
import { BottomNavBar } from '../components/map/BottomNavBar';
import { MapLayersSheet } from '../components/map/MapLayersSheet';
import { DEFAULT_LAYER_VISIBILITY } from '../config/michiganData';
import type {
  BoatingAccessProperties,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  PropertyParcelProperties,
  StreamCrossingProperties,
  StreamFeatureProperties,
} from '../types/trout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_STREAM: GeoJsonFeature<StreamFeatureProperties> = {
  type: 'Feature',
  id: 'egle-2001',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-84.72, 44.66],
      [-84.68, 44.665],
    ],
  },
  properties: {
    id: 'egle-2001',
    objectId: 2001,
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
    lengthKm: 4.828, // ~3.0 mi
    centerLat: 44.6625,
    centerLng: -84.7,
  },
};

const SAMPLE_BOATING: GeoJsonFeatureCollection<BoatingAccessProperties> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'bas-1',
      geometry: { type: 'Point', coordinates: [-84.701, 44.663] },
      properties: {
        id: 'bas-1',
        name: 'Burton Landing Boat Launch',
        waterbody: 'Au Sable River',
        basType: 'Boating Access Site',
        description: 'Carry-down access',
        rampCode: 4,
        rampLabel: 'Carry-down / Canoe / Drift',
        recPassportRequired: true,
        lat: 44.663,
        lng: -84.701,
      },
    },
  ],
};

const SAMPLE_CROSSINGS: GeoJsonFeatureCollection<StreamCrossingProperties> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: 'cross-1',
      geometry: { type: 'Point', coordinates: [-84.695, 44.664] },
      properties: {
        id: 'cross-1',
        streamName: 'Au Sable River',
        crossingName: 'Keystone Landing Bridge',
        accessStatus: 'public',
        adjacentLandowner: 'State Forest',
        managingDivision: 'FRD',
        roadSurface: 'Gravel',
        roadType: 'County',
        passability: 'Passable',
        lat: 44.664,
        lng: -84.695,
      },
    },
  ],
};

describe('Milestone M2 — TroutRoutes UI Component Tests', () => {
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

  afterEach(async () => {
    while (mounted.length > 0) {
      const item = mounted.pop()!;
      await act(async () => {
        item.root.unmount();
      });
      item.container.remove();
    }
    vi.restoreAllMocks();
  });

  describe('BottomNavBar', () => {
    it('renders all 5 navigation buttons, active count badges, aria-pressed state, and fires callbacks', async () => {
      const onToggleLayers = vi.fn();
      const onToggleFilters = vi.fn();
      const onOpenWaypoints = vi.fn();
      const onToggleMeasure = vi.fn();
      const onOpenOffline = vi.fn();

      const el = await renderNode(
        <BottomNavBar
          layersOpen={true}
          filterOpen={false}
          waypointsOpen={false}
          offlineOpen={false}
          measureMode={true}
          activeFilterCount={3}
          waypointCount={5}
          onToggleLayers={onToggleLayers}
          onToggleFilters={onToggleFilters}
          onOpenWaypoints={onOpenWaypoints}
          onToggleMeasure={onToggleMeasure}
          onOpenOffline={onOpenOffline}
        />,
      );

      expect(el.querySelector('#bottom-nav-bar')).not.toBeNull();

      const layersBtn = el.querySelector('#open-layers-btn') as HTMLButtonElement;
      const filtersBtn = el.querySelector('#open-filters-btn') as HTMLButtonElement;
      const waypointsBtn = el.querySelector('#open-waypoints-btn') as HTMLButtonElement;
      const measureBtn = el.querySelector('#toggle-measure-btn') as HTMLButtonElement;
      const offlineBtn = el.querySelector('#open-offline-btn') as HTMLButtonElement;

      expect(layersBtn.getAttribute('aria-pressed')).toBe('true');
      expect(measureBtn.getAttribute('aria-pressed')).toBe('true');
      expect(filtersBtn.getAttribute('aria-pressed')).toBe('false');
      expect(filtersBtn.textContent).toContain('3');
      expect(waypointsBtn.textContent).toContain('5');

      await act(async () => {
        layersBtn.click();
        filtersBtn.click();
        waypointsBtn.click();
        measureBtn.click();
        offlineBtn.click();
      });

      expect(onToggleLayers).toHaveBeenCalledTimes(1);
      expect(onToggleFilters).toHaveBeenCalledTimes(1);
      expect(onOpenWaypoints).toHaveBeenCalledTimes(1);
      expect(onToggleMeasure).toHaveBeenCalledTimes(1);
      expect(onOpenOffline).toHaveBeenCalledTimes(1);
    });
  });

  describe('MapLayersSheet', () => {
    it('renders Base Layers, Map Modes, Property Ownership toggles, Z13 zoom-gate pill, and Overlays + Zoom Fade', async () => {
      const onChangeBaseLayer = vi.fn();
      const onChangeMapMode = vi.fn();
      const onChangeLayerVisibility = vi.fn();
      const onFlyTo = vi.fn();
      const onClose = vi.fn();

      const el = await renderNode(
        <MapLayersSheet
          isOpen={true}
          onClose={onClose}
          baseLayer="topo"
          onChangeBaseLayer={onChangeBaseLayer}
          mapMode="guide"
          onChangeMapMode={onChangeMapMode}
          layerVisibility={DEFAULT_LAYER_VISIBILITY}
          onChangeLayerVisibility={onChangeLayerVisibility}
          zoom={10.5}
          currentCenter={{ lat: 44.66, lng: -84.7 }}
          onFlyTo={onFlyTo}
        />,
      );

      expect(el.querySelector('#map-layers-sheet')).not.toBeNull();
      expect(el.textContent).toContain('Base Layers');
      expect(el.textContent).toContain('Map Modes');
      expect(el.textContent).toContain('Property Ownership');
      expect(el.textContent).toContain('Map Overlays & Declutter');

      // Property Ownership toggles
      const pubToggle = el.querySelector('#layer-toggle-public-lands') as HTMLButtonElement;
      const cfaToggle = el.querySelector('#layer-toggle-commercial-forest') as HTMLButtonElement;
      const parcelToggle = el.querySelector('#layer-toggle-private-parcels') as HTMLButtonElement;
      const zoomFadeToggle = el.querySelector('#layer-toggle-zoom-fade') as HTMLButtonElement;

      expect(pubToggle.getAttribute('aria-checked')).toBe('true');
      expect(cfaToggle.getAttribute('aria-checked')).toBe('true');
      expect(parcelToggle.getAttribute('aria-checked')).toBe('true');
      expect(zoomFadeToggle.getAttribute('aria-checked')).toBe('true');

      // Below Z13 shows #parcel-zoom-gate-pill and #zoom-to-parcel-btn
      expect(el.querySelector('#parcel-zoom-gate-pill')).not.toBeNull();
      const zoomToParcelBtn = el.querySelector('#zoom-to-parcel-btn') as HTMLButtonElement;
      expect(zoomToParcelBtn).not.toBeNull();

      await act(async () => {
        zoomToParcelBtn.click();
        (el.querySelector('#sheet-basemap-satellite') as HTMLButtonElement).click();
        (el.querySelector('#sheet-mode-regulations') as HTMLButtonElement).click();
        cfaToggle.click();
        zoomFadeToggle.click();
      });

      expect(onFlyTo).toHaveBeenCalledWith(44.66, -84.7, 13.8);
      expect(onChangeBaseLayer).toHaveBeenCalledWith('satellite');
      expect(onChangeMapMode).toHaveBeenCalledWith('regulations');
      expect(onChangeLayerVisibility).toHaveBeenCalledWith({
        ...DEFAULT_LAYER_VISIBILITY,
        commercialForest: false,
      });
      expect(onChangeLayerVisibility).toHaveBeenCalledWith({
        ...DEFAULT_LAYER_VISIBILITY,
        zoomFade: false,
      });
    });

    it('hides #parcel-zoom-gate-pill at Z13.5+ and displays active county coverage', async () => {
      const el = await renderNode(
        <MapLayersSheet
          isOpen={true}
          onClose={() => {}}
          baseLayer="topo"
          onChangeBaseLayer={() => {}}
          mapMode="access"
          onChangeMapMode={() => {}}
          layerVisibility={DEFAULT_LAYER_VISIBILITY}
          onChangeLayerVisibility={() => {}}
          zoom={14.0}
          currentCenter={{ lat: 43.12, lng: -85.56 }}
          activeCountySources={['Kent']}
          countyCoverageAvailable={true}
          onFlyTo={() => {}}
        />,
      );

      expect(el.querySelector('#parcel-zoom-gate-pill')).toBeNull();
      expect(el.textContent).toContain('Active county parcels: Kent + MI DNR LOTS');
    });
  });

  describe('ParcelDetailCard', () => {
    it('renders public_state parcel details, APN, PLSS, disclaimer, Maps links, and Drop Pin action', async () => {
      const onDropWaypoint = vi.fn();
      const property: PropertyParcelProperties = {
        id: 'dnr-lots-101',
        source: 'dnr_lots',
        ownershipClass: 'public_state',
        ownerName: 'State of Michigan (DNR)',
        ownerType: 'State of Michigan',
        parcelId: 'DNR-101',
        county: 'Crawford',
        address: null,
        propertyClass: 'Fee Simple',
        acres: 160,
        plss: 'T26N R03W Sec 14',
        publicAccessNote:
          'State of Michigan DNR surface parcel — open to public fishing access unless posted.',
        sourceLabel: 'MI DNR LOTS Surface Ownership',
      };

      const el = await renderNode(
        <ParcelDetailCard
          property={property}
          location={[-84.702, 44.661]}
          onClose={() => {}}
          onDropWaypoint={onDropWaypoint}
        />,
      );

      expect(el.querySelector('#parcel-detail-card')).not.toBeNull();
      expect(el.textContent).toContain('PUBLIC LAND');
      expect(el.textContent).toContain('State of Michigan (DNR)');
      expect(el.textContent).toContain('DNR-101');
      expect(el.textContent).toContain('T26N R03W Sec 14');
      expect(el.textContent).toContain('160 ac');
      expect(el.textContent).toContain('Property boundaries are approximate planning data.');

      const googleLink = Array.from(el.querySelectorAll('a')).find((a) =>
        a.textContent?.includes('Google Maps'),
      );
      const appleLink = Array.from(el.querySelectorAll('a')).find((a) =>
        a.textContent?.includes('Apple Maps'),
      );
      expect(googleLink?.getAttribute('href')).toBe(
        'https://www.google.com/maps/dir/?api=1&destination=44.661,-84.702',
      );
      expect(appleLink?.getAttribute('href')).toBe('https://maps.apple.com/?daddr=44.661,-84.702');

      const dropBtn = el.querySelector('#parcel-drop-pin-btn') as HTMLButtonElement;
      await act(async () => {
        dropBtn.click();
      });
      expect(onDropWaypoint).toHaveBeenCalledWith([-84.702, 44.661], 'State of Michigan (DNR)');
    });

    it('renders cfa_public_foot_access with Commercial Forest badge, timber owner, PLSS, and acreage', async () => {
      const property: PropertyParcelProperties = {
        id: 'cfa-41',
        source: 'commercial_forest',
        ownershipClass: 'cfa_public_foot_access',
        ownerName: 'WEYERHAEUSER NR COMPANY',
        ownerType: 'Corporate Timber',
        parcelId: '020-014-100-00',
        county: 'Marquette',
        address: null,
        propertyClass: 'Commercial Forest Act Timberland',
        acres: 80.25,
        plss: 'T46N R25W Sec 12',
        publicAccessNote:
          'Commercial Forest (CFA): Privately owned timberland open to public foot fishing & hunting; no motorized vehicles.',
        sourceLabel: 'MI DNR Commercial Forest Program',
      };

      const el = await renderNode(
        <ParcelDetailCard
          property={property}
          location={[-87.5, 46.4]}
          onClose={() => {}}
          onDropWaypoint={() => {}}
        />,
      );

      expect(el.textContent).toContain('COMMERCIAL FOREST · FOOT ACCESS');
      expect(el.textContent).toContain('WEYERHAEUSER NR COMPANY');
      expect(el.textContent).toContain('020-014-100-00');
      expect(el.textContent).toContain('T46N R25W Sec 12');
      expect(el.textContent).toContain('80.25 ac');
    });

    it('renders private_or_county with "Owner not listed in county GIS" when ownerName is null and omits null/0 acres', async () => {
      const onDropWaypoint = vi.fn();
      const propertyZeroAcres: PropertyParcelProperties = {
        id: 'county-kent-501',
        source: 'county_gis',
        ownershipClass: 'private_or_county',
        ownerName: null,
        ownerType: null,
        parcelId: '41-02-14-100-001',
        county: 'Kent',
        address: '1234 ROGUE RIVER RD, ROCKFORD',
        propertyClass: '401 Residential',
        acres: 0,
        plss: null,
        publicAccessNote:
          'County tax parcel — presumed private unless verified public. Respect posted signs and verify property lines before entering.',
        sourceLabel: 'Kent County GIS',
      };

      const el = await renderNode(
        <ParcelDetailCard
          property={propertyZeroAcres}
          location={[-85.56, 43.12]}
          onClose={() => {}}
          onDropWaypoint={onDropWaypoint}
        />,
      );

      expect(el.textContent).toContain('PRIVATE / COUNTY PARCEL');
      expect(el.textContent).toContain('Owner not listed in county GIS');
      expect(el.textContent).toContain('41-02-14-100-001');
      expect(el.textContent).toContain('1234 ROGUE RIVER RD, ROCKFORD');
      expect(el.textContent).not.toContain('Approx. Acreage');
      expect(el.textContent).toContain('Property boundaries are approximate planning data.');

      const dropBtn = el.querySelector('#parcel-drop-pin-btn') as HTMLButtonElement;
      await act(async () => {
        dropBtn.click();
      });
      expect(onDropWaypoint).toHaveBeenCalledWith(
        [-85.56, 43.12],
        'Owner not listed in county GIS',
      );
    });
  });

  describe('StreamDetailDrawer M2 additions', () => {
    it('renders #stream-quick-stats, #drawer-offline-stream-btn, and toggles #stream-drawer-peek-toggle on mobile', async () => {
      const originalWidth = window.innerWidth;
      Object.defineProperty(window, 'innerWidth', { value: 375, configurable: true });
      const onDownloadStreamOffline = vi.fn();

      try {
        const el = await renderNode(
          <StreamDetailDrawer
            stream={SAMPLE_STREAM}
            gauges={[]}
            boatingAccess={SAMPLE_BOATING}
            crossings={SAMPLE_CROSSINGS}
            onClose={() => {}}
            onDropWaypoint={() => {}}
            onDownloadStreamOffline={onDownloadStreamOffline}
          />,
        );

        const peekToggle = el.querySelector('#stream-drawer-peek-toggle') as HTMLButtonElement;
        expect(peekToggle).not.toBeNull();
        // On mobile (<640px), starts collapsed (peek state)
        expect(peekToggle.getAttribute('aria-expanded')).toBe('false');
        expect(peekToggle.textContent).toContain('Expand Details');

        await act(async () => {
          peekToggle.click();
        });
        expect(peekToggle.getAttribute('aria-expanded')).toBe('true');
        expect(peekToggle.textContent).toContain('Collapse');

        // 4-stat quick summary strip
        const quickStats = el.querySelector('#stream-quick-stats');
        expect(quickStats).not.toBeNull();
        expect(quickStats?.textContent).toContain('3.0 mi');
        expect(quickStats?.textContent).toContain('Access Pts');
        expect(quickStats?.textContent).toContain('2');
        expect(quickStats?.textContent).toContain('Boat Ramps');
        expect(quickStats?.textContent).toContain('1');
        expect(quickStats?.textContent).toContain('Yes');

        // Offline Stream quick action button
        const offlineBtn = el.querySelector('#drawer-offline-stream-btn') as HTMLButtonElement;
        expect(offlineBtn).not.toBeNull();
        await act(async () => {
          offlineBtn.click();
        });
        expect(onDownloadStreamOffline).toHaveBeenCalledTimes(1);
        expect(onDownloadStreamOffline).toHaveBeenCalledWith(SAMPLE_STREAM);
      } finally {
        Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true });
      }
    });

    it('renders 4-season fly tabs, shows location-exclusive Brown Trout only & Winter FO-200 closure on South Branch Kalamazoo River, and zero Croton/Rockford/Steelhead bleed', async () => {
      const sbKalamazoo: GeoJsonFeature<StreamFeatureProperties> = {
        type: 'Feature',
        id: 'egle-sb-kazoo',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-84.74, 42.16],
            [-84.68, 42.18],
          ],
        },
        properties: {
          id: 'egle-sb-kazoo',
          objectId: 9010,
          comId: null,
          name: 'South Branch Kalamazoo River',
          watershed: 'Kalamazoo',
          huc8: '04050003',
          reachCode: '04050003000101',
          regCode: 'Type 1',
          baseStreamType: 'Type 1',
          regDescription: 'Type 1 Designated Trout Stream',
          designated: true,
          qualityTier: 'designated',
          isBlueRibbon: false,
          isTroutTrail: false,
          hasPublicAccess: true,
          lengthKm: 6.4,
          centerLat: 42.17,
          centerLng: -84.71,
        },
      };

      const el = await renderNode(
        <StreamDetailDrawer
          stream={sbKalamazoo}
          gauges={[]}
          boatingAccess={{ type: 'FeatureCollection', features: [] }}
          crossings={{ type: 'FeatureCollection', features: [] }}
          onClose={() => {}}
          onDropWaypoint={() => {}}
        />,
      );

      const fieldGuide = el.querySelector('#drawer-field-guide');
      expect(fieldGuide).not.toBeNull();
      const text = fieldGuide?.textContent ?? '';

      // Location-exclusive species: Brown Trout only, zero Steelhead/Salmon/Croton/Rockford bleed
      expect(text).toContain('Brown Trout');
      expect(text).not.toContain('Steelhead');
      expect(text).not.toContain('Salmon');
      expect(text).not.toContain('Croton');
      expect(text).not.toContain('Rockford');

      // Reach label and profile source badge rendered
      expect(el.querySelector('#field-guide-reach-label')?.textContent).toBeTruthy();
      expect(el.querySelector('#field-guide-source-badge')?.textContent).toContain(
        'River-Specific Profile',
      );

      // All 4 season tabs exist
      const springTab = el.querySelector('#season-tab-spring') as HTMLButtonElement;
      const summerTab = el.querySelector('#season-tab-summer') as HTMLButtonElement;
      const fallTab = el.querySelector('#season-tab-fall') as HTMLButtonElement;
      const winterTab = el.querySelector('#season-tab-winter') as HTMLButtonElement;
      expect(springTab).not.toBeNull();
      expect(summerTab).not.toBeNull();
      expect(fallTab).not.toBeNull();
      expect(winterTab).not.toBeNull();

      // Clicking Spring shows fly patterns & hides closed notice
      await act(async () => {
        springTab.click();
      });
      expect(springTab.getAttribute('aria-selected')).toBe('true');
      expect(el.querySelector('#season-fly-panel')).not.toBeNull();
      expect(el.querySelector('#season-closed-notice')).toBeNull();

      // Clicking Winter on Type 1 stream shows FO-200 Closed Season notice instead of fly patterns
      await act(async () => {
        winterTab.click();
      });
      expect(winterTab.getAttribute('aria-selected')).toBe('true');
      expect(el.querySelector('#season-closed-notice')).not.toBeNull();
      expect(el.querySelector('#season-closed-notice')?.textContent).toContain('Closed Season');
      expect(el.querySelector('#season-fly-panel')).toBeNull();
    });
  });
});
