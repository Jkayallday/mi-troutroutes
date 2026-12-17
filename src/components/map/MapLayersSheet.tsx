import React from 'react';
import {
  Compass,
  LandPlot,
  Layers,
  Map as MapIcon,
  Mountain,
  Satellite,
  ShieldCheck,
  Sparkles,
  Trees,
  X,
  ZoomIn,
} from 'lucide-react';
import { GIS_GUARDRAILS } from '../../config/michiganData';
import type {
  BaseLayerId,
  LayerVisibilityState,
  MapMode,
  ThemeMode,
} from '../../types/trout';
import { MapSymbolSvg } from './mapIcons';

export interface MapLayersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  baseLayer: BaseLayerId;
  onChangeBaseLayer: (layer: BaseLayerId) => void;
  mapMode: MapMode;
  onChangeMapMode: (mode: MapMode) => void;
  layerVisibility: LayerVisibilityState;
  onChangeLayerVisibility: (next: LayerVisibilityState) => void;
  zoom: number;
  currentCenter: { lat: number; lng: number };
  activeCountySources?: string[];
  countyCoverageAvailable?: boolean;
  onFlyTo: (lat: number, lng: number, zoom: number) => void;
  theme?: ThemeMode;
}

const BASEMAP_CARDS: Array<{
  id: BaseLayerId;
  domId: string;
  label: string;
  subtitle: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'topo', domId: 'sheet-basemap-topo', label: 'Topo', subtitle: 'USGS contours', Icon: Mountain },
  { id: 'satellite', domId: 'sheet-basemap-satellite', label: 'Satellite', subtitle: 'Aerial imagery', Icon: Satellite },
  { id: 'outdoors', domId: 'sheet-basemap-outdoors', label: 'Outdoors', subtitle: 'Roads & trails', Icon: MapIcon },
];

const MODE_CARDS: Array<{
  id: MapMode;
  domId: string;
  label: string;
  description: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'guide',
    domId: 'sheet-mode-guide',
    label: 'Guide',
    description: 'Blue Ribbon, Trout Trails & Designated tiers',
    Icon: Compass,
  },
  {
    id: 'access',
    domId: 'sheet-mode-access',
    label: 'Access',
    description: 'Public land corridors, ramps & crossings',
    Icon: Trees,
  },
  {
    id: 'regulations',
    domId: 'sheet-mode-regulations',
    label: 'Regulations',
    description: 'DNR FO-200 Type 1–4, GR, BTRA & RA rules',
    Icon: ShieldCheck,
  },
];

