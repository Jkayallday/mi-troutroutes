import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  Crosshair,
  MapPin,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Trees,
  X,
} from 'lucide-react';
import {
  DEFAULT_LAYER_VISIBILITY,
  FO200_REGULATIONS,
  MICHIGAN_QUICK_HUBS,
} from '../../config/michiganData';
import {
  ALL_MULTI_SPECIES,
  getHotspotCountsBySpecies,
  MULTI_SPECIES_META,
  TACKLE_PREFERENCE_OPTIONS,
  WATERBODY_FILTER_OPTIONS,
} from '../../config/michiganMultiSpecies';
import type {
  LayerVisibilityState,
  MultiSpeciesFilterState,
  MultiSpeciesId,
  RegulationCode,
  StreamFilterState,
  TacklePreference,
  ThemeMode,
  WaterbodySizeFilter,
} from '../../types/trout';
import { getReadableTextOnHex } from '../../utils/colorContrast';

export interface FilterPanelProps {
  isOpen: boolean;
  onClose: () => void;
  filter: StreamFilterState;
  onChangeFilter: (next: StreamFilterState) => void;
  visibleCount: number;
  totalCount: number;
  theme?: ThemeMode;
  onFlyTo?: (lat: number, lng: number, zoom?: number) => void;
  layerVisibility?: LayerVisibilityState;
  onChangeLayerVisibility?: (next: LayerVisibilityState) => void;
  multiSpeciesFilter?: MultiSpeciesFilterState;
  onChangeMultiSpeciesFilter?: (next: MultiSpeciesFilterState) => void;
}

interface NormalizedHub {
  id: string;
  label: string;
  lat: number;
  lng: number;
  zoom: number;
}

const REG_CODES: RegulationCode[] = [
  'Type 1',
  'Type 2',
  'Type 3',
  'Type 4',
  'GR',
  'BTRA',
  'RA',
];

const RADIUS_OPTIONS: Array<{ label: string; value: number | null; id: string }> = [
  { label: '10 mi', value: 10, id: 'filter-radius-10' },
  { label: '25 mi', value: 25, id: 'filter-radius-25' },
  { label: '50 mi', value: 50, id: 'filter-radius-50' },
  { label: 'Any', value: null, id: 'filter-radius-any' },
];

const FALLBACK_ANCHORS: NormalizedHub[] = [
  { id: 'grayling', label: 'Grayling · Au Sable', lat: 44.6615, lng: -84.7145, zoom: 11 },
  { id: 'baldwin', label: 'Baldwin · Pere Marquette', lat: 43.9011, lng: -85.8517, zoom: 11 },
  { id: 'traverse', label: 'Traverse City · Boardman', lat: 44.7631, lng: -85.6206, zoom: 11 },
  { id: 'marquette', label: 'Marquette · Chocolay', lat: 46.5436, lng: -87.3954, zoom: 11 },
];

function toRegSlug(code: RegulationCode): string {
  return `filter-reg-${code.toLowerCase().replace(/\s+/g, '-')}`;
}

