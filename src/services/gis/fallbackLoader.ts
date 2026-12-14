import { MICHIGAN_ENDPOINTS } from '../../config/michiganData';
import type { FallbackWatershedBundle } from '../../types/trout';

let cachedBundle: FallbackWatershedBundle | null = null;
let inFlightPromise: Promise<FallbackWatershedBundle> | null = null;

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    return Promise.reject(abortErr);
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      reject(abortErr);
    };
    signal.addEventListener('abort', onAbort, { once: true });

    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      }
    );
  });
}

export async function loadFallbackBundle(
  signal?: AbortSignal
): Promise<FallbackWatershedBundle> {
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (cachedBundle) {
    return cachedBundle;
  }

  if (!inFlightPromise) {
    inFlightPromise = (async () => {
      const response = await fetch(MICHIGAN_ENDPOINTS.fallbackBundleUrl);
      if (!response.ok) {
        throw new Error(
          `Failed to load fallback watershed bundle (HTTP ${response.status})`
        );
      }
      const bundle = (await response.json()) as FallbackWatershedBundle;
      if (!bundle || !bundle.streams || !Array.isArray(bundle.gauges)) {
        throw new Error('Malformed fallback watershed bundle');
      }
      cachedBundle = bundle;
      return bundle;
    })().finally(() => {
      inFlightPromise = null;
    });
  }

  return raceWithAbort(inFlightPromise, signal);
}

const clearListeners = new Set<() => void>();

export function registerFallbackCacheClearListener(cb: () => void): void {
  clearListeners.add(cb);
}

export function clearFallbackBundleCache(): void {
  cachedBundle = null;
  inFlightPromise = null;
  for (const cb of clearListeners) {
    cb();
  }
}
