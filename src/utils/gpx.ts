import type { WaypointCategory, WaypointRecord } from '../types/trout';

const WAYPOINT_GPX_SYMBOLS: Record<WaypointCategory, string> = {
  Parking: 'Parking Area',
  Access: 'Boat Ramp',
  'Hatch Note': 'Information',
  'Fish Caught': 'Fishing Area',
  Hazard: 'Danger Area',
};

export function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
      '',
    )
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isValidCoordinatePair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function formatCoordinate(value: number): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const rounded = Number(value.toFixed(6));
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function formatTimestampIso(ts: number, fallbackIso: string): string {
  if (!Number.isFinite(ts)) {
    return fallbackIso;
  }
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? fallbackIso : d.toISOString();
}

function buildWaypointDescription(wp: WaypointRecord): string {
  const parts: string[] = [];

  if (wp.streamName) {
    parts.push(`Stream: ${wp.streamName}`);
  }
  if (wp.flyPattern) {
    parts.push(`Fly: ${wp.flyPattern}`);
  }
  if (wp.waterTempF !== null && Number.isFinite(wp.waterTempF)) {
    parts.push(`Water Temp: ${wp.waterTempF}°F`);
  }
  if (wp.fishSpecies || (wp.fishLengthIn !== null && Number.isFinite(wp.fishLengthIn))) {
    const fishDetails: string[] = [];
    if (wp.fishSpecies) {
      fishDetails.push(wp.fishSpecies);
    }
    if (wp.fishLengthIn !== null && Number.isFinite(wp.fishLengthIn)) {
      fishDetails.push(`${wp.fishLengthIn}"`);
    }
    if (fishDetails.length > 0) {
      parts.push(`Catch: ${fishDetails.join(' ')}`);
    }
  }
  if (wp.notes) {
    parts.push(`Notes: ${wp.notes}`);
  }

  return parts.join(' | ');
}

export function generateGpxXml(waypoints: WaypointRecord[]): string {
  const generatedTime = new Date().toISOString();

  const waypointElements = waypoints
    .filter((wp) => isValidCoordinatePair(wp.lat, wp.lng))
    .map((wp) => {
      const lat = formatCoordinate(wp.lat);
      const lon = formatCoordinate(wp.lng);
      const timeIso = formatTimestampIso(wp.createdAt, generatedTime);
      const name = escapeXml(wp.title || wp.category);
      const sym = escapeXml(WAYPOINT_GPX_SYMBOLS[wp.category] ?? 'Flag, Blue');
      const type = escapeXml(wp.category);
      const desc = escapeXml(buildWaypointDescription(wp));

      return [
        `  <wpt lat="${lat}" lon="${lon}">`,
        `    <time>${timeIso}</time>`,
        `    <name>${name}</name>`,
        `    <desc>${desc}</desc>`,
        `    <sym>${sym}</sym>`,
        `    <type>${type}</type>`,
        '  </wpt>',
      ].join('\n');
    })
    .join('\n');

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="MI TroutRoutes" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <metadata>',
    '    <name>MI TroutRoutes Field Waypoints</name>',
    `    <time>${generatedTime}</time>`,
    '  </metadata>',
  ];

  if (waypointElements.length > 0) {
    lines.push(waypointElements);
  }

  lines.push('</gpx>');
  return lines.join('\n');
}

export function generateWaypointsJson(waypoints: WaypointRecord[]): string {
  return JSON.stringify(waypoints, null, 2);
}

export function triggerTextDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}
