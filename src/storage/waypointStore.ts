import type { WaypointRecord } from '../types/trout';
import { db } from './db';

export type SaveWaypointInput = Omit<WaypointRecord, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: string;
};

function generateWaypointId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `wp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function listWaypoints(): Promise<WaypointRecord[]> {
  return db.waypoints.orderBy('createdAt').reverse().toArray();
}

export async function saveWaypoint(input: SaveWaypointInput): Promise<WaypointRecord> {
  if (
    !Number.isFinite(input.lat) ||
    !Number.isFinite(input.lng) ||
    input.lat < -90 ||
    input.lat > 90 ||
    input.lng < -180 ||
    input.lng > 180
  ) {
    throw new RangeError('Waypoint coordinates must be valid finite latitude/longitude values');
  }

  const now = Date.now();
  const trimmedId = input.id?.trim();
  const id = trimmedId && trimmedId.length > 0 ? trimmedId : generateWaypointId();
  const existing = trimmedId ? await db.waypoints.get(id) : undefined;

  const record: WaypointRecord = {
    category: input.category,
    title: input.title,
    lat: input.lat,
    lng: input.lng,
    streamName: input.streamName,
    flyPattern: input.flyPattern,
    waterTempF:
      input.waterTempF !== null && Number.isFinite(input.waterTempF)
        ? input.waterTempF
        : null,
    fishSpecies: input.fishSpecies,
    fishLengthIn:
      input.fishLengthIn !== null && Number.isFinite(input.fishLengthIn)
        ? input.fishLengthIn
        : null,
    notes: input.notes,
    photoDataUrl: input.photoDataUrl,
    id,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await db.waypoints.put(record);
  return record;
}

export async function deleteWaypoint(id: string): Promise<void> {
  await db.waypoints.delete(id);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('FileReader did not produce a string data URL'));
        }
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error('Failed to read file as data URL'));
      };
      reader.readAsDataURL(file);
      return;
    }

    reject(new Error('FileReader is not available in this environment'));
  });
}

export async function resizeImageToDataUrl(file: File, maxDim = 960): Promise<string> {
  const rawDataUrl = await readFileAsDataUrl(file);

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUrl;
  }

  const canvas = document.createElement('canvas');
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch {
    ctx = null;
  }

  if (!ctx) {
    return rawDataUrl;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: string): void => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(result);
      }
    };

    const timer = setTimeout(() => {
      finish(rawDataUrl);
    }, 4000);

    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width <= 0 || height <= 0) {
          finish(rawDataUrl);
          return;
        }

        const safeMaxDim = Math.max(1, maxDim);
        if (width > safeMaxDim || height > safeMaxDim) {
          const scale = safeMaxDim / Math.max(width, height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        if (compressed && compressed.startsWith('data:image/')) {
          finish(compressed);
        } else {
          finish(rawDataUrl);
        }
      } catch {
        finish(rawDataUrl);
      }
    };

    img.onerror = () => {
      finish(rawDataUrl);
    };

    img.src = rawDataUrl;
  });
}
