import maplibregl from 'maplibre-gl';
import { db } from '../storage/db';

const FORCED_OFFLINE_STORAGE_KEY = 'mi_troutroutes_forced_offline';

// 1x1 true transparent RGBA(0,0,0,0) PNG
const TRANSPARENT_1X1_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';

function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

const TRANSPARENT_PNG_BYTES = decodeBase64ToBytes(TRANSPARENT_1X1_PNG_BASE64);

function createEmptyTileBuffer(): ArrayBuffer {
  const copy = new Uint8Array(TRANSPARENT_PNG_BYTES.byteLength);
  copy.set(TRANSPARENT_PNG_BYTES);
  return copy.buffer;
}

function clearLegacyForcedOfflineFlag(): void {
  // Earlier builds persisted forced-offline in sessionStorage, which made the
  // app reload stuck offline. Forced offline is now in-memory only.
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(FORCED_OFFLINE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

clearLegacyForcedOfflineFlag();

let forcedOfflineMode = false;
let protocolRegistered = false;

export function setForcedOfflineMode(offline: boolean): void {
  forcedOfflineMode = offline;
}

export function isForcedOfflineMode(): boolean {
  return forcedOfflineMode;
}

export function isEffectivelyOffline(): boolean {
  if (isForcedOfflineMode()) {
    return true;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  return false;
}

export function toCachedTileUrl(httpsUrl: string): string {
  return httpsUrl.replace(/^https:\/\//i, 'cachedhttps://');
}

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }

  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('FileReader did not return an ArrayBuffer'));
        }
      };
      reader.onerror = () => {
        reject(reader.error ?? new Error('Failed to read blob as ArrayBuffer'));
      };
      reader.readAsArrayBuffer(blob);
    });
  }

  return new Response(blob).arrayBuffer();
}

export async function resolveCachedTile(
  url: string,
  signal?: AbortSignal,
): Promise<{ data: ArrayBuffer }> {
  const httpsUrl = url.replace(/^cachedhttps:\/\//i, 'https://');

  try {
    const byUrl = await db.offlineTiles.where('url').equals(httpsUrl).first();
    const row = byUrl ?? (await db.offlineTiles.get(httpsUrl));
    if (row) {
      if (
        row.blob &&
        (typeof row.blob.arrayBuffer === 'function' ||
          (typeof Blob !== 'undefined' && row.blob instanceof Blob))
      ) {
        try {
          const data = await blobToArrayBuffer(row.blob);
          if (data.byteLength > 0) {
            return { data };
          }
        } catch {
          // Fall back to row.bytes if Blob decoding fails
        }
      }
      if (
        row.bytes instanceof ArrayBuffer ||
        Object.prototype.toString.call(row.bytes) === '[object ArrayBuffer]'
      ) {
        const copy = new Uint8Array(row.bytes as ArrayBuffer).slice();
        if (copy.byteLength > 0) {
          return { data: copy.buffer };
        }
      }
      if (ArrayBuffer.isView(row.bytes)) {
        const view = row.bytes as ArrayBufferView;
        const copy = new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice();
        if (copy.byteLength > 0) {
          return { data: copy.buffer };
        }
      }
    }
  } catch {
    // Fall through to offline check / network fetch if IndexedDB lookup fails
  }

  if (isEffectivelyOffline()) {
    return { data: createEmptyTileBuffer() };
  }

  try {
    const response = await fetch(httpsUrl, signal ? { signal } : undefined);
    if (response.ok) {
      const contentType = (response.headers?.get('content-type') || '').toLowerCase();
      if (
        !contentType.includes('json') &&
        !contentType.includes('html') &&
        !contentType.includes('xml')
      ) {
        const data = await response.arrayBuffer();
        if (data.byteLength > 0) {
          return { data };
        }
      }
    }
  } catch {
    // Return empty tile cleanly without surfacing uncaught network errors
  }

  return { data: createEmptyTileBuffer() };
}

export function registerOfflineTileProtocol(): void {
  if (protocolRegistered) {
    return;
  }

  const gl =
    typeof maplibregl?.addProtocol === 'function'
      ? maplibregl
      : (globalThis as { maplibregl?: typeof maplibregl }).maplibregl;

  if (!gl || typeof gl.addProtocol !== 'function') {
    return;
  }

  protocolRegistered = true;

  gl.addProtocol('cachedhttps', (requestParameters, abortController) =>
    resolveCachedTile(requestParameters.url, abortController?.signal),
  );
}
