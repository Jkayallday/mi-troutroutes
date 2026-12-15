import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Download,
  FileDown,
  MapPin,
  Navigation,
  Plus,
  SquareDashedMousePointer,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { WAYPOINT_CATEGORY_META } from '../../config/michiganData';
import { estimateOfflineRegion } from '../../storage/offlineRegionManager';
import { resizeImageToDataUrl, type SaveWaypointInput } from '../../storage/waypointStore';
import { getReadableTextOnHex } from '../../utils/colorContrast';
import {
  generateGpxXml,
  generateWaypointsJson,
  triggerTextDownload,
} from '../../utils/gpx';
import type {
  BaseLayerId,
  BoundingBox,
  OfflineRegionRecord,
  ThemeMode,
  WaypointCategory,
  WaypointRecord,
} from '../../types/trout';

export type FieldToolsTab = 'waypoints' | 'offline';

export interface WaypointDraftSeed {
  lat: number;
  lng: number;
  streamName?: string;
  category?: WaypointCategory;
  title?: string;
}

export interface FieldToolsDrawerProps {
  isOpen: boolean;
  activeTab: FieldToolsTab;
  onChangeTab: (tab: FieldToolsTab) => void;
  onClose: () => void;
  waypoints: WaypointRecord[];
  waypointDraftSeed?: WaypointDraftSeed | null;
  onClearWaypointSeed?: () => void;
  mapCenter: [number, number];
  dropWaypointMode: boolean;
  onToggleDropWaypointMode: () => void;
  onSaveWaypoint: (input: SaveWaypointInput) => Promise<void> | void;
  onDeleteWaypoint: (id: string) => Promise<void> | void;
  onExportGpx?: () => void;
  onExportJson?: () => void;
  offlineRegions: OfflineRegionRecord[];
  currentBbox: BoundingBox;
  baseLayer: BaseLayerId;
  offlineSelectMode: boolean;
  onToggleOfflineSelectMode: () => void;
  offlineDraftBbox: BoundingBox | null;
  offlineRegionNameSeed?: string | null;
  onSetOfflineDraftBbox: (bbox: BoundingBox | null) => void;
  onDownloadOfflineRegion: (
    name: string,
    bbox: BoundingBox,
    onProgress: (done: number, total: number) => void,
  ) => Promise<void>;
  onDeleteOfflineRegion: (id: string) => Promise<void> | void;
  isOfflineSimulated: boolean;
  onToggleOfflineSimulated: () => void;
  onFlyTo: (lat: number, lng: number, zoom?: number) => void;
  onFlyToBbox?: (bbox: BoundingBox) => void;
  theme?: ThemeMode;
}

const WAYPOINT_CATEGORIES: WaypointCategory[] = [
  'Parking',
  'Access',
  'Hatch Note',
  'Fish Caught',
  'Hazard',
];

