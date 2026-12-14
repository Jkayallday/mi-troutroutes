import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Compass,
  Download,
  MapPin,
  Moon,
  Navigation,
  Ruler,
  Search,
  SlidersHorizontal,
  Sun,
  Undo2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { FO200_REGULATIONS, MICHIGAN_QUICK_HUBS } from '../../config/michiganData';
import { computePolylineMiles } from '../../services/gis/spatialUtils';
import { getReadableTextOnHex } from '../../utils/colorContrast';
import type {
  BaseLayerId,
  GeoJsonFeature,
  MapMode,
  StreamFeatureProperties,
  ThemeMode,
} from '../../types/trout';

export interface ModeSwitcherBarProps {
  mapMode: MapMode;
  onChangeMapMode: (mode: MapMode) => void;
  baseLayer: BaseLayerId;
  onChangeBaseLayer: (layer: BaseLayerId) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  zoom: number;
  currentCenter?: { lat: number; lng: number };
  isFallback: boolean;
  isOfflineSimulated: boolean;
  isBrowserOffline?: boolean;
  onToggleOfflineSimulated: () => void;
  streams: GeoJsonFeature<StreamFeatureProperties>[];
  activeFilterCount: number;
  waypointCount: number;
  measureMode: boolean;
  measurePoints?: [number, number][];
  measurePointsCount?: number;
  measureDistanceMiles?: number;
  onToggleMeasureMode: () => void;
  onUndoMeasurePoint: () => void;
  onClearMeasure: () => void;
  onOpenFilters: () => void;
  onOpenWaypoints: () => void;
  onOpenOffline: () => void;
  onSelectSearchResult: (stream: GeoJsonFeature<StreamFeatureProperties>) => void;
  onFlyTo: (lat: number, lng: number, zoom: number) => void;
}

interface QuickHubItem {
  id: string;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}

const FALLBACK_HUBS: QuickHubItem[] = [
  { id: 'grayling', label: 'Grayling · Au Sable', lat: 44.6615, lng: -84.7145, zoom: 11.5 },
  { id: 'baldwin', label: 'Baldwin · Pere Marquette', lat: 43.9011, lng: -85.8517, zoom: 11.5 },
  { id: 'mesick', label: 'Mesick · Manistee', lat: 44.405, lng: -85.713, zoom: 11.5 },
  { id: 'marquette', label: 'Marquette · Chocolay', lat: 46.489, lng: -87.311, zoom: 11.5 },
];

