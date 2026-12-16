import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Info, Layers, X } from 'lucide-react';
import {
  FO200_REGULATIONS,
  PUBLIC_LAND_COLORS,
  QUALITY_TIER_COLORS,
} from '../../config/michiganData';
import type { MapMode, RegulationCode, ThemeMode } from '../../types/trout';
import { MapSymbolSvg } from './mapIcons';

export interface MapLegendProps {
  mapMode: MapMode;
  zoom: number;
  visibleStreamCount: number;
  totalStreamCount?: number;
  theme?: ThemeMode;
  filterOpen?: boolean;
}

interface LegendDefinition {
  title: string;
  body: string;
}

const STATIC_LEGEND_DEFS: Record<string, LegendDefinition> = {
  blue_ribbon: {
    title: 'Blue Ribbon Trout Stream',
    body: 'Michigan DNR’s top-tier trout water: supports strong wild resident trout populations, produces diverse insect hatches, is wadeable/fishable, and has clear public access.',
  },
  trout_trail: {
    title: 'Michigan Trout Trail',
    body: 'Featured DNR destination stream or lake vetted by fisheries biologists for reliable trout fishing and documented public access.',
  },
  designated: {
    title: 'Designated Trout Stream',
    body: 'Officially classified coldwater stream governed by Michigan DNR Fisheries Order FO-200 trout seasons, gear rules, and size/possession limits.',
  },
  public_halo: {
    title: 'Public Access Corridor Halo',
    body: 'Glowing green outline around streams that run through verified public land or have documented DNR launches/public crossings nearby.',
  },
  public_land: {
    title: 'Public Land (Z11+)',
    body: 'Michigan State Forests, USFS National Forest surface parcels, State Parks/Game Areas, and federal wildlife/park lands open to public fishing (excludes private FSA/MDARD easements).',
  },
  cfa_foot: {
    title: 'Commercial Forest (CFA · Z11+)',
    body: 'Privately owned Michigan timberland enrolled in the Commercial Forest Act — legally open to public foot access for fishing and hunting (no motor vehicles or camping).',
  },
  parcel_line: {
    title: 'Property Parcel Line (Z13+)',
    body: 'Tax parcel boundaries (DNR LOTS at Z13+, 31 county GIS layers at Z13.5+, and Regrid statewide parcel lines at Z15+). Tap any county or DNR parcel to inspect owner and public/private status.',
  },
  usgs_gauge: {
    title: 'USGS Stream Gauge',
    body: 'Live U.S. Geological Survey monitoring station reporting real-time river flow (CFS), gage height (ft), water temperature (°F), and 7-day trends. Turns red when water hits thermal stress (≥68°F).',
  },
  access_public_corridor: {
    title: 'Public Access Stream Corridor',
    body: 'Stream reach with verified adjacent public land, DNR boat launch, or public road/trail crossing.',
  },
  access_limited_corridor: {
    title: 'Limited / Unverified Corridor',
    body: 'Reach running mostly through private parcels or without a verified public entry nearby — stay strictly within legal road right-of-way and wet navigable streambed.',
  },
  state_forest: {
    title: 'Michigan State Forest',
    body: 'Public land managed by MI DNR Forest Resources Division — generally open to public walk-in fishing and wading unless posted.',
  },
  national_forest: {
    title: 'National Forest Surface Ownership',
    body: 'Verified USDA Forest Service surface-owned parcels (Huron-Manistee, Hiawatha, Ottawa) — private inholdings inside the forest boundary are excluded.',
  },
  state_park_game: {
    title: 'State Park / State Game Area',
    body: 'MI DNR Parks & Wildlife Division public land open to fishing (State Parks may require a Michigan Recreation Passport for vehicle entry).',
  },
  dnr_boat_launch: {
    title: 'DNR Boating Access Site',
    body: 'Official Michigan DNR public boat ramp or carry-down access site with designated parking for drift boats, kayaks, and wade anglers.',
  },
  crossings: {
    title: 'Road & Trail Stream Crossings (Z10.5+)',
    body: 'Bridge and culvert crossings from the Great Lakes Stream Crossing Inventory (green = public, red = private, amber = check). Stay within legal road right-of-way.',
  },
  dams: {
    title: 'EGLE Dams & Weirs (Z11+)',
    body: 'Michigan EGLE Water Resources Division dam structures — important upstream migration barriers and seasonal holding zones.',
  },
  tailwaters: {
    title: 'Tailwater Dams (Z11+)',
    body: 'Hydroelectric and major Michigan trout tailwater dams (e.g., Mio, Foote, Tippy, Hodenpyl, Croton, Hardy, Rockford) where cold, oxygenated releases concentrate trout and migratory fish.',
  },
  fishing_shops: {
    title: 'Fly & Bait Shops',
    body: 'Local Michigan fly shops, outfitters (hook badge), and bait & tackle shops (bobber badge) for current hatch reports, flies, and river conditions.',
  },
  cold_feeders: {
    title: 'Coldwater Feeders & Springs (Z11+)',
    body: 'Unlisted Michigan coldwater and cold-transitional feeder creeks that inject cold spring water into mainstem trout rivers during summer heat.',
  },
  waypoints: {
    title: 'Saved Waypoints',
    body: 'Your personal field pins saved locally in IndexedDB (Parking, Access, Hatch Note, Fish Caught, Hazard) with 1-tap GPX export.',
  },
};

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
  const [activeDefKey, setActiveDefKey] = useState<string | null>(null);

  useEffect(() => {
    setActiveDefKey(null);
  }, [mapMode]);

  const activeDefinition = useMemo<LegendDefinition | null>(() => {
    if (!activeDefKey) return null;
    if (activeDefKey.startsWith('reg:')) {
      const code = activeDefKey.slice(4) as RegulationCode;
      const rule = FO200_REGULATIONS[code];
      if (!rule) return null;
      return {
        title: rule.label,
        body: `${rule.summary} · Season: ${rule.fishingSeason}. Gear: ${rule.gearRestriction}. Limit: ${rule.dailyPossessionLimit}.`,
      };
    }
    return STATIC_LEGEND_DEFS[activeDefKey] ?? null;
  }, [activeDefKey]);

  const triggerDef = (key: string) => ({
    onClick: () => setActiveDefKey((prev) => (prev === key ? null : key)),
    onMouseEnter: () => setActiveDefKey(key),
    onFocus: () => setActiveDefKey(key),
  });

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
            <div className="space-y-1">
              {[
                {
                  key: 'blue_ribbon',
                  label: 'Blue Ribbon Trout Stream',
                  swatch: (
                    <span
                      className="h-2 w-5 shrink-0 rounded-full"
                      style={{ backgroundColor: tierColors.blueRibbon }}
                    />
                  ),
                },
                {
                  key: 'trout_trail',
                  label: 'Trout Trail Reach / Water',
                  swatch: (
                    <span
                      className="h-1.5 w-5 shrink-0 rounded-full"
                      style={{ backgroundColor: tierColors.troutTrail }}
                    />
                  ),
                },
                {
                  key: 'designated',
                  label: 'Designated Trout Stream',
                  swatch: (
                    <span
                      className="h-1 w-5 shrink-0 rounded-full"
                      style={{ backgroundColor: tierColors.designated }}
                    />
                  ),
                },
                {
                  key: 'public_halo',
                  label: 'Public Access Corridor Halo',
                  swatch: (
                    <span
                      className="h-2 w-5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: tierColors.blueRibbon,
                        boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.45)',
                      }}
                    />
                  ),
                },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  {...triggerDef(item.key)}
                  className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left transition-colors"
                  style={{
                    backgroundColor:
                      activeDefKey === item.key ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  {item.swatch}
                  <span className="font-medium">{item.label}</span>
                  <Info
                    className="ml-auto h-3 w-3 shrink-0 opacity-60"
                    style={{ color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  />
                </button>
              ))}
              <div className="grid grid-cols-2 gap-1 pt-0.5 text-[11px]">
                <button
                  type="button"
                  {...triggerDef('public_land')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'public_land' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm border"
                    style={{
                      backgroundColor: landColors.stateForest,
                      opacity: 0.65,
                      borderColor: landColors.stateForest,
                    }}
                  />
                  <span>Public Land (Z11+)</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('cfa_foot')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'cfa_foot' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm"
                    style={{
                      backgroundColor: 'rgba(180, 83, 9, 0.25)',
                      border: `1.5px dashed ${landColors.commercialForest}`,
                    }}
                  />
                  <span>CFA Foot (Z11+)</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('parcel_line')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'parcel_line' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-0.5 w-3.5 shrink-0"
                    style={{ backgroundColor: 'var(--parcel-private-stroke)' }}
                  />
                  <span>Parcel Line (Z13+)</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('usgs_gauge')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'usgs_gauge' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <MapSymbolSvg symbol="sym-gauge" size={14} />
                  <span>USGS Gauge</span>
                </button>
              </div>
            </div>
          )}

          {mapMode === 'access' && (
            <div className="space-y-1">
              <button
                type="button"
                {...triggerDef('access_public_corridor')}
                className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left"
                style={{
                  backgroundColor:
                    activeDefKey === 'access_public_corridor'
                      ? 'var(--bg-elevated)'
                      : 'transparent',
                }}
              >
                <span
                  className="h-2 w-5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: '#059669',
                    boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.35)',
                  }}
                />
                <span className="font-medium">Public Access Stream Corridor</span>
              </button>
              <button
                type="button"
                {...triggerDef('access_limited_corridor')}
                className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left"
                style={{
                  backgroundColor:
                    activeDefKey === 'access_limited_corridor'
                      ? 'var(--bg-elevated)'
                      : 'transparent',
                }}
              >
                <span className="h-1 w-5 shrink-0 rounded-full" style={{ backgroundColor: '#64748b' }} />
                <span className="font-medium">Limited / Unverified Corridor</span>
              </button>
              <div className="grid grid-cols-2 gap-1 pt-0.5 text-[11px]">
                <button
                  type="button"
                  {...triggerDef('state_forest')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'state_forest' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: landColors.stateForest, opacity: 0.7 }}
                  />
                  <span>State Forest</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('national_forest')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'national_forest' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: landColors.nationalForest, opacity: 0.7 }}
                  />
                  <span>National Forest</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('cfa_foot')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'cfa_foot' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{
                      backgroundColor: 'rgba(180, 83, 9, 0.3)',
                      border: `1.5px dashed ${landColors.commercialForest}`,
                    }}
                  />
                  <span>Commercial Forest</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('parcel_line')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'parcel_line' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-0.5 w-3.5 shrink-0"
                    style={{ backgroundColor: 'var(--parcel-private-stroke)' }}
                  />
                  <span>Private Parcel</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('state_park_game')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'state_park_game' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: landColors.stateParkGame, opacity: 0.7 }}
                  />
                  <span>State Park / Game</span>
                </button>
                <button
                  type="button"
                  {...triggerDef('dnr_boat_launch')}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === 'dnr_boat_launch' ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <MapSymbolSvg symbol="sym-boat-launch" size={14} />
                  <span>DNR Boat Launch</span>
                </button>
              </div>
              <button
                type="button"
                {...triggerDef('crossings')}
                className="flex w-full items-center gap-2 rounded-md px-1 py-0.5 text-left text-[11px]"
                style={{
                  color: 'var(--text-muted)',
                  backgroundColor:
                    activeDefKey === 'crossings' ? 'var(--bg-elevated)' : 'transparent',
                }}
              >
                <MapSymbolSvg symbol="sym-crossing-public" size={14} />
                <span>Crossings Z10.5+ · Public/CFA Z11+ · Parcels Z13+</span>
              </button>
            </div>
          )}

          {mapMode === 'regulations' && (
            <div className="grid grid-cols-2 gap-1.5">
              {REG_ORDER.map((code) => {
                const rule = FO200_REGULATIONS[code];
                const color = theme === 'dark' ? rule.darkColor : rule.color;
                const key = `reg:${code}`;
                const active = activeDefKey === key;
                return (
                  <button
                    key={code}
                    type="button"
                    {...triggerDef(key)}
                    className="flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-left text-[11px] transition-colors"
                    style={{
                      borderColor: active ? color : 'var(--border-subtle)',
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
                  </button>
                );
              })}
            </div>
          )}

          {/* Shared Map POI Symbols */}
          <div
            className="space-y-1 border-t pt-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="text-[10px] font-extrabold tracking-wider uppercase"
              style={{ color: 'var(--text-muted)' }}
            >
              Map Symbols
            </div>
            <div className="grid grid-cols-2 gap-1 text-[11px]">
              {(
                [
                  { key: 'dams', label: 'Dams', symbol: 'sym-dam' },
                  { key: 'tailwaters', label: 'Tailwaters', symbol: 'sym-tailwater' },
                  { key: 'fishing_shops', label: 'Fly & Bait Shops', symbol: 'sym-fly-shop' },
                  { key: 'usgs_gauge', label: 'USGS Gauge', symbol: 'sym-gauge' },
                  { key: 'dnr_boat_launch', label: 'Boat Launch', symbol: 'sym-boat-launch' },
                  { key: 'crossings', label: 'Crossings', symbol: 'sym-crossing-public' },
                  { key: 'cold_feeders', label: 'Cold Feeders', symbol: 'sym-cold-feeder' },
                  { key: 'waypoints', label: 'Waypoints', symbol: 'sym-wp-access' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  {...triggerDef(item.key)}
                  className="flex items-center gap-1.5 rounded-md px-1 py-0.5 text-left"
                  style={{
                    backgroundColor:
                      activeDefKey === item.key ? 'var(--bg-elevated)' : 'transparent',
                  }}
                >
                  <MapSymbolSvg symbol={item.symbol} size={15} />
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {activeDefinition ? (
            <div
              id="legend-definition-box"
              role="status"
              className="rounded-lg border p-2 text-[11px] leading-snug"
              style={{
                borderColor: 'var(--accent-primary)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="mb-0.5 flex items-center justify-between gap-2">
                <span className="font-extrabold">{activeDefinition.title}</span>
                <button
                  type="button"
                  aria-label="Close definition"
                  onClick={() => setActiveDefKey(null)}
                  className="rounded p-0.5"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <p style={{ color: 'var(--text-secondary)' }}>{activeDefinition.body}</p>
            </div>
          ) : (
            <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Tap or hover any legend item for its Michigan definition.
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default MapLegend;
