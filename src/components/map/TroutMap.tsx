import React, { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Crosshair, Minus, Plus } from 'lucide-react';
import {
  BASEMAP_CONFIGS,
  DEFAULT_LAYER_VISIBILITY,
  FO200_REGULATIONS,
  GIS_GUARDRAILS,
  MAPLIBRE_GLYPHS_URL,
  MICHIGAN_BOUNDS,
  MICHIGAN_CENTER_LNGLAT,
  MICHIGAN_DEFAULT_VIEW,
  PROPERTY_PARCEL_COLORS,
  PUBLIC_LAND_COLORS,
  QUALITY_TIER_COLORS,
  WAYPOINT_CATEGORY_META,
} from '../../config/michiganData';
import {
  registerOfflineTileProtocol,
  toCachedTileUrl,
} from '../../pwa/offlineTileProtocol';
import { buildPropertyFromPublicLand } from '../../services/gis/propertyService';
import type {
  BaseLayerId,
  BoatingAccessProperties,
  BoundingBox,
  ColdwaterFeederProperties,
  DamPointProperties,
  FishingShopProperties,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  LayerVisibilityState,
  MapMode,
  PropertyParcelProperties,
  PublicLandProperties,
  StreamCrossingProperties,
  StreamFeatureProperties,
  StreamFilterState,
  ThemeMode,
  TroutTrailPointProperties,
  UsgsGaugeReading,
  WaypointRecord,
} from '../../types/trout';

export interface TroutMapProps {
  baseLayer: BaseLayerId;
  mapMode: MapMode;
  theme: ThemeMode;
  streams: GeoJsonFeatureCollection<StreamFeatureProperties>;
  publicLands: GeoJsonFeatureCollection<PublicLandProperties>;
  parcels?: GeoJsonFeatureCollection<PropertyParcelProperties>;
  boatingAccess: GeoJsonFeatureCollection<BoatingAccessProperties>;
  crossings: GeoJsonFeatureCollection<StreamCrossingProperties>;
  troutTrails: GeoJsonFeatureCollection<TroutTrailPointProperties>;
  fishingShops?: GeoJsonFeatureCollection<FishingShopProperties>;
  dams?: GeoJsonFeatureCollection<DamPointProperties>;
  coldFeeders?: GeoJsonFeatureCollection<ColdwaterFeederProperties>;
  gauges: UsgsGaugeReading[];
  waypoints: WaypointRecord[];
  selectedStreamId: string | null;
  selectedPropertyId?: string | null;
  layerVisibility?: LayerVisibilityState;
  filter: StreamFilterState;
  measurePoints: [number, number][];
  measureMode: boolean;
  dropWaypointMode: boolean;
  offlineSelectMode: boolean;
  offlineDraftBbox: BoundingBox | null;
  flyToTarget: { lat: number; lng: number; zoom: number; ts: number } | null;
  rightDrawerOpen?: boolean;
  onViewportChange: (bbox: BoundingBox, zoom: number) => void;
  onSelectStream: (stream: GeoJsonFeature<StreamFeatureProperties>) => void;
  onSelectProperty?: (property: PropertyParcelProperties, lngLat: [number, number]) => void;
  onMapClickAction: (lngLat: [number, number]) => void;
  onOfflineBboxSelect: (bbox: BoundingBox) => void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_PARCELS: GeoJsonFeatureCollection<PropertyParcelProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const BASEMAP_IDS: BaseLayerId[] = ['topo', 'satellite', 'outdoors'];

const PADDED_MAX_BOUNDS: [[number, number], [number, number]] = [
  [Math.min(-92, MICHIGAN_BOUNDS[0][0] - 1.45), Math.min(40.5, MICHIGAN_BOUNDS[0][1] - 1.15)],
  [Math.max(-80.5, MICHIGAN_BOUNDS[1][0] + 1.6), Math.max(49.5, MICHIGAN_BOUNDS[1][1] + 1.15)],
];

function bboxToPolygonFeatureCollection(bbox: BoundingBox | null): GeoJSON.FeatureCollection {
  if (!bbox) return EMPTY_FC;
  const west = Math.min(bbox[0], bbox[2]);
  const south = Math.min(bbox[1], bbox[3]);
  const east = Math.max(bbox[0], bbox[2]);
  const north = Math.max(bbox[1], bbox[3]);
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [west, south],
              [east, south],
              [east, north],
              [west, north],
              [west, south],
            ],
          ],
        },
      },
    ],
  };
}

function measureToGeoJson(points: [number, number][]): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  if (points.length >= 2) {
    features.push({
      type: 'Feature',
      properties: { kind: 'line' },
      geometry: {
        type: 'LineString',
        coordinates: points,
      },
    });
  }
  for (let i = 0; i < points.length; i += 1) {
    features.push({
      type: 'Feature',
      properties: { kind: 'point', index: i },
      geometry: {
        type: 'Point',
        coordinates: points[i],
      },
    });
  }
  return {
    type: 'FeatureCollection',
    features,
  };
}

function gaugesToGeoJson(gauges: UsgsGaugeReading[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: gauges
      .filter((g) => Number.isFinite(g.lat) && Number.isFinite(g.lng))
      .map((g) => ({
        type: 'Feature' as const,
        id: g.siteCode,
        properties: {
          siteCode: g.siteCode,
          siteName: g.siteName,
          dischargeCfs: g.dischargeCfs,
          waterTempF: g.waterTempF,
          thermalStress:
            g.waterTempF !== null && g.waterTempF >= GIS_GUARDRAILS.thermalStressTempF,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [g.lng, g.lat] as [number, number],
        },
      })),
  };
}

function waypointsToGeoJson(waypoints: WaypointRecord[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: waypoints
      .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lng))
      .map((w) => ({
        type: 'Feature' as const,
        id: w.id,
        properties: {
          id: w.id,
          category: w.category,
          title: w.title,
          color: WAYPOINT_CATEGORY_META[w.category]?.color ?? '#d97706',
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [w.lng, w.lat] as [number, number],
        },
      })),
  };
}

