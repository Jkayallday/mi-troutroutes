import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BASEMAP_CONFIGS,
  DEFAULT_LAYER_VISIBILITY,
  GIS_GUARDRAILS,
  MICHIGAN_DEFAULT_VIEW,
  MICHIGAN_STATE_BBOX,
} from './config/michiganData';
import { TroutMap } from './components/map/TroutMap';
import { ModeSwitcherBar } from './components/map/ModeSwitcherBar';
import { BottomNavBar } from './components/map/BottomNavBar';
import { MapLayersSheet } from './components/map/MapLayersSheet';
import { MapLegend } from './components/map/MapLegend';
import { StreamDetailDrawer } from './components/drawer/StreamDetailDrawer';
import { ParcelDetailCard } from './components/drawer/ParcelDetailCard';
import {
  FieldToolsDrawer,
  type FieldToolsTab,
  type WaypointDraftSeed,
} from './components/drawer/FieldToolsDrawer';
import { FilterPanel } from './components/filters/FilterPanel';
import {
  isEffectivelyOffline,
  isForcedOfflineMode,
  setForcedOfflineMode,
} from './pwa/offlineTileProtocol';
import { isAbortError } from './services/gis/arcgisClient';
import {
  loadAccessPointsForViewport,
  loadPublicLandsForViewport,
} from './services/gis/accessService';
import { loadParcelsForViewport } from './services/gis/propertyService';
import {
  computePolylineMiles,
  distanceToStreamMiles,
  featureCenterAndBbox,
} from './services/gis/spatialUtils';
import { loadStreamsForViewport } from './services/gis/streamService';
import {
  fetchGauge7DaySparkline,
  fetchMichiganLiveGauges,
  findNearestGaugeForStream,
} from './services/usgs/usgsService';
import {
  cacheViewportData,
  deleteOfflineRegion,
  downloadOfflineRegion,
  getCachedGaugeTrend,
  listOfflineRegions,
  loadCachedViewportData,
} from './storage/offlineRegionManager';
import {
  deleteWaypoint,
  listWaypoints,
  saveWaypoint,
  type SaveWaypointInput,
} from './storage/waypointStore';
import {
  generateGpxXml,
  generateWaypointsJson,
  triggerTextDownload,
} from './utils/gpx';
import {
  getMichiganFishingShopsGeoJson,
  loadColdFeedersAndDamsForViewport,
} from './services/gis/coldwaterAndShopsService';
import {
  DEFAULT_MULTI_SPECIES_FILTER,
  getMultiSpeciesHotspotsGeoJson,
} from './config/michiganMultiSpecies';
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
  MultiSpeciesFilterState,
  MultiSpeciesHotspotProperties,
  OfflineRegionRecord,
  PropertyParcelProperties,
  PublicLandProperties,
  StreamCrossingProperties,
  StreamFeatureProperties,
  StreamFilterState,
  ThemeMode,
  TroutTrailPointProperties,
  UsgsGaugeReading,
  UsgsGaugeTrend,
  WaypointRecord,
} from './types/trout';

const THEME_STORAGE_KEY = 'mi_troutroutes_theme';
const LAYERS_STORAGE_KEY = 'mi_troutroutes_layer_visibility';

const EMPTY_STREAMS: GeoJsonFeatureCollection<StreamFeatureProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_PUBLIC_LANDS: GeoJsonFeatureCollection<PublicLandProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_PARCELS: GeoJsonFeatureCollection<PropertyParcelProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_BOATING: GeoJsonFeatureCollection<BoatingAccessProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_CROSSINGS: GeoJsonFeatureCollection<StreamCrossingProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const EMPTY_TRAILS: GeoJsonFeatureCollection<TroutTrailPointProperties> = {
  type: 'FeatureCollection',
  features: [],
};

const INITIAL_FILTER: StreamFilterState = {
  regTypes: [],
  blueRibbonOnly: false,
  publicAccessOnly: false,
  maxDistanceMiles: null,
  userLocation: null,
};

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function getInitialLayerVisibility(): LayerVisibilityState {
  try {
    const raw = localStorage.getItem(LAYERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LayerVisibilityState>;
      return {
        ...DEFAULT_LAYER_VISIBILITY,
        ...parsed,
      };
    }
  } catch {
    // Ignore storage access errors
  }
  return { ...DEFAULT_LAYER_VISIBILITY };
}