function getCategoryColor(cat: WaypointCategory): string {
  const raw = WAYPOINT_CATEGORY_META as unknown as Record<string, unknown>;
  const entry = raw?.[cat];
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    if (typeof obj.color === 'string') return obj.color;
  }
  switch (cat) {
    case 'Parking':
      return '#2563eb';
    case 'Access':
      return '#059669';
    case 'Hatch Note':
      return '#d97706';
    case 'Fish Caught':
      return '#0284c7';
    case 'Hazard':
      return '#dc2626';
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatBboxSummary(bbox: BoundingBox): string {
  return `${bbox[1].toFixed(3)}°N..${bbox[3].toFixed(3)}°N, ${bbox[0].toFixed(3)}°W..${bbox[2].toFixed(3)}°W`;
}

export const FieldToolsDrawer: React.FC<FieldToolsDrawerProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  waypoints,
  waypointDraftSeed,
  onClearWaypointSeed,
  mapCenter,
  dropWaypointMode,
  onToggleDropWaypointMode,
  onSaveWaypoint,
  onDeleteWaypoint,
  onExportGpx,
  onExportJson,
  offlineRegions,
  currentBbox,
  baseLayer,
  offlineSelectMode,
  onToggleOfflineSelectMode,
  offlineDraftBbox,
  offlineRegionNameSeed,
  onSetOfflineDraftBbox,
  onDownloadOfflineRegion,
  onDeleteOfflineRegion,
  isOfflineSimulated,
  onToggleOfflineSimulated,
  onFlyTo,
  onFlyToBbox,
}) => {
  // Waypoint Form state
  const [showWaypointForm, setShowWaypointForm] = useState(false);
  const [wpCategory, setWpCategory] = useState<WaypointCategory>('Access');
  const [wpTitle, setWpTitle] = useState('');
  const [wpStreamName, setWpStreamName] = useState('');
  const [wpFlyPattern, setWpFlyPattern] = useState('');
  const [wpWaterTemp, setWpWaterTemp] = useState('');
  const [wpSpecies, setWpSpecies] = useState('');
  const [wpLengthIn, setWpLengthIn] = useState('');
  const [wpNotes, setWpNotes] = useState('');
  const [wpPhotoDataUrl, setWpPhotoDataUrl] = useState<string | null>(null);
  const [wpLat, setWpLat] = useState<number>(mapCenter[1]);
  const [wpLng, setWpLng] = useState<number>(mapCenter[0]);
  const [savingWp, setSavingWp] = useState(false);

  // Offline Download state
  const [regionName, setRegionName] = useState('Au Sable Field Sector');
  const [downloadProgress, setDownloadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [downloadingRegion, setDownloadingRegion] = useState(false);
  const [offlineError, setOfflineError] = useState<string | null>(null);

  useEffect(() => {
    if (waypointDraftSeed) {
      setShowWaypointForm(true);
      setWpLat(waypointDraftSeed.lat);
      setWpLng(waypointDraftSeed.lng);
      setWpStreamName(waypointDraftSeed.streamName ?? '');
      if (waypointDraftSeed.category) setWpCategory(waypointDraftSeed.category);
      if (waypointDraftSeed.title) setWpTitle(waypointDraftSeed.title);
    }
  }, [waypointDraftSeed]);

  useEffect(() => {
    if (offlineRegionNameSeed && offlineRegionNameSeed.trim().length > 0) {
      setRegionName(offlineRegionNameSeed.trim());
    }
  }, [offlineRegionNameSeed]);

  const effectiveDraftBbox = offlineDraftBbox ?? currentBbox;

  const regionEstimate = useMemo(
    () => estimateOfflineRegion(effectiveDraftBbox, 8, 13),
    [effectiveDraftBbox],
  );

  if (!isOpen) {
    return null;
  }

  const openFormAtCenter = () => {
    setWpLat(mapCenter[1]);
    setWpLng(mapCenter[0]);
    setWpTitle('');
    setWpStreamName('');
    setWpFlyPattern('');
    setWpWaterTemp('');
    setWpSpecies('');
    setWpLengthIn('');
    setWpNotes('');
    setWpPhotoDataUrl(null);
    setShowWaypointForm(true);
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 960);
      setWpPhotoDataUrl(dataUrl);
    } catch {
      // Ignore invalid image input gracefully
    }
  };

  const handleSubmitWaypoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingWp) return;
    setSavingWp(true);
    try {
      const parsedTemp = wpWaterTemp.trim() ? Number(wpWaterTemp) : null;
      const parsedLength = wpLengthIn.trim() ? Number(wpLengthIn) : null;
      await onSaveWaypoint({
        category: wpCategory,
        title: wpTitle.trim() || `${wpCategory}${wpStreamName ? ` · ${wpStreamName}` : ''}`,
        lat: Number.isFinite(wpLat) ? wpLat : mapCenter[1],
        lng: Number.isFinite(wpLng) ? wpLng : mapCenter[0],
        streamName: wpStreamName.trim(),
        flyPattern: wpFlyPattern.trim(),
        waterTempF: parsedTemp !== null && Number.isFinite(parsedTemp) ? parsedTemp : null,
        fishSpecies: wpSpecies.trim(),
        fishLengthIn: parsedLength !== null && Number.isFinite(parsedLength) ? parsedLength : null,
        notes: wpNotes.trim(),
        photoDataUrl: wpPhotoDataUrl,
      });
      setShowWaypointForm(false);
      setWpTitle('');
      setWpFlyPattern('');
      setWpWaterTemp('');
      setWpSpecies('');
      setWpLengthIn('');
      setWpNotes('');
      setWpPhotoDataUrl(null);
      onClearWaypointSeed?.();
    } finally {
      setSavingWp(false);
    }
  };

  const handleExportGpx = () => {
    if (onExportGpx) {
      onExportGpx();
      return;
    }
    const xml = generateGpxXml(waypoints);
    triggerTextDownload('mi-troutroutes-waypoints.gpx', xml, 'application/gpx+xml');
  };

  const handleExportJson = () => {
    if (onExportJson) {
      onExportJson();
      return;
    }
    const json = generateWaypointsJson(waypoints);
    triggerTextDownload('mi-troutroutes-waypoints.json', json, 'application/json');
  };

  const handleDownloadRegion = async () => {
    if (downloadingRegion) return;
    setOfflineError(null);
    setDownloadingRegion(true);
    setDownloadProgress({ done: 0, total: Math.max(1, regionEstimate.tileCount) });
    try {
      const trimmedName = regionName.trim() || `MI Region ${new Date().toLocaleDateString()}`;
      await onDownloadOfflineRegion(trimmedName, effectiveDraftBbox, (done, total) => {
        setDownloadProgress({ done, total });
      });
      setDownloadProgress(null);
    } catch (err) {
      setOfflineError(
        err instanceof Error ? err.message : 'Failed to cache offline region.',
      );
    } finally {
      setDownloadingRegion(false);
    }
  };

  const handleFlyToRegion = (region: OfflineRegionRecord) => {
    if (onFlyToBbox) {
      onFlyToBbox(region.bbox);
      return;
    }
    const centerLat = (region.bbox[1] + region.bbox[3]) / 2;
    const centerLng = (region.bbox[0] + region.bbox[2]) / 2;
    onFlyTo(centerLat, centerLng, 11.5);
  };

  return (
    <aside
      id="field-tools-drawer"
      role="dialog"
      aria-label="Field Tools: Waypoints and Offline Maps"
      className="field-panel-solid fixed inset-x-0 bottom-0 z-40 flex max-h-[min(58vh,calc(100vh-var(--header-drawer-top,14rem)-8.75rem))] flex-col overflow-hidden rounded-t-2xl sm:top-[var(--header-drawer-top,11rem)] sm:right-3 sm:bottom-3 sm:left-auto sm:max-h-[calc(100vh-var(--header-drawer-top,11rem)-0.75rem)] sm:w-[420px] sm:rounded-2xl"
    >
      {/* Mobile drag indicator */}
      <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-current opacity-25" />
      </div>

      {/* Header + Tabs */}
      <div className="border-b px-4 pt-3 pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
            Field Tools
          </h2>
          <button
            id="close-field-tools-btn"
            type="button"
            onClick={onClose}
            aria-label="Close field tools"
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

        <div
          role="tablist"
          aria-label="Field Tools Tabs"
          className="mt-2.5 grid grid-cols-2 gap-1 rounded-xl border p-1"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <button
            id="tab-waypoints"
            type="button"
            role="tab"
            aria-selected={activeTab === 'waypoints'}
            onClick={() => onChangeTab('waypoints')}
            className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors"
            style={{
              backgroundColor:
                activeTab === 'waypoints' ? 'var(--accent-primary-solid)' : 'transparent',
              color: activeTab === 'waypoints' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <MapPin className="h-3.5 w-3.5" />
            Waypoints ({waypoints.length})
          </button>

          <button
            id="tab-offline"
            type="button"
            role="tab"
            aria-selected={activeTab === 'offline'}
            onClick={() => onChangeTab('offline')}
            className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors"
            style={{
              backgroundColor:
                activeTab === 'offline' ? 'var(--accent-river-solid)' : 'transparent',
              color: activeTab === 'offline' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
            Offline Maps ({offlineRegions.length})
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="field-scroll flex-1 overflow-y-auto p-4">
        {activeTab === 'waypoints' ? (
          <div className="space-y-4">
            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                id="drop-waypoint-center-btn"
                type="button"
                onClick={openFormAtCenter}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: 'var(--accent-primary-solid)' }}
              >
                <Plus className="h-4 w-4" />
                Drop at Map Center
              </button>

              <button
                id="drop-waypoint-map-btn"
                type="button"
                aria-pressed={dropWaypointMode}
                onClick={onToggleDropWaypointMode}
                className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold"
                style={{
                  borderColor: dropWaypointMode ? 'var(--accent-amber-solid)' : 'var(--border-subtle)',
                  backgroundColor: dropWaypointMode
                    ? 'var(--accent-amber-solid)'
                    : 'var(--bg-elevated)',
                  color: dropWaypointMode ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                <MapPin className="h-4 w-4" />
                {dropWaypointMode ? 'Tap Map Now…' : 'Tap Map to Place'}
              </button>
            </div>

            {/* Inline Waypoint Form */}
            {showWaypointForm && (
              <form
                id="waypoint-form"
                onSubmit={handleSubmitWaypoint}
                className="space-y-3 rounded-xl border p-3.5"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold tracking-wider uppercase">
                    Add Field Waypoint
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setShowWaypointForm(false);
                      onClearWaypointSeed?.();
                    }}
                    className="text-xs font-semibold underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Cancel
                  </button>
                </div>

                <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Coords: {wpLat.toFixed(5)}, {wpLng.toFixed(5)}
                </div>

                <div>
                  <label
                    htmlFor="wp-category-select"
                    className="mb-1 block text-xs font-bold"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Category
                  </label>
                  <select
                    id="wp-category-select"
                    value={wpCategory}
                    onChange={(e) => setWpCategory(e.target.value as WaypointCategory)}
                    className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs font-semibold"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-solid)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {WAYPOINT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wp-title-input"
                      className="mb-1 block text-xs font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Title
                    </label>
                    <input
                      id="wp-title-input"
                      type="text"
                      value={wpTitle}
                      onChange={(e) => setWpTitle(e.target.value)}
                      placeholder="e.g. Sulfurs below bend"
                      className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wp-stream-input"
                      className="mb-1 block text-xs font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Stream
                    </label>
                    <input
                      id="wp-stream-input"
                      type="text"
                      value={wpStreamName}
                      onChange={(e) => setWpStreamName(e.target.value)}
                      placeholder="e.g. Au Sable River"
                      className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="wp-fly-input"
                      className="mb-1 block text-xs font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Fly Pattern
                    </label>
                    <input
                      id="wp-fly-input"
                      type="text"
                      value={wpFlyPattern}
                      onChange={(e) => setWpFlyPattern(e.target.value)}
                      placeholder="e.g. #16 Sulphur"
                      className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wp-temp-input"
                      className="mb-1 block text-xs font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Water Temp (°F)
                    </label>
                    <input
                      id="wp-temp-input"
                      type="number"
                      step="0.5"
                      value={wpWaterTemp}
                      onChange={(e) => setWpWaterTemp(e.target.value)}
                      placeholder="58"
                      className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="wp-species-input"
                      className="mb-1 block text-xs font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Species
                    </label>
                    <input
                      id="wp-species-input"
                      type="text"
                      value={wpSpecies}
                      onChange={(e) => setWpSpecies(e.target.value)}
                      placeholder="Brown / Brook"
                      className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wp-length-input"
                      className="mb-1 block text-xs font-bold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Length (in)
                    </label>
                    <input
                      id="wp-length-input"
                      type="number"
                      step="0.5"
                      value={wpLengthIn}
                      onChange={(e) => setWpLengthIn(e.target.value)}
                      placeholder="14.5"
                      className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-solid)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="wp-notes-input"
                    className="mb-1 block text-xs font-bold"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Notes
                  </label>
                  <textarea
                    id="wp-notes-input"
                    rows={2}
                    value={wpNotes}
                    onChange={(e) => setWpNotes(e.target.value)}
                    placeholder="Parking pullout, wade depth, hatch timing…"
                    className="w-full rounded-lg border p-2 text-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-solid)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="wp-photo-input"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-solid)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {wpPhotoDataUrl ? 'Replace Photo' : 'Attach Field Photo'}
                  </label>
                  <input
                    id="wp-photo-input"
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoSelect}
                    className="sr-only"
                  />
                  {wpPhotoDataUrl && (
                    <div className="flex items-center gap-2">
                      <img
                        src={wpPhotoDataUrl}
                        alt="Waypoint preview"
                        className="h-14 w-14 rounded-lg object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setWpPhotoDataUrl(null)}
                        className="text-xs font-semibold underline"
                        style={{ color: 'var(--accent-danger)' }}
                      >
                        Remove photo
                      </button>
                    </div>
                  )}
                </div>

                <button
                  id="save-waypoint-btn"
                  type="submit"
                  disabled={savingWp}
                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                  style={{ backgroundColor: 'var(--accent-primary-solid)' }}
                >
                  <Check className="h-4 w-4" />
                  {savingWp ? 'Saving to IndexedDB…' : 'Save Waypoint'}
                </button>
              </form>
            )}

            {/* Export Controls */}
            <div className="grid grid-cols-2 gap-2">
              <button
                id="export-gpx-btn"
                type="button"
                onClick={handleExportGpx}
                disabled={waypoints.length === 0}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }}
              >
                <FileDown className="h-3.5 w-3.5" />
                Export .GPX
              </button>
              <button
                id="export-json-btn"
                type="button"
                onClick={handleExportJson}
                disabled={waypoints.length === 0}
                className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-40"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }}
              >
                <FileDown className="h-3.5 w-3.5" />
                Export .JSON
              </button>
            </div>

            {/* Saved Waypoints List */}
            {waypoints.length === 0 ? (
              <div
                className="rounded-xl border p-4 text-center text-xs"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-muted)',
                }}
              >
                No saved waypoints yet. Drop a pin on a stream, parking pullout, or hatch note —
                everything persists locally in IndexedDB.
              </div>
            ) : (
              <ul id="waypoints-list" className="space-y-2">
                {waypoints.map((wp) => {
                  const catColor = getCategoryColor(wp.category);
                  const catTextColor = getReadableTextOnHex(catColor);
                  return (
                    <li
                      key={wp.id}
                      className="rounded-xl border p-3 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div className="flex items-start gap-2.5">
                        {wp.photoDataUrl && (
                          <img
                            src={wp.photoDataUrl}
                            alt={wp.title}
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-extrabold"
                              style={{ backgroundColor: catColor, color: catTextColor }}
                            >
                              {wp.category}
                            </span>
                            <span className="truncate font-bold" style={{ color: 'var(--text-primary)' }}>
                              {wp.title}
                            </span>
                          </div>

                          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {[
                              wp.streamName,
                              wp.flyPattern && `Fly: ${wp.flyPattern}`,
                              wp.waterTempF !== null && `${wp.waterTempF}°F`,
                              wp.fishSpecies &&
                                `${wp.fishSpecies}${wp.fishLengthIn !== null ? ` ${wp.fishLengthIn}"` : ''}`,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>

                          {wp.notes && (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {wp.notes}
                            </p>
                          )}

                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {new Date(wp.createdAt).toLocaleDateString()}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onFlyTo(wp.lat, wp.lng, 13.5)}
                                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-surface-solid)',
                                  color: 'var(--accent-river)',
                                }}
                              >
                                <Navigation className="h-3 w-3" />
                                Fly To
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteWaypoint(wp.id)}
                                aria-label={`Delete waypoint ${wp.title}`}
                                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-surface-solid)',
                                  color: 'var(--accent-danger)',
                                }}
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div id="field-tools-offline-tab" className="space-y-4">
            {/* Offline Field Mode Simulator Toggle */}
            <div
              className="flex items-center justify-between gap-2 rounded-xl border p-3"
              style={{
                borderColor: isOfflineSimulated
                  ? 'var(--accent-amber)'
                  : 'var(--border-subtle)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <div className="flex items-center gap-2.5">
                {isOfflineSimulated ? (
                  <WifiOff className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-amber)' }} />
                ) : (
                  <Wifi className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                )}
                <div>
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Offline Field Mode
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {isOfflineSimulated
                      ? 'Serving cached map tiles, streams & FO-200 rules only'
                      : 'Simulate zero-signal riverbank conditions'}
                  </div>
                </div>
              </div>
              <button
                id="offline-simulate-toggle"
                type="button"
                aria-pressed={isOfflineSimulated}
                onClick={onToggleOfflineSimulated}
                className="min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold text-white"
                style={{
                  backgroundColor: isOfflineSimulated
                    ? 'var(--accent-amber-solid)'
                    : 'var(--accent-primary-solid)',
                }}
              >
                {isOfflineSimulated ? 'Offline On' : 'Go Offline'}
              </button>
            </div>

            {/* Bounding Box Selection Controls */}
            <div
              className="space-y-2.5 rounded-xl border p-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h3 className="text-xs font-extrabold tracking-wider uppercase">
                Select Region to Cache
              </h3>

              <div className="grid grid-cols-2 gap-2">
                <button
                  id="draw-offline-bbox-btn"
                  type="button"
                  aria-pressed={offlineSelectMode}
                  onClick={onToggleOfflineSelectMode}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold"
                  style={{
                    borderColor: offlineSelectMode
                      ? 'var(--accent-amber-solid)'
                      : 'var(--border-subtle)',
                    backgroundColor: offlineSelectMode
                      ? 'var(--accent-amber-solid)'
                      : 'var(--bg-elevated)',
                    color: offlineSelectMode ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  <SquareDashedMousePointer className="h-3.5 w-3.5" />
                  {offlineSelectMode ? 'Drawing Box…' : 'Draw Box on Map'}
                </button>

                <button
                  id="select-viewport-bbox-btn"
                  type="button"
                  onClick={() => onSetOfflineDraftBbox(currentBbox)}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Use Current Viewport
                </button>
              </div>

              {offlineSelectMode && (
                <p
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--accent-amber)',
                  }}
                >
                  Tap two opposite corners on the map to define your offline download bounding box.
                </p>
              )}

              <div
                className="space-y-1 rounded-lg p-2.5 text-xs"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              >
                <div className="flex items-center justify-between">
                  <span style={{ color: 'var(--text-muted)' }}>Active Box:</span>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {offlineDraftBbox ? 'Custom Selection' : 'Current Viewport'}
                  </span>
                </div>
                <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {formatBboxSummary(effectiveDraftBbox)}
                </div>
                <div className="flex items-center justify-between pt-1 font-bold tabular-nums">
                  <span>Z8–Z13 ({baseLayer})</span>
                  <span id="offline-region-estimate">
                    {regionEstimate.tileCount.toLocaleString()} tiles ·{' '}
                    {formatBytes(regionEstimate.estimatedBytes)}
                  </span>
                </div>
                {regionEstimate.cappedWarning && (
                  <div
                    className="flex items-center gap-1.5 pt-1 text-[11px] font-semibold"
                    style={{ color: 'var(--accent-amber)' }}
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>Large area — batch caps at 400 raster tiles; zoom in for max detail.</span>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="offline-region-name-input"
                  className="mb-1 block text-xs font-bold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Region Name
                </label>
                <input
                  id="offline-region-name-input"
                  type="text"
                  value={regionName}
                  onChange={(e) => setRegionName(e.target.value)}
                  placeholder="e.g. Holy Waters Au Sable"
                  className="min-h-[38px] w-full rounded-lg border px-2.5 text-xs font-medium"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-solid)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {offlineError && (
                <div
                  className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                  style={{
                    borderColor: 'var(--accent-danger)',
                    color: 'var(--accent-danger)',
                  }}
                >
                  {offlineError}
                </div>
              )}

              {downloadProgress && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold tabular-nums">
                    <span>Caching tiles &amp; stream data…</span>
                    <span>
                      {downloadProgress.done} / {downloadProgress.total}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.round((downloadProgress.done / Math.max(1, downloadProgress.total)) * 100))}%`,
                        backgroundColor: 'var(--accent-river)',
                      }}
                    />
                  </div>
                </div>
              )}

              <button
                id="download-offline-region-btn"
                type="button"
                disabled={downloadingRegion}
                onClick={handleDownloadRegion}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: 'var(--accent-river-solid)' }}
              >
                <Download className="h-4 w-4" />
                {downloadingRegion ? 'Downloading Offline Region…' : 'Download Offline Region'}
              </button>
            </div>

            {/* Saved Regions List */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold tracking-wider uppercase">
                Saved Offline Regions
              </h3>
              {offlineRegions.length === 0 ? (
                <div
                  className="rounded-xl border p-4 text-center text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-muted)',
                  }}
                >
                  No offline regions cached yet. Select a watershed viewport and tap Download to
                  store basemap tiles, streams, public lands, and FO-200 rules.
                </div>
              ) : (
                <ul id="offline-regions-list" className="space-y-2">
                  {offlineRegions.map((region) => (
                    <li
                      key={region.id}
                      className="rounded-xl border p-3 text-xs"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                            {region.name}
                          </div>
                          <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {region.baseLayer.toUpperCase()} · Z{region.minZoom}–Z{region.maxZoom} ·{' '}
                            {region.tileCount} tiles · {formatBytes(region.estimatedBytes)}
                          </div>
                          <div className="mt-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {region.streamCount} streams · {region.accessCount} access pts ·{' '}
                            {region.publicLandCount} public lands
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {new Date(region.createdAt).toLocaleDateString()}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleFlyToRegion(region)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface-solid)',
                              color: 'var(--accent-river)',
                            }}
                          >
                            <Navigation className="h-3 w-3" />
                            Fly To
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteOfflineRegion(region.id)}
                            aria-label={`Delete offline region ${region.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface-solid)',
                              color: 'var(--accent-danger)',
                            }}
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

export default FieldToolsDrawer;