function normalizeQuickHubs(): NormalizedHub[] {
  const source: unknown = MICHIGAN_QUICK_HUBS;
  if (!Array.isArray(source) || source.length === 0) {
    return FALLBACK_ANCHORS;
  }
  const parsed: NormalizedHub[] = [];
  for (let i = 0; i < source.length; i += 1) {
    const item = source[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const lat = typeof item.lat === 'number' ? item.lat : Number(item.lat);
    const lng = typeof item.lng === 'number' ? item.lng : Number(item.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const label =
      (typeof item.label === 'string' && item.label) ||
      (typeof item.name === 'string' && item.name) ||
      (typeof item.shortLabel === 'string' && item.shortLabel) ||
      `Hub ${i + 1}`;
    const id =
      (typeof item.id === 'string' && item.id) ||
      label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const zoom = typeof item.zoom === 'number' && Number.isFinite(item.zoom) ? item.zoom : 11;
    parsed.push({ id, label, lat, lng, zoom });
  }
  return parsed.length > 0 ? parsed : FALLBACK_ANCHORS;
}

export const FilterPanel: React.FC<FilterPanelProps> = ({
  isOpen,
  onClose,
  filter,
  onChangeFilter,
  visibleCount,
  totalCount,
  theme = 'light',
  onFlyTo,
  layerVisibility,
  onChangeLayerVisibility,
  multiSpeciesFilter,
  onChangeMultiSpeciesFilter,
}) => {
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'denied'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const anchors = useMemo(() => normalizeQuickHubs(), []);

  if (!isOpen) {
    return null;
  }

  const toggleRegType = (code: RegulationCode) => {
    const exists = filter.regTypes.includes(code);
    const nextRegTypes = exists
      ? filter.regTypes.filter((c) => c !== code)
      : [...filter.regTypes, code];
    onChangeFilter({
      ...filter,
      regTypes: nextRegTypes,
    });
  };

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('denied');
      setGpsMessage('GPS unavailable in this browser. Pick a quick Michigan trout hub below.');
      return;
    }

    setGpsStatus('locating');
    setGpsMessage(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setGpsStatus('idle');
        setGpsMessage(null);
        onChangeFilter({
          ...filter,
          userLocation: { lat, lng, label: 'My GPS Location' },
          maxDistanceMiles: filter.maxDistanceMiles ?? 25,
        });
        onFlyTo?.(lat, lng, 10.5);
      },
      () => {
        setGpsStatus('denied');
        setGpsMessage(
          'Location permission blocked or unavailable. Choose an anchor town below to filter by distance.',
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  };

  const handleSelectAnchor = (hub: NormalizedHub) => {
    setGpsStatus('idle');
    setGpsMessage(null);
    onChangeFilter({
      ...filter,
      userLocation: { lat: hub.lat, lng: hub.lng, label: hub.label },
      maxDistanceMiles: filter.maxDistanceMiles ?? 25,
    });
    onFlyTo?.(hub.lat, hub.lng, hub.zoom);
  };

  const handleSelectRadius = (miles: number | null) => {
    if (miles === null) {
      onChangeFilter({
        ...filter,
        maxDistanceMiles: null,
      });
      return;
    }

    const fallbackAnchor = anchors[0];
    onChangeFilter({
      ...filter,
      maxDistanceMiles: miles,
      userLocation: filter.userLocation ?? {
        lat: fallbackAnchor.lat,
        lng: fallbackAnchor.lng,
        label: fallbackAnchor.label,
      },
    });
  };

  const handleResetAll = () => {
    setGpsStatus('idle');
    setGpsMessage(null);
    onChangeFilter({
      regTypes: [],
      blueRibbonOnly: false,
      publicAccessOnly: false,
      maxDistanceMiles: null,
      userLocation: null,
    });
  };

  const hasActiveFilters =
    filter.regTypes.length > 0 ||
    filter.blueRibbonOnly ||
    filter.publicAccessOnly ||
    filter.maxDistanceMiles !== null;

  return (
    <aside
      id="filter-panel"
      role="dialog"
      aria-label="Stream Filters"
      className="field-panel-solid fixed inset-x-2 bottom-2 z-40 flex max-h-[min(72vh,calc(100vh-var(--header-drawer-top,14rem)-0.5rem))] flex-col overflow-hidden rounded-2xl sm:inset-x-auto sm:top-[var(--header-drawer-top,11rem)] sm:bottom-auto sm:left-3 sm:max-h-[calc(100vh-var(--header-drawer-top,11rem)-0.75rem)] sm:w-[390px]"
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h2 className="text-sm font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
              Filter Trout Streams
            </h2>
            <p
              id="filter-count-summary"
              className="text-xs tabular-nums"
              style={{ color: 'var(--text-muted)' }}
            >
              Showing {visibleCount} of {totalCount} streams
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            id="filter-reset-btn"
            type="button"
            onClick={handleResetAll}
            disabled={!hasActiveFilters && !filter.userLocation}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-opacity disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            id="close-filters-btn"
            type="button"
            onClick={onClose}
            aria-label="Close stream filters"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="field-scroll flex-1 space-y-5 overflow-y-auto p-4">
        {/* Quality & Access Toggles */}
        <section aria-labelledby="filter-quality-heading" className="space-y-2">
          <h3
            id="filter-quality-heading"
            className="text-xs font-bold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Quality &amp; Public Access
          </h3>

          <label
            htmlFor="filter-blue-ribbon"
            className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors"
            style={{
              borderColor: filter.blueRibbonOnly
                ? 'var(--accent-river)'
                : 'var(--border-subtle)',
              backgroundColor: filter.blueRibbonOnly
                ? 'var(--bg-elevated)'
                : 'transparent',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Award className="h-4 w-4 shrink-0" style={{ color: '#0284c7' }} />
              <span>
                <span className="block text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Blue Ribbon Streams Only
                </span>
                <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                  Premier MDNR cold-water trout waters
                </span>
              </span>
            </span>
            <input
              id="filter-blue-ribbon"
              type="checkbox"
              checked={filter.blueRibbonOnly}
              onChange={(e) =>
                onChangeFilter({ ...filter, blueRibbonOnly: e.target.checked })
              }
              className="h-5 w-5 cursor-pointer accent-sky-600"
            />
          </label>

          <label
            htmlFor="filter-public-access"
            className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors"
            style={{
              borderColor: filter.publicAccessOnly
                ? 'var(--accent-primary)'
                : 'var(--border-subtle)',
              backgroundColor: filter.publicAccessOnly
                ? 'var(--bg-elevated)'
                : 'transparent',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Trees className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>
                <span className="block text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Public Land Access Only
                </span>
                <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                  State/National Forests, DNR access &amp; public crossings
                </span>
              </span>
            </span>
            <input
              id="filter-public-access"
              type="checkbox"
              checked={filter.publicAccessOnly}
              onChange={(e) =>
                onChangeFilter({ ...filter, publicAccessOnly: e.target.checked })
              }
              className="h-5 w-5 cursor-pointer accent-emerald-700"
            />
          </label>
        </section>

        {/* FO-200 Regulation Types */}
        <section aria-labelledby="filter-regs-heading" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3
              id="filter-regs-heading"
              className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              <Shield className="h-3.5 w-3.5" />
              DNR FO-200 Regulation Type
            </h3>
            {filter.regTypes.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeFilter({ ...filter, regTypes: [] })}
                className="text-xs font-semibold underline"
                style={{ color: 'var(--accent-river)' }}
              >
                Show all types
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            {REG_CODES.map((code) => {
              const rule = FO200_REGULATIONS[code];
              const isSelected = filter.regTypes.includes(code);
              const swatch = theme === 'dark' ? rule.darkColor : rule.color;
              const checkFg = isSelected ? getReadableTextOnHex(swatch) : 'var(--text-primary)';
              return (
                <button
                  key={code}
                  id={toRegSlug(code)}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggleRegType(code)}
                  className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors"
                  style={{
                    borderColor: isSelected ? swatch : 'var(--border-subtle)',
                    backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: swatch }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span
                        className="block truncate text-xs font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {rule.label}
                      </span>
                      <span
                        className="block truncate text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {rule.gearRestriction}
                      </span>
                    </span>
                  </span>
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border"
                    style={{
                      borderColor: isSelected ? swatch : 'var(--border-strong)',
                      backgroundColor: isSelected ? swatch : 'transparent',
                      color: checkFg,
                    }}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Proximity Filter */}
        <section aria-labelledby="filter-proximity-heading" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3
              id="filter-proximity-heading"
              className="flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              <MapPin className="h-3.5 w-3.5" />
              Distance Radius
            </h3>
            <button
              id="filter-gps-btn"
              type="button"
              onClick={handleUseGps}
              disabled={gpsStatus === 'locating'}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-white transition-opacity disabled:opacity-60"
              style={{ backgroundColor: 'var(--accent-primary-solid)' }}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {gpsStatus === 'locating' ? 'Locating…' : 'Use GPS'}
            </button>
          </div>

          {filter.userLocation && (
            <div
              className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                Anchor: {filter.userLocation.label}
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeFilter({
                    ...filter,
                    userLocation: null,
                    maxDistanceMiles: null,
                  })
                }
                className="ml-2 shrink-0 text-xs font-semibold underline"
                style={{ color: 'var(--text-muted)' }}
              >
                Clear
              </button>
            </div>
          )}

          {gpsMessage && (
            <div
              className="rounded-lg border px-3 py-2 text-xs font-medium"
              style={{
                borderColor: 'var(--accent-amber)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              {gpsMessage}
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Distance radius pills">
            {RADIUS_OPTIONS.map((opt) => {
              const active = filter.maxDistanceMiles === opt.value;
              return (
                <button
                  key={opt.id}
                  id={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectRadius(opt.value)}
                  className="min-h-[38px] rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent-primary-solid)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-primary-solid)' : 'var(--bg-elevated)',
                    color: active ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <p className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              Quick Michigan anchor hubs (great when GPS is unavailable):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {anchors.map((hub) => {
                const isActive = filter.userLocation?.label === hub.label;
                return (
                  <button
                    key={hub.id}
                    id={`filter-anchor-${hub.id}`}
                    type="button"
                    onClick={() => handleSelectAnchor(hub)}
                    className="rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors"
                    style={{
                      borderColor: isActive ? 'var(--accent-river)' : 'var(--border-subtle)',
                      backgroundColor: isActive ? 'var(--bg-elevated)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {hub.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Multi-Species Bonus Mode (Pike, Bass, Catfish, Perch, Crappie) */}
        {multiSpeciesFilter && onChangeMultiSpeciesFilter && (
          <section
            id="filter-multispecies-section"
            aria-labelledby="filter-multispecies-heading"
            className="space-y-2 border-t pt-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3
                  id="filter-multispecies-heading"
                  className="text-xs font-extrabold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Multi-Species Bonus Mode
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Trout stays primary — toggle bonus river species &amp; trophy pike spots
                </p>
              </div>
              <button
                id="filter-multispecies-toggle"
                type="button"
                aria-pressed={multiSpeciesFilter.enabled}
                onClick={() => {
                  const nextEnabled = !multiSpeciesFilter.enabled;
                  onChangeMultiSpeciesFilter({
                    ...multiSpeciesFilter,
                    enabled: nextEnabled,
                  });
                  if (layerVisibility && onChangeLayerVisibility) {
                    onChangeLayerVisibility({
                      ...layerVisibility,
                      multiSpeciesHotspots: nextEnabled,
                    });
                  }
                }}
                className="shrink-0 rounded-lg border px-2.5 py-1 text-xs font-extrabold transition-colors"
                style={{
                  borderColor: multiSpeciesFilter.enabled
                    ? 'var(--accent-primary-solid)'
                    : 'var(--border-subtle)',
                  backgroundColor: multiSpeciesFilter.enabled
                    ? 'var(--accent-primary-solid)'
                    : 'var(--bg-elevated)',
                  color: multiSpeciesFilter.enabled ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                {multiSpeciesFilter.enabled ? 'ON' : 'OFF'}
              </button>
            </div>

            {multiSpeciesFilter.enabled && (() => {
              const speciesCounts = getHotspotCountsBySpecies(
                multiSpeciesFilter.waterbodyFilter ?? 'all',
                multiSpeciesFilter.trophyPikeOnly,
              );
              return (
                <div className="space-y-2.5">
                  {/* Waterbody Type Filter (All Waters / Hidden Creeks & Sloughs / Major Rivers) */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Waterbody Type (34 MI Hotspots)
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1"
                      role="group"
                      aria-label="Multi-Species Waterbody Filter"
                    >
                      {WATERBODY_FILTER_OPTIONS.map((opt) => {
                        const active = (multiSpeciesFilter.waterbodyFilter ?? 'all') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            id={`filter-waterbody-${opt.id}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onChangeMultiSpeciesFilter({
                                ...multiSpeciesFilter,
                                waterbodyFilter: opt.id as WaterbodySizeFilter,
                              })
                            }
                            className="min-h-[30px] rounded-lg border px-1.5 py-1 text-[11px] font-bold transition-colors"
                            style={{
                              borderColor: active ? 'var(--accent-primary-solid)' : 'var(--border-subtle)',
                              backgroundColor: active ? 'var(--accent-primary-solid)' : 'var(--bg-elevated)',
                              color: active ? '#ffffff' : 'var(--text-secondary)',
                            }}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Individual Species Hotspot Toggles with live counts */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        Species Hotspots
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() =>
                            onChangeMultiSpeciesFilter({
                              ...multiSpeciesFilter,
                              species: [...ALL_MULTI_SPECIES],
                            })
                          }
                          style={{ color: 'var(--accent-river)' }}
                        >
                          All
                        </button>
                        <span style={{ color: 'var(--text-muted)' }}>·</span>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeMultiSpeciesFilter({
                              ...multiSpeciesFilter,
                              species: [],
                            })
                          }
                          style={{ color: 'var(--text-muted)' }}
                        >
                          None
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Bonus Fish Species">
                      {ALL_MULTI_SPECIES.map((spId: MultiSpeciesId) => {
                        const meta = MULTI_SPECIES_META[spId];
                        const active = multiSpeciesFilter.species.includes(spId);
                        const chipBg = theme === 'dark' ? meta.darkColor : meta.color;
                        return (
                          <button
                            key={spId}
                            id={`filter-species-${spId}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              const exists = multiSpeciesFilter.species.includes(spId);
                              const nextSpecies = exists
                                ? multiSpeciesFilter.species.filter((s) => s !== spId)
                                : [...multiSpeciesFilter.species, spId];
                              onChangeMultiSpeciesFilter({
                                ...multiSpeciesFilter,
                                species: nextSpecies,
                              });
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 text-xs font-bold transition-colors"
                            style={{
                              borderColor: active ? chipBg : 'var(--border-subtle)',
                              backgroundColor: active ? chipBg : 'var(--bg-elevated)',
                              color: active ? getReadableTextOnHex(chipBg) : 'var(--text-secondary)',
                            }}
                          >
                            <span>{meta.shortLabel}</span>
                            <span className="text-[10px] opacity-80">({speciesCounts[spId]})</span>
                            {active && <Check className="h-3 w-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tackle / Bait Mode Selector */}
                  <div className="space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Tackle &amp; Bait Preference
                    </div>
                    <div
                      className="grid grid-cols-4 gap-1"
                      role="group"
                      aria-label="Tackle and Bait Preference"
                    >
                      {TACKLE_PREFERENCE_OPTIONS.map((opt) => {
                        const active = (multiSpeciesFilter.tacklePreference ?? 'all') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            id={`filter-tackle-${opt.id}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              onChangeMultiSpeciesFilter({
                                ...multiSpeciesFilter,
                                tacklePreference: opt.id as TacklePreference,
                              })
                            }
                            className="min-h-[30px] rounded-lg border px-1.5 py-1 text-[11px] font-bold transition-colors"
                            style={{
                              borderColor: active ? '#0f766e' : 'var(--border-subtle)',
                              backgroundColor: active ? '#0f766e' : 'var(--bg-elevated)',
                              color: active ? '#ffffff' : 'var(--text-secondary)',
                            }}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    id="filter-trophy-pike-only"
                    type="button"
                    aria-pressed={multiSpeciesFilter.trophyPikeOnly}
                    onClick={() =>
                      onChangeMultiSpeciesFilter({
                        ...multiSpeciesFilter,
                        trophyPikeOnly: !multiSpeciesFilter.trophyPikeOnly,
                        species: multiSpeciesFilter.species.includes('pike')
                          ? multiSpeciesFilter.species
                          : [...multiSpeciesFilter.species, 'pike'],
                      })
                    }
                    className="flex min-h-[36px] w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors"
                    style={{
                      borderColor: multiSpeciesFilter.trophyPikeOnly
                        ? '#15803d'
                        : 'var(--border-subtle)',
                      backgroundColor: multiSpeciesFilter.trophyPikeOnly
                        ? '#14532d'
                        : 'var(--bg-elevated)',
                      color: multiSpeciesFilter.trophyPikeOnly ? '#facc15' : 'var(--text-primary)',
                    }}
                  >
                    <span>★ Trophy Pike Waters Only (36&quot;–48&quot; Master Angler)</span>
                    {multiSpeciesFilter.trophyPikeOnly && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                </div>
              );
            })()}
          </section>
        )}

        {/* Map Overlays / Declutter Toggles */}
        {layerVisibility && onChangeLayerVisibility && (
          <section aria-labelledby="filter-overlays-heading" className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <h3
                id="filter-overlays-heading"
                className="text-xs font-extrabold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Map Overlays (Declutter)
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  id="filter-declutter-pins-btn"
                  type="button"
                  onClick={() =>
                    onChangeLayerVisibility({
                      ...layerVisibility,
                      boatingAccess: false,
                      crossings: false,
                      gauges: false,
                      troutTrails: false,
                      flyShops: false,
                      coldFeedersAndDams: false,
                    })
                  }
                  className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Hide Pins
                </button>
                <button
                  id="filter-reset-overlays-btn"
                  type="button"
                  onClick={() => onChangeLayerVisibility({ ...DEFAULT_LAYER_VISIBILITY })}
                  className="rounded-md border px-2 py-0.5 text-[11px] font-bold"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Defaults
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { key: 'boatingAccess', label: 'Boat Launches' },
                  { key: 'crossings', label: 'Access Crossings' },
                  { key: 'gauges', label: 'USGS Gauges' },
                  { key: 'publicLands', label: 'Public Lands' },
                  { key: 'commercialForest', label: 'CFA Foot Access' },
                  { key: 'privateParcels', label: 'Property Parcels' },
                  { key: 'flyShops', label: 'Fly & Bait Shops' },
                  { key: 'coldFeedersAndDams', label: 'Dams & Feeders' },
                  { key: 'troutTrails', label: 'Trout Trails' },
                  { key: 'waypoints', label: 'My Waypoints' },
                ] as Array<{ key: keyof LayerVisibilityState; label: string }>
              ).map(({ key, label }) => {
                const active = Boolean(layerVisibility[key]);
                return (
                  <button
                    key={key}
                    id={`filter-overlay-${key}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      onChangeLayerVisibility({
                        ...layerVisibility,
                        [key]: !active,
                      })
                    }
                    className="flex min-h-[34px] items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1 text-left text-xs font-semibold transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent-primary-solid)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-primary-solid)' : 'var(--bg-elevated)',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="truncate">{label}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
};

export default FilterPanel;
