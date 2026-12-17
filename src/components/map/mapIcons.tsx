import React from 'react';
import type maplibregl from 'maplibre-gl';
import { WAYPOINT_CATEGORY_META } from '../../config/michiganData';

export const MAP_SYMBOL_IDS = [
  'sym-dam',
  'sym-tailwater',
  'sym-fly-shop',
  'sym-bait-shop',
  'sym-gauge',
  'sym-gauge-stress',
  'sym-boat-launch',
  'sym-crossing-public',
  'sym-crossing-private',
  'sym-crossing-unknown',
  'sym-trout-trail',
  'sym-cold-feeder',
  'sym-wp-parking',
  'sym-wp-access',
  'sym-wp-hatch',
  'sym-wp-fish',
  'sym-wp-hazard',
  'sym-trophy-pike',
  'sym-pike',
  'sym-bass',
  'sym-catfish',
  'sym-perch',
  'sym-crappie',
  'sym-multispecies',
] as const;

export type MapSymbolId = (typeof MAP_SYMBOL_IDS)[number];

const ICON_SIZE = 64;
const PIXEL_RATIO = 2;

const SYMBOL_ID_SET = new Set<string>(MAP_SYMBOL_IDS);

export function isMapSymbolId(id: string): id is MapSymbolId {
  return SYMBOL_ID_SET.has(id);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBadgeCircle(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

function drawHexBadge(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.save();
  ctx.beginPath();
  const cx = 32;
  const cy = 32;
  const r = 27;
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

function drawDiamondBadge(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(32, 5);
  ctx.lineTo(59, 32);
  ctx.lineTo(32, 59);
  ctx.lineTo(5, 32);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

function drawTeardropPin(ctx: CanvasRenderingContext2D, fill: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(32, 60);
  ctx.bezierCurveTo(22, 46, 11, 36, 11, 24);
  ctx.arc(32, 24, 21, Math.PI, 0, false);
  ctx.bezierCurveTo(53, 36, 42, 46, 32, 60);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();
}

function drawBridgeGlyph(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  // Road deck
  ctx.beginPath();
  ctx.moveTo(16, 27);
  ctx.lineTo(48, 27);
  ctx.stroke();
  // Arch underneath
  ctx.beginPath();
  ctx.arc(32, 41, 11, Math.PI, 0, false);
  ctx.stroke();
  // Pillars
  ctx.fillRect(17, 27, 4, 14);
  ctx.fillRect(43, 27, 4, 14);
  ctx.restore();
}

function drawSymbolOnCanvas(ctx: CanvasRenderingContext2D, id: MapSymbolId): void {
  ctx.clearRect(0, 0, ICON_SIZE, ICON_SIZE);

  switch (id) {
    case 'sym-dam': {
      drawHexBadge(ctx, '#dc2626');
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      // Dam wall trapezoid
      ctx.beginPath();
      ctx.moveTo(19, 20);
      ctx.lineTo(31, 20);
      ctx.lineTo(35, 44);
      ctx.lineTo(19, 44);
      ctx.closePath();
      ctx.fill();
      // Spillway bars
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (const y of [25, 32, 39]) {
        ctx.beginPath();
        ctx.moveTo(37, y);
        ctx.lineTo(47, y + 3);
        ctx.stroke();
      }
      break;
    }

    case 'sym-tailwater': {
      drawHexBadge(ctx, '#0e7490');
      ctx.fillStyle = '#ffffff';
      // Dam wall
      ctx.beginPath();
      ctx.moveTo(18, 17);
      ctx.lineTo(30, 17);
      ctx.lineTo(34, 35);
      ctx.lineTo(18, 35);
      ctx.closePath();
      ctx.fill();
      // Cyan coldwater wave below
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, 43);
      ctx.quadraticCurveTo(24, 37, 32, 43);
      ctx.quadraticCurveTo(40, 49, 48, 43);
      ctx.stroke();
      // Spillway flow
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(35, 22);
      ctx.quadraticCurveTo(43, 24, 46, 35);
      ctx.stroke();
      break;
    }

    case 'sym-fly-shop': {
      drawBadgeCircle(ctx, '#c2410c');
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Fishhook shank + bend + barb
      ctx.beginPath();
      ctx.moveTo(36, 16);
      ctx.lineTo(36, 37);
      ctx.arc(29, 37, 7, 0, Math.PI, false);
      ctx.lineTo(22, 31);
      ctx.stroke();
      // Barb
      ctx.beginPath();
      ctx.moveTo(22, 31);
      ctx.lineTo(26, 35);
      ctx.stroke();
      // Eye
      ctx.beginPath();
      ctx.arc(36, 15, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Hackle feathers
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(36, 22);
      ctx.lineTo(44, 19);
      ctx.moveTo(36, 26);
      ctx.lineTo(45, 25);
      ctx.stroke();
      break;
    }

    case 'sym-bait-shop': {
      drawBadgeCircle(ctx, '#b45309');
      // Bobber (red/white split circle style in crisp white/amber contrast)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(32, 30, 12, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(32, 30, 12, 0, Math.PI * 2);
      ctx.stroke();
      // Bobber stem top & bottom
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(32, 14);
      ctx.lineTo(32, 18);
      ctx.moveTo(32, 42);
      ctx.lineTo(32, 48);
      ctx.stroke();
      break;
    }

    case 'sym-gauge': {
      drawBadgeCircle(ctx, '#0284c7');
      // Water droplet
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(32, 14);
      ctx.bezierCurveTo(22, 27, 20, 34, 20, 38);
      ctx.arc(32, 38, 12, Math.PI, 0, true);
      ctx.bezierCurveTo(44, 34, 42, 27, 32, 14);
      ctx.closePath();
      ctx.fill();
      // Gauge wave line inside droplet
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(23, 38);
      ctx.lineTo(28, 38);
      ctx.lineTo(31, 33);
      ctx.lineTo(35, 42);
      ctx.lineTo(38, 38);
      ctx.lineTo(41, 38);
      ctx.stroke();
      break;
    }

    case 'sym-gauge-stress': {
      drawBadgeCircle(ctx, '#dc2626');
      // Thermometer stem + bulb
      ctx.fillStyle = '#ffffff';
      drawRoundedRect(ctx, 28, 15, 8, 22, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(32, 41, 8, 0, Math.PI * 2);
      ctx.fill();
      // Inner alert bar
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(30.5, 22, 3, 15);
      ctx.beginPath();
      ctx.arc(32, 41, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sym-boat-launch': {
      drawBadgeCircle(ctx, '#16a34a');
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      // Boat hull
      ctx.beginPath();
      ctx.moveTo(16, 33);
      ctx.lineTo(48, 33);
      ctx.lineTo(43, 42);
      ctx.lineTo(21, 42);
      ctx.closePath();
      ctx.fill();
      // Mast / oar silhouette
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(32, 18);
      ctx.lineTo(32, 33);
      ctx.moveTo(32, 19);
      ctx.lineTo(42, 28);
      ctx.stroke();
      // Ramp wave
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(17, 47);
      ctx.quadraticCurveTo(25, 44, 32, 47);
      ctx.quadraticCurveTo(39, 50, 47, 47);
      ctx.stroke();
      break;
    }

    case 'sym-crossing-public': {
      drawDiamondBadge(ctx, '#15803d');
      drawBridgeGlyph(ctx);
      break;
    }

    case 'sym-crossing-private': {
      drawDiamondBadge(ctx, '#dc2626');
      drawBridgeGlyph(ctx);
      break;
    }

    case 'sym-crossing-unknown': {
      drawDiamondBadge(ctx, '#d97706');
      drawBridgeGlyph(ctx);
      break;
    }

    case 'sym-trout-trail': {
      drawBadgeCircle(ctx, '#b45309');
      ctx.fillStyle = '#ffffff';
      // Leaping trout body
      ctx.beginPath();
      ctx.moveTo(17, 36);
      ctx.quadraticCurveTo(30, 18, 46, 28);
      ctx.quadraticCurveTo(34, 36, 22, 42);
      ctx.closePath();
      ctx.fill();
      // Tail fin
      ctx.beginPath();
      ctx.moveTo(20, 39);
      ctx.lineTo(13, 34);
      ctx.lineTo(15, 45);
      ctx.closePath();
      ctx.fill();
      // Eye
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(40, 28, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sym-cold-feeder': {
      drawBadgeCircle(ctx, '#0891b2');
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      // 6-spoke cold spring snowflake
      for (let i = 0; i < 3; i += 1) {
        const angle = (Math.PI / 3) * i;
        const dx = Math.cos(angle) * 14;
        const dy = Math.sin(angle) * 14;
        ctx.beginPath();
        ctx.moveTo(32 - dx, 32 - dy);
        ctx.lineTo(32 + dx, 32 + dy);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(32, 32, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sym-wp-parking': {
      drawTeardropPin(ctx, WAYPOINT_CATEGORY_META.Parking.color);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', 32, 25);
      break;
    }

    case 'sym-wp-access': {
      drawTeardropPin(ctx, WAYPOINT_CATEGORY_META.Access.color);
      ctx.fillStyle = '#ffffff';
      // Simple boot / trail arrow glyph
      ctx.beginPath();
      ctx.moveTo(32, 13);
      ctx.lineTo(42, 25);
      ctx.lineTo(36, 25);
      ctx.lineTo(36, 35);
      ctx.lineTo(28, 35);
      ctx.lineTo(28, 25);
      ctx.lineTo(22, 25);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'sym-wp-hatch': {
      drawTeardropPin(ctx, WAYPOINT_CATEGORY_META['Hatch Note'].color);
      ctx.strokeStyle = '#ffffff';
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2.8;
      // Mayfly wings & body
      ctx.beginPath();
      ctx.ellipse(26, 21, 5, 8, -0.45, 0, Math.PI * 2);
      ctx.ellipse(38, 21, 5, 8, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(32, 16);
      ctx.lineTo(32, 35);
      ctx.stroke();
      break;
    }

    case 'sym-wp-fish': {
      drawTeardropPin(ctx, WAYPOINT_CATEGORY_META['Fish Caught'].color);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(34, 24, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(25, 24);
      ctx.lineTo(19, 19);
      ctx.lineTo(19, 29);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'sym-wp-hazard': {
      drawTeardropPin(ctx, WAYPOINT_CATEGORY_META.Hazard.color);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 32, 25);
      break;
    }

    case 'sym-trophy-pike': {
      // Gold-rimmed deep emerald badge with pike silhouette + trophy star
      ctx.save();
      ctx.beginPath();
      ctx.arc(32, 32, 27, 0, Math.PI * 2);
      ctx.fillStyle = '#14532d';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();
      // Elongated pike body
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(35, 36, 15, 6.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // Forked tail
      ctx.beginPath();
      ctx.moveTo(21, 36);
      ctx.lineTo(12, 29);
      ctx.lineTo(15, 36);
      ctx.lineTo(12, 43);
      ctx.closePath();
      ctx.fill();
      // Gold trophy star above
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', 32, 18);
      ctx.restore();
      break;
    }

    case 'sym-pike': {
      drawBadgeCircle(ctx, '#15803d');
      ctx.fillStyle = '#ffffff';
      // Elongated pike silhouette
      ctx.beginPath();
      ctx.ellipse(36, 32, 14, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(22, 32);
      ctx.lineTo(13, 25);
      ctx.lineTo(16, 32);
      ctx.lineTo(13, 39);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'sym-bass': {
      drawBadgeCircle(ctx, '#0369a1');
      ctx.fillStyle = '#ffffff';
      // Broad-shouldered bass body
      ctx.beginPath();
      ctx.ellipse(35, 32, 13, 8.5, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(23, 33);
      ctx.lineTo(14, 26);
      ctx.lineTo(14, 40);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'sym-catfish': {
      drawBadgeCircle(ctx, '#92400e');
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      // Catfish body
      ctx.beginPath();
      ctx.ellipse(33, 32, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(22, 32);
      ctx.lineTo(14, 26);
      ctx.lineTo(14, 38);
      ctx.closePath();
      ctx.fill();
      // Barbels / whiskers
      ctx.beginPath();
      ctx.moveTo(44, 31);
      ctx.lineTo(52, 26);
      ctx.moveTo(44, 33);
      ctx.lineTo(52, 38);
      ctx.stroke();
      break;
    }

    case 'sym-perch': {
      drawBadgeCircle(ctx, '#b45309');
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(35, 32, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(23, 32);
      ctx.lineTo(14, 25);
      ctx.lineTo(14, 39);
      ctx.closePath();
      ctx.fill();
      // Vertical perch bars
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(31, 25);
      ctx.lineTo(31, 35);
      ctx.moveTo(36, 25);
      ctx.lineTo(36, 35);
      ctx.moveTo(41, 26);
      ctx.lineTo(41, 34);
      ctx.stroke();
      break;
    }

    case 'sym-crappie': {
      drawBadgeCircle(ctx, '#0f766e');
      ctx.fillStyle = '#ffffff';
      // Deep-bodied slab crappie silhouette
      ctx.beginPath();
      ctx.ellipse(35, 32, 11.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(24, 32);
      ctx.lineTo(14, 25);
      ctx.lineTo(14, 39);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'sym-multispecies': {
      drawBadgeCircle(ctx, '#0f766e');
      ctx.fillStyle = '#ffffff';
      // Dual fish silhouette
      ctx.beginPath();
      ctx.ellipse(35, 25, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(25, 25);
      ctx.lineTo(19, 20);
      ctx.lineTo(19, 30);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(30, 40, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(40, 40);
      ctx.lineTo(46, 35);
      ctx.lineTo(46, 45);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
}

export function registerSingleMapIcon(map: maplibregl.Map, id: string): boolean {
  if (!isMapSymbolId(id)) return false;
  if (typeof map.addImage !== 'function') return false;
  if (typeof map.hasImage === 'function' && map.hasImage(id)) return true;

  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
  if (typeof document !== 'undefined' && !isJsdom) {
    const canvas = document.createElement('canvas');
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (ctx) {
      drawSymbolOnCanvas(ctx, id);
      const imageData = ctx.getImageData(0, 0, ICON_SIZE, ICON_SIZE);
      map.addImage(id, imageData, { pixelRatio: PIXEL_RATIO });
      return true;
    }
  }

  // Fallback for headless/jsdom environments where Canvas 2D context is unavailable
  map.addImage(
    id,
    { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 0]) },
    { pixelRatio: PIXEL_RATIO },
  );
  return true;
}

export function registerMapIcons(map: maplibregl.Map): void {
  if (typeof map.addImage !== 'function') return;
  for (const id of MAP_SYMBOL_IDS) {
    registerSingleMapIcon(map, id);
  }
}

export interface MapSymbolSvgProps {
  symbol: MapSymbolId;
  size?: number;
  className?: string;
}

export const MapSymbolSvg: React.FC<MapSymbolSvgProps> = ({
  symbol,
  size = 18,
  className = 'shrink-0',
}) => {
  const commonProps = {
    width: size,
    height: size,
    viewBox: '0 0 64 64',
    className,
    'aria-hidden': true as const,
    'data-map-symbol': symbol,
  };

  switch (symbol) {
    case 'sym-dam':
      return (
        <svg {...commonProps}>
          <polygon
            points="32,5 55,18.5 55,45.5 32,59 9,45.5 9,18.5"
            fill="#dc2626"
            stroke="#ffffff"
            strokeWidth="4.5"
          />
          <polygon points="19,20 31,20 35,44 19,44" fill="#ffffff" />
          <path
            d="M37 25 L47 28 M37 32 L47 35 M37 39 L47 42"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sym-tailwater':
      return (
        <svg {...commonProps}>
          <polygon
            points="32,5 55,18.5 55,45.5 32,59 9,45.5 9,18.5"
            fill="#0e7490"
            stroke="#ffffff"
            strokeWidth="4.5"
          />
          <polygon points="18,17 30,17 34,35 18,35" fill="#ffffff" />
          <path
            d="M35 22 Q43 24 46 35"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M16 43 Q24 37 32 43 Q40 49 48 43"
            fill="none"
            stroke="#67e8f9"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sym-fly-shop':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#c2410c" stroke="#ffffff" strokeWidth="4.5" />
          <path
            d="M36 16 L36 37 A7 7 0 0 1 22 37 L22 31 L26 35"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="36" cy="15" r="2.5" fill="#ffffff" />
          <path
            d="M36 22 L44 19 M36 26 L45 25"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sym-bait-shop':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#b45309" stroke="#ffffff" strokeWidth="4.5" />
          <path d="M20 30 A12 12 0 0 1 44 30 Z" fill="#ffffff" />
          <circle cx="32" cy="30" r="12" fill="none" stroke="#ffffff" strokeWidth="3.2" />
          <path
            d="M32 14 L32 18 M32 42 L32 48"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sym-gauge':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#0284c7" stroke="#ffffff" strokeWidth="4.5" />
          <path
            d="M32 14 C22 27 20 34 20 38 A12 12 0 0 0 44 38 C44 34 42 27 32 14 Z"
            fill="#ffffff"
          />
          <path
            d="M23 38 L28 38 L31 33 L35 42 L38 38 L41 38"
            fill="none"
            stroke="#0284c7"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'sym-gauge-stress':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#dc2626" stroke="#ffffff" strokeWidth="4.5" />
          <rect x="28" y="15" width="8" height="22" rx="4" fill="#ffffff" />
          <circle cx="32" cy="41" r="8" fill="#ffffff" />
          <rect x="30.5" y="22" width="3" height="15" fill="#dc2626" />
          <circle cx="32" cy="41" r="4" fill="#dc2626" />
        </svg>
      );

    case 'sym-boat-launch':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#16a34a" stroke="#ffffff" strokeWidth="4.5" />
          <polygon points="16,33 48,33 43,42 21,42" fill="#ffffff" />
          <path
            d="M32 18 L32 33 M32 19 L42 28"
            stroke="#ffffff"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M17 47 Q25 44 32 47 Q39 50 47 47"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'sym-crossing-public':
    case 'sym-crossing-private':
    case 'sym-crossing-unknown': {
      const fill =
        symbol === 'sym-crossing-public'
          ? '#15803d'
          : symbol === 'sym-crossing-private'
            ? '#dc2626'
            : '#d97706';
      return (
        <svg {...commonProps}>
          <polygon points="32,5 59,32 32,59 5,32" fill={fill} stroke="#ffffff" strokeWidth="4.5" />
          <line x1="16" y1="27" x2="48" y2="27" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M21 41 A11 11 0 0 1 43 41" fill="none" stroke="#ffffff" strokeWidth="3.6" />
          <rect x="17" y="27" width="4" height="14" fill="#ffffff" />
          <rect x="43" y="27" width="4" height="14" fill="#ffffff" />
        </svg>
      );
    }

    case 'sym-trout-trail':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#b45309" stroke="#ffffff" strokeWidth="4.5" />
          <path d="M17 36 Q30 18 46 28 Q34 36 22 42 Z" fill="#ffffff" />
          <polygon points="20,39 13,34 15,45" fill="#ffffff" />
          <circle cx="40" cy="28" r="2" fill="#b45309" />
        </svg>
      );

    case 'sym-cold-feeder':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#0891b2" stroke="#ffffff" strokeWidth="4.5" />
          <path
            d="M18 32 L46 32 M25 20 L39 44 M39 20 L25 44"
            stroke="#ffffff"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <circle cx="32" cy="32" r="4.2" fill="#ffffff" />
        </svg>
      );

    case 'sym-wp-parking':
    case 'sym-wp-access':
    case 'sym-wp-hatch':
    case 'sym-wp-fish':
    case 'sym-wp-hazard': {
      const color =
        symbol === 'sym-wp-parking'
          ? WAYPOINT_CATEGORY_META.Parking.color
          : symbol === 'sym-wp-access'
            ? WAYPOINT_CATEGORY_META.Access.color
            : symbol === 'sym-wp-hatch'
              ? WAYPOINT_CATEGORY_META['Hatch Note'].color
              : symbol === 'sym-wp-fish'
                ? WAYPOINT_CATEGORY_META['Fish Caught'].color
                : WAYPOINT_CATEGORY_META.Hazard.color;
      return (
        <svg {...commonProps}>
          <path
            d="M32 60 C22 46 11 36 11 24 A21 21 0 0 1 53 24 C53 36 42 46 32 60 Z"
            fill={color}
            stroke="#ffffff"
            strokeWidth="4"
          />
          {symbol === 'sym-wp-parking' && (
            <text
              x="32"
              y="28"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="22"
              fontWeight="bold"
              fontFamily="sans-serif"
            >
              P
            </text>
          )}
          {symbol === 'sym-wp-access' && (
            <polygon points="32,13 42,25 36,25 36,35 28,35 28,25 22,25" fill="#ffffff" />
          )}
          {symbol === 'sym-wp-hatch' && (
            <>
              <ellipse cx="26" cy="21" rx="5" ry="8" transform="rotate(-25 26 21)" fill="#ffffff" />
              <ellipse cx="38" cy="21" rx="5" ry="8" transform="rotate(25 38 21)" fill="#ffffff" />
              <line x1="32" y1="16" x2="32" y2="35" stroke="#ffffff" strokeWidth="2.8" />
            </>
          )}
          {symbol === 'sym-wp-fish' && (
            <>
              <ellipse cx="34" cy="24" rx="9" ry="5.5" fill="#ffffff" />
              <polygon points="25,24 19,19 19,29" fill="#ffffff" />
            </>
          )}
          {symbol === 'sym-wp-hazard' && (
            <text
              x="32"
              y="30"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="24"
              fontWeight="bold"
              fontFamily="sans-serif"
            >
              !
            </text>
          )}
        </svg>
      );
    }

    case 'sym-trophy-pike':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#14532d" stroke="#facc15" strokeWidth="4.5" />
          <ellipse cx="35" cy="36" rx="14" ry="6" fill="#ffffff" />
          <polygon points="21,36 12,29 15,36 12,43" fill="#ffffff" />
          <text x="32" y="22" textAnchor="middle" fill="#facc15" fontSize="16" fontWeight="bold">
            ★
          </text>
        </svg>
      );

    case 'sym-pike':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#15803d" stroke="#ffffff" strokeWidth="4.5" />
          <ellipse cx="36" cy="32" rx="14" ry="5.5" fill="#ffffff" />
          <polygon points="22,32 13,25 16,32 13,39" fill="#ffffff" />
        </svg>
      );

    case 'sym-bass':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#0369a1" stroke="#ffffff" strokeWidth="4.5" />
          <ellipse cx="35" cy="32" rx="13" ry="8.5" fill="#ffffff" />
          <polygon points="23,33 14,26 14,40" fill="#ffffff" />
        </svg>
      );

    case 'sym-catfish':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#92400e" stroke="#ffffff" strokeWidth="4.5" />
          <ellipse cx="33" cy="32" rx="12" ry="7" fill="#ffffff" />
          <polygon points="22,32 14,26 14,38" fill="#ffffff" />
          <line x1="44" y1="31" x2="52" y2="26" stroke="#fde68a" strokeWidth="2.6" strokeLinecap="round" />
          <line x1="44" y1="33" x2="52" y2="38" stroke="#fde68a" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 'sym-perch':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#b45309" stroke="#ffffff" strokeWidth="4.5" />
          <ellipse cx="35" cy="32" rx="12" ry="8" fill="#fef08a" />
          <polygon points="23,32 14,25 14,39" fill="#fef08a" />
          <line x1="31" y1="25" x2="31" y2="35" stroke="#78350f" strokeWidth="2.6" />
          <line x1="36" y1="25" x2="36" y2="35" stroke="#78350f" strokeWidth="2.6" />
          <line x1="41" y1="26" x2="41" y2="34" stroke="#78350f" strokeWidth="2.6" />
        </svg>
      );

    case 'sym-crappie':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#0f766e" stroke="#ffffff" strokeWidth="4.5" />
          <ellipse cx="35" cy="32" rx="11.5" ry="10.5" fill="#ffffff" />
          <polygon points="24,32 14,25 14,39" fill="#ffffff" />
        </svg>
      );

    case 'sym-multispecies':
      return (
        <svg {...commonProps}>
          <circle cx="32" cy="32" r="26" fill="#0f766e" stroke="#ffffff" strokeWidth="4.5" />
          <ellipse cx="35" cy="25" rx="10" ry="5" fill="#ffffff" />
          <polygon points="25,25 19,20 19,30" fill="#ffffff" />
          <ellipse cx="30" cy="40" rx="10" ry="5" fill="#fde68a" />
          <polygon points="40,40 46,35 46,45" fill="#fde68a" />
        </svg>
      );
  }
};
