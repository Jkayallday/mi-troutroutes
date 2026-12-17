import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Droplets,
  ExternalLink,
  Fish,
  Gauge,
  MapPin,
  Navigation,
  ShieldAlert,
  Thermometer,
  X,
} from 'lucide-react';
import {
  DNR_REGULATION_META,
  FO200_REGULATIONS,
  GIS_GUARDRAILS,
  QUALITY_TIER_COLORS,
} from '../../config/michiganData';
import { distanceToStreamMiles, haversineMiles } from '../../services/gis/spatialUtils';
import type {
  BoatingAccessProperties,
  GeoJsonFeature,
  GeoJsonFeatureCollection,
  MultiSpeciesFilterState,
  StreamCrossingProperties,
  StreamFeatureProperties,
  TacklePreference,
  ThemeMode,
  TroutTrailPointProperties,
  UsgsGaugeReading,
  UsgsGaugeTrend,
} from '../../types/trout';
import {
  getCurrentFishingSeason,
  getStreamFieldGuide,
  scoreAccessPointTier,
  type FishingSeason,
} from '../../config/michiganFieldGuide';
import {
  ALL_MULTI_SPECIES,
  getRiverMultiSpeciesGuide,
  MULTI_SPECIES_META,
  TACKLE_PREFERENCE_OPTIONS,
} from '../../config/michiganMultiSpecies';
import { getReadableTextOnHex } from '../../utils/colorContrast';
import { getSolunarSnapshot } from '../../utils/solunar';
import { Sparkline } from './Sparkline';

export interface StreamDetailDrawerProps {
  stream: GeoJsonFeature<StreamFeatureProperties> | null;
  tapLocation?: [number, number] | null;
  gauges: UsgsGaugeReading[];
  nearestGauge?: UsgsGaugeReading | null;
  nearestGaugeTrend?: UsgsGaugeTrend | null;
  loadingTrend?: boolean;
  boatingAccess: GeoJsonFeatureCollection<BoatingAccessProperties>;
  crossings: GeoJsonFeatureCollection<StreamCrossingProperties>;
  troutTrails?: GeoJsonFeatureCollection<TroutTrailPointProperties>;
  multiSpeciesFilter?: MultiSpeciesFilterState;
  onClose: () => void;
  onDropWaypoint: (stream: GeoJsonFeature<StreamFeatureProperties>, coords: [number, number]) => void;
  onDownloadStreamOffline?: (stream: GeoJsonFeature<StreamFeatureProperties>) => void;
  onFlyTo?: (lat: number, lng: number, zoom?: number) => void;
  theme?: ThemeMode;
}

interface NearbyAccessItem {
  id: string;
  kind: 'boating' | 'crossing';
  name: string;
  subtitle: string;
  accessTag: 'Public' | 'Private' | 'Check Access';
  recPassportRequired?: boolean;
  distanceMi: number;
  lat: number;
  lng: number;
}

function getTierColor(
  tier: StreamFeatureProperties['qualityTier'],
  theme: ThemeMode = 'light',
): string {
  const raw = QUALITY_TIER_COLORS as unknown as Record<string, unknown>;
  const entry = raw?.[tier];
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    if (theme === 'dark' && typeof obj.darkColor === 'string') return obj.darkColor;
    if (typeof obj.color === 'string') return obj.color;
  }
  if (tier === 'blue_ribbon') return '#0369a1';
  if (tier === 'trout_trail') return '#b45309';
  return '#0f766e';
}

