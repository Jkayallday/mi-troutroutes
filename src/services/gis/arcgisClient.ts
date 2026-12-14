import { GIS_GUARDRAILS } from '../../config/michiganData';
import type { BoundingBox, GeoJsonFeatureCollection } from '../../types/trout';

export interface ArcGisQueryOptions {
  where?: string;
  outFields?: string;
  maxAllowableOffset?: number;
  maxRecords?: number;
  returnGeometry?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 12_000;

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { name?: string; message?: string };
  return (
    err.name === 'AbortError' ||
    (typeof err.message === 'string' && err.message.includes('Aborted'))
  );
}

function createCombinedAbortSignal(
  externalSignal?: AbortSignal,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): {
  signal: AbortSignal;
  cleanup: () => void;
  didExternalAbort: () => boolean;
} {
  if (externalSignal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const controller = new AbortController();
  let externalAborted = false;

  const onExternalAbort = (): void => {
    externalAborted = true;
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    controller.abort(new Error(`Request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  const cleanup = (): void => {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  };

  return {
    signal: controller.signal,
    cleanup,
    didExternalAbort: () => externalAborted || Boolean(externalSignal?.aborted),
  };
}

function assertValidArcGisPayload<T>(payload: T): T {
  if (
    payload &&
    typeof payload === 'object' &&
    'error' in payload &&
    (payload as { error?: unknown }).error
  ) {
    const arcError = (payload as { error: { code?: number; message?: string } })
      .error;
    throw new Error(
      `ArcGIS error${arcError.code ? ` (${arcError.code})` : ''}: ${
        arcError.message || 'Unknown ArcGIS failure'
      }`
    );
  }
  return payload;
}

export async function fetchArcGisBboxGeoJson<P = Record<string, unknown>>(
  endpointUrl: string,
  bbox: BoundingBox,
  options: ArcGisQueryOptions = {}
): Promise<GeoJsonFeatureCollection<P>> {
  const base = endpointUrl.replace(/\/+$/, '');
  const where = encodeURIComponent(options.where ?? '1=1');
  const outFields = encodeURIComponent(options.outFields ?? '*');

  const parts = [
    `where=${where}`,
    `outFields=${outFields}`,
    `geometry=${bbox.join(',')}`,
    'geometryType=esriGeometryEnvelope',
    'inSR=4326',
    'spatialRel=esriSpatialRelIntersects',
    'outSR=4326',
    'f=geojson',
  ];

  if (options.returnGeometry === false) {
    parts.push('returnGeometry=false');
  }

  if (
    typeof options.maxAllowableOffset === 'number' &&
    Number.isFinite(options.maxAllowableOffset) &&
    options.maxAllowableOffset > 0
  ) {
    parts.push(`maxAllowableOffset=${options.maxAllowableOffset}`);
  }

  if (
    typeof options.maxRecords === 'number' &&
    Number.isFinite(options.maxRecords) &&
    options.maxRecords > 0
  ) {
    parts.push(`resultRecordCount=${Math.floor(options.maxRecords)}`);
  }

  const url = `${base}/query?${parts.join('&')}`;
  const { signal, cleanup, didExternalAbort } = createCombinedAbortSignal(
    options.signal,
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  );

  try {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`ArcGIS HTTP ${response.status} for ${base}`);
    }

    const json = assertValidArcGisPayload(
      (await response.json()) as Partial<GeoJsonFeatureCollection<P>>
    );

    if (json.type !== 'FeatureCollection' || !Array.isArray(json.features)) {
      throw new Error(`Invalid GeoJSON FeatureCollection from ${base}`);
    }

    return {
      type: 'FeatureCollection',
      features: json.features,
    };
  } catch (error) {
    if (didExternalAbort() || isAbortError(error)) {
      if (didExternalAbort()) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      throw new Error(`ArcGIS request timed out for ${base}`);
    }
    throw error;
  } finally {
    cleanup();
  }
}

export async function fetchArcGisJson<T = unknown>(
  url: string,
  externalSignal?: AbortSignal
): Promise<T> {
  const { signal, cleanup, didExternalAbort } = createCombinedAbortSignal(
    externalSignal,
    DEFAULT_TIMEOUT_MS
  );

  try {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`ArcGIS JSON HTTP ${response.status} for ${url}`);
    }
    const data = (await response.json()) as T;
    return assertValidArcGisPayload(data);
  } catch (error) {
    if (didExternalAbort()) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    throw error;
  } finally {
    cleanup();
  }
}

export function getStreamSimplificationOffset(zoom: number): number {
  if (zoom < GIS_GUARDRAILS.midStreamDetailZoom) {
    return 0.008;
  }
  if (zoom < GIS_GUARDRAILS.fullStreamDetailZoom) {
    return 0.002;
  }
  return 0.00015;
}

export function getStreamWhereClause(zoom: number): string {
  if (zoom < GIS_GUARDRAILS.midStreamDetailZoom) {
    return 'Shape__Length > 3500';
  }
  if (zoom < GIS_GUARDRAILS.fullStreamDetailZoom) {
    return 'Shape__Length > 1200';
  }
  return '1=1';
}