function buildStreamColorExpression(
  mode: MapMode,
  theme: ThemeMode = 'light',
): maplibregl.ExpressionSpecification {
  if (mode === 'guide') {
    const isDark = theme === 'dark';
    return [
      'match',
      ['get', 'qualityTier'],
      'blue_ribbon',
      isDark ? QUALITY_TIER_COLORS.blue_ribbon.darkColor : QUALITY_TIER_COLORS.blue_ribbon.color,
      'trout_trail',
      isDark ? QUALITY_TIER_COLORS.trout_trail.darkColor : QUALITY_TIER_COLORS.trout_trail.color,
      isDark ? QUALITY_TIER_COLORS.designated.darkColor : QUALITY_TIER_COLORS.designated.color,
    ];
  }
  if (mode === 'access') {
    return [
      'case',
      ['==', ['get', 'hasPublicAccess'], true],
      '#059669',
      '#64748b',
    ];
  }
  const isDark = theme === 'dark';
  return [
    'match',
    ['get', 'regCode'],
    'Type 1',
    isDark ? FO200_REGULATIONS['Type 1'].darkColor : FO200_REGULATIONS['Type 1'].color,
    'Type 2',
    isDark ? FO200_REGULATIONS['Type 2'].darkColor : FO200_REGULATIONS['Type 2'].color,
    'Type 3',
    isDark ? FO200_REGULATIONS['Type 3'].darkColor : FO200_REGULATIONS['Type 3'].color,
    'Type 4',
    isDark ? FO200_REGULATIONS['Type 4'].darkColor : FO200_REGULATIONS['Type 4'].color,
    'GR',
    isDark ? FO200_REGULATIONS.GR.darkColor : FO200_REGULATIONS.GR.color,
    'BTRA',
    isDark ? FO200_REGULATIONS.BTRA.darkColor : FO200_REGULATIONS.BTRA.color,
    'RA',
    isDark ? FO200_REGULATIONS.RA.darkColor : FO200_REGULATIONS.RA.color,
    isDark ? FO200_REGULATIONS['Type 1'].darkColor : FO200_REGULATIONS['Type 1'].color,
  ];
}

function buildParcelOutlineColorExpression(
  theme: ThemeMode,
): maplibregl.ExpressionSpecification {
  const isDark = theme === 'dark';
  return [
    'match',
    ['get', 'ownershipClass'],
    'public_state',
    isDark ? PROPERTY_PARCEL_COLORS.dnrParcel.darkStroke : PROPERTY_PARCEL_COLORS.dnrParcel.stroke,
    isDark ? PROPERTY_PARCEL_COLORS.private.darkStroke : PROPERTY_PARCEL_COLORS.private.stroke,
  ];
}

function buildPublicLandsFilterExpression(
  vis: LayerVisibilityState,
): maplibregl.ExpressionSpecification {
  if (vis.publicLands && vis.commercialForest) {
    return ['has', 'category'];
  }
  if (vis.publicLands && !vis.commercialForest) {
    return ['!=', ['get', 'category'], 'commercial_forest'];
  }
  if (!vis.publicLands && vis.commercialForest) {
    return ['==', ['get', 'category'], 'commercial_forest'];
  }
  return ['==', ['get', 'category'], '__none__'];
}

function createInitialStyle(initialBaseLayer: BaseLayerId): maplibregl.StyleSpecification {
  const sources: Record<string, maplibregl.SourceSpecification> = {};
  const layers: maplibregl.LayerSpecification[] = [];

  for (const id of BASEMAP_IDS) {
    const cfg = BASEMAP_CONFIGS[id];
    sources[`basemap-${id}`] = {
      type: 'raster',
      tiles: cfg.tiles.map((url) => toCachedTileUrl(url)),
      tileSize: cfg.tileSize,
      maxzoom: cfg.maxzoom,
      attribution: cfg.attribution,
    };
    layers.push({
      id: `basemap-layer-${id}`,
      type: 'raster',
      source: `basemap-${id}`,
      layout: {
        visibility: id === initialBaseLayer ? 'visible' : 'none',
      },
      paint: {
        'raster-opacity': 1,
      },
    });
  }

  return {
    version: 8,
    glyphs: MAPLIBRE_GLYPHS_URL,
    sources,
    layers,
  };
}