interface ToggleRowProps {
  id: string;
  label: string;
  subtitle: string;
  checked: boolean;
  onToggle: () => void;
  swatchColor?: string;
  swatchDashed?: boolean;
  icon?: React.ReactNode;
  badge?: string;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  label,
  subtitle,
  checked,
  onToggle,
  swatchColor,
  swatchDashed = false,
  icon,
  badge,
}) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={onToggle}
    className="flex min-h-[46px] w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors"
    style={{
      borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
      backgroundColor: 'var(--bg-elevated)',
    }}
  >
    <div className="flex min-w-0 items-center gap-2.5">
      {swatchColor ? (
        <span
          className="h-4 w-4 shrink-0 rounded-sm"
          style={{
            backgroundColor: swatchDashed ? 'transparent' : swatchColor,
            border: swatchDashed
              ? `2px dashed ${swatchColor}`
              : `1.5px solid ${swatchColor}`,
            opacity: swatchDashed ? 1 : 0.85,
          }}
          aria-hidden="true"
        />
      ) : (
        icon
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {label}
          </span>
          {badge && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--bg-surface-solid)',
                color: 'var(--text-muted)',
              }}
            >
              {badge}
            </span>
          )}
        </div>
        <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {subtitle}
        </p>
      </div>
    </div>

    <span
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
      style={{
        backgroundColor: checked ? 'var(--accent-primary-solid)' : 'var(--border-strong)',
      }}
      aria-hidden="true"
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-1'
        }`}
      />
    </span>
  </button>
);

export const MapLayersSheet: React.FC<MapLayersSheetProps> = ({
  isOpen,
  onClose,
  baseLayer,
  onChangeBaseLayer,
  mapMode,
  onChangeMapMode,
  layerVisibility,
  onChangeLayerVisibility,
  zoom,
  currentCenter,
  activeCountySources = [],
  countyCoverageAvailable = false,
  onFlyTo,
}) => {
  if (!isOpen) return null;

  const toggle = (key: keyof LayerVisibilityState) => {
    onChangeLayerVisibility({
      ...layerVisibility,
      [key]: !layerVisibility[key],
    });
  };

  const belowPublicZoom = zoom < GIS_GUARDRAILS.publicLandsMinZoom;
  const belowParcelZoom = zoom < GIS_GUARDRAILS.countyParcelsMinZoom;

  return (
    <aside
      id="map-layers-sheet"
      role="dialog"
      aria-label="Map Layers and Property Ownership"
      className="field-panel-solid fixed inset-x-0 bottom-0 z-40 flex max-h-[min(74vh,calc(100vh-var(--header-drawer-top,5.5rem)-1rem))] flex-col overflow-hidden rounded-t-2xl sm:top-[var(--header-drawer-top,5.5rem)] sm:bottom-3 sm:left-3 sm:right-auto sm:max-h-[calc(100vh-var(--header-drawer-top,5.5rem)-0.75rem)] sm:w-[376px] sm:rounded-2xl"
    >
      {/* Mobile drag indicator */}
      <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-current opacity-25" />
      </div>

      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Map Layers &amp; Ownership
            </h2>
            <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Current zoom: Z{zoom.toFixed(1)}
            </p>
          </div>
        </div>
        <button
          id="close-layers-sheet-btn"
          type="button"
          onClick={onClose}
          aria-label="Close map layers"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="field-scroll flex-1 space-y-5 overflow-y-auto p-4 pb-6">
        {/* Section 1: Property Ownership (elevated to top for immediate field access) */}
        <section aria-labelledby="layers-ownership-heading" className="space-y-2">
          <div className="flex items-center justify-between">
            <h3
              id="layers-ownership-heading"
              className="flex items-center gap-1.5 text-[11px] font-extrabold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              <LandPlot className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              Property Ownership
            </h3>
            <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Active in all modes · Tap to inspect
            </span>
          </div>

          <div className="space-y-1.5">
            <ToggleRow
              id="layer-toggle-public-lands"
              label="Public Lands"
              subtitle="State & National Forests, Parks, Wildlife, PAD-US"
              badge="Z11+"
              swatchColor="#15803d"
              checked={layerVisibility.publicLands}
              onToggle={() => toggle('publicLands')}
            />

            <ToggleRow
              id="layer-toggle-commercial-forest"
              label="Commercial Forest (CFA)"
              subtitle="Private timberland open to public foot fishing"
              badge="Z11+"
              swatchColor="#b45309"
              swatchDashed
              checked={layerVisibility.commercialForest}
              onToggle={() => toggle('commercialForest')}
            />

            <ToggleRow
              id="layer-toggle-private-parcels"
              label="Property Parcels"
              subtitle="DNR LOTS (Z13+), 31 County GIS (Z13.5+) & Statewide Lines (Z15+)"
              badge="Z13+"
              swatchColor="var(--parcel-private-stroke)"
              swatchDashed
              checked={layerVisibility.privateParcels}
              onToggle={() => toggle('privateParcels')}
            />
          </div>

          {/* Inline Zoom Gate Helper Pills */}
          {layerVisibility.publicLands && belowPublicZoom && (
            <div
              className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
              style={{
                borderColor: 'var(--accent-river)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Public &amp; CFA lands appear at Z11+
              </span>
              <button
                type="button"
                onClick={() => onFlyTo(currentCenter.lat, currentCenter.lng, 11.5)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-white"
                style={{ backgroundColor: 'var(--accent-river-solid)' }}
              >
                <ZoomIn className="h-3 w-3" />
                Zoom to Z11.5
              </button>
            </div>
          )}

          {layerVisibility.privateParcels && belowParcelZoom && (
            <div
              id="parcel-zoom-gate-pill"
              className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
              style={{
                borderColor: 'var(--parcel-private-stroke)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {zoom < GIS_GUARDRAILS.dnrParcelDetailMinZoom
                  ? 'DNR LOTS (Z13+) & County Parcels (Z13.5+)'
                  : 'County parcel lines appear at Z13.5+'}
              </span>
              <button
                id="zoom-to-parcel-btn"
                type="button"
                onClick={() => onFlyTo(currentCenter.lat, currentCenter.lng, 13.8)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-white"
                style={{ backgroundColor: 'var(--accent-danger-solid)' }}
              >
                <ZoomIn className="h-3 w-3" />
                Zoom to Z13.5
              </button>
            </div>
          )}

          {layerVisibility.privateParcels && !belowParcelZoom && (
            <div
              className="rounded-xl border px-3 py-1.5 text-[11px]"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-muted)',
              }}
            >
              {activeCountySources.length > 0
                ? `Active county parcels: ${activeCountySources.join(', ')} + MI DNR LOTS`
                : countyCoverageAvailable
                  ? 'MI DNR LOTS + County GIS active in viewport'
                  : 'MI DNR LOTS active · Statewide Regrid parcel lines render at Z15+ across all 83 MI counties'}
            </div>
          )}
        </section>

        {/* Section 2: Base Layers */}
        <section aria-labelledby="layers-basemap-heading" className="space-y-2">
          <h3
            id="layers-basemap-heading"
            className="text-[11px] font-extrabold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Base Layers
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {BASEMAP_CARDS.map(({ id, domId, label, subtitle, Icon }) => {
              const active = baseLayer === id;
              return (
                <button
                  key={id}
                  id={domId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeBaseLayer(id)}
                  className="flex flex-col items-center gap-1 rounded-xl border p-2.5 text-center transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent-river-solid)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-river-solid)' : 'var(--bg-elevated)',
                    color: active ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  <Icon className="h-4 w-4" />
                  <span className="text-xs font-extrabold">{label}</span>
                  <span
                    className="text-[10px]"
                    style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)' }}
                  >
                    {subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 3: Map Modes */}
        <section aria-labelledby="layers-mode-heading" className="space-y-2">
          <h3
            id="layers-mode-heading"
            className="text-[11px] font-extrabold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Map Modes
          </h3>
          <div className="space-y-1.5">
            {MODE_CARDS.map(({ id, domId, label, description, Icon }) => {
              const active = mapMode === id;
              return (
                <button
                  key={id}
                  id={domId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeMapMode(id)}
                  className="flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent-primary-solid)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-primary-solid)' : 'var(--bg-elevated)',
                    color: active ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold">{label}</div>
                    <div
                      className="text-[11px]"
                      style={{ color: active ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)' }}
                    >
                      {description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 4: Map Overlays & Declutter */}
        <section aria-labelledby="layers-overlays-heading" className="space-y-2">
          <h3
            id="layers-overlays-heading"
            className="text-[11px] font-extrabold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Map Overlays &amp; Declutter
          </h3>
          <div className="space-y-1.5">
            <ToggleRow
              id="layer-toggle-zoom-fade"
              label="Zoom Fade"
              subtitle="Smartly declutter minor pins at lower zoom levels"
              icon={<Sparkles className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-amber)' }} />}
              checked={layerVisibility.zoomFade}
              onToggle={() => toggle('zoomFade')}
            />
            <ToggleRow
              id="layer-toggle-gauges"
              label="USGS Stream Gauges"
              subtitle="Live CFS flow & water temperature stations"
              icon={<MapSymbolSvg symbol="sym-gauge" size={18} />}
              checked={layerVisibility.gauges}
              onToggle={() => toggle('gauges')}
            />
            <ToggleRow
              id="layer-toggle-boating"
              label="DNR Boat Launches"
              subtitle="Public boating access sites & ramps"
              icon={<MapSymbolSvg symbol="sym-boat-launch" size={18} />}
              checked={layerVisibility.boatingAccess}
              onToggle={() => toggle('boatingAccess')}
            />
            <ToggleRow
              id="layer-toggle-crossings"
              label="Road & Trail Crossings"
              subtitle="Bridge & culvert stream crossings"
              badge="Z10.5+"
              icon={<MapSymbolSvg symbol="sym-crossing-public" size={18} />}
              checked={layerVisibility.crossings}
              onToggle={() => toggle('crossings')}
            />
            <ToggleRow
              id="layer-toggle-trout-trails"
              label="Michigan Trout Trails"
              subtitle="Featured destination trout waters"
              icon={<MapSymbolSvg symbol="sym-trout-trail" size={18} />}
              checked={layerVisibility.troutTrails}
              onToggle={() => toggle('troutTrails')}
            />
            <ToggleRow
              id="layer-toggle-waypoints"
              label="My Waypoints"
              subtitle="Saved fishing pins & hatch notes"
              icon={<MapSymbolSvg symbol="sym-wp-access" size={18} />}
              checked={layerVisibility.waypoints}
              onToggle={() => toggle('waypoints')}
            />
            <ToggleRow
              id="layer-toggle-fly-shops"
              label="Fly & Bait Shops"
              subtitle="Michigan fly shops, outfitters & bait stores"
              icon={<MapSymbolSvg symbol="sym-fly-shop" size={18} />}
              checked={layerVisibility.flyShops}
              onToggle={() => toggle('flyShops')}
            />
            <ToggleRow
              id="layer-toggle-cold-dams"
              label="Dams & Cold Feeders"
              subtitle="EGLE dams (tailwaters) & unlisted coldwater feeder creeks"
              badge="Z11+"
              icon={<MapSymbolSvg symbol="sym-tailwater" size={18} />}
              checked={layerVisibility.coldFeedersAndDams}
              onToggle={() => toggle('coldFeedersAndDams')}
            />
            <ToggleRow
              id="layer-toggle-multispecies"
              label="Trophy Pike & Multi-Species"
              subtitle="Bonus river hotspots for Pike, Bass, Catfish, Perch & Crappie"
              badge="Bonus"
              icon={<MapSymbolSvg symbol="sym-trophy-pike" size={18} />}
              checked={layerVisibility.multiSpeciesHotspots}
              onToggle={() => toggle('multiSpeciesHotspots')}
            />
          </div>
        </section>
      </div>
    </aside>
  );
};

export default MapLayersSheet;
