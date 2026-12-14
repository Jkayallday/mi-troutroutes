import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import { Crosshair, Minus, Plus } from 'lucide-react';
import {
  BASEMAP_CONFIGS,
  FO200_REGULATIONS,
  GIS_GUARDRAILS,
  MAPLIBRE_GLYPHS_URL,
  MICHIGAN_BOUNDS,
  MICHIGAN_CENTER_LNGLAT,
  MICHIGAN_DEFAULT_VIEW,
  PUBLIC_LAND_COLORS,
  QUALITY_TIER_COLORS,
  WAYPOINT_CATEGORY_META,
} from '../../config/michiganData';
import {
  registerOfflineTileProtocol,
  toCachedTileUrl,
} from '../../pwa/offlineTileProtocol';
import { distanceToStreamMiles } from '../../services/gis/spatialUtils';
import type {
  BaseLayerId,
  BoatingAccessProperties,
  BoundingBox,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  MapMode,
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
  boatingAccess: GeoJsonFeatureCollection<BoatingAccessProperties>;
  crossings: GeoJsonFeatureCollection<StreamCrossingProperties>;
  troutTrails: GeoJsonFeatureCollection<TroutTrailPointProperties>;
  gauges: UsgsGaugeReading[];
  waypoints: WaypointRecord[];
  selectedStreamId: string | null;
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
  onMapClickAction: (lngLat: [number, number]) => void;
  onOfflineBboxSelect: (bbox: BoundingBox) => void;
}