function normalizeQuickHubs(): QuickHubItem[] {
  const source: unknown = MICHIGAN_QUICK_HUBS;
  if (!Array.isArray(source) || source.length === 0) {
    return FALLBACK_HUBS;
  }
  const list: QuickHubItem[] = [];
  for (let i = 0; i < source.length; i += 1) {
    const raw = source[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') continue;
    const lat = typeof raw.lat === 'number' ? raw.lat : Number(raw.lat);
    const lng = typeof raw.lng === 'number' ? raw.lng : Number(raw.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const label =
      (typeof raw.label === 'string' && raw.label) ||
      (typeof raw.name === 'string' && raw.name) ||
      (typeof raw.shortLabel === 'string' && raw.shortLabel) ||
      `Hub ${i + 1}`;
    const id =
      (typeof raw.id === 'string' && raw.id) ||
      label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const zoom = typeof raw.zoom === 'number' && Number.isFinite(raw.zoom) ? raw.zoom : 11.5;
    list.push({ id, label, lat, lng, zoom });
  }
  return list.length > 0 ? list : FALLBACK_HUBS;
}

const MODES: Array<{ id: MapMode; domId: string; label: string }> = [
  { id: 'guide', domId: 'mode-guide', label: 'Guide' },
  { id: 'access', domId: 'mode-access', label: 'Access' },
  { id: 'regulations', domId: 'mode-regulations', label: 'Regulations' },
];

const BASEMAPS: Array<{ id: BaseLayerId; domId: string; label: string }> = [
  { id: 'topo', domId: 'basemap-topo', label: 'Topo' },
  { id: 'satellite', domId: 'basemap-satellite', label: 'Satellite' },
  { id: 'outdoors', domId: 'basemap-outdoors', label: 'Outdoors' },
];

export const ModeSwitcherBar: React.FC<ModeSwitcherBarProps> = ({
  mapMode,
  onChangeMapMode,
  baseLayer,
  onChangeBaseLayer,
  theme,
  onToggleTheme,
  zoom,
  currentCenter,
  isFallback,
  isOfflineSimulated,
  isBrowserOffline = false,
  onToggleOfflineSimulated,
  streams,
  activeFilterCount,
  waypointCount,
  measureMode,
  measurePoints,
  measurePointsCount,
  measureDistanceMiles,
  onToggleMeasureMode,
  onUndoMeasurePoint,
  onClearMeasure,
  onOpenFilters,
  onOpenWaypoints,
  onOpenOffline,
  onSelectSearchResult,
  onFlyTo,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateHeaderBounds = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) {
        const topPx = Math.ceil(rect.bottom) + 8;
        document.documentElement.style.setProperty('--header-drawer-top', `${topPx}px`);
      }
    };

    updateHeaderBounds();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updateHeaderBounds);
      observer.observe(el);
    }
    window.addEventListener('resize', updateHeaderBounds);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateHeaderBounds);
      document.documentElement.style.removeProperty('--header-drawer-top');
    };
  }, [isFallback, mapMode, zoom, measureMode]);

  const quickHubs = useMemo(() => normalizeQuickHubs(), []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const matches: GeoJsonFeature<StreamFeatureProperties>[] = [];
    for (const feat of streams) {
      const p = feat.properties;
      const hay = `${p.name} ${p.watershed} ${p.regCode} ${p.huc8}`.toLowerCase();
      if (!hay.includes(q)) continue;
      // Deduplicate identical name + watershed + regCode reaches to keep search clean
      const dedupeKey = `${p.name}|${p.watershed}|${p.regCode}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      matches.push(feat);
      if (matches.length >= 8) break;
    }
    return matches;
  }, [streams, searchQuery]);

  const resolvedMeasureCount = measurePointsCount ?? measurePoints?.length ?? 0;
  const resolvedMeasureMiles = useMemo(() => {
    if (typeof measureDistanceMiles === 'number') {
      return measureDistanceMiles;
    }
    if (measurePoints && measurePoints.length >= 2) {
      return computePolylineMiles(measurePoints);
    }
    return 0;
  }, [measureDistanceMiles, measurePoints]);

  const effectiveOffline = isOfflineSimulated || isBrowserOffline;

  const handleSelectResult = (feat: GeoJsonFeature<StreamFeatureProperties>) => {
    onSelectSearchResult(feat);
    setSearchQuery('');
    setSearchFocused(false);
    searchInputRef.current?.blur();
  };

  const handleZoomTo11 = () => {
    const targetLat = currentCenter?.lat ?? 44.6615;
    const targetLng = currentCenter?.lng ?? -84.7145;
    onFlyTo(targetLat, targetLng, 11.5);
  };

  return (
    <header
      ref={headerRef}
      className="pointer-events-none fixed inset-x-2 top-2 z-50 flex flex-col gap-1.5 sm:inset-x-3 sm:top-3"
    >
      {/* Main Floating Bar */}
      <div className="field-panel pointer-events-auto rounded-2xl px-2.5 py-2 sm:px-3.5 sm:py-2.5">
        {/* Top Row: Brand, Search, Field Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
              style={{ backgroundColor: 'var(--accent-primary-solid)' }}
              aria-hidden="true"
            >
              <Compass className="h-4 w-4" />
            </div>
            <h1
              className="text-sm font-extrabold tracking-tight sm:text-base"
              style={{ color: 'var(--text-primary)' }}
            >
              MI TroutRoutes
            </h1>
          </div>

          {/* Search Box */}
          <div className="relative order-3 w-full sm:order-2 sm:max-w-xs sm:flex-1 md:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              ref={searchInputRef}
              id="stream-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => {
                setTimeout(() => setSearchFocused(false), 180);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  setSearchFocused(false);
                } else if (e.key === 'Enter' && searchResults.length > 0) {
                  handleSelectResult(searchResults[0]);
                }
              }}
              placeholder="Search rivers, watersheds, Type 1–4, GR…"
              aria-label="Search Michigan trout streams"
              className="min-h-[36px] w-full rounded-xl border py-1.5 pr-8 pl-8 text-xs font-medium outline-none sm:text-sm"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Live Search Dropdown */}
            {searchFocused && searchQuery.trim().length > 0 && (
              <div
                id="stream-search-results"
                role="listbox"
                className="field-panel-solid field-scroll absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-xl p-1"
              >
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    No matching loaded streams. Pan/zoom or pick a quick hub.
                  </div>
                ) : (
                  searchResults.map((feat) => {
                    const p = feat.properties;
                    const reg = FO200_REGULATIONS[p.regCode];
                    const badgeColor = theme === 'dark' ? reg.darkColor : reg.color;
                    const badgeTextColor = getReadableTextOnHex(badgeColor);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="option"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectResult(feat)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:opacity-90"
                        style={{ backgroundColor: 'transparent' }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="truncate text-xs font-bold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {p.name}
                            </span>
                            {p.isBlueRibbon && (
                              <Award
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: '#0284c7' }}
                                aria-label="Blue Ribbon"
                              />
                            )}
                          </div>
                          <div
                            className="truncate text-[11px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {p.watershed} Watershed · {p.lengthKm.toFixed(1)} km
                          </div>
                        </div>
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: badgeColor, color: badgeTextColor }}
                        >
                          {p.regCode}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Action Toolbar */}
          <div className="order-2 flex items-center gap-1 sm:order-3 sm:gap-1.5">
            <button
              id="open-filters-btn"
              type="button"
              onClick={onOpenFilters}
              aria-label={`Filters (${activeFilterCount} active)`}
              className="relative inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1 text-xs font-bold transition-colors sm:px-2.5"
              style={{
                borderColor:
                  activeFilterCount > 0 ? 'var(--accent-primary-solid)' : 'var(--border-subtle)',
                backgroundColor:
                  activeFilterCount > 0 ? 'var(--accent-primary-solid)' : 'var(--bg-elevated)',
                color: activeFilterCount > 0 ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Filters</span>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-white/25 px-1.5 py-0.2 text-[10px] tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <button
              id="open-waypoints-btn"
              type="button"
              onClick={onOpenWaypoints}
              aria-label={`Waypoints (${waypointCount} saved)`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1 text-xs font-bold transition-colors sm:px-2.5"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--accent-amber)' }} />
              <span className="hidden md:inline">Waypoints</span>
              <span
                className="rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface-solid)',
                  color: 'var(--text-primary)',
                }}
              >
                {waypointCount}
              </span>
            </button>

            <button
              id="toggle-measure-btn"
              type="button"
              aria-pressed={measureMode}
              onClick={onToggleMeasureMode}
              aria-label="Toggle river distance measurement tool"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1 text-xs font-bold transition-colors sm:px-2.5"
              style={{
                borderColor: measureMode ? 'var(--accent-amber-solid)' : 'var(--border-subtle)',
                backgroundColor: measureMode ? 'var(--accent-amber-solid)' : 'var(--bg-elevated)',
                color: measureMode ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              <Ruler className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Measure</span>
            </button>

            <button
              id="open-offline-btn"
              type="button"
              onClick={onOpenOffline}
              aria-label="Offline regions and downloads"
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1 text-xs font-bold transition-colors sm:px-2.5"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <Download className="h-3.5 w-3.5" style={{ color: 'var(--accent-river)' }} />
              <span className="hidden lg:inline">Offline</span>
            </button>

            <button
              id="offline-mode-toggle"
              type="button"
              aria-pressed={effectiveOffline}
              onClick={onToggleOfflineSimulated}
              title={
                effectiveOffline
                  ? 'Offline field mode active (click to switch to Online)'
                  : 'Online (click to simulate Offline Field Mode)'
              }
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border px-2 py-1 text-xs font-bold transition-colors"
              style={{
                borderColor: effectiveOffline ? 'var(--accent-amber-solid)' : 'var(--accent-primary)',
                backgroundColor: effectiveOffline ? 'var(--accent-amber-solid)' : 'var(--bg-elevated)',
                color: effectiveOffline ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              {effectiveOffline ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              )}
              <span className="hidden sm:inline">{effectiveOffline ? 'Offline' : 'Online'}</span>
            </button>

            <button
              id="theme-toggle"
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} outdoor theme`}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Bottom Row: Segmented Mode Switcher + Basemap Pills + Quick Hubs */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {/* Mutually Exclusive 3-Button Map Mode Bar */}
          <div
            role="group"
            aria-label="Map Mode"
            className="inline-flex rounded-xl border p-0.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            {MODES.map((m) => {
              const active = mapMode === m.id;
              return (
                <button
                  key={m.id}
                  id={m.domId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeMapMode(m.id)}
                  className="min-h-[32px] rounded-lg px-2 py-1 text-xs font-bold transition-colors sm:px-2.5"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary-solid)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {/* Base Layer Pills */}
          <div
            role="group"
            aria-label="Base Map Layer"
            className="inline-flex rounded-xl border p-0.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            {BASEMAPS.map((b) => {
              const active = baseLayer === b.id;
              return (
                <button
                  key={b.id}
                  id={b.domId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeBaseLayer(b.id)}
                  className="min-h-[32px] rounded-lg px-2 py-1 text-xs font-bold transition-colors sm:px-2.5"
                  style={{
                    backgroundColor: active ? 'var(--accent-river-solid)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {b.label}
                </button>
              );
            })}
          </div>

          {/* Quick Michigan Trout Hubs */}
          <div
            className="field-scroll flex w-full items-center gap-1 overflow-x-auto pb-0.5 xl:w-auto"
            aria-label="Quick Trout Watershed Hubs"
          >
            {quickHubs.map((hub) => (
              <button
                key={hub.id}
                id={`hub-${hub.id}`}
                type="button"
                onClick={() => onFlyTo(hub.lat, hub.lng, hub.zoom)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-solid)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Navigation className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
                {hub.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Measure Distance Banner */}
      {measureMode && (
        <div
          id="measure-banner"
          className="field-panel-solid pointer-events-auto flex flex-wrap items-center justify-between gap-2 self-start rounded-xl px-3 py-2 text-xs"
          style={{ borderColor: 'var(--accent-amber)' }}
        >
          <div className="flex items-center gap-2">
            <Ruler className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-amber)' }} />
            <span className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {resolvedMeasureMiles < 0.2 && resolvedMeasureMiles > 0
                ? `${Math.round(resolvedMeasureMiles * 5280)} ft`
                : `${resolvedMeasureMiles.toFixed(2)} mi`}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              ({resolvedMeasureCount} {resolvedMeasureCount === 1 ? 'point' : 'points'} — tap map to
              measure)
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              id="measure-undo-btn"
              type="button"
              onClick={onUndoMeasurePoint}
              disabled={resolvedMeasureCount === 0}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-40"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <Undo2 className="h-3 w-3" />
              Undo
            </button>
            <button
              id="measure-clear-btn"
              type="button"
              onClick={onClearMeasure}
              disabled={resolvedMeasureCount === 0}
              className="rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-40"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              Clear
            </button>
            <button
              type="button"
              onClick={onToggleMeasureMode}
              className="rounded-lg px-2 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--accent-primary-solid)' }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Conditional Warning Banners */}
      <div className="flex flex-wrap items-center gap-1.5">
        {isFallback && (
          <div
            id="fallback-status-banner"
            role="status"
            className="field-panel-solid pointer-events-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold"
            style={{
              borderColor: 'var(--accent-amber)',
              color: 'var(--text-primary)',
            }}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-amber)' }} />
            <span>Fallback snapshot active (upstream GIS/USGS unavailable)</span>
          </div>
        )}

        {mapMode === 'access' && zoom < 11 && (
          <div
            id="access-zoom-gate-banner"
            role="status"
            className="field-panel-solid pointer-events-auto flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold"
            style={{
              borderColor: 'var(--accent-river)',
              color: 'var(--text-primary)',
            }}
          >
            <span>Public land parcels load at Zoom 11+</span>
            <button
              id="zoom-to-11-btn"
              type="button"
              onClick={handleZoomTo11}
              className="rounded-lg px-2 py-0.5 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--accent-river-solid)' }}
            >
              Zoom to 11.5
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default ModeSwitcherBar;
