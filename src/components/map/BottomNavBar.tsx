import React from 'react';
import {
  Download,
  Layers,
  MapPin,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';

export interface BottomNavBarProps {
  layersOpen: boolean;
  filterOpen: boolean;
  waypointsOpen: boolean;
  offlineOpen: boolean;
  measureMode: boolean;
  activeFilterCount: number;
  waypointCount: number;
  hasCustomLayerSettings?: boolean;
  onToggleLayers: () => void;
  onToggleFilters: () => void;
  onOpenWaypoints: () => void;
  onToggleMeasure: () => void;
  onOpenOffline: () => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  layersOpen,
  filterOpen,
  waypointsOpen,
  offlineOpen,
  measureMode,
  activeFilterCount,
  waypointCount,
  hasCustomLayerSettings = false,
  onToggleLayers,
  onToggleFilters,
  onOpenWaypoints,
  onToggleMeasure,
  onOpenOffline,
}) => {
  return (
    <nav
      id="bottom-nav-bar"
      aria-label="Field navigation tools"
      className="tr-dock fixed inset-x-0 bottom-0 z-30 flex min-h-[56px] items-center justify-around border-t px-1.5 py-1 sm:inset-x-auto sm:bottom-3 sm:left-1/2 sm:-translate-x-1/2 sm:gap-1 sm:rounded-2xl sm:border sm:px-2 sm:py-1.5"
      style={{
        paddingBottom: 'calc(0.25rem + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* 1. Map Layers */}
      <button
        id="open-layers-btn"
        type="button"
        aria-pressed={layersOpen}
        aria-label="Map Layers and Property Ownership"
        onClick={onToggleLayers}
        className="relative flex min-h-[44px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors sm:min-w-[74px]"
        style={{
          backgroundColor: layersOpen ? 'var(--accent-primary-solid)' : 'transparent',
          color: layersOpen ? '#ffffff' : 'var(--text-primary)',
        }}
      >
        <span className="relative">
          <Layers className="h-4 w-4" />
          {(layersOpen || hasCustomLayerSettings) && (
            <span
              className="absolute -top-0.5 -right-1.5 h-2 w-2 rounded-full"
              style={{
                backgroundColor: layersOpen ? '#ffffff' : 'var(--accent-primary)',
              }}
              aria-hidden="true"
            />
          )}
        </span>
        <span>Layers</span>
      </button>

      {/* 2. Filters */}
      <button
        id="open-filters-btn"
        type="button"
        aria-pressed={filterOpen}
        aria-label={`Filters (${activeFilterCount} active)`}
        onClick={onToggleFilters}
        className="relative flex min-h-[44px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors sm:min-w-[74px]"
        style={{
          backgroundColor:
            filterOpen || activeFilterCount > 0 ? 'var(--accent-primary-solid)' : 'transparent',
          color: filterOpen || activeFilterCount > 0 ? '#ffffff' : 'var(--text-primary)',
        }}
      >
        <SlidersHorizontal className="h-4 w-4" />
        <span>Filters</span>
        {activeFilterCount > 0 && (
          <span
            className="absolute top-1 right-1.5 rounded-full bg-white/25 px-1.5 text-[10px] leading-tight font-extrabold tabular-nums text-white"
          >
            {activeFilterCount}
          </span>
        )}
      </button>

      {/* 3. Waypoints */}
      <button
        id="open-waypoints-btn"
        type="button"
        aria-pressed={waypointsOpen}
        aria-label={`Waypoints (${waypointCount} saved)`}
        onClick={onOpenWaypoints}
        className="relative flex min-h-[44px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors sm:min-w-[74px]"
        style={{
          backgroundColor: waypointsOpen ? 'var(--accent-primary-solid)' : 'transparent',
          color: waypointsOpen ? '#ffffff' : 'var(--text-primary)',
        }}
      >
        <MapPin
          className="h-4 w-4"
          style={{ color: waypointsOpen ? '#ffffff' : 'var(--accent-amber)' }}
        />
        <span>Waypoints</span>
        {waypointCount > 0 && (
          <span
            className="absolute top-1 right-1 rounded-full px-1.5 text-[10px] leading-tight font-extrabold tabular-nums"
            style={{
              backgroundColor: waypointsOpen ? 'rgba(255,255,255,0.25)' : 'var(--bg-elevated)',
              color: waypointsOpen ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {waypointCount}
          </span>
        )}
      </button>

      {/* 4. Measure */}
      <button
        id="toggle-measure-btn"
        type="button"
        aria-pressed={measureMode}
        aria-label="Toggle river distance measurement tool"
        onClick={onToggleMeasure}
        className="relative flex min-h-[44px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors sm:min-w-[74px]"
        style={{
          backgroundColor: measureMode ? 'var(--accent-amber-solid)' : 'transparent',
          color: measureMode ? '#ffffff' : 'var(--text-primary)',
        }}
      >
        <Ruler className="h-4 w-4" />
        <span>Measure</span>
      </button>

      {/* 5. Offline */}
      <button
        id="open-offline-btn"
        type="button"
        aria-pressed={offlineOpen}
        aria-label="Offline regions and downloads"
        onClick={onOpenOffline}
        className="relative flex min-h-[44px] min-w-[58px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-bold transition-colors sm:min-w-[74px]"
        style={{
          backgroundColor: offlineOpen ? 'var(--accent-river-solid)' : 'transparent',
          color: offlineOpen ? '#ffffff' : 'var(--text-primary)',
        }}
      >
        <Download
          className="h-4 w-4"
          style={{ color: offlineOpen ? '#ffffff' : 'var(--accent-river)' }}
        />
        <span>Offline</span>
      </button>
    </nav>
  );
};

export default BottomNavBar;