function formatObservedTime(observedAt: string | null, fetchedAt: number): string {
  if (observedAt) {
    const d = new Date(observedAt);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  }
  if (Number.isFinite(fetchedAt)) {
    return new Date(fetchedAt).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
  return 'Unknown time';
}

function formatNumber(val: number | null, decimals = 0): string {
  if (val === null || !Number.isFinite(val)) return 'N/A';
  return decimals > 0 ? val.toFixed(decimals) : Math.round(val).toLocaleString();
}

export const StreamDetailDrawer: React.FC<StreamDetailDrawerProps> = ({
  stream,
  tapLocation,
  gauges,
  nearestGauge: explicitNearestGauge,
  nearestGaugeTrend,
  loadingTrend = false,
  boatingAccess,
  crossings,
  troutTrails,
  multiSpeciesFilter,
  onClose,
  onDropWaypoint,
  onDownloadStreamOffline,
  onFlyTo,
  theme = 'light',
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 640,
  );
  const [activeSeason, setActiveSeason] = useState<FishingSeason>(() => getCurrentFishingSeason());
  const [showMultiSpecies, setShowMultiSpecies] = useState<boolean>(
    () => Boolean(multiSpeciesFilter?.enabled),
  );

  const [drawerTacklePref, setDrawerTacklePref] = useState<TacklePreference>(
    multiSpeciesFilter?.tacklePreference ?? 'all',
  );

  useEffect(() => {
    setShowMultiSpecies(Boolean(multiSpeciesFilter?.enabled));
  }, [multiSpeciesFilter?.enabled]);

  useEffect(() => {
    if (multiSpeciesFilter?.tacklePreference) {
      setDrawerTacklePref(multiSpeciesFilter.tacklePreference);
    }
  }, [multiSpeciesFilter?.tacklePreference]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setIsExpanded(false);
    } else {
      setIsExpanded(true);
    }
    setActiveSeason(getCurrentFishingSeason());
  }, [stream?.properties.id]);

  const anchorLat = tapLocation ? tapLocation[1] : stream?.properties.centerLat ?? 44.3148;
  const anchorLng = tapLocation ? tapLocation[0] : stream?.properties.centerLng ?? -85.6024;

  const nearestGaugeInfo = useMemo(() => {
    if (!stream) return null;
    if (explicitNearestGauge) {
      return {
        gauge: explicitNearestGauge,
        distanceMi: haversineMiles(
          anchorLat,
          anchorLng,
          explicitNearestGauge.lat,
          explicitNearestGauge.lng,
        ),
      };
    }
    if (gauges.length === 0) return null;

    let bestWithData: { gauge: UsgsGaugeReading; distanceMi: number } | null = null;
    let bestAny: { gauge: UsgsGaugeReading; distanceMi: number } | null = null;

    for (const g of gauges) {
      const dist = haversineMiles(anchorLat, anchorLng, g.lat, g.lng);
      if (!bestAny || dist < bestAny.distanceMi) {
        bestAny = { gauge: g, distanceMi: dist };
      }
      const hasTelemetry =
        g.dischargeCfs !== null || g.gageHeightFt !== null || g.waterTempF !== null;
      if (hasTelemetry && (!bestWithData || dist < bestWithData.distanceMi)) {
        bestWithData = { gauge: g, distanceMi: dist };
      }
    }

    if (bestWithData && (!bestAny || bestWithData.distanceMi <= bestAny.distanceMi + 15)) {
      return bestWithData;
    }
    return bestWithData ?? bestAny;
  }, [stream, explicitNearestGauge, gauges, anchorLat, anchorLng]);

  const { nearbyAccessItems, totalNearbyAccessCount, nearbyBoatRampCount } = useMemo(() => {
    if (!stream) {
      return {
        nearbyAccessItems: [] as NearbyAccessItem[],
        totalNearbyAccessCount: 0,
        nearbyBoatRampCount: 0,
      };
    }
    const items: NearbyAccessItem[] = [];
    let rampCount = 0;

    for (const feat of boatingAccess.features) {
      const p = feat.properties;
      const tapDist = haversineMiles(anchorLat, anchorLng, p.lat, p.lng);
      const dist = tapLocation
        ? tapDist
        : Math.min(tapDist, distanceToStreamMiles(p.lat, p.lng, stream));
      if (dist <= 8) {
        rampCount += 1;
        items.push({
          id: `bas-${p.id}`,
          kind: 'boating',
          name: p.name || p.waterbody || 'DNR Boating Access Site',
          subtitle: p.rampLabel || p.basType || 'Boating Access',
          accessTag: 'Public',
          recPassportRequired: p.recPassportRequired,
          distanceMi: dist,
          lat: p.lat,
          lng: p.lng,
        });
      }
    }

    for (const feat of crossings.features) {
      const p = feat.properties;
      const tapDist = haversineMiles(anchorLat, anchorLng, p.lat, p.lng);
      const dist = tapLocation
        ? tapDist
        : Math.min(tapDist, distanceToStreamMiles(p.lat, p.lng, stream));
      if (dist <= 8) {
        const accessTag: NearbyAccessItem['accessTag'] =
          p.accessStatus === 'public'
            ? 'Public'
            : p.accessStatus === 'private'
              ? 'Private'
              : 'Check Access';
        const roadDetails = [p.roadType, p.roadSurface, p.adjacentLandowner]
          .map((part) => (typeof part === 'string' ? part.trim() : ''))
          .filter((part) => part.length > 0 && part !== '0' && part.toLowerCase() !== 'unknown')
          .join(' · ');
        items.push({
          id: `cross-${p.id}`,
          kind: 'crossing',
          name: p.crossingName || p.streamName || 'Road / Trail Crossing',
          subtitle: roadDetails || 'Stream Crossing',
          accessTag,
          distanceMi: dist,
          lat: p.lat,
          lng: p.lng,
        });
      }
    }

    items.sort((a, b) => a.distanceMi - b.distanceMi);
    return {
      nearbyAccessItems: items.slice(0, 4),
      totalNearbyAccessCount: items.length,
      nearbyBoatRampCount: rampCount,
    };
  }, [stream, tapLocation, boatingAccess.features, crossings.features, anchorLat, anchorLng]);

  const hasDischargeTrend = useMemo(
    () =>
      Boolean(
        nearestGaugeTrend?.points.some(
          (pt) => typeof pt.dischargeCfs === 'number' && Number.isFinite(pt.dischargeCfs),
        ),
      ),
    [nearestGaugeTrend],
  );

  const hasTempTrend = useMemo(
    () =>
      Boolean(
        nearestGaugeTrend?.points.some(
          (pt) => typeof pt.waterTempF === 'number' && Number.isFinite(pt.waterTempF),
        ),
      ),
    [nearestGaugeTrend],
  );

  if (!stream) {
    return null;
  }

  const p = stream.properties;
  const rule = FO200_REGULATIONS[p.regCode] ?? FO200_REGULATIONS['Type 1'];
  const regColor = theme === 'dark' ? rule.darkColor : rule.color;
  const regTextColor = getReadableTextOnHex(regColor);
  const tierColor = getTierColor(p.qualityTier, theme);
  const tierTextColor = getReadableTextOnHex(tierColor);
  const dnrMeta = DNR_REGULATION_META as unknown as {
    lastVerifiedYear?: number | string;
    officialGuideUrl?: string;
  };
  const verifiedYear = dnrMeta?.lastVerifiedYear ?? 2025;
  const officialGuideUrl =
    dnrMeta?.officialGuideUrl ?? 'https://www.michigan.gov/dnr/things-to-do/fishing';

  const rawSpecialSeason = p.specialSeason?.trim() ?? '';
  let fishingSeasonDisplay = rule.fishingSeason;
  let possessionSeasonDisplay = rule.possessionSeason;
  if (rawSpecialSeason) {
    if (rawSpecialSeason.includes(' · Possession: ')) {
      const [left, right] = rawSpecialSeason.split(' · Possession: ');
      fishingSeasonDisplay = left.replace(/^Fishing:\s*/i, '').trim() || rule.fishingSeason;
      possessionSeasonDisplay = right.trim() || rule.possessionSeason;
    } else if (/^Possession:\s*/i.test(rawSpecialSeason)) {
      possessionSeasonDisplay =
        rawSpecialSeason.replace(/^Possession:\s*/i, '').trim() || rule.possessionSeason;
    } else {
      fishingSeasonDisplay =
        rawSpecialSeason.replace(/^Fishing:\s*/i, '').trim() || rule.fishingSeason;
    }
  }

  const gauge = nearestGaugeInfo?.gauge ?? null;
  const gaugeDist = nearestGaugeInfo?.distanceMi ?? null;
  const thermalStress =
    gauge !== null &&
    gauge.waterTempF !== null &&
    Number.isFinite(gauge.waterTempF) &&
    gauge.waterTempF >= GIS_GUARDRAILS.thermalStressTempF;
  const hasNoGaugeMetrics =
    gauge !== null &&
    gauge.dischargeCfs === null &&
    gauge.gageHeightFt === null &&
    gauge.waterTempF === null;
  const isNoDataGauge = Boolean(gauge && gauge.observedAt === null && hasNoGaugeMetrics);

  const freshnessLabel = !gauge
    ? 'No Gauge'
    : isNoDataGauge
      ? 'No Data'
      : gauge.sourceStatus === 'cached'
        ? 'Offline Cache'
        : gauge.sourceStatus === 'fallback'
          ? 'Snapshot'
          : gauge.isStale
            ? 'Stale'
            : 'Live';

  const freshnessColor =
    !gauge || isNoDataGauge
      ? '#475569'
      : gauge.sourceStatus === 'live' && !gauge.isStale
        ? 'var(--accent-primary-solid)'
        : 'var(--accent-amber-solid)';

  const rawWatershed = p.watershed?.trim() ?? '';
  const watershedPart = rawWatershed
    ? /watershed$/i.test(rawWatershed)
      ? rawWatershed
      : `${rawWatershed} Watershed`
    : '';
  const huc8Part = p.huc8?.trim() ? `HUC-8 ${p.huc8.trim()}` : '';
  const streamSubtitle = [watershedPart, huc8Part, `${p.lengthKm.toFixed(1)} km reach`]
    .filter(Boolean)
    .join(' · ');
  const reachMiles = p.lengthKm * 0.621371;
  const streamDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${anchorLat},${anchorLng}`;

  return (
    <aside
      id="stream-detail-drawer"
      role="dialog"
      aria-label={`${p.name} stream details`}
      className={`field-panel-solid fixed inset-x-0 bottom-0 z-40 flex flex-col overflow-hidden rounded-t-2xl transition-all sm:top-[var(--header-drawer-top,5.5rem)] sm:right-3 sm:bottom-3 sm:left-auto sm:max-h-[calc(100vh-var(--header-drawer-top,5.5rem)-0.75rem)] sm:w-[430px] sm:rounded-2xl ${
        isExpanded
          ? 'max-h-[min(78vh,calc(100vh-var(--header-drawer-top,5.5rem)-0.75rem))]'
          : 'max-h-[240px] sm:max-h-[calc(100vh-var(--header-drawer-top,5.5rem)-0.75rem)]'
      }`}
    >
      {/* Mobile Peek / Expand Handle */}
      <button
        id="stream-drawer-peek-toggle"
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-center gap-1.5 pt-2 pb-1 text-[11px] font-bold sm:hidden"
        style={{ color: 'var(--text-muted)' }}
      >
        <span className="h-1 w-9 rounded-full bg-current opacity-30" aria-hidden="true" />
        <span className="inline-flex items-center gap-0.5">
          {isExpanded ? (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Collapse
            </>
          ) : (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Expand Details
            </>
          )}
        </span>
      </button>

      {/* Header */}
      <div
        className="flex items-start justify-between gap-3 border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-extrabold"
              style={{ backgroundColor: regColor, color: regTextColor }}
            >
              {p.regCode}
            </span>

            {p.isBlueRibbon && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: tierColor, color: tierTextColor }}
              >
                <Award className="h-3 w-3" />
                Blue Ribbon
              </span>
            )}

            {p.isTroutTrail && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold text-white"
                style={{ backgroundColor: '#b45309' }}
              >
                Trout Trail
              </span>
            )}

            {!p.isBlueRibbon && !p.isTroutTrail && (
              <span
                className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                Designated Trout Stream
              </span>
            )}

            {/* Mobile Peek Live Flow / Temp Pill */}
            {!isExpanded && gauge && (gauge.dischargeCfs !== null || gauge.waterTempF !== null) && (
              <span
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums sm:hidden"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--accent-river)',
                }}
              >
                {gauge.dischargeCfs !== null ? `${Math.round(gauge.dischargeCfs)} cfs` : ''}
                {gauge.dischargeCfs !== null && gauge.waterTempF !== null ? ' · ' : ''}
                {gauge.waterTempF !== null ? `${gauge.waterTempF.toFixed(1)}°F` : ''}
              </span>
            )}
          </div>

          <h2
            className="text-lg font-extrabold leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {p.name}
          </h2>

          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            {streamSubtitle}
          </p>
        </div>

        <button
          id="close-stream-drawer-btn"
          type="button"
          onClick={onClose}
          aria-label="Close stream details"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Body (shown on desktop or when expanded on mobile) */}
      <div
        className={`field-scroll flex-1 space-y-4 overflow-y-auto p-4 ${
          isExpanded ? 'block' : 'hidden sm:block'
        }`}
      >
        {/* 4-Stat Quick Summary Strip */}
        <div
          id="stream-quick-stats"
          className="grid grid-cols-4 gap-1.5 text-center"
        >
          <div
            className="rounded-xl border px-1.5 py-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Reach
            </div>
            <div className="mt-0.5 text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {reachMiles.toFixed(1)} mi
            </div>
          </div>

          <div
            className="rounded-xl border px-1.5 py-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Access Pts
            </div>
            <div className="mt-0.5 text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {totalNearbyAccessCount}
            </div>
          </div>

          <div
            className="rounded-xl border px-1.5 py-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Boat Ramps
            </div>
            <div className="mt-0.5 text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {nearbyBoatRampCount}
            </div>
          </div>

          <div
            className="rounded-xl border px-1.5 py-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Public
            </div>
            <div
              className="mt-0.5 text-xs font-extrabold"
              style={{
                color: p.hasPublicAccess ? 'var(--accent-primary)' : 'var(--accent-amber)',
              }}
            >
              {p.hasPublicAccess ? 'Yes' : 'Check'}
            </div>
          </div>
        </div>

        {/* TroutRoutes Quick Action Row */}
        <div className="grid grid-cols-3 gap-2">
          <a
            href={streamDirectionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-bold"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--accent-river)',
            }}
          >
            <Navigation className="h-3.5 w-3.5 shrink-0" />
            Directions
          </a>

          <button
            type="button"
            onClick={() => onDropWaypoint(stream, [anchorLng, anchorLat])}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-bold"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-amber)' }} />
            Drop Pin
          </button>

          {onDownloadStreamOffline ? (
            <button
              id="drawer-offline-stream-btn"
              type="button"
              onClick={() => onDownloadStreamOffline(stream)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-bold"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--accent-primary)',
              }}
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              Offline
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onFlyTo?.(anchorLat, anchorLng, 12.5)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-bold"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)',
              }}
            >
              <Navigation className="h-3.5 w-3.5 shrink-0" />
              Locate
            </button>
          )}
        </div>

        {/* Annual DNR Verification Badge */}
        <div
          id="dnr-verified-badge"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--text-primary)' }}>
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>FO-200 Rules · Verified {verifiedYear}</span>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Confirm annual Michigan DNR Fishing Guide updates before keeping fish.
            </p>
          </div>
          <a
            href={officialGuideUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-surface-solid)',
              color: 'var(--accent-river)',
            }}
          >
            DNR Guide
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {/* Plain-English Regulation Card */}
        <section
          aria-labelledby="drawer-regulations-heading"
          className="space-y-2.5 rounded-xl border p-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3
              id="drawer-regulations-heading"
              className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase"
              style={{ color: 'var(--text-primary)' }}
            >
              <ShieldAlert className="h-4 w-4" style={{ color: regColor }} />
              {rule.label}
            </h3>
            {p.gearRestrictionCode && (
              <span
                className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold"
                style={{ backgroundColor: regColor, color: regTextColor }}
              >
                {p.gearRestrictionCode}
              </span>
            )}
          </div>

          {/* Highlighted Reach-Specific Gear / Boundary Rules */}
          {(p.regCode === 'GR' || p.specialGearRule || p.specialReachLimits) && (
            <div
              className="space-y-1 rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor: regColor,
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              {p.specialGearRule && (
                <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Gear Rule: {p.specialGearRule}
                </p>
              )}
              {p.specialReachLimits && (
                <p style={{ color: 'var(--text-secondary)' }}>
                  <span className="font-semibold">Reach:</span> {p.specialReachLimits}
                </p>
              )}
            </div>
          )}

          {p.blueRibbonLimits && (
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span className="font-semibold">Blue Ribbon Reach:</span> {p.blueRibbonLimits}
            </p>
          )}

          <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
            <div
              className="rounded-lg p-2"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <dt className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Fishing Season
              </dt>
              <dd className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                {fishingSeasonDisplay}
              </dd>
            </div>
            <div
              className="rounded-lg p-2"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <dt className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Possession Season
              </dt>
              <dd className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                {possessionSeasonDisplay}
              </dd>
            </div>
          </dl>

          <div
            className="rounded-lg p-2.5 text-xs"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Tackle &amp; Gear Allowed
            </div>
            <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
              {p.specialGearRule || rule.gearRestriction}
            </div>
          </div>

          <div
            className="rounded-lg p-2.5 text-xs"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              Daily Possession Limit
            </div>
            <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
              {p.specialPossessionRule || rule.dailyPossessionLimit}
            </div>
          </div>

          <div
            className="space-y-1.5 rounded-lg p-2.5 text-xs"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
          >
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
              <Fish className="h-3.5 w-3.5" />
              Size Limits
            </div>
            {p.specialSizeRule ? (
              <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {p.specialSizeRule}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Brook:</span>{' '}
                  <span className="font-semibold">{rule.sizeLimits.brook}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Brown:</span>{' '}
                  <span className="font-semibold">{rule.sizeLimits.brown}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Rainbow:</span>{' '}
                  <span className="font-semibold">{rule.sizeLimits.rainbow}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Salmon/Steelhead:</span>{' '}
                  <span className="font-semibold">{rule.sizeLimits.salmonSteelhead}</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Live USGS Stream Conditions Card */}
        <section
          aria-labelledby="drawer-usgs-heading"
          className="space-y-2.5 rounded-xl border p-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3
                id="drawer-usgs-heading"
                className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase"
                style={{ color: 'var(--text-primary)' }}
              >
                <Gauge className="h-4 w-4" style={{ color: 'var(--accent-river)' }} />
                Nearest USGS Stream Gauge
              </h3>
              {gauge ? (
                <p className="mt-0.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {gauge.siteName}
                  {gaugeDist !== null && (
                    <span className="ml-1.5 font-normal tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      ({gaugeDist.toFixed(1)} mi · #{gauge.siteCode})
                    </span>
                  )}
                </p>
              ) : (
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  No USGS stream gauge telemetry available nearby.
                </p>
              )}
            </div>

            {gauge && (
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                style={{ backgroundColor: freshnessColor }}
              >
                {freshnessLabel}
              </span>
            )}
          </div>

          {gauge && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div
                  className="rounded-lg p-2 text-center"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div
                    className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Droplets className="h-3 w-3" />
                    Flow
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold tabular-nums">
                    {formatNumber(gauge.dischargeCfs)}
                    {gauge.dischargeCfs !== null && (
                      <span className="ml-0.5 text-[10px] font-semibold">cfs</span>
                    )}
                  </div>
                </div>

                <div
                  className="rounded-lg p-2 text-center"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div
                    className="text-[10px] font-bold uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Gage Ht
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold tabular-nums">
                    {formatNumber(gauge.gageHeightFt, 2)}
                    {gauge.gageHeightFt !== null && (
                      <span className="ml-0.5 text-[10px] font-semibold">ft</span>
                    )}
                  </div>
                </div>

                <div
                  className="rounded-lg p-2 text-center"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div
                    className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Thermometer className="h-3 w-3" />
                    Temp
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold tabular-nums">
                    {formatNumber(gauge.waterTempF, 1)}
                    {gauge.waterTempF !== null && (
                      <span className="ml-0.5 text-[10px] font-semibold">°F</span>
                    )}
                  </div>
                </div>
              </div>

              {thermalStress && (
                <div
                  className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-bold"
                  style={{
                    borderColor: 'var(--accent-danger)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--accent-danger)',
                  }}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Trout Thermal Stress (≥{GIS_GUARDRAILS.thermalStressTempF}°F) — Consider cool
                    headwaters or resting fish
                  </span>
                </div>
              )}

              {loadingTrend ? (
                <div
                  className="rounded-lg border px-3 py-2 text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-muted)',
                  }}
                >
                  Loading 7-day USGS trend…
                </div>
              ) : hasDischargeTrend || hasTempTrend ? (
                <div className="space-y-2">
                  {hasDischargeTrend && (
                    <Sparkline
                      points={nearestGaugeTrend?.points ?? []}
                      metric="discharge"
                      label="7-Day Discharge Trend"
                    />
                  )}
                  {hasTempTrend && (
                    <Sparkline
                      points={nearestGaugeTrend?.points ?? []}
                      metric="temp"
                      label="7-Day Water Temp Trend"
                    />
                  )}
                </div>
              ) : (
                <div
                  className="rounded-lg border px-3 py-2.5 text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <div className="flex items-center justify-between font-medium">
                    <span>7-Day Gauge Trend</span>
                    <span>No 7-day history</span>
                  </div>
                </div>
              )}

              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Observed:{' '}
                {isNoDataGauge
                  ? 'No active gauge observation'
                  : formatObservedTime(gauge.observedAt, gauge.fetchedAt)}
              </p>
            </>
          )}
        </section>

        {/* Michigan Field & Fly Guide + Solunar Moon Phase */}
        {(() => {
          const guide = getStreamFieldGuide(p, gauge, { troutTrails });
          const solunar = getSolunarSnapshot();
          const sourceBadge =
            guide.profileSource === 'dnr_trout_trail'
              ? { label: 'DNR Trout Trails Verified', bg: '#b45309' }
              : guide.profileSource === 'river_profile'
                ? { label: 'River-Specific Profile', bg: '#0f766e' }
                : { label: 'Watershed Estimate', bg: '#475569' };
          const activeSeasonGuide =
            guide.seasonalFlies.find((s) => s.season === activeSeason) ??
            guide.seasonalFlies[0];

          return (
            <section
              id="drawer-field-guide"
              aria-labelledby="drawer-guide-heading"
              className="space-y-3 rounded-xl border p-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="drawer-guide-heading"
                  className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Fish className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  Michigan Field &amp; Fly Guide
                </h3>
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {solunar.phaseEmoji} {solunar.phaseName} ({solunar.illuminationPct}%)
                </span>
              </div>

              {/* Reach Label & Profile Source Badge */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  id="field-guide-reach-label"
                  className="text-xs font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {guide.reachLabel}
                </span>
                <span
                  id="field-guide-source-badge"
                  className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                  style={{ backgroundColor: sourceBadge.bg }}
                >
                  {sourceBadge.label}
                </span>
              </div>

              {guide.dnrTroutTrailNote && (
                <div
                  id="field-guide-dnr-note"
                  className="rounded-lg border px-2.5 py-1.5 text-[11px] font-medium"
                  style={{
                    borderColor: '#b45309',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <strong style={{ color: '#b45309' }}>DNR Biologist Note: </strong>
                  {guide.dnrTroutTrailNote}
                </div>
              )}

              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {guide.summary}
              </p>

              {guide.tempVerdict && (
                <div
                  className="rounded-lg border px-2.5 py-2 text-xs font-semibold"
                  style={{
                    borderColor:
                      guide.tempVerdict.tone === 'stress'
                        ? 'var(--accent-danger-solid)'
                        : guide.tempVerdict.tone === 'prime'
                          ? 'var(--accent-primary-solid)'
                          : 'var(--accent-amber-solid)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {guide.tempVerdict.label}
                </div>
              )}

              {/* Solunar & Moon Phase Bite Window */}
              <div
                className="rounded-lg p-2.5 text-xs"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {solunar.phaseEmoji} Moon &amp; Solunar Bite: {solunar.biteRating}
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                    {solunar.bestTimes}
                  </span>
                </div>
                <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {solunar.biteNote}
                </p>
              </div>

              {/* Wading / Boat Access & Prime Spots */}
              <div className="grid grid-cols-1 gap-2 text-xs">
                <div className="rounded-lg p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Wade / Bank / Boat Style
                  </div>
                  <p className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {guide.accessStyle}
                  </p>
                </div>
                <div className="rounded-lg p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Prime Holding Water &amp; Reaches
                  </div>
                  <p className="mt-0.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    {guide.primeLocations}
                  </p>
                </div>
              </div>

              {/* Target Species Breakdown */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Target Species, Peak Dates &amp; Ideal Temps
                </div>
                <div className="space-y-1.5">
                  {guide.species.map((sp) => (
                    <div
                      key={sp.species}
                      className="rounded-lg border p-2 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                          {sp.species}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{
                            backgroundColor:
                              sp.likelihood === 'Primary'
                                ? '#15803d'
                                : sp.likelihood === 'Seasonal'
                                  ? '#0369a1'
                                  : '#64748b',
                          }}
                        >
                          {sp.likelihood} · {sp.idealTempF}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        <strong>Dates:</strong> {sp.bestDates} · <strong>Best Time:</strong> {sp.bestTimeOfDay}
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <strong>Where:</strong> {sp.holdingWater}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive 4-Season Fly & Hatch Calendar */}
              <div className="space-y-1.5 text-xs">
                <div
                  className="rounded-lg p-2.5 space-y-2"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Seasonal Fly &amp; Hatch Guide
                    </div>
                    {activeSeasonGuide && (
                      <span
                        className="text-[10px] font-bold"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {activeSeasonGuide.months}
                      </span>
                    )}
                  </div>

                  <div
                    role="tablist"
                    aria-label="Seasonal Fly Calendar"
                    className="grid grid-cols-4 gap-1"
                  >
                    {guide.seasonalFlies.map((entry) => {
                      const isSelected = activeSeasonGuide?.season === entry.season;
                      return (
                        <button
                          key={entry.season}
                          id={`season-tab-${entry.season.toLowerCase()}`}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setActiveSeason(entry.season)}
                          className="rounded-lg border px-1.5 py-1 text-[11px] font-extrabold transition-colors"
                          style={{
                            borderColor: isSelected
                              ? entry.isClosedSeason
                                ? 'var(--accent-danger-solid)'
                                : 'var(--accent-primary-solid)'
                              : 'var(--border-subtle)',
                            backgroundColor: isSelected
                              ? entry.isClosedSeason
                                ? 'var(--accent-danger-solid)'
                                : 'var(--accent-primary-solid)'
                              : 'var(--bg-surface-solid)',
                            color: isSelected ? '#ffffff' : 'var(--text-primary)',
                          }}
                        >
                          {entry.season}
                        </button>
                      );
                    })}
                  </div>

                  {activeSeasonGuide?.isClosedSeason ? (
                    <div
                      id="season-closed-notice"
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-bold"
                      style={{
                        borderColor: 'var(--accent-danger-solid)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--accent-danger)',
                      }}
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <div>Closed Season ({p.regCode} · FO-200)</div>
                        <p className="mt-0.5 font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {activeSeasonGuide.note ||
                            'Fishing is closed during winter on this regulation type. Confirm Michigan DNR FO-200 open season dates before fishing.'}
                        </p>
                      </div>
                    </div>
                  ) : activeSeasonGuide ? (
                    <div className="space-y-1.5" id="season-fly-panel">
                      {activeSeasonGuide.hatches.length > 0 && (
                        <div>
                          <div
                            className="text-[10px] font-bold uppercase"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Key Hatches &amp; Forage
                          </div>
                          <p className="mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {activeSeasonGuide.hatches.join(' · ')}
                          </p>
                        </div>
                      )}
                      {activeSeasonGuide.patterns.length > 0 && (
                        <div>
                          <div
                            className="text-[10px] font-bold uppercase"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Top Patterns
                          </div>
                          <ul
                            className="mt-0.5 list-disc space-y-0.5 pl-4 text-[11px]"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {activeSeasonGuide.patterns.map((pattern) => (
                              <li key={pattern}>{pattern}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {activeSeasonGuide.note && (
                        <p className="text-[11px] italic" style={{ color: 'var(--text-secondary)' }}>
                          {activeSeasonGuide.note}
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="rounded-lg p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="text-[10px] font-extrabold uppercase" style={{ color: 'var(--text-muted)' }}>
                    {guide.isFliesOnly ? 'Gear Restriction Notice' : 'Top Baits & Lures (Where Legal)'}
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]" style={{ color: 'var(--text-primary)' }}>
                    {guide.topBaitsOrLures.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Hidden Coldwater Feeders Tip */}
              <div
                className="rounded-lg border px-2.5 py-2 text-[11px]"
                style={{
                  borderColor: 'var(--accent-river)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>Hidden Spots &amp; Cold Feeders: </strong>
                {guide.hiddenSpotTip}
              </div>
            </section>
          );
        })()}

        {/* Bonus Multi-Species River Guide (Pike, Bass, Catfish, Perch & Crappie) */}
        {(() => {
          const selectedIds =
            multiSpeciesFilter?.enabled && multiSpeciesFilter.species.length > 0
              ? multiSpeciesFilter.species
              : ALL_MULTI_SPECIES;
          const msGuide = getRiverMultiSpeciesGuide(p, selectedIds, drawerTacklePref);
          return (
            <section
              id="drawer-multispecies-guide"
              aria-labelledby="drawer-multispecies-heading"
              className="space-y-2.5 rounded-xl border p-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                id="drawer-multispecies-toggle"
                type="button"
                aria-expanded={showMultiSpecies}
                onClick={() => setShowMultiSpecies((prev) => !prev)}
                className="flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="min-w-0">
                  <h3
                    id="drawer-multispecies-heading"
                    className="flex flex-wrap items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Fish className="h-4 w-4 shrink-0" style={{ color: '#0f766e' }} />
                    <span>Multi-Species Guide (Pike · Bass · Catfish · Panfish)</span>
                  </h3>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {msGuide.isTrophyPikeWater
                      ? '★ Trophy Pike Water · Tap to view species, baits & rigs'
                      : `${msGuide.speciesProfiles.length} bonus species on this water · Tap to expand`}
                  </p>
                </div>
                {showMultiSpecies ? (
                  <ChevronUp className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                )}
              </button>

              {showMultiSpecies && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {msGuide.riverContext}
                  </p>

                  {/* Inline Tackle & Bait Toggle */}
                  {!msGuide.isGearRestrictedTroutReach && (
                    <div
                      className="grid grid-cols-4 gap-1"
                      role="group"
                      aria-label="Stream Tackle and Bait Mode"
                    >
                      {TACKLE_PREFERENCE_OPTIONS.map((opt) => {
                        const active = drawerTacklePref === opt.id;
                        return (
                          <button
                            key={opt.id}
                            id={`drawer-tackle-${opt.id}`}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setDrawerTacklePref(opt.id)}
                            className="min-h-[28px] rounded-lg border px-1.5 py-1 text-[11px] font-bold transition-colors"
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
                  )}

                  {msGuide.isTrophyPikeWater && msGuide.trophyPikeNote && (
                    <div
                      className="rounded-lg border px-2.5 py-2 text-xs font-bold"
                      style={{
                        borderColor: '#15803d',
                        backgroundColor: '#14532d',
                        color: '#fef08a',
                      }}
                    >
                      ★ Trophy Northern Pike Water: {msGuide.trophyPikeNote}
                    </div>
                  )}

                  {msGuide.speciesProfiles.length === 0 ? (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      None of the currently toggled bonus species are common in this reach. Toggle additional species in Filters to view more.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {msGuide.speciesProfiles.map((sp) => {
                        const meta = MULTI_SPECIES_META[sp.species];
                        const badgeBg = theme === 'dark' ? meta.darkColor : meta.color;
                        const tackleLabel =
                          msGuide.isGearRestrictedTroutReach || drawerTacklePref === 'fly'
                            ? 'Fly Patterns'
                            : drawerTacklePref === 'live_bait'
                              ? 'Live Bait'
                              : drawerTacklePref === 'lures'
                                ? 'Lures & Spinners'
                                : 'Baits, Lures & Flies';
                        return (
                          <div
                            key={sp.species}
                            className="rounded-lg border p-2.5 text-xs space-y-1"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-elevated)',
                            }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                {meta.label}
                              </span>
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                                style={{
                                  backgroundColor: badgeBg,
                                  color: getReadableTextOnHex(badgeBg),
                                }}
                              >
                                {sp.abundance} · {sp.bestMonths}
                              </span>
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              <strong>Best Places:</strong> {sp.bestLocations}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-primary)' }}>
                              <strong>{tackleLabel}:</strong> {sp.baitsAndLures}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              <strong>Recommended Rig:</strong> {sp.recommendedRig}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {msGuide.sourceNote}
                  </p>
                </div>
              )}
            </section>
          );
        })()}

        {/* Nearby Access & Crossings */}
        <section
          aria-labelledby="drawer-access-heading"
          className="space-y-2 rounded-xl border p-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h3
            id="drawer-access-heading"
            className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider uppercase"
            style={{ color: 'var(--text-primary)' }}
          >
            <Anchor className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            Nearby Access &amp; Crossings (Ranked by Likelihood)
          </h3>

          {nearbyAccessItems.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Zoom in to Zoom 11+ on the map to load DNR boating access &amp; stream crossings near
              this reach.
            </p>
          ) : (
            <div className="space-y-2">
              {nearbyAccessItems.map((item) => {
                const googleUrl = `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lng}`;
                const appleUrl = `https://maps.apple.com/?daddr=${item.lat},${item.lng}`;
                const tier =
                  item.kind === 'boating'
                    ? scoreAccessPointTier({
                        kind: 'launch',
                        distanceMiles: item.distanceMi,
                        data: {
                          id: item.id,
                          name: item.name,
                          waterbody: '',
                          basType: item.subtitle,
                          description: '',
                          rampCode: null,
                          rampLabel: item.subtitle,
                          recPassportRequired: Boolean(item.recPassportRequired),
                          lat: item.lat,
                          lng: item.lng,
                        },
                      })
                    : scoreAccessPointTier({
                        kind: 'crossing',
                        distanceMiles: item.distanceMi,
                        data: {
                          id: item.id,
                          streamName: '',
                          crossingName: item.name,
                          accessStatus:
                            item.accessTag === 'Public'
                              ? 'public'
                              : item.accessTag === 'Private'
                                ? 'private'
                                : 'unknown',
                          adjacentLandowner: item.subtitle,
                          managingDivision: '',
                          roadSurface: '',
                          roadType: '',
                          passability: '',
                          lat: item.lat,
                          lng: item.lng,
                        },
                      });
                const tagColor =
                  item.accessTag === 'Public'
                    ? '#15803d'
                    : item.accessTag === 'Private'
                      ? '#b91c1c'
                      : '#b45309';
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border p-2.5 text-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-white"
                            style={{ backgroundColor: tier.badgeColor }}
                            title={tier.reason}
                          >
                            {tier.tier} · {tier.label}
                          </span>
                          <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                            {item.name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {item.subtitle}
                          {item.recPassportRequired ? ' · Rec Passport' : ''}
                        </div>
                        <div className="mt-0.5 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                          {tier.reason}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: tagColor }}
                        >
                          {item.accessTag}
                        </span>
                        <span className="tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                          {item.distanceMi.toFixed(1)} mi
                        </span>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <a
                        href={googleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-solid)',
                          color: 'var(--accent-river)',
                        }}
                      >
                        <Navigation className="h-3 w-3" />
                        Google Maps
                      </a>
                      <a
                        href={appleUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-solid)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Navigation className="h-3 w-3" />
                        Apple Maps
                      </a>
                      {onFlyTo && (
                        <button
                          type="button"
                          onClick={() => onFlyTo(item.lat, item.lng, 13.5)}
                          className="ml-auto rounded-lg border px-2 py-1 text-[11px] font-semibold"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface-solid)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Locate
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Action Footer */}
      <div
        className="border-t px-4 py-3"
        style={{
          borderColor: 'var(--border-subtle)',
          paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <button
          id="drawer-drop-waypoint-btn"
          type="button"
          onClick={() => onDropWaypoint(stream, [anchorLng, anchorLat])}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-opacity hover:opacity-95"
          style={{ backgroundColor: 'var(--accent-primary-solid)' }}
        >
          <MapPin className="h-4 w-4" />
          Drop Waypoint on This Stream
        </button>
      </div>
    </aside>
  );
};

export default StreamDetailDrawer;