export const TroutMap: React.FC<TroutMapProps> = ({
  baseLayer,
  mapMode,
  theme,
  streams,
  publicLands,
  parcels = EMPTY_PARCELS,
  boatingAccess,
  crossings,
  troutTrails,
  fishingShops,
  dams,
  coldFeeders,
  gauges,
  waypoints,
  selectedStreamId,
  selectedPropertyId = null,
  layerVisibility = DEFAULT_LAYER_VISIBILITY,
  filter,
  measurePoints,
  measureMode,
  dropWaypointMode,
  offlineSelectMode,
  offlineDraftBbox,
  flyToTarget,
  rightDrawerOpen = false,
  onViewportChange,
  onSelectStream,
  onSelectProperty,
  onMapClickAction,
  onOfflineBboxSelect,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapLoadedRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [locating, setLocating] = useState(false);

  // Refs for stable access inside map event listeners
  const mapModeRef = useRef(mapMode);
  const themeRef = useRef(theme);
  const layerVisibilityRef = useRef(layerVisibility);
  const measureModeRef = useRef(measureMode);
  const dropWaypointModeRef = useRef(dropWaypointMode);
  const offlineSelectModeRef = useRef(offlineSelectMode);
  const firstOfflineCornerRef = useRef<[number, number] | null>(null);
  const lastFlyTsRef = useRef<number | null>(null);

  const onViewportChangeRef = useRef(onViewportChange);
  const onSelectStreamRef = useRef(onSelectStream);
  const onSelectPropertyRef = useRef(onSelectProperty);
  const onMapClickActionRef = useRef(onMapClickAction);
  const onOfflineBboxSelectRef = useRef(onOfflineBboxSelect);

  const streamsRef = useRef(streams);
  const publicLandsRef = useRef(publicLands);
  const parcelsRef = useRef(parcels);

  mapModeRef.current = mapMode;
  themeRef.current = theme;
  layerVisibilityRef.current = layerVisibility;
  measureModeRef.current = measureMode;
  dropWaypointModeRef.current = dropWaypointMode;
  offlineSelectModeRef.current = offlineSelectMode;
  onViewportChangeRef.current = onViewportChange;
  onSelectStreamRef.current = onSelectStream;
  onSelectPropertyRef.current = onSelectProperty;
  onMapClickActionRef.current = onMapClickAction;
  onOfflineBboxSelectRef.current = onOfflineBboxSelect;
  streamsRef.current = streams;
  publicLandsRef.current = publicLands;
  parcelsRef.current = parcels;

  // Reset pending offline two-click corner when exiting offlineSelectMode
  useEffect(() => {
    if (!offlineSelectMode) {
      firstOfflineCornerRef.current = null;
    }
  }, [offlineSelectMode]);

  // Initialize MapLibre once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    registerOfflineTileProtocol();

    const map = new maplibregl.Map({
      container,
      style: createInitialStyle(baseLayer),
      center: MICHIGAN_CENTER_LNGLAT,
      zoom: MICHIGAN_DEFAULT_VIEW.zoom,
      minZoom: 5.5,
      maxZoom: 18,
      maxBounds: PADDED_MAX_BOUNDS,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    if (typeof maplibregl.ScaleControl === 'function' && typeof map.addControl === 'function') {
      map.addControl(
        new maplibregl.ScaleControl({ maxWidth: 110, unit: 'imperial' }),
        'bottom-left',
      );
    }

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const emitViewport = () => {
      const bounds = map.getBounds();
      const bbox: BoundingBox = [
        bounds.getWest(),
        bounds.getSouth(),
        bounds.getEast(),
        bounds.getNorth(),
      ];
      onViewportChangeRef.current(bbox, map.getZoom());
    };

    const handleMoveEnd = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        emitViewport();
      }, GIS_GUARDRAILS.bboxDebounceMs);
    };

    const initLayersAndViewport = () => {
      if (mapLoadedRef.current) return;
      mapLoadedRef.current = true;
      const vis = layerVisibilityRef.current;

      // 1. Public Lands & Commercial Forest (STRICT ZOOM-11 GUARDRAIL!)
      map.addSource('public-lands', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      const showAnyPublic =
        mapModeRef.current !== 'regulations' && (vis.publicLands || vis.commercialForest);

      map.addLayer({
        id: 'public-lands-fill',
        type: 'fill',
        source: 'public-lands',
        minzoom: GIS_GUARDRAILS.publicLandsMinZoom, // 11
        filter: buildPublicLandsFilterExpression(vis),
        layout: {
          visibility: showAnyPublic ? 'visible' : 'none',
        },
        paint: {
          'fill-color': [
            'match',
            ['get', 'category'],
            'state_forest',
            PUBLIC_LAND_COLORS.state_forest.fill,
            'national_forest',
            PUBLIC_LAND_COLORS.national_forest.fill,
            'federal_wildlife_park',
            PUBLIC_LAND_COLORS.federal_wildlife_park.fill,
            'state_park_game',
            PUBLIC_LAND_COLORS.state_park_game.fill,
            'commercial_forest',
            PUBLIC_LAND_COLORS.commercial_forest.fill,
            'local_conservancy',
            PUBLIC_LAND_COLORS.local_conservancy.fill,
            PUBLIC_LAND_COLORS.state_forest.fill,
          ],
          'fill-opacity': mapModeRef.current === 'access' ? 0.28 : 0.14,
        },
      });

      map.addLayer({
        id: 'public-lands-outline',
        type: 'line',
        source: 'public-lands',
        minzoom: GIS_GUARDRAILS.publicLandsMinZoom, // 11
        filter: ['all', buildPublicLandsFilterExpression(vis), ['!=', ['get', 'category'], 'commercial_forest']],
        layout: {
          visibility: showAnyPublic ? 'visible' : 'none',
        },
        paint: {
          'line-color': [
            'match',
            ['get', 'category'],
            'state_forest',
            PUBLIC_LAND_COLORS.state_forest.stroke,
            'national_forest',
            PUBLIC_LAND_COLORS.national_forest.stroke,
            'federal_wildlife_park',
            PUBLIC_LAND_COLORS.federal_wildlife_park.stroke,
            'state_park_game',
            PUBLIC_LAND_COLORS.state_park_game.stroke,
            'local_conservancy',
            PUBLIC_LAND_COLORS.local_conservancy.stroke,
            PUBLIC_LAND_COLORS.state_forest.stroke,
          ],
          'line-width': 1.2,
          'line-opacity': mapModeRef.current === 'access' ? 0.75 : 0.4,
        },
      });

      // Distinct dashed amber outline for Commercial Forest (CFA — private timberland open to foot fishing)
      map.addLayer({
        id: 'public-lands-cfa-outline',
        type: 'line',
        source: 'public-lands',
        minzoom: GIS_GUARDRAILS.commercialForestMinZoom, // 11
        filter: ['==', ['get', 'category'], 'commercial_forest'],
        layout: {
          visibility:
            mapModeRef.current !== 'regulations' && vis.commercialForest ? 'visible' : 'none',
        },
        paint: {
          'line-color': PUBLIC_LAND_COLORS.commercial_forest.stroke,
          'line-width': 1.6,
          'line-dasharray': [3, 2],
          'line-opacity': mapModeRef.current === 'access' ? 0.85 : 0.55,
        },
      });

      map.addLayer({
        id: 'public-lands-selected',
        type: 'line',
        source: 'public-lands',
        minzoom: GIS_GUARDRAILS.publicLandsMinZoom,
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'line-color': '#f59e0b',
          'line-width': 2.8,
          'line-opacity': 1,
        },
      });

      // 1.5. Property Parcels (Z=1.5 above public-lands, below streams-casing; STRICT Z13+ GATE!)
      map.addSource('property-parcels', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'property-parcels-fill',
        type: 'fill',
        source: 'property-parcels',
        minzoom: GIS_GUARDRAILS.dnrParcelDetailMinZoom, // 13
        layout: {
          visibility: vis.privateParcels ? 'visible' : 'none',
        },
        paint: {
          'fill-color': [
            'match',
            ['get', 'ownershipClass'],
            'public_state',
            PROPERTY_PARCEL_COLORS.dnrParcel.fill,
            PROPERTY_PARCEL_COLORS.private.fill,
          ],
          'fill-opacity': 0.9,
        },
      });

      map.addLayer({
        id: 'property-parcels-outline',
        type: 'line',
        source: 'property-parcels',
        minzoom: GIS_GUARDRAILS.dnrParcelDetailMinZoom, // 13
        layout: {
          visibility: vis.privateParcels ? 'visible' : 'none',
        },
        paint: {
          'line-color': buildParcelOutlineColorExpression(themeRef.current),
          'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.0, 15, 1.6],
          'line-opacity': 0.85,
        },
      });

      map.addLayer({
        id: 'property-parcels-selected',
        type: 'line',
        source: 'property-parcels',
        minzoom: GIS_GUARDRAILS.dnrParcelDetailMinZoom,
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'line-color': '#f59e0b',
          'line-width': 2.5,
          'line-opacity': 1,
        },
      });

      map.addLayer({
        id: 'property-parcels-labels',
        type: 'symbol',
        source: 'property-parcels',
        minzoom: 14.5,
        filter: ['all', ['has', 'ownerName'], ['!=', ['get', 'ownerName'], '']],
        layout: {
          visibility: vis.privateParcels ? 'visible' : 'none',
          'text-font': ['Noto Sans Regular'],
          'text-field': ['get', 'ownerName'],
          'text-size': 10.5,
          'text-max-width': 9,
          'text-allow-overlap': false,
        },
        paint: {
          'text-color': themeRef.current === 'dark' ? '#fecaca' : '#7f1d1d',
          'text-halo-color': themeRef.current === 'dark' ? '#08120f' : '#ffffff',
          'text-halo-width': 1.4,
        },
      });

      // 2. Streams (Public Corridor Halo + Casing + Tiered Main + Selected + Labels + Hit)
      map.addSource('streams', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'streams-public-halo',
        type: 'line',
        source: 'streams',
        filter: ['==', ['get', 'hasPublicAccess'], true],
        layout: {
          visibility: mapModeRef.current === 'regulations' ? 'none' : 'visible',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#10b981',
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 4.5, 11, 8.5, 15, 13],
          'line-opacity': mapModeRef.current === 'access' ? 0.34 : 0.2,
        },
      });

      map.addLayer({
        id: 'streams-casing',
        type: 'line',
        source: 'streams',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': themeRef.current === 'dark' ? '#08120f' : '#ffffff',
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            6,
            [
              'match',
              ['get', 'qualityTier'],
              'blue_ribbon',
              4.0,
              'trout_trail',
              3.5,
              3.0,
            ],
            11,
            [
              'match',
              ['get', 'qualityTier'],
              'blue_ribbon',
              6.6,
              'trout_trail',
              5.8,
              5.2,
            ],
            15,
            [
              'match',
              ['get', 'qualityTier'],
              'blue_ribbon',
              9.8,
              'trout_trail',
              8.8,
              8.0,
            ],
          ],
          'line-opacity': 0.88,
        },
      });

      map.addLayer({
        id: 'streams-main',
        type: 'line',
        source: 'streams',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': buildStreamColorExpression(mapModeRef.current, themeRef.current),
          'line-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            6,
            [
              'match',
              ['get', 'qualityTier'],
              'blue_ribbon',
              2.5,
              'trout_trail',
              2.1,
              1.7,
            ],
            11,
            [
              'match',
              ['get', 'qualityTier'],
              'blue_ribbon',
              4.2,
              'trout_trail',
              3.5,
              2.9,
            ],
            15,
            [
              'match',
              ['get', 'qualityTier'],
              'blue_ribbon',
              6.4,
              'trout_trail',
              5.5,
              4.7,
            ],
          ],
          'line-opacity': 0.96,
        },
      });

      map.addLayer({
        id: 'streams-selected',
        type: 'line',
        source: 'streams',
        filter: ['==', ['get', 'id'], ''],
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#fbbf24',
          'line-width': 5.8,
          'line-opacity': 1,
        },
      });

      map.addLayer({
        id: 'streams-labels',
        type: 'symbol',
        source: 'streams',
        minzoom: 10,
        layout: {
          'symbol-placement': 'line',
          'text-font': ['Noto Sans Regular'],
          'text-field': ['get', 'name'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10.5, 14, 12.5],
          'text-max-angle': 30,
          'symbol-spacing': 320,
        },
        paint: {
          'text-color': themeRef.current === 'dark' ? '#f1f6f3' : '#0f2920',
          'text-halo-color': themeRef.current === 'dark' ? '#08120f' : '#ffffff',
          'text-halo-width': 1.6,
        },
      });

      map.addLayer({
        id: 'streams-hit',
        type: 'line',
        source: 'streams',
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#000000',
          'line-width': 20,
          'line-opacity': 0.001,
        },
      });

      // 3. Boating Access Sites
      map.addSource('boating-access', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'boating-access-circles',
        type: 'circle',
        source: 'boating-access',
        layout: {
          visibility:
            mapModeRef.current !== 'regulations' && vis.boatingAccess ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3.5, 11, 5.5, 15, 7.5],
          'circle-color': '#16a34a',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.75,
        },
      });

      // 4. Stream Crossings (Zoom 10.5+ gate)
      map.addSource('crossings', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'crossings-circles',
        type: 'circle',
        source: 'crossings',
        minzoom: GIS_GUARDRAILS.crossingsMinZoom, // 10.5
        layout: {
          visibility:
            mapModeRef.current !== 'regulations' && vis.crossings ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10.5, 4, 15, 6.5],
          'circle-color': [
            'match',
            ['get', 'accessStatus'],
            'public',
            '#16a34a',
            'private',
            '#dc2626',
            '#d97706',
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });

      // 5. Trout Trails
      map.addSource('trout-trails', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'trout-trails-circles',
        type: 'circle',
        source: 'trout-trails',
        layout: {
          visibility:
            mapModeRef.current === 'guide' && vis.troutTrails ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4, 11, 6.5, 15, 8],
          'circle-color': '#d97706',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.75,
        },
      });

      // 5b. EGLE Coldwater Feeders & WRD Dams (zoom >= 11, hidden by default until toggled)
      map.addSource('cold-feeders', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'cold-feeders-line',
        type: 'line',
        source: 'cold-feeders',
        minzoom: GIS_GUARDRAILS.publicLandsMinZoom,
        layout: {
          visibility: vis.coldFeedersAndDams ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#06b6d4',
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 14, 2.8],
          'line-dasharray': [2, 2],
          'line-opacity': 0.85,
        },
      });

      map.addSource('wrd-dams', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'wrd-dams-circles',
        type: 'circle',
        source: 'wrd-dams',
        minzoom: GIS_GUARDRAILS.publicLandsMinZoom,
        layout: {
          visibility: vis.coldFeedersAndDams ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 5.5, 15, 8],
          'circle-color': '#dc2626',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });

      // 5c. Michigan Fly & Bait Shops
      map.addSource('fishing-shops', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'fishing-shops-circles',
        type: 'circle',
        source: 'fishing-shops',
        layout: {
          visibility: vis.flyShops ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4, 11, 6.5, 15, 8.5],
          'circle-color': '#c2410c',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.75,
        },
      });

      // 6. USGS Gauges
      map.addSource('usgs-gauges', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'usgs-gauges-circles',
        type: 'circle',
        source: 'usgs-gauges',
        layout: {
          visibility: vis.gauges ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3.5, 11, 5.5, 15, 7],
          'circle-color': [
            'case',
            ['==', ['get', 'thermalStress'], true],
            '#dc2626',
            '#0284c7',
          ],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });

      // 7. User Waypoints
      map.addSource('waypoints', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'waypoints-circles',
        type: 'circle',
        source: 'waypoints',
        layout: {
          visibility: vis.waypoints ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': 7,
          'circle-color': ['get', 'color'],
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });

      // 8. User Location Marker
      map.addSource('user-location', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'user-location-halo',
        type: 'circle',
        source: 'user-location',
        paint: {
          'circle-radius': 13,
          'circle-color': '#0284c7',
          'circle-opacity': 0.22,
        },
      });

      map.addLayer({
        id: 'user-location-dot',
        type: 'circle',
        source: 'user-location',
        paint: {
          'circle-radius': 6,
          'circle-color': '#0284c7',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2.2,
        },
      });

      // 9. Measure Line & Vertices
      map.addSource('measure-line', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'measure-line-stroke',
        type: 'line',
        source: 'measure-line',
        filter: ['==', ['geometry-type'], 'LineString'],
        paint: {
          'line-color': '#f59e0b',
          'line-width': 3.5,
          'line-dasharray': [2, 1.5],
        },
      });

      map.addLayer({
        id: 'measure-line-points',
        type: 'circle',
        source: 'measure-line',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 5.5,
          'circle-color': '#f59e0b',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
        },
      });

      // 10. Offline Bounding Box Selection
      map.addSource('offline-bbox', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'offline-bbox-fill',
        type: 'fill',
        source: 'offline-bbox',
        paint: {
          'fill-color': '#0284c7',
          'fill-opacity': 0.16,
        },
      });

      map.addLayer({
        id: 'offline-bbox-outline',
        type: 'line',
        source: 'offline-bbox',
        paint: {
          'line-color': '#0284c7',
          'line-width': 2.5,
          'line-dasharray': [3, 2],
        },
      });

      setMapReady(true);
      emitViewport();
    };

    map.on('style.load', initLayersAndViewport);
    map.on('load', initLayersAndViewport);
    if (typeof (map as { isStyleLoaded?: () => boolean }).isStyleLoaded === 'function' && map.isStyleLoaded()) {
      initLayersAndViewport();
    }

    map.on('moveend', handleMoveEnd);

    map.on('mousemove', (e) => {
      if (
        measureModeRef.current ||
        dropWaypointModeRef.current ||
        offlineSelectModeRef.current
      ) {
        map.getCanvas().style.cursor = 'crosshair';
        if (offlineSelectModeRef.current && firstOfflineCornerRef.current) {
          const c1 = firstOfflineCornerRef.current;
          const c2: [number, number] = [e.lngLat.lng, e.lngLat.lat];
          const src = map.getSource('offline-bbox') as maplibregl.GeoJSONSource | undefined;
          src?.setData(
            bboxToPolygonFeatureCollection([c1[0], c1[1], c2[0], c2[1]]),
          );
        }
        return;
      }

      if (!mapLoadedRef.current || !map.getLayer('streams-hit')) return;
      const hoverLayers = ['streams-hit', 'streams-main'];
      if (map.getLayer('property-parcels-fill')) hoverLayers.push('property-parcels-fill');
      if (map.getLayer('public-lands-fill')) hoverLayers.push('public-lands-fill');

      const hits = map.queryRenderedFeatures(
        [
          [e.point.x - 6, e.point.y - 6],
          [e.point.x + 6, e.point.y + 6],
        ],
        { layers: hoverLayers },
      );
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
    });

    map.on('click', (e) => {
      const clickLngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];

      // Priority 1: Modal tools (Measure, Drop Waypoint, Offline Bbox)
      if (measureModeRef.current || dropWaypointModeRef.current) {
        onMapClickActionRef.current(clickLngLat);
        return;
      }

      if (offlineSelectModeRef.current) {
        if (!firstOfflineCornerRef.current) {
          firstOfflineCornerRef.current = clickLngLat;
          const src = map.getSource('offline-bbox') as maplibregl.GeoJSONSource | undefined;
          src?.setData({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                properties: {},
                geometry: { type: 'Point', coordinates: clickLngLat },
              },
            ],
          });
        } else {
          const c1 = firstOfflineCornerRef.current;
          firstOfflineCornerRef.current = null;
          const bbox: BoundingBox = [
            Math.min(c1[0], clickLngLat[0]),
            Math.min(c1[1], clickLngLat[1]),
            Math.max(c1[0], clickLngLat[0]),
            Math.max(c1[1], clickLngLat[1]),
          ];
          onOfflineBboxSelectRef.current(bbox);
        }
        return;
      }

      if (!mapLoadedRef.current || !map.getLayer('streams-hit')) return;

      // Priority 1b: Fly/Bait Shops & WRD Dams pins
      const shopDamLayers: string[] = [];
      if (map.getLayer('fishing-shops-circles')) shopDamLayers.push('fishing-shops-circles');
      if (map.getLayer('wrd-dams-circles')) shopDamLayers.push('wrd-dams-circles');
      if (shopDamLayers.length > 0) {
        const poiHits = map.queryRenderedFeatures(
          [
            [e.point.x - 10, e.point.y - 10],
            [e.point.x + 10, e.point.y + 10],
          ],
          { layers: shopDamLayers },
        );
        if (poiHits.length > 0) {
          const hit = poiHits[0];
          const props = (hit.properties ?? {}) as Record<string, unknown>;
          const esc = (v: unknown) =>
            String(v ?? '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
          const lat = Number(props.lat ?? clickLngLat[1]);
          const lng = Number(props.lng ?? clickLngLat[0]);
          const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
          let html = '';
          if (hit.layer?.id === 'fishing-shops-circles') {
            html = `<div style="font-size:12px;max-width:230px;line-height:1.35">
              <div style="font-weight:800;color:#c2410c">${esc(props.name)}</div>
              <div style="font-size:11px;opacity:.8">${esc(props.city)} · ${esc(props.watershed)}</div>
              <div style="margin-top:4px;font-size:11px">${esc(props.notes)}</div>
              <div style="margin-top:6px;display:flex;gap:8px;font-weight:700;font-size:11px">
                <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0369a1">Directions</a>
                ${props.phone ? `<span>${esc(props.phone)}</span>` : ''}
              </div>
            </div>`;
          } else {
            html = `<div style="font-size:12px;max-width:230px;line-height:1.35">
              <div style="font-weight:800;color:#dc2626">${esc(props.name)}</div>
              <div style="font-size:11px;opacity:.8">${esc(props.river)} · ${esc(props.county)} Co.</div>
              <div style="margin-top:4px;font-size:11px">Type: ${esc(props.damType)} · Tailwaters below dams often hold concentrated trout &amp; migratory fish.</div>
              <div style="margin-top:6px;font-weight:700;font-size:11px">
                <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" style="color:#0369a1">Directions</a>
              </div>
            </div>`;
          }
          new maplibregl.Popup({ closeButton: true, maxWidth: '250px' })
            .setLngLat([lng, lat])
            .setHTML(html)
            .addTo(map);
          return;
        }
      }

      // Priority 2: Trout Streams (±12px tolerance)
      const tolerance = 12;
      const streamHits = map.queryRenderedFeatures(
        [
          [e.point.x - tolerance, e.point.y - tolerance],
          [e.point.x + tolerance, e.point.y + tolerance],
        ],
        { layers: ['streams-hit', 'streams-main'] },
      );

      if (streamHits.length > 0) {
        const topHit = streamHits[0];
        const hitProps = topHit.properties as Record<string, unknown> | undefined;
        const hitId = hitProps?.id !== undefined ? String(hitProps.id) : '';

        const fullMatch = streamsRef.current.features.find(
          (f) => f.properties.id === hitId || String(f.id ?? '') === hitId,
        );

        if (fullMatch) {
          onSelectStreamRef.current(fullMatch);
          return;
        }

        if (hitProps) {
          onSelectStreamRef.current({
            type: 'Feature',
            id: hitId || undefined,
            properties: {
              id: hitId || `stream-${Date.now()}`,
              objectId: Number(hitProps.objectId ?? 0),
              comId: hitProps.comId !== null && hitProps.comId !== undefined ? Number(hitProps.comId) : null,
              name: String(hitProps.name ?? 'Michigan Trout Stream'),
              watershed: String(hitProps.watershed ?? 'Michigan'),
              huc8: String(hitProps.huc8 ?? ''),
              reachCode: String(hitProps.reachCode ?? ''),
              regCode: (hitProps.regCode as StreamFeatureProperties['regCode']) ?? 'Type 1',
              baseStreamType: hitProps.baseStreamType ? String(hitProps.baseStreamType) : null,
              regDescription: String(hitProps.regDescription ?? ''),
              designated: Boolean(hitProps.designated ?? true),
              qualityTier: (hitProps.qualityTier as StreamFeatureProperties['qualityTier']) ?? 'designated',
              isBlueRibbon: Boolean(hitProps.isBlueRibbon),
              isTroutTrail: Boolean(hitProps.isTroutTrail),
              hasPublicAccess: Boolean(hitProps.hasPublicAccess),
              gearRestrictionCode: hitProps.gearRestrictionCode ? String(hitProps.gearRestrictionCode) : null,
              specialGearRule: hitProps.specialGearRule ? String(hitProps.specialGearRule) : null,
              specialPossessionRule: hitProps.specialPossessionRule ? String(hitProps.specialPossessionRule) : null,
              specialSizeRule: hitProps.specialSizeRule ? String(hitProps.specialSizeRule) : null,
              specialReachLimits: hitProps.specialReachLimits ? String(hitProps.specialReachLimits) : null,
              specialSeason: hitProps.specialSeason ? String(hitProps.specialSeason) : null,
              blueRibbonLimits: hitProps.blueRibbonLimits ? String(hitProps.blueRibbonLimits) : null,
              lengthKm: Number(hitProps.lengthKm ?? 0),
              centerLat: Number(hitProps.centerLat ?? e.lngLat.lat),
              centerLng: Number(hitProps.centerLng ?? e.lngLat.lng),
            },
            geometry: topHit.geometry as GeoJsonFeature<StreamFeatureProperties>['geometry'],
          });
          return;
        }
      }

      if (!onSelectPropertyRef.current) return;

      // Priority 3: Property Parcels (Z13+ when visible)
      if (
        layerVisibilityRef.current.privateParcels &&
        map.getZoom() >= GIS_GUARDRAILS.dnrParcelDetailMinZoom &&
        map.getLayer('property-parcels-fill')
      ) {
        const parcelHits = map.queryRenderedFeatures(e.point, {
          layers: ['property-parcels-fill'],
        });
        if (parcelHits.length > 0) {
          const hitProps = parcelHits[0].properties as Record<string, unknown> | undefined;
          const hitId = hitProps?.id !== undefined ? String(hitProps.id) : '';
          const fullParcel = parcelsRef.current.features.find(
            (f) => f.properties.id === hitId || String(f.id ?? '') === hitId,
          );
          if (fullParcel) {
            onSelectPropertyRef.current(fullParcel.properties, clickLngLat);
            return;
          }
          if (hitProps) {
            onSelectPropertyRef.current(
              {
                id: hitId || `parcel-${Date.now()}`,
                source: (hitProps.source as PropertyParcelProperties['source']) ?? 'county_gis',
                ownershipClass:
                  (hitProps.ownershipClass as PropertyParcelProperties['ownershipClass']) ??
                  'private_or_county',
                ownerName:
                  typeof hitProps.ownerName === 'string' && hitProps.ownerName.trim().length > 0
                    ? hitProps.ownerName
                    : null,
                ownerType: typeof hitProps.ownerType === 'string' ? hitProps.ownerType : null,
                parcelId: typeof hitProps.parcelId === 'string' ? hitProps.parcelId : null,
                county: typeof hitProps.county === 'string' ? hitProps.county : null,
                address: typeof hitProps.address === 'string' ? hitProps.address : null,
                propertyClass:
                  typeof hitProps.propertyClass === 'string' ? hitProps.propertyClass : null,
                acres:
                  typeof hitProps.acres === 'number' && Number.isFinite(hitProps.acres)
                    ? hitProps.acres
                    : null,
                plss: typeof hitProps.plss === 'string' ? hitProps.plss : null,
                publicAccessNote: String(
                  hitProps.publicAccessNote ??
                    'County tax parcel — presumed private unless verified public.',
                ),
                sourceLabel: String(hitProps.sourceLabel ?? 'County GIS'),
              },
              clickLngLat,
            );
            return;
          }
        }
      }

      // Priority 4: Public Lands & Commercial Forest (Z11+ when visible)
      if (
        mapModeRef.current !== 'regulations' &&
        (layerVisibilityRef.current.publicLands || layerVisibilityRef.current.commercialForest) &&
        map.getZoom() >= GIS_GUARDRAILS.publicLandsMinZoom &&
        map.getLayer('public-lands-fill')
      ) {
        const landHits = map.queryRenderedFeatures(e.point, {
          layers: ['public-lands-fill'],
        });
        if (landHits.length > 0) {
          const hitProps = landHits[0].properties as Record<string, unknown> | undefined;
          const hitId = hitProps?.id !== undefined ? String(hitProps.id) : '';
          const fullLand = publicLandsRef.current.features.find(
            (f) => f.properties.id === hitId || String(f.id ?? '') === hitId,
          );
          if (fullLand) {
            onSelectPropertyRef.current(buildPropertyFromPublicLand(fullLand), clickLngLat);
            return;
          }
        }
      }
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      mapLoadedRef.current = false;
      map.remove();
      mapRef.current = null;
    };
    // Initialize map instance once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch raster basemap layer visibility without full setStyle teardown
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    for (const id of BASEMAP_IDS) {
      const layerId = `basemap-layer-${id}`;
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(
          layerId,
          'visibility',
          id === baseLayer ? 'visible' : 'none',
        );
      }
    }
  }, [baseLayer, mapReady]);

  // Switch mode styling, layer visibility & Zoom Fade dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    if (map.getLayer('streams-main')) {
      map.setPaintProperty('streams-main', 'line-color', buildStreamColorExpression(mapMode, theme));
    }

    if (map.getLayer('streams-public-halo')) {
      map.setLayoutProperty(
        'streams-public-halo',
        'visibility',
        mapMode === 'regulations' ? 'none' : 'visible',
      );
      map.setPaintProperty(
        'streams-public-halo',
        'line-opacity',
        mapMode === 'access' ? 0.34 : 0.2,
      );
    }

    const showAnyPublic =
      mapMode !== 'regulations' &&
      (layerVisibility.publicLands || layerVisibility.commercialForest);
    const landVisibility = showAnyPublic ? 'visible' : 'none';
    const landFilter = buildPublicLandsFilterExpression(layerVisibility);

    if (map.getLayer('public-lands-fill')) {
      map.setLayoutProperty('public-lands-fill', 'visibility', landVisibility);
      map.setFilter('public-lands-fill', landFilter);
      map.setPaintProperty(
        'public-lands-fill',
        'fill-opacity',
        mapMode === 'access' ? 0.28 : 0.14,
      );
    }
    if (map.getLayer('public-lands-outline')) {
      map.setLayoutProperty('public-lands-outline', 'visibility', landVisibility);
      map.setFilter('public-lands-outline', [
        'all',
        landFilter,
        ['!=', ['get', 'category'], 'commercial_forest'],
      ]);
      map.setPaintProperty(
        'public-lands-outline',
        'line-opacity',
        mapMode === 'access' ? 0.75 : 0.4,
      );
    }
    if (map.getLayer('public-lands-cfa-outline')) {
      map.setLayoutProperty(
        'public-lands-cfa-outline',
        'visibility',
        mapMode !== 'regulations' && layerVisibility.commercialForest ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'public-lands-cfa-outline',
        'line-opacity',
        mapMode === 'access' ? 0.85 : 0.55,
      );
    }
    if (map.getLayer('public-lands-selected')) {
      map.setLayoutProperty('public-lands-selected', 'visibility', landVisibility);
    }

    // Property parcels visibility
    const parcelVis = layerVisibility.privateParcels ? 'visible' : 'none';
    if (map.getLayer('property-parcels-fill')) {
      map.setLayoutProperty('property-parcels-fill', 'visibility', parcelVis);
    }
    if (map.getLayer('property-parcels-outline')) {
      map.setLayoutProperty('property-parcels-outline', 'visibility', parcelVis);
    }
    if (map.getLayer('property-parcels-selected')) {
      map.setLayoutProperty('property-parcels-selected', 'visibility', parcelVis);
    }
    if (map.getLayer('property-parcels-labels')) {
      map.setLayoutProperty('property-parcels-labels', 'visibility', parcelVis);
    }

    // Overlays & Zoom Fade
    const accessModeAllowed = mapMode !== 'regulations';
    if (map.getLayer('boating-access-circles')) {
      map.setLayoutProperty(
        'boating-access-circles',
        'visibility',
        accessModeAllowed && layerVisibility.boatingAccess ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'boating-access-circles',
        'circle-opacity',
        layerVisibility.zoomFade
          ? ['interpolate', ['linear'], ['zoom'], 7, 0.2, 10, 0.95]
          : 1,
      );
      map.setPaintProperty(
        'boating-access-circles',
        'circle-stroke-opacity',
        layerVisibility.zoomFade
          ? ['interpolate', ['linear'], ['zoom'], 7, 0.2, 10, 1]
          : 1,
      );
    }
    if (map.getLayer('crossings-circles')) {
      map.setLayoutProperty(
        'crossings-circles',
        'visibility',
        accessModeAllowed && layerVisibility.crossings ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'crossings-circles',
        'circle-opacity',
        layerVisibility.zoomFade
          ? ['interpolate', ['linear'], ['zoom'], 10.5, 0.35, 12.2, 1]
          : 1,
      );
      map.setPaintProperty(
        'crossings-circles',
        'circle-stroke-opacity',
        layerVisibility.zoomFade
          ? ['interpolate', ['linear'], ['zoom'], 10.5, 0.35, 12.2, 1]
          : 1,
      );
    }
    if (map.getLayer('trout-trails-circles')) {
      map.setLayoutProperty(
        'trout-trails-circles',
        'visibility',
        mapMode === 'guide' && layerVisibility.troutTrails ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'trout-trails-circles',
        'circle-opacity',
        layerVisibility.zoomFade
          ? ['interpolate', ['linear'], ['zoom'], 6.5, 0.2, 9.5, 1]
          : 1,
      );
    }
    if (map.getLayer('usgs-gauges-circles')) {
      map.setLayoutProperty(
        'usgs-gauges-circles',
        'visibility',
        layerVisibility.gauges ? 'visible' : 'none',
      );
    }
    if (map.getLayer('waypoints-circles')) {
      map.setLayoutProperty(
        'waypoints-circles',
        'visibility',
        layerVisibility.waypoints ? 'visible' : 'none',
      );
    }
    if (map.getLayer('fishing-shops-circles')) {
      map.setLayoutProperty(
        'fishing-shops-circles',
        'visibility',
        layerVisibility.flyShops ? 'visible' : 'none',
      );
    }
    if (map.getLayer('wrd-dams-circles')) {
      map.setLayoutProperty(
        'wrd-dams-circles',
        'visibility',
        layerVisibility.coldFeedersAndDams ? 'visible' : 'none',
      );
    }
    if (map.getLayer('cold-feeders-line')) {
      map.setLayoutProperty(
        'cold-feeders-line',
        'visibility',
        layerVisibility.coldFeedersAndDams ? 'visible' : 'none',
      );
    }
  }, [mapMode, theme, layerVisibility, mapReady]);

  // Update casing, parcel outlines & label contrast for Light/Dark theme
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('streams-casing')) {
      map.setPaintProperty(
        'streams-casing',
        'line-color',
        theme === 'dark' ? '#08120f' : '#ffffff',
      );
    }
    if (map.getLayer('streams-labels')) {
      map.setPaintProperty(
        'streams-labels',
        'text-color',
        theme === 'dark' ? '#f1f6f3' : '#0f2920',
      );
      map.setPaintProperty(
        'streams-labels',
        'text-halo-color',
        theme === 'dark' ? '#08120f' : '#ffffff',
      );
    }
    if (map.getLayer('property-parcels-outline')) {
      map.setPaintProperty(
        'property-parcels-outline',
        'line-color',
        buildParcelOutlineColorExpression(theme),
      );
    }
    if (map.getLayer('property-parcels-labels')) {
      map.setPaintProperty(
        'property-parcels-labels',
        'text-color',
        theme === 'dark' ? '#fecaca' : '#7f1d1d',
      );
      map.setPaintProperty(
        'property-parcels-labels',
        'text-halo-color',
        theme === 'dark' ? '#08120f' : '#ffffff',
      );
    }
  }, [theme, mapReady]);

  // Update GeoJSON sources
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('streams') as maplibregl.GeoJSONSource | undefined)?.setData(
      streams as unknown as GeoJSON.GeoJSON,
    );
  }, [streams, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('public-lands') as maplibregl.GeoJSONSource | undefined)?.setData(
      publicLands as unknown as GeoJSON.GeoJSON,
    );
  }, [publicLands, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('property-parcels') as maplibregl.GeoJSONSource | undefined)?.setData(
      parcels as unknown as GeoJSON.GeoJSON,
    );
  }, [parcels, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('boating-access') as maplibregl.GeoJSONSource | undefined)?.setData(
      boatingAccess as unknown as GeoJSON.GeoJSON,
    );
  }, [boatingAccess, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('crossings') as maplibregl.GeoJSONSource | undefined)?.setData(
      crossings as unknown as GeoJSON.GeoJSON,
    );
  }, [crossings, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('trout-trails') as maplibregl.GeoJSONSource | undefined)?.setData(
      troutTrails as unknown as GeoJSON.GeoJSON,
    );
  }, [troutTrails, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('fishing-shops') as maplibregl.GeoJSONSource | undefined)?.setData(
      (fishingShops ?? EMPTY_FC) as unknown as GeoJSON.GeoJSON,
    );
  }, [fishingShops, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('wrd-dams') as maplibregl.GeoJSONSource | undefined)?.setData(
      (dams ?? EMPTY_FC) as unknown as GeoJSON.GeoJSON,
    );
  }, [dams, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('cold-feeders') as maplibregl.GeoJSONSource | undefined)?.setData(
      (coldFeeders ?? EMPTY_FC) as unknown as GeoJSON.GeoJSON,
    );
  }, [coldFeeders, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('usgs-gauges') as maplibregl.GeoJSONSource | undefined)?.setData(
      gaugesToGeoJson(gauges),
    );
  }, [gauges, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('waypoints') as maplibregl.GeoJSONSource | undefined)?.setData(
      waypointsToGeoJson(waypoints),
    );
  }, [waypoints, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const src = map.getSource('user-location') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    if (filter.userLocation) {
      src.setData({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { label: filter.userLocation.label },
            geometry: {
              type: 'Point',
              coordinates: [filter.userLocation.lng, filter.userLocation.lat],
            },
          },
        ],
      });
    } else {
      src.setData(EMPTY_FC);
    }
  }, [filter.userLocation, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('measure-line') as maplibregl.GeoJSONSource | undefined)?.setData(
      measureToGeoJson(measurePoints),
    );
  }, [measurePoints, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (!firstOfflineCornerRef.current) {
      (map.getSource('offline-bbox') as maplibregl.GeoJSONSource | undefined)?.setData(
        bboxToPolygonFeatureCollection(offlineDraftBbox),
      );
    }
  }, [offlineDraftBbox, mapReady]);

  // Highlight selected stream
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current || !map.getLayer('streams-selected')) return;
    map.setFilter('streams-selected', ['==', ['get', 'id'], selectedStreamId || '']);
  }, [selectedStreamId, mapReady]);

  // Highlight selected property parcel or public land
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('property-parcels-selected')) {
      map.setFilter('property-parcels-selected', ['==', ['get', 'id'], selectedPropertyId || '']);
    }
    if (map.getLayer('public-lands-selected')) {
      map.setFilter('public-lands-selected', ['==', ['get', 'id'], selectedPropertyId || '']);
    }
  }, [selectedPropertyId, mapReady]);

  // Fly to target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget || flyToTarget.ts === lastFlyTsRef.current) return;
    lastFlyTsRef.current = flyToTarget.ts;
    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom,
      duration: 750,
    });
  }, [flyToTarget]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn({ duration: 250 });
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut({ duration: 250 });
  };

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        mapRef.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 11.5,
          duration: 750,
        });
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        id="trout-map-canvas"
        className="h-full w-full"
        aria-label="Michigan Trout Streams Interactive Map"
      />

      {/* Interactive Mode Prompt Pill */}
      {(dropWaypointMode || offlineSelectMode) && (
        <div
          id="map-interaction-hint"
          className="field-panel-solid pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-full px-3.5 py-1.5 text-xs font-bold sm:bottom-20"
          style={{ borderColor: 'var(--accent-amber)' }}
        >
          {dropWaypointMode
            ? 'Tap anywhere on the map to drop a waypoint'
            : 'Tap two corners on the map to select offline region bounds'}
        </div>
      )}

      {/* Bottom-Right Map Navigation Controls (shifts clear of BottomNavBar on mobile & right drawers on desktop) */}
      <div
        id="map-nav-controls"
        className={`fixed z-20 flex flex-col gap-1.5 transition-all ${
          rightDrawerOpen
            ? 'top-[var(--header-drawer-top,5.5rem)] right-3 bottom-auto sm:top-auto sm:right-[452px] sm:bottom-3'
            : 'right-3 bottom-[72px] sm:bottom-3'
        }`}
      >
        <div className="field-panel-solid flex flex-col overflow-hidden rounded-xl">
          <button
            id="map-zoom-in-btn"
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="flex h-10 w-10 items-center justify-center border-b transition-colors hover:opacity-80"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            id="map-zoom-out-btn"
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="flex h-10 w-10 items-center justify-center transition-colors hover:opacity-80"
            style={{ color: 'var(--text-primary)' }}
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>

        <button
          id="map-locate-btn"
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          aria-label="Center map on my GPS location"
          title="Center on my GPS location"
          className="field-panel-solid flex h-10 w-10 items-center justify-center rounded-xl transition-opacity disabled:opacity-60"
          style={{ color: 'var(--accent-river)' }}
        >
          <Crosshair className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export default TroutMap;
