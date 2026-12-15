import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers } from 'lucide-react';
import {
  FO200_REGULATIONS,
  PUBLIC_LAND_COLORS,
  QUALITY_TIER_COLORS,
} from '../../config/michiganData';
import type { MapMode, RegulationCode, ThemeMode } from '../../types/trout';

export interface MapLegendProps {
  mapMode: MapMode;
  zoom: number;
  visibleStreamCount: number;
  totalStreamCount?: number;
  theme?: ThemeMode;
  filterOpen?: boolean;
}

const REG_ORDER: RegulationCode[] = [
  'Type 1',
  'Type 2',
  'Type 3',
  'Type 4',
  'GR',
  'BTRA',
  'RA',
];

function extractColor(entry: unknown, fallback: string, theme: ThemeMode = 'light'): string {
  if (typeof entry === 'string' && entry.length > 0) {
    return entry;
  }
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    if (theme === 'dark' && typeof obj.darkColor === 'string') return obj.darkColor;
    if (typeof obj.color === 'string') return obj.color;
    if (typeof obj.fill === 'string') return obj.fill;
    if (typeof obj.stroke === 'string') return obj.stroke;
    if (typeof obj.hex === 'string') return obj.hex;
  }
  return fallback;
}

export const MapLegend: React.FC<MapLegendProps> = ({
  mapMode,
  zoom,
  visibleStreamCount,
  totalStreamCount,
  theme = 'light',
  filterOpen = false,
}) => {
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false,
  );

  const tierColors = useMemo(() => {
    const raw = QUALITY_TIER_COLORS as unknown as Record<string, unknown>;
    return {
      blueRibbon: extractColor(raw?.blue_ribbon, '#0369a1', theme),
      troutTrail: extractColor(raw?.trout_trail, '#b45309', theme),
      designated: extractColor(raw?.designated, '#0f766e', theme),
    };
  }, [theme]);

  const landColors = useMemo(() => {
    const raw = PUBLIC_LAND_COLORS as unknown as Record<string, unknown>;
    return {
      stateForest: extractColor(raw?.state_forest, '#15803d', theme),
      nationalForest: extractColor(raw?.national_forest, '#047857', theme),
      stateParkGame: extractColor(raw?.state_park_game, '#65a30d', theme),
      commercialForest: extractColor(raw?.commercial_forest, '#b45309', theme),
      localConservancy: extractColor(raw?.local_conservancy, '#0f766e', theme),
    };
  }, [theme]);

  const modeTitle =
    mapMode === 'guide'
      ? 'Guide Tiers'
      : mapMode === 'access'
        ? 'Public Access'
        : 'FO-200 Rules';

  const inlineDots =
    mapMode === 'guide'
      ? [tierColors.blueRibbon, tierColors.troutTrail, tierColors.designated]
      : mapMode === 'access'
        ? ['#059669', landColors.stateForest, landColors.commercialForest, '#dc2626']
        : REG_ORDER.slice(0, 5).map((code) =>
            theme === 'dark'
              ? FO200_REGULATIONS[code].darkColor
              : FO200_REGULATIONS[code].color,
          );

  return (
    <section
      id="map-legend"
      aria-label="Map Legend"
      className={`field-panel fixed bottom-[72px] z-20 max-w-[calc(100vw-5.5rem)] rounded-xl sm:max-w-xs ${
        filterOpen
          ? 'hidden sm:block sm:bottom-[76px] sm:left-[414px] xl:bottom-3'
          : 'left-3 sm:bottom-3'
      }`}
    >
      <button
        id="map-legend-toggle"
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-controls="map-legend-body"
        className="flex min-h-[38px] w-full items-center justify-between gap-2.5 px-3 py-1.5 text-left"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Layers className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {modeTitle}
          </span>
          <span className="flex items-center gap-1" aria-hidden="true">
            {inlineDots.map((hex, i) => (
              <span
                key={`${hex}-${i}`}
                className="h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: hex }}
              />
            ))}
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums">
          <span
            id="visible-stream-count"
            className="rounded-md px-1.5 py-0.5 font-bold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
            title={
              typeof totalStreamCount === 'number'
                ? `${visibleStreamCount} visible of ${totalStreamCount} loaded`
                : `${visibleStreamCount} visible streams`
            }
          >
            {visibleStreamCount} streams
          </span>
          <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
            Z{zoom.toFixed(1)}
          </span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
          ) : (
            <ChevronUp className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
          )}
        </span>
      </button>

      {expanded && (
        <div
          id="map-legend-body"
          className="space-y-2 border-t px-3 py-2.5 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {mapMode === 'guide' && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-5 shrink-0 rounded-full"
                  style={{ backgroundColor: tierColors.blueRibbon }}
                />
                <span className="font-medium">Blue Ribbon Trout Stream</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="h-1.5 w-5 shrink-0 rounded-full"
                  style={{ backgroundColor: tierColors.troutTrail }}
                />
                <span className="font-medium">Trout Trail Reach / Water</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="h-1 w-5 shrink-0 rounded-full"
                  style={{ backgroundColor: tierColors.designated }}
                />
                <span className="font-medium">Designated Trout Stream</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: tierColors.blueRibbon,
                    boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.45)',
                  }}
                />
                <span style={{ color: 'var(--text-secondary)' }}>Public Access Corridor Halo</span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm border"
                    style={{
                      backgroundColor: landColors.stateForest,
                      opacity: 0.65,
                      borderColor: landColors.stateForest,
                    }}
                  />
                  <span>Public Land (Z11+)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{
                      backgroundColor: 'rgba(180, 83, 9, 0.25)',
                      border: `1.5px dashed ${landColors.commercialForest}`,
                    }}
                  />
                  <span>CFA Foot (Z11+)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-3.5 shrink-0"
                    style={{ backgroundColor: 'var(--parcel-private-stroke)' }}
                  />
                  <span>Parcel Line (Z13+)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white"
                    style={{ backgroundColor: '#0284c7' }}
                  />
                  <span>USGS Gauge</span>
                </div>
              </div>
            </div>
          )}

          {mapMode === 'access' && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: '#059669',
                    boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.35)',
                  }}
                />
                <span className="font-medium">Public Access Stream Corridor</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-1 w-5 shrink-0 rounded-full" style={{ backgroundColor: '#64748b' }} />
                <span className="font-medium">Limited / Unverified Corridor</span>
              </div>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: landColors.stateForest, opacity: 0.7 }}
                  />
                  <span>State Forest</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: landColors.nationalForest, opacity: 0.7 }}
                  />
                  <span>National Forest</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{
                      backgroundColor: 'rgba(180, 83, 9, 0.3)',
                      border: `1.5px dashed ${landColors.commercialForest}`,
                    }}
                  />
                  <span>Commercial Forest</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-0.5 w-3.5 shrink-0"
                    style={{ backgroundColor: 'var(--parcel-private-stroke)' }}
                  />
                  <span>Private Parcel</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: landColors.stateParkGame, opacity: 0.7 }}
                  />
                  <span>State Park / Game</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white"
                    style={{ backgroundColor: '#16a34a' }}
                  />
                  <span>DNR Boat Launch</span>
                </div>
              </div>
              <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-500" />
                <span>Crossings Z10.5+ · Public/CFA Z11+ · Parcels Z13+</span>
              </div>
            </div>
          )}

          {mapMode === 'regulations' && (
            <div className="grid grid-cols-2 gap-1.5">
              {REG_ORDER.map((code) => {
                const rule = FO200_REGULATIONS[code];
                const color = theme === 'dark' ? rule.darkColor : rule.color;
                return (
                  <div
                    key={code}
                    className="flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-[11px]"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate font-semibold" title={rule.label}>
                      {rule.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default MapLegend;