export function App(): React.ReactElement {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [baseLayer, setBaseLayer] = useState<BaseLayerId>('topo');
  const [mapMode, setMapMode] = useState<MapMode>('guide');
  const [layerVisibility, setLayerVisibility] =
    useState<LayerVisibilityState>(getInitialLayerVisibility);
  const [layersSheetOpen, setLayersSheetOpen] = useState(false);

  const [viewportBbox, setViewportBbox] = useState<BoundingBox>(MICHIGAN_STATE_BBOX);
  const [zoom, setZoom] = useState<number>(MICHIGAN_DEFAULT_VIEW.zoom);

  const [streams, setStreams] = useState<GeoJsonFeatureCollection<StreamFeatureProperties>>(EMPTY_STREAMS);
  const [publicLands, setPublicLands] = useState<GeoJsonFeatureCollection<PublicLandProperties>>(EMPTY_PUBLIC_LANDS);
  const [parcels, setParcels] = useState<GeoJsonFeatureCollection<PropertyParcelProperties>>(EMPTY_PARCELS);
  const [activeCountySources, setActiveCountySources] = useState<string[]>([]);
  const [countyCoverageAvailable, setCountyCoverageAvailable] = useState(false);
  const [boatingAccess, setBoatingAccess] = useState<GeoJsonFeatureCollection<BoatingAccessProperties>>(EMPTY_BOATING);
  const [crossings, setCrossings] = useState<GeoJsonFeatureCollection<StreamCrossingProperties>>(EMPTY_CROSSINGS);
  const [troutTrails, setTroutTrails] = useState<GeoJsonFeatureCollection<TroutTrailPointProperties>>(EMPTY_TRAILS);
  const [gauges, setGauges] = useState<UsgsGaugeReading[]>([]);
  const fishingShops = useMemo<GeoJsonFeatureCollection<FishingShopProperties>>(
    () => getMichiganFishingShopsGeoJson(),
    [],
  );
  const [dams, setDams] = useState<GeoJsonFeatureCollection<DamPointProperties>>({
    type: 'FeatureCollection',
    features: [],
  });
  const [coldFeeders, setColdFeeders] = useState<
    GeoJsonFeatureCollection<ColdwaterFeederProperties>
  >({
    type: 'FeatureCollection',
    features: [],
  });

  const [gisFallback, setGisFallback] = useState(false);
  const [usgsFallback, setUsgsFallback] = useState(false);
  const [isOfflineSimulated, setIsOfflineSimulated] = useState<boolean>(() => isForcedOfflineMode());
  const [isBrowserOffline, setIsBrowserOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false,
  );

  const [selectedStream, setSelectedStream] = useState<GeoJsonFeature<StreamFeatureProperties> | null>(null);
  const [tapLocation, setTapLocation] = useState<[number, number] | null>(null);
  const [selectedProperty, setSelectedProperty] = useState<PropertyParcelProperties | null>(null);
  const [selectedPropertyLocation, setSelectedPropertyLocation] = useState<[number, number] | null>(null);
  const [nearestGaugeTrend, setNearestGaugeTrend] = useState<UsgsGaugeTrend | null>(null);
  const [loadingTrend, setLoadingTrend] = useState(false);

  const [filter, setFilter] = useState<StreamFilterState>(INITIAL_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [multiSpeciesFilter, setMultiSpeciesFilter] = useState<MultiSpeciesFilterState>(
    () => ({ ...DEFAULT_MULTI_SPECIES_FILTER }),
  );
  const multiSpeciesHotspots = useMemo<GeoJsonFeatureCollection<MultiSpeciesHotspotProperties>>(
    () => getMultiSpeciesHotspotsGeoJson(multiSpeciesFilter),
    [multiSpeciesFilter],
  );

  const [fieldToolsOpen, setFieldToolsOpen] = useState(false);
  const [fieldToolsTab, setFieldToolsTab] = useState<FieldToolsTab>('waypoints');
  const [waypoints, setWaypoints] = useState<WaypointRecord[]>([]);
  const [waypointDraftSeed, setWaypointDraftSeed] = useState<WaypointDraftSeed | null>(null);
  const [dropWaypointMode, setDropWaypointMode] = useState(false);

  const [offlineRegions, setOfflineRegions] = useState<OfflineRegionRecord[]>([]);
  const [offlineSelectMode, setOfflineSelectMode] = useState(false);
  const [offlineDraftBbox, setOfflineDraftBbox] = useState<BoundingBox | null>(null);
  const [offlineRegionNameSeed, setOfflineRegionNameSeed] = useState<string | null>(null);

  const [measureMode, setMeasureMode] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);

  const [flyToTarget, setFlyToTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    ts: number;
  } | null>(null);

  const viewportAbortRef = useRef<AbortController | null>(null);
  const privateParcelsEnabledRef = useRef(layerVisibility.privateParcels);
  privateParcelsEnabledRef.current = layerVisibility.privateParcels;
  const effectiveOffline = isOfflineSimulated || isBrowserOffline;

  useEffect(
    () => () => {
      viewportAbortRef.current?.abort();
    },
    [],
  );

  // Persist layer visibility preferences
  useEffect(() => {
    try {
      localStorage.setItem(LAYERS_STORAGE_KEY, JSON.stringify(layerVisibility));
    } catch {
      // Ignore storage access errors
    }
  }, [layerVisibility]);

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  // Listen to browser online/offline transitions
  useEffect(() => {
    const onOnline = () => setIsBrowserOffline(false);
    const onOffline = () => setIsBrowserOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Load persisted waypoints and offline regions on mount
  useEffect(() => {
    let active = true;

    listWaypoints()
      .then((rows) => {
        if (active) setWaypoints(rows);
      })
      .catch(() => {
        // Ignore IDB init issues
      });

    listOfflineRegions()
      .then((rows) => {
        if (active) setOfflineRegions(rows);
      })
      .catch(() => {
        // Ignore IDB init issues
      });

    return () => {
      active = false;
    };
  }, []);

  // Load statewide USGS gauges (updates when connectivity/offline simulation flips)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const initGauges = async () => {
      if (effectiveOffline || isEffectivelyOffline()) {
        const cached = await loadCachedViewportData(MICHIGAN_STATE_BBOX, MICHIGAN_DEFAULT_VIEW.zoom);
        if (active && cached.gauges.length > 0) {
          setGauges(cached.gauges);
          setUsgsFallback(cached.gauges.every((g) => g.sourceStatus === 'fallback'));
          return;
        }
      }

      try {
        const result = await fetchMichiganLiveGauges({
          signal: controller.signal,
          forceOffline: effectiveOffline || isEffectivelyOffline(),
        });
        if (!active) return;

        if (result.isFallback) {
          const cached = await loadCachedViewportData(MICHIGAN_STATE_BBOX, MICHIGAN_DEFAULT_VIEW.zoom);
          if (active && cached.gauges.length > 0) {
            setGauges(cached.gauges);
            setUsgsFallback(cached.gauges.every((g) => g.sourceStatus === 'fallback'));
            return;
          }
        }

        setGauges(result.gauges);
        setUsgsFallback(result.isFallback);
        if (!result.isFallback && result.gauges.length > 0) {
          void cacheViewportData({ gauges: result.gauges });
        }
      } catch (err) {
        if (isAbortError(err)) return;
        const cached = await loadCachedViewportData(MICHIGAN_STATE_BBOX, MICHIGAN_DEFAULT_VIEW.zoom);
        if (active && cached.gauges.length > 0) {
          setGauges(cached.gauges);
          setUsgsFallback(cached.gauges.every((g) => g.sourceStatus === 'fallback'));
        }
      }
    };

    void initGauges();

    return () => {
      active = false;
      controller.abort();
    };
  }, [effectiveOffline]);

  // Viewport data loader (strict bbox + zoom-11 public land gate + zoom-13 parcel gate + IDB offline read-through)
  const loadViewportLayers = useCallback(
    async (bbox: BoundingBox, nextZoom: number, offlineNow: boolean) => {
      viewportAbortRef.current?.abort();
      const controller = new AbortController();
      viewportAbortRef.current = controller;

      const shouldFetchParcels =
        nextZoom >= GIS_GUARDRAILS.dnrParcelDetailMinZoom && privateParcelsEnabledRef.current;

      // Read IndexedDB first when offline
      if (offlineNow) {
        try {
          const cached = await loadCachedViewportData(bbox, nextZoom);
          if (controller.signal.aborted) return;

          if (cached.streams.length > 0) {
            setStreams({ type: 'FeatureCollection', features: cached.streams });
            setPublicLands(
              nextZoom >= GIS_GUARDRAILS.publicLandsMinZoom
                ? { type: 'FeatureCollection', features: cached.publicLands }
                : EMPTY_PUBLIC_LANDS,
            );
            const restoredParcels = shouldFetchParcels ? cached.parcels : [];
            setParcels(
              shouldFetchParcels
                ? { type: 'FeatureCollection', features: cached.parcels }
                : EMPTY_PARCELS,
            );
            if (restoredParcels.length === 0) {
              setActiveCountySources([]);
            }
            setBoatingAccess({ type: 'FeatureCollection', features: cached.boatingAccess });
            setCrossings(
              nextZoom >= GIS_GUARDRAILS.crossingsMinZoom
                ? { type: 'FeatureCollection', features: cached.crossings }
                : EMPTY_CROSSINGS,
            );
            setTroutTrails({ type: 'FeatureCollection', features: cached.troutTrails });
            if (cached.gauges.length > 0) {
              setGauges((prev) => (prev.length > 0 ? prev : cached.gauges));
            }
            setGisFallback(false);
            return;
          }
        } catch {
          // Fall through to bundled snapshot if IDB read fails
        }
      }

      try {
        const [streamRes, publicLandRes, accessRes, parcelRes] = await Promise.all([
          loadStreamsForViewport(bbox, nextZoom, {
            signal: controller.signal,
            forceOffline: offlineNow,
          }),
          loadPublicLandsForViewport(bbox, nextZoom, {
            signal: controller.signal,
            forceOffline: offlineNow,
          }),
          loadAccessPointsForViewport(bbox, nextZoom, {
            signal: controller.signal,
            forceOffline: offlineNow,
          }),
          shouldFetchParcels
            ? loadParcelsForViewport(bbox, nextZoom, {
                signal: controller.signal,
                forceOffline: offlineNow,
              })
            : Promise.resolve(null),
        ]);

        if (controller.signal.aborted) return;

        // If upstream failed and triggered fallback, prefer IndexedDB cached features if present
        if (streamRes.isFallback) {
          const cached = await loadCachedViewportData(bbox, nextZoom);
          if (controller.signal.aborted) return;
          if (cached.streams.length > 0) {
            setStreams({ type: 'FeatureCollection', features: cached.streams });
            setPublicLands(
              nextZoom >= GIS_GUARDRAILS.publicLandsMinZoom
                ? { type: 'FeatureCollection', features: cached.publicLands }
                : EMPTY_PUBLIC_LANDS,
            );
            const restoredParcels = shouldFetchParcels ? cached.parcels : [];
            setParcels(
              shouldFetchParcels
                ? { type: 'FeatureCollection', features: cached.parcels }
                : EMPTY_PARCELS,
            );
            if (restoredParcels.length === 0) {
              setActiveCountySources([]);
            }
            setBoatingAccess({ type: 'FeatureCollection', features: cached.boatingAccess });
            setCrossings(
              nextZoom >= GIS_GUARDRAILS.crossingsMinZoom
                ? { type: 'FeatureCollection', features: cached.crossings }
                : EMPTY_CROSSINGS,
            );
            setTroutTrails({ type: 'FeatureCollection', features: cached.troutTrails });
            setGisFallback(false);
            return;
          }
        }

        setStreams(streamRes.streams);
        setTroutTrails(streamRes.troutTrails);
        setPublicLands(publicLandRes.publicLands);
        setBoatingAccess(accessRes.boatingAccess);
        setCrossings(accessRes.crossings);
        if (parcelRes) {
          setParcels(parcelRes.parcels);
          setActiveCountySources(parcelRes.activeCountySources);
          setCountyCoverageAvailable(parcelRes.countyCoverageAvailable);
        } else {
          setParcels(EMPTY_PARCELS);
          setActiveCountySources([]);
          setCountyCoverageAvailable(false);
        }
        setGisFallback(
          streamRes.isFallback || publicLandRes.isFallback || accessRes.isFallback,
        );

        // Write-through cache live vector features into IndexedDB for field dead zones
        if (!streamRes.isFallback) {
          void cacheViewportData({
            streams: streamRes.streams.features,
            publicLands: publicLandRes.publicLands.features,
            boatingAccess: accessRes.boatingAccess.features,
            crossings: accessRes.crossings.features,
            troutTrails: streamRes.troutTrails.features,
            parcels: parcelRes?.parcels.features,
          });
        }
      } catch (err) {
        if (isAbortError(err)) return;
      }
    },
    [],
  );

  // Re-fetch or reload cached layers only when offline mode flips on current viewport
  const latestViewportRef = useRef<{ bbox: BoundingBox; zoom: number }>({
    bbox: MICHIGAN_STATE_BBOX,
    zoom: MICHIGAN_DEFAULT_VIEW.zoom,
  });
  const previousEffectiveOfflineRef = useRef(effectiveOffline);
  useEffect(() => {
    if (previousEffectiveOfflineRef.current === effectiveOffline) {
      return;
    }
    previousEffectiveOfflineRef.current = effectiveOffline;
    void loadViewportLayers(
      latestViewportRef.current.bbox,
      latestViewportRef.current.zoom,
      effectiveOffline,
    );
  }, [effectiveOffline, loadViewportLayers]);

  // Fetch EGLE Dams & Coldwater Feeders strictly when enabled and at zoom >= 11
  useEffect(() => {
    if (
      !layerVisibility.coldFeedersAndDams ||
      zoom < GIS_GUARDRAILS.publicLandsMinZoom ||
      effectiveOffline
    ) {
      setDams({ type: 'FeatureCollection', features: [] });
      setColdFeeders({ type: 'FeatureCollection', features: [] });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadColdFeedersAndDamsForViewport(viewportBbox, zoom, {
        signal: controller.signal,
        forceOffline: effectiveOffline,
      })
        .then((res) => {
          if (controller.signal.aborted) return;
          setDams(res.dams);
          setColdFeeders(res.coldFeeders);
        })
        .catch(() => {
          // Non-blocking optional overlay
        });
    }, GIS_GUARDRAILS.bboxDebounceMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [layerVisibility.coldFeedersAndDams, viewportBbox, zoom, effectiveOffline]);

  // Trigger parcel load when user toggles Property Parcels ON while already at zoom >= 13
  const prevParcelsToggleRef = useRef(layerVisibility.privateParcels);
  useEffect(() => {
    if (prevParcelsToggleRef.current === layerVisibility.privateParcels) {
      return;
    }
    prevParcelsToggleRef.current = layerVisibility.privateParcels;
    if (!layerVisibility.privateParcels) {
      setParcels(EMPTY_PARCELS);
      setActiveCountySources([]);
      return;
    }
    if (latestViewportRef.current.zoom >= GIS_GUARDRAILS.dnrParcelDetailMinZoom) {
      void loadViewportLayers(
        latestViewportRef.current.bbox,
        latestViewportRef.current.zoom,
        effectiveOffline,
      );
    }
  }, [layerVisibility.privateParcels, effectiveOffline, loadViewportLayers]);

  const handleViewportChange = useCallback(
    (bbox: BoundingBox, nextZoom: number) => {
      latestViewportRef.current = { bbox, zoom: nextZoom };
      setViewportBbox(bbox);
      setZoom(nextZoom);
      void loadViewportLayers(bbox, nextZoom, effectiveOffline);
    },
    [effectiveOffline, loadViewportLayers],
  );

  // Filtered streams shared across Map, Legend, Search, and FilterPanel
  const filteredStreamFeatures = useMemo(() => {
    const hasReg = filter.regTypes.length > 0;
    const hasDist =
      filter.maxDistanceMiles !== null && filter.userLocation !== null;

    if (!hasReg && !filter.blueRibbonOnly && !filter.publicAccessOnly && !hasDist) {
      return streams.features;
    }

    return streams.features.filter((feat) => {
      const p = feat.properties;
      if (hasReg && !filter.regTypes.includes(p.regCode)) {
        return false;
      }
      if (filter.blueRibbonOnly && !p.isBlueRibbon) {
        return false;
      }
      if (filter.publicAccessOnly && !p.hasPublicAccess) {
        return false;
      }
      if (hasDist && filter.userLocation && filter.maxDistanceMiles !== null) {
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
  }, [streams.features, filter]);

  const activeFilterCount = useMemo(() => {
    let count = filter.regTypes.length;
    if (filter.blueRibbonOnly) count += 1;
    if (filter.publicAccessOnly) count += 1;
    if (filter.maxDistanceMiles !== null && filter.userLocation !== null) count += 1;
    return count;
  }, [filter]);

  // Nearest USGS gauge & 7-day trend for selected stream
  const selectedStreamNearestGauge = useMemo(() => {
    if (!selectedStream) return null;
    const lat = tapLocation ? tapLocation[1] : selectedStream.properties.centerLat;
    const lng = tapLocation ? tapLocation[0] : selectedStream.properties.centerLng;
    return findNearestGaugeForStream(
      lat,
      lng,
      selectedStream.properties.name,
      gauges,
    );
  }, [selectedStream, tapLocation, gauges]);

  useEffect(() => {
    const siteCode = selectedStreamNearestGauge?.gauge.siteCode;
    if (!selectedStream || !siteCode) {
      setNearestGaugeTrend(null);
      setLoadingTrend(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setLoadingTrend(true);

    const loadTrend = async () => {
      if (effectiveOffline) {
        const cached = await getCachedGaugeTrend(siteCode);
        if (active) {
          setNearestGaugeTrend(cached);
          setLoadingTrend(false);
        }
        return;
      }

      try {
        const trend = await fetchGauge7DaySparkline(siteCode, {
          signal: controller.signal,
          forceOffline: effectiveOffline,
        });
        if (!active) return;

        if (trend.points.length > 0) {
          setNearestGaugeTrend(trend);
          if (trend.isFallback) {
            setUsgsFallback(true);
          }
          void cacheViewportData({ gaugeTrend: trend });
        } else {
          const cached = await getCachedGaugeTrend(siteCode);
          if (active) setNearestGaugeTrend(cached);
        }
      } catch (err) {
        if (isAbortError(err)) return;
        const cached = await getCachedGaugeTrend(siteCode);
        if (active) setNearestGaugeTrend(cached);
      } finally {
        if (active) setLoadingTrend(false);
      }
    };

    void loadTrend();

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedStream, selectedStreamNearestGauge?.gauge.siteCode, effectiveOffline]);

  const handleSelectStream = useCallback((feat: GeoJsonFeature<StreamFeatureProperties>) => {
    setSelectedStream(feat);
    setTapLocation([feat.properties.centerLng, feat.properties.centerLat]);
    setSelectedProperty(null);
    setSelectedPropertyLocation(null);
    setFilterOpen(false);
    setLayersSheetOpen(false);
    setFieldToolsOpen(false);
  }, []);

  const handleSelectSearchResult = useCallback(
    (feat: GeoJsonFeature<StreamFeatureProperties>) => {
      setSelectedStream(feat);
      setTapLocation([feat.properties.centerLng, feat.properties.centerLat]);
      setSelectedProperty(null);
      setSelectedPropertyLocation(null);
      setFilterOpen(false);
      setLayersSheetOpen(false);
      setFieldToolsOpen(false);
      setFlyToTarget({
        lat: feat.properties.centerLat,
        lng: feat.properties.centerLng,
        zoom: Math.max(zoom, 11.5),
        ts: Date.now(),
      });
    },
    [zoom],
  );

  const handleSelectProperty = useCallback(
    (property: PropertyParcelProperties, lngLat: [number, number]) => {
      setSelectedProperty(property);
      setSelectedPropertyLocation(lngLat);
      setSelectedStream(null);
      setFilterOpen(false);
      setLayersSheetOpen(false);
      setFieldToolsOpen(false);
    },
    [],
  );

  const handleFlyTo = useCallback((lat: number, lng: number, targetZoom = 11.5) => {
    setFlyToTarget({ lat, lng, zoom: targetZoom, ts: Date.now() });
  }, []);

  const handleFlyToBbox = useCallback((bbox: BoundingBox) => {
    const centerLat = (bbox[1] + bbox[3]) / 2;
    const centerLng = (bbox[0] + bbox[2]) / 2;
    setFlyToTarget({ lat: centerLat, lng: centerLng, zoom: 11.4, ts: Date.now() });
  }, []);

  const handleMapClickAction = useCallback(
    (lngLat: [number, number]) => {
      if (measureMode) {
        setMeasurePoints((prev) => [...prev, lngLat]);
        return;
      }
      if (dropWaypointMode) {
        setDropWaypointMode(false);
        setWaypointDraftSeed({
          lat: lngLat[1],
          lng: lngLat[0],
          streamName: selectedStream?.properties.name ?? '',
          category: 'Access',
        });
        setSelectedStream(null);
        setSelectedProperty(null);
        setFieldToolsTab('waypoints');
        setFieldToolsOpen(true);
      }
    },
    [measureMode, dropWaypointMode, selectedStream],
  );

  const handleDropWaypointFromStream = useCallback(
    (stream: GeoJsonFeature<StreamFeatureProperties>, coords: [number, number]) => {
      setWaypointDraftSeed({
        lat: coords[1],
        lng: coords[0],
        streamName: stream.properties.name,
        category: 'Fish Caught',
      });
      setSelectedStream(null);
      setSelectedProperty(null);
      setFieldToolsTab('waypoints');
      setFieldToolsOpen(true);
    },
    [],
  );

  const handleDropWaypointFromProperty = useCallback(
    (coords: [number, number], label: string) => {
      setWaypointDraftSeed({
        lat: coords[1],
        lng: coords[0],
        title: label,
        category: 'Access',
      });
      setSelectedProperty(null);
      setSelectedStream(null);
      setFieldToolsTab('waypoints');
      setFieldToolsOpen(true);
    },
    [],
  );

  const handleDownloadStreamOffline = useCallback(
    (stream: GeoJsonFeature<StreamFeatureProperties>) => {
      const { bbox } = featureCenterAndBbox(stream.geometry);
      const pad = 0.06;
      const seededBbox: BoundingBox = [
        bbox[0] - pad,
        bbox[1] - pad,
        bbox[2] + pad,
        bbox[3] + pad,
      ];
      setOfflineDraftBbox(seededBbox);
      setOfflineRegionNameSeed(`${stream.properties.name} Sector`);
      setSelectedStream(null);
      setSelectedProperty(null);
      setFilterOpen(false);
      setLayersSheetOpen(false);
      setFieldToolsTab('offline');
      setFieldToolsOpen(true);
    },
    [],
  );

  const handleSaveWaypoint = useCallback(async (input: SaveWaypointInput) => {
    const saved = await saveWaypoint(input);
    setWaypoints((prev) => [saved, ...prev.filter((w) => w.id !== saved.id)]);
  }, []);

  const handleDeleteWaypoint = useCallback(async (id: string) => {
    await deleteWaypoint(id);
    setWaypoints((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const handleExportGpx = useCallback(() => {
    const xml = generateGpxXml(waypoints);
    triggerTextDownload('mi-troutroutes-waypoints.gpx', xml, 'application/gpx+xml');
  }, [waypoints]);

  const handleExportJson = useCallback(() => {
    const json = generateWaypointsJson(waypoints);
    triggerTextDownload('mi-troutroutes-waypoints.json', json, 'application/json');
  }, [waypoints]);

  const handleToggleOfflineSimulated = useCallback(() => {
    setIsOfflineSimulated((prev) => {
      const next = !prev;
      setForcedOfflineMode(next);
      return next;
    });
  }, []);

  const handleOfflineBboxSelect = useCallback((bbox: BoundingBox) => {
    setOfflineDraftBbox(bbox);
    setOfflineSelectMode(false);
    setSelectedStream(null);
    setSelectedProperty(null);
    setFieldToolsTab('offline');
    setFieldToolsOpen(true);
  }, []);

  const handleDownloadOfflineRegion = useCallback(
    async (
      name: string,
      bbox: BoundingBox,
      onProgress: (done: number, total: number) => void,
    ) => {
      // Ensure high-detail vectors (including zoom 11+ public lands & crossings) for the selected bbox
      let regionStreams = streams.features;
      let regionLands = publicLands.features;
      let regionBas = boatingAccess.features;
      let regionCrossings = crossings.features;
      let regionTrails = troutTrails.features;
      let regionGaugeTrends: UsgsGaugeTrend[] = [];

      if (!effectiveOffline) {
        const paddedMinLng = bbox[0] - 0.35;
        const paddedMinLat = bbox[1] - 0.35;
        const paddedMaxLng = bbox[2] + 0.35;
        const paddedMaxLat = bbox[3] + 0.35;
        const nearbyGauges = gauges
          .filter(
            (g) =>
              g.lng >= paddedMinLng &&
              g.lng <= paddedMaxLng &&
              g.lat >= paddedMinLat &&
              g.lat <= paddedMaxLat,
          )
          .slice(0, 12);

        try {
          const [sRes, pRes, aRes, trendSettled] = await Promise.all([
            loadStreamsForViewport(bbox, 11.5),
            loadPublicLandsForViewport(bbox, 11.5),
            loadAccessPointsForViewport(bbox, 11.5),
            Promise.allSettled(
              nearbyGauges.map((g) => fetchGauge7DaySparkline(g.siteCode)),
            ),
          ]);
          if (sRes.streams.features.length > 0) regionStreams = sRes.streams.features;
          if (pRes.publicLands.features.length > 0) regionLands = pRes.publicLands.features;
          if (aRes.boatingAccess.features.length > 0) regionBas = aRes.boatingAccess.features;
          if (aRes.crossings.features.length > 0) regionCrossings = aRes.crossings.features;
          if (sRes.troutTrails.features.length > 0) regionTrails = sRes.troutTrails.features;
          regionGaugeTrends = trendSettled
            .filter(
              (res): res is PromiseFulfilledResult<UsgsGaugeTrend> =>
                res.status === 'fulfilled' && res.value.points.length > 0,
            )
            .map((res) => res.value);
        } catch {
          // Fall back to currently loaded viewport features if network fails mid-download
        }
      }

      const tileUrlTemplate = BASEMAP_CONFIGS[baseLayer].tiles[0];
      const record = await downloadOfflineRegion({
        name,
        bbox,
        baseLayer,
        tileUrlTemplate,
        minZoom: 8,
        maxZoom: 13,
        streams: regionStreams,
        publicLands: regionLands,
        boatingAccess: regionBas,
        crossings: regionCrossings,
        troutTrails: regionTrails,
        parcels: parcels.features,
        gauges,
        gaugeTrends: regionGaugeTrends,
        onProgress,
      });

      setOfflineRegions((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
    },
    [
      streams.features,
      publicLands.features,
      boatingAccess.features,
      crossings.features,
      troutTrails.features,
      parcels.features,
      gauges,
      baseLayer,
      effectiveOffline,
    ],
  );

  const handleDeleteOfflineRegion = useCallback(async (id: string) => {
    await deleteOfflineRegion(id);
    setOfflineRegions((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const currentCenter = useMemo(
    () => ({
      lat: (viewportBbox[1] + viewportBbox[3]) / 2,
      lng: (viewportBbox[0] + viewportBbox[2]) / 2,
    }),
    [viewportBbox],
  );

  const measureDistanceMiles = useMemo(
    () => computePolylineMiles(measurePoints),
    [measurePoints],
  );

  const filteredStreamsCollection = useMemo<GeoJsonFeatureCollection<StreamFeatureProperties>>(
    () => ({
      type: 'FeatureCollection',
      features: filteredStreamFeatures,
    }),
    [filteredStreamFeatures],
  );

  const hasCustomLayerSettings = useMemo(
    () =>
      Object.keys(DEFAULT_LAYER_VISIBILITY).some(
        (key) =>
          layerVisibility[key as keyof LayerVisibilityState] !==
          DEFAULT_LAYER_VISIBILITY[key as keyof LayerVisibilityState],
      ),
    [layerVisibility],
  );

  const handleToggleMeasureMode = useCallback(() => {
    setMeasureMode((prev) => {
      const next = !prev;
      if (next) {
        setDropWaypointMode(false);
        setOfflineSelectMode(false);
      }
      return next;
    });
  }, []);

  const handleToggleLayers = useCallback(() => {
    setLayersSheetOpen((prev) => !prev);
    setFilterOpen(false);
    setFieldToolsOpen(false);
    setSelectedStream(null);
    setSelectedProperty(null);
    setSelectedPropertyLocation(null);
  }, []);

  const handleToggleFilters = useCallback(() => {
    setFilterOpen((prev) => !prev);
    setLayersSheetOpen(false);
    setFieldToolsOpen(false);
    setSelectedStream(null);
    setSelectedProperty(null);
    setSelectedPropertyLocation(null);
  }, []);

  const handleOpenWaypoints = useCallback(() => {
    setSelectedStream(null);
    setSelectedProperty(null);
    setFieldToolsTab('waypoints');
    setFieldToolsOpen(true);
    setFilterOpen(false);
    setLayersSheetOpen(false);
  }, []);

  const handleOpenOffline = useCallback(() => {
    setSelectedStream(null);
    setSelectedProperty(null);
    setFieldToolsTab('offline');
    setFieldToolsOpen(true);
    setFilterOpen(false);
    setLayersSheetOpen(false);
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerVisibilityState) => {
    setLayerVisibility((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <TroutMap
        baseLayer={baseLayer}
        mapMode={mapMode}
        theme={theme}
        zoom={zoom}
        activeCountySources={activeCountySources}
        streams={filteredStreamsCollection}
        publicLands={publicLands}
        parcels={parcels}
        boatingAccess={boatingAccess}
        crossings={crossings}
        troutTrails={troutTrails}
        fishingShops={fishingShops}
        dams={dams}
        coldFeeders={coldFeeders}
        multiSpeciesHotspots={multiSpeciesHotspots}
        tacklePreference={multiSpeciesFilter.tacklePreference}
        gauges={gauges}
        waypoints={waypoints}
        selectedStreamId={selectedStream?.properties.id ?? null}
        selectedPropertyId={selectedProperty?.id ?? null}
        layerVisibility={layerVisibility}
        filter={filter}
        measurePoints={measurePoints}
        measureMode={measureMode}
        dropWaypointMode={dropWaypointMode}
        offlineSelectMode={offlineSelectMode}
        offlineDraftBbox={offlineDraftBbox}
        flyToTarget={flyToTarget}
        rightDrawerOpen={Boolean(selectedStream || selectedProperty || fieldToolsOpen)}
        onViewportChange={handleViewportChange}
        onSelectStream={handleSelectStream}
        onSelectProperty={handleSelectProperty}
        onToggleLayer={handleToggleLayer}
        onMapClickAction={handleMapClickAction}
        onOfflineBboxSelect={handleOfflineBboxSelect}
      />

      <ModeSwitcherBar
        mapMode={mapMode}
        onChangeMapMode={setMapMode}
        baseLayer={baseLayer}
        onChangeBaseLayer={setBaseLayer}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        zoom={zoom}
        currentCenter={currentCenter}
        isFallback={gisFallback || usgsFallback}
        isOfflineSimulated={isOfflineSimulated}
        isBrowserOffline={isBrowserOffline}
        onToggleOfflineSimulated={handleToggleOfflineSimulated}
        streams={filteredStreamFeatures}
        measureMode={measureMode}
        measurePoints={measurePoints}
        measurePointsCount={measurePoints.length}
        measureDistanceMiles={measureDistanceMiles}
        onToggleMeasureMode={handleToggleMeasureMode}
        onUndoMeasurePoint={() => setMeasurePoints((prev) => prev.slice(0, -1))}
        onClearMeasure={() => {
          setMeasurePoints([]);
          setMeasureMode(false);
        }}
        onSelectSearchResult={handleSelectSearchResult}
        onFlyTo={handleFlyTo}
      />

      <BottomNavBar
        layersOpen={layersSheetOpen}
        filterOpen={filterOpen}
        waypointsOpen={fieldToolsOpen && fieldToolsTab === 'waypoints'}
        offlineOpen={fieldToolsOpen && fieldToolsTab === 'offline'}
        measureMode={measureMode}
        activeFilterCount={activeFilterCount}
        waypointCount={waypoints.length}
        hasCustomLayerSettings={hasCustomLayerSettings}
        onToggleLayers={handleToggleLayers}
        onToggleFilters={handleToggleFilters}
        onOpenWaypoints={handleOpenWaypoints}
        onToggleMeasure={handleToggleMeasureMode}
        onOpenOffline={handleOpenOffline}
      />

      <MapLayersSheet
        isOpen={layersSheetOpen}
        onClose={() => setLayersSheetOpen(false)}
        baseLayer={baseLayer}
        onChangeBaseLayer={setBaseLayer}
        mapMode={mapMode}
        onChangeMapMode={setMapMode}
        layerVisibility={layerVisibility}
        onChangeLayerVisibility={setLayerVisibility}
        zoom={zoom}
        currentCenter={currentCenter}
        activeCountySources={activeCountySources}
        countyCoverageAvailable={countyCoverageAvailable}
        onFlyTo={handleFlyTo}
        theme={theme}
      />

      <MapLegend
        mapMode={mapMode}
        zoom={zoom}
        visibleStreamCount={filteredStreamFeatures.length}
        totalStreamCount={streams.features.length}
        theme={theme}
        filterOpen={filterOpen || layersSheetOpen}
      />

      <FilterPanel
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        filter={filter}
        onChangeFilter={setFilter}
        visibleCount={filteredStreamFeatures.length}
        totalCount={streams.features.length}
        theme={theme}
        onFlyTo={handleFlyTo}
        layerVisibility={layerVisibility}
        onChangeLayerVisibility={setLayerVisibility}
        multiSpeciesFilter={multiSpeciesFilter}
        onChangeMultiSpeciesFilter={setMultiSpeciesFilter}
      />

      <StreamDetailDrawer
        stream={selectedStream}
        tapLocation={tapLocation}
        gauges={gauges}
        nearestGauge={selectedStreamNearestGauge?.gauge ?? null}
        nearestGaugeTrend={nearestGaugeTrend}
        loadingTrend={loadingTrend}
        boatingAccess={boatingAccess}
        crossings={crossings}
        troutTrails={troutTrails}
        multiSpeciesFilter={multiSpeciesFilter}
        onClose={() => setSelectedStream(null)}
        onDropWaypoint={handleDropWaypointFromStream}
        onDownloadStreamOffline={handleDownloadStreamOffline}
        onFlyTo={handleFlyTo}
        theme={theme}
      />

      <ParcelDetailCard
        property={selectedProperty}
        location={selectedPropertyLocation}
        onClose={() => {
          setSelectedProperty(null);
          setSelectedPropertyLocation(null);
        }}
        onDropWaypoint={handleDropWaypointFromProperty}
      />

      <FieldToolsDrawer
        isOpen={fieldToolsOpen}
        activeTab={fieldToolsTab}
        onChangeTab={setFieldToolsTab}
        onClose={() => setFieldToolsOpen(false)}
        waypoints={waypoints}
        waypointDraftSeed={waypointDraftSeed}
        onClearWaypointSeed={() => setWaypointDraftSeed(null)}
        mapCenter={[currentCenter.lng, currentCenter.lat]}
        dropWaypointMode={dropWaypointMode}
        onToggleDropWaypointMode={() => {
          setDropWaypointMode((prev) => {
            const next = !prev;
            if (next) {
              setMeasureMode(false);
              setOfflineSelectMode(false);
              setFieldToolsOpen(false);
            }
            return next;
          });
        }}
        onSaveWaypoint={handleSaveWaypoint}
        onDeleteWaypoint={handleDeleteWaypoint}
        onExportGpx={handleExportGpx}
        onExportJson={handleExportJson}
        offlineRegions={offlineRegions}
        currentBbox={viewportBbox}
        baseLayer={baseLayer}
        offlineSelectMode={offlineSelectMode}
        onToggleOfflineSelectMode={() => {
          setOfflineSelectMode((prev) => {
            const next = !prev;
            if (next) {
              setMeasureMode(false);
              setDropWaypointMode(false);
              setFieldToolsOpen(false);
            }
            return next;
          });
        }}
        offlineDraftBbox={offlineDraftBbox}
        offlineRegionNameSeed={offlineRegionNameSeed}
        onSetOfflineDraftBbox={setOfflineDraftBbox}
        onDownloadOfflineRegion={handleDownloadOfflineRegion}
        onDeleteOfflineRegion={handleDeleteOfflineRegion}
        isOfflineSimulated={isOfflineSimulated}
        onToggleOfflineSimulated={handleToggleOfflineSimulated}
        onFlyTo={handleFlyTo}
        onFlyToBbox={handleFlyToBbox}
        theme={theme}
      />
    </main>
  );
}

export default App;
