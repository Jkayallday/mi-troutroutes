import React from 'react';
import {
  AlertTriangle,
  LandPlot,
  MapPin,
  Navigation,
  ShieldCheck,
  Trees,
  X,
} from 'lucide-react';
import type { PropertyOwnershipClass, PropertyParcelProperties } from '../../types/trout';

export interface ParcelDetailCardProps {
  property: PropertyParcelProperties | null;
  location: [number, number] | null; // [lng, lat]
  onClose: () => void;
  onDropWaypoint: (coords: [number, number], label: string) => void;
}

function getOwnershipBadgeMeta(ownershipClass: PropertyOwnershipClass): {
  label: string;
  bgColor: string;
  textColor: string;
  Icon: React.FC<{ className?: string }>;
} {
  switch (ownershipClass) {
    case 'public_state':
    case 'public_federal':
    case 'public_local_conservancy':
      return {
        label: 'PUBLIC LAND',
        bgColor: '#047857',
        textColor: '#ffffff',
        Icon: ShieldCheck,
      };
    case 'cfa_public_foot_access':
      return {
        label: 'COMMERCIAL FOREST · FOOT ACCESS',
        bgColor: '#b45309',
        textColor: '#ffffff',
        Icon: Trees,
      };
    case 'private_or_county':
    default:
      return {
        label: 'PRIVATE / COUNTY PARCEL',
        bgColor: '#b91c1c',
        textColor: '#ffffff',
        Icon: LandPlot,
      };
  }
}

export const ParcelDetailCard: React.FC<ParcelDetailCardProps> = ({
  property,
  location,
  onClose,
  onDropWaypoint,
}) => {
  if (!property) return null;

  const badge = getOwnershipBadgeMeta(property.ownershipClass);
  const BadgeIcon = badge.Icon;

  const displayOwner =
    property.ownerName && property.ownerName.trim().length > 0
      ? property.ownerName.trim()
      : 'Owner not listed in county GIS';

  const hasValidAcres =
    typeof property.acres === 'number' && Number.isFinite(property.acres) && property.acres > 0;

  const hasValidCoords =
    Array.isArray(location) && Number.isFinite(location[0]) && Number.isFinite(location[1]);
  const lat = hasValidCoords ? location[1] : null;
  const lng = hasValidCoords ? location[0] : null;
  const googleMapsUrl = hasValidCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : null;
  const appleMapsUrl = hasValidCoords
    ? `https://maps.apple.com/?daddr=${lat},${lng}`
    : null;

  return (
    <aside
      id="parcel-detail-card"
      role="dialog"
      aria-label={`Property ownership details: ${displayOwner}`}
      className="field-panel-solid fixed inset-x-0 bottom-0 z-40 flex max-h-[min(68vh,calc(100vh-var(--header-drawer-top,5.5rem)-1rem))] flex-col overflow-hidden rounded-t-2xl sm:top-[var(--header-drawer-top,5.5rem)] sm:right-3 sm:bottom-3 sm:left-auto sm:max-h-[calc(100vh-var(--header-drawer-top,5.5rem)-0.75rem)] sm:w-[410px] sm:rounded-2xl"
    >
      {/* Mobile drag indicator */}
      <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-current opacity-25" />
      </div>

      {/* Header */}
      <div
        className="flex items-start justify-between gap-3 border-b px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="min-w-0 space-y-1.5">
          <span
            className="tr-badge px-2 py-0.5 text-[10px]"
            style={{ backgroundColor: badge.bgColor, color: badge.textColor }}
          >
            <BadgeIcon className="h-3 w-3 shrink-0" />
            {badge.label}
          </span>

          <h2
            className="text-base font-extrabold leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {displayOwner}
          </h2>

          {property.ownerType && (
            <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {property.ownerType}
            </p>
          )}
        </div>

        <button
          id="close-parcel-card-btn"
          type="button"
          onClick={onClose}
          aria-label="Close property details"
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

      {/* Body */}
      <div className="field-scroll flex-1 space-y-3.5 overflow-y-auto p-4">
        {/* Plain-English Access Rule */}
        <div
          className="rounded-xl border px-3 py-2.5 text-xs"
          style={{
            borderColor: badge.bgColor,
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div
            className="text-[10px] font-extrabold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Access Guidance
          </div>
          <p className="mt-0.5 font-semibold leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            {property.publicAccessNote}
          </p>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          {property.county && (
            <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                County
              </div>
              <div className="mt-0.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                {property.county}
              </div>
            </div>
          )}

          {hasValidAcres && (
            <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Approx. Acreage
              </div>
              <div className="mt-0.5 font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {property.acres!.toLocaleString(undefined, { maximumFractionDigits: 2 })} ac
              </div>
            </div>
          )}

          {property.parcelId && (
            <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Parcel ID (APN)
              </div>
              <div
                className="mt-0.5 break-all font-bold tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {property.parcelId}
              </div>
            </div>
          )}

          {property.plss && (
            <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                PLSS (T/R/S)
              </div>
              <div className="mt-0.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                {property.plss}
              </div>
            </div>
          )}

          {property.propertyClass && (
            <div
              className="col-span-2 rounded-xl p-2.5"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Property / Land Classification
              </div>
              <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                {property.propertyClass}
              </div>
            </div>
          )}

          {property.address && (
            <div
              className="col-span-2 rounded-xl p-2.5"
              style={{ backgroundColor: 'var(--bg-elevated)' }}
            >
              <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                Property Address
              </div>
              <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                {property.address}
              </div>
            </div>
          )}
        </div>

        {/* Source & Coordinates */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-muted)',
          }}
        >
          <span>
            Source: <strong style={{ color: 'var(--text-secondary)' }}>{property.sourceLabel}</strong>
          </span>
          {hasValidCoords && lat !== null && lng !== null && (
            <span className="font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {lat.toFixed(5)}, {lng.toFixed(5)}
            </span>
          )}
        </div>

        {/* Official County Assessor / BS&A Lookup when public GIS omits owner name */}
        {(!property.ownerName ||
          /^(private parcel|owner unlisted|unknown)/i.test(property.ownerName.trim())) && (
          <div
            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
            style={{
              borderColor: 'var(--accent-amber)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            <span>
              This county&apos;s free public GIS omits owner names. Look up via Michigan BS&amp;A:
            </span>
            <a
              href={`https://bsaonline.com/?search=${encodeURIComponent(property.parcelId || property.address || property.county || 'Michigan')}`}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-white"
              style={{ backgroundColor: 'var(--accent-river-solid)' }}
            >
              BS&amp;A Lookup
            </a>
          </div>
        )}

        {/* Quick Actions */}
        {hasValidCoords && lat !== null && lng !== null && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="parcel-drop-pin-btn"
              type="button"
              onClick={() => onDropWaypoint([lng, lat], displayOwner)}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: 'var(--accent-primary-solid)' }}
            >
              <MapPin className="h-3.5 w-3.5" />
              Drop Pin Here
            </button>
            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--accent-river)',
                }}
              >
                <Navigation className="h-3.5 w-3.5" />
                Google Maps
              </a>
            )}
            {appleMapsUrl && (
              <a
                href={appleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                }}
              >
                <Navigation className="h-3.5 w-3.5" />
                Apple Maps
              </a>
            )}
          </div>
        )}

        {/* Legal Reminder */}
        <div
          className="flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-solid)',
            color: 'var(--text-muted)',
          }}
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-amber)' }} />
          <span>
            Property boundaries are approximate planning data. Respect posted signs and verify
            property lines on the ground.
          </span>
        </div>
      </div>
    </aside>
  );
};

export default ParcelDetailCard;