const EMPTY_FC: GeoJSON.FeatureCollection = {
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
  boatingAccess,
  crossings,
  troutTrails,
  gauges,
  waypoints,
  selectedStreamId,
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
  const measureModeRef = useRef(measureMode);
  const dropWaypointModeRef = useRef(dropWaypointMode);
  const offlineSelectModeRef = useRef(offlineSelectMode);
  const firstOfflineCornerRef = useRef<[number, number] | null>(null);
  const lastFlyTsRef = useRef<number | null>(null);

  const onViewportChangeRef = useRef(onViewportChange);
  const onSelectStreamRef = useRef(onSelectStream);
  const onMapClickActionRef = useRef(onMapClickAction);
  const onOfflineBboxSelectRef = useRef(onOfflineBboxSelect);

  mapModeRef.current = mapMode;
  themeRef.current = theme;
  measureModeRef.current = measureMode;
  dropWaypointModeRef.current = dropWaypointMode;
  offlineSelectModeRef.current = offlineSelectMode;
  onViewportChangeRef.current = onViewportChange;
  onSelectStreamRef.current = onSelectStream;
  onMapClickActionRef.current = onMapClickAction;
  onOfflineBboxSelectRef.current = onOfflineBboxSelect;

  const filteredStreams = useMemo<GeoJsonFeatureCollection<StreamFeatureProperties>>(() => {
    const hasRegFilter = filter.regTypes.length > 0;
    const hasDistFilter =
      filter.maxDistanceMiles !== null && filter.userLocation !== null;

    if (!hasRegFilter && !filter.blueRibbonOnly && !filter.publicAccessOnly && !hasDistFilter) {
      return streams;
    }

    const features = streams.features.filter((feat) => {
      const p = feat.properties;
      if (hasRegFilter && !filter.regTypes.includes(p.regCode)) {
        return false;
      }
      if (filter.blueRibbonOnly && !p.isBlueRibbon) {
        return false;
      }
      if (filter.publicAccessOnly && !p.hasPublicAccess) {
        return false;
      }
      if (hasDistFilter && filter.userLocation && filter.maxDistanceMiles !== null) {
        const dist = distanceToStreamMiles(
          filter.userLocation.lat,
          filter.userLocation.lng,
          feat,
        );
        if (dist > filter.maxDistanceMiles) {
          return false;
        }
      }
      return true;
    });

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [streams, filter]);

  const filteredStreamsRef = useRef(filteredStreams);
  filteredStreamsRef.current = filteredStreams;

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

      // 1. Public Lands (STRICT ZOOM-11 GUARDRAIL!)
      map.addSource('public-lands', {
        type: 'geojson',
        data: EMPTY_FC,
      });

      map.addLayer({
        id: 'public-lands-fill',
        type: 'fill',
        source: 'public-lands',
        minzoom: GIS_GUARDRAILS.publicLandsMinZoom, // 11
        layout: {
          visibility: mapModeRef.current === 'regulations' ? 'none' : 'visible',
        },
        paint: {
          'fill-color': [
            'match',
            ['get', 'category'],
            'state_forest',
            PUBLIC_LAND_COLORS.state_forest.fill,
            'national_forest',
            PUBLIC_LAND_COLORS.national_forest.fill,
            'state_park_game',
            PUBLIC_LAND_COLORS.state_park_game.fill,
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
        layout: {
          visibility: mapModeRef.current === 'regulations' ? 'none' : 'visible',
        },
        paint: {
          'line-color': [
            'match',
            ['get', 'category'],
            'state_forest',
            PUBLIC_LAND_COLORS.state_forest.stroke,
            'national_forest',
            PUBLIC_LAND_COLORS.national_forest.stroke,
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

      // 2. Streams
      map.addSource('streams', {
        type: 'geojson',
        data: EMPTY_FC,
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
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 3.2, 11, 5.5, 15, 8.5],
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
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.8, 11, 3.2, 15, 5.2],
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
          'line-width': 5.5,
          'line-opacity': 1,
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
          visibility: mapModeRef.current === 'regulations' ? 'none' : 'visible',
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
          visibility: mapModeRef.current === 'regulations' ? 'none' : 'visible',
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
          visibility: mapModeRef.current === 'guide' ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4, 11, 6.5, 15, 8],
          'circle-color': '#d97706',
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
      const hits = map.queryRenderedFeatures(
        [
          [e.point.x - 8, e.point.y - 8],
          [e.point.x + 8, e.point.y + 8],
        ],
        { layers: ['streams-hit', 'streams-main'] },
      );
      map.getCanvas().style.cursor = hits.length > 0 ? 'pointer' : '';
    });

    map.on('click', (e) => {
      const clickLngLat: [number, number] = [e.lngLat.lng, e.lngLat.lat];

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

      const tolerance = 12;
      const hits = map.queryRenderedFeatures(
        [
          [e.point.x - tolerance, e.point.y - tolerance],
          [e.point.x + tolerance, e.point.y + tolerance],
        ],
        { layers: ['streams-hit', 'streams-main'] },
      );

      if (hits.length === 0) return;

      const topHit = hits[0];
      const hitProps = topHit.properties as Record<string, unknown> | undefined;
      const hitId = hitProps?.id !== undefined ? String(hitProps.id) : '';

      const fullMatch = filteredStreamsRef.current.features.find(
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

  // Switch mode styling & layer visibility dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;

    if (map.getLayer('streams-main')) {
      map.setPaintProperty('streams-main', 'line-color', buildStreamColorExpression(mapMode, theme));
    }

    const landVisibility = mapMode === 'regulations' ? 'none' : 'visible';
    if (map.getLayer('public-lands-fill')) {
      map.setLayoutProperty('public-lands-fill', 'visibility', landVisibility);
      map.setPaintProperty(
        'public-lands-fill',
        'fill-opacity',
        mapMode === 'access' ? 0.28 : 0.14,
      );
    }
    if (map.getLayer('public-lands-outline')) {
      map.setLayoutProperty('public-lands-outline', 'visibility', landVisibility);
      map.setPaintProperty(
        'public-lands-outline',
        'line-opacity',
        mapMode === 'access' ? 0.75 : 0.4,
      );
    }

    const accessVisibility = mapMode === 'regulations' ? 'none' : 'visible';
    if (map.getLayer('boating-access-circles')) {
      map.setLayoutProperty('boating-access-circles', 'visibility', accessVisibility);
    }
    if (map.getLayer('crossings-circles')) {
      map.setLayoutProperty('crossings-circles', 'visibility', accessVisibility);
    }

    if (map.getLayer('trout-trails-circles')) {
      map.setLayoutProperty(
        'trout-trails-circles',
        'visibility',
        mapMode === 'guide' ? 'visible' : 'none',
      );
    }
  }, [mapMode, theme, mapReady]);

  // Update casing contrast for Light/Dark theme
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
  }, [theme, mapReady]);

  // Update GeoJSON sources
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('streams') as maplibregl.GeoJSONSource | undefined)?.setData(
      filteredStreams as unknown as GeoJSON.GeoJSON,
    );
  }, [filteredStreams, mapReady]);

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
          className="field-panel-solid pointer-events-none fixed bottom-16 left-1/2 z-20 -translate-x-1/2 rounded-full px-3.5 py-1.5 text-xs font-bold"
          style={{ borderColor: 'var(--accent-amber)' }}
        >
          {dropWaypointMode
            ? 'Tap anywhere on the map to drop a waypoint'
            : 'Tap two corners on the map to select offline region bounds'}
        </div>
      )}

      {/* Bottom-Right Map Navigation Controls (shifts clear of open drawers) */}
      <div
        id="map-nav-controls"
        className={`fixed z-20 flex flex-col gap-1.5 transition-all ${
          rightDrawerOpen
            ? 'top-[var(--header-drawer-top,11rem)] right-3 bottom-auto sm:top-auto sm:right-[452px] sm:bottom-3'
            : 'right-3 bottom-3'
        }`}
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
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
