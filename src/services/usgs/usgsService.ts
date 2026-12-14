import { GIS_GUARDRAILS, MICHIGAN_ENDPOINTS } from '../../config/michiganData';
import type {
  UsgsGaugeReading,
  UsgsGaugeTrend,
  UsgsSparklinePoint,
} from '../../types/trout';
import { isAbortError } from '../gis/arcgisClient';
import {
  loadFallbackBundle,
  registerFallbackCacheClearListener,
} from '../gis/fallbackLoader';
import { haversineMiles } from '../gis/spatialUtils';

const USGS_TIMEOUT_MS = 15_000;
let proxyUnavailableInSession = false;

registerFallbackCacheClearListener(() => {
  proxyUnavailableInSession = false;
});

export function resetUsgsProxySession(): void {
  proxyUnavailableInSession = false;
}

interface UsgsRawValueEntry {
  value?: string | number | null;
  dateTime?: string | null;
}

interface UsgsRawTimeSeries {
  sourceInfo?: {
    siteName?: string;
    siteCode?: Array<{ value?: string }>;
    geoLocation?: {
      geogLocation?: {
        latitude?: number;
        longitude?: number;
      };
    };
  };
  variable?: {
    variableCode?: Array<{ value?: string }>;
    noDataValue?: number;
  };
  values?: Array<{
    value?: UsgsRawValueEntry[];
  }>;
}

interface UsgsRawPayload {
  value?: {
    timeSeries?: UsgsRawTimeSeries[];
  };
}

export function celsiusToFahrenheit(c: number): number {
  return Math.round(((c * 9) / 5 + 32) * 10) / 10;
}

function parseValidUsgsValue(
  rawValue: unknown,
  noDataValue?: number
): number | null {
  if (rawValue === null || rawValue === undefined || rawValue === '') {
    return null;
  }
  const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
  if (!Number.isFinite(num)) {
    return null;
  }
  if (num === -999999 || num <= -99999) {
    return null;
  }
  if (
    typeof noDataValue === 'number' &&
    Number.isFinite(noDataValue) &&
    num === noDataValue
  ) {
    return null;
  }
  return num;
}

function isObservedTimestampStale(observedAt: string | null): boolean {
  if (!observedAt) {
    return false;
  }
  const parsed = Date.parse(observedAt);
  if (Number.isNaN(parsed)) {
    return false;
  }
  const ageMs = Date.now() - parsed;
  return ageMs > GIS_GUARDRAILS.usgsStaleMinutes * 60_000;
}

export function parseUsgsIvResponse(
  json: unknown,
  status: 'live' | 'cached' | 'fallback' = 'live'
): UsgsGaugeReading[] {
  const payload = json as UsgsRawPayload | null | undefined;
  const seriesList = payload?.value?.timeSeries;
  if (!Array.isArray(seriesList)) {
    return [];
  }

  const bySite = new Map<string, UsgsGaugeReading>();
  const now = Date.now();

  for (const ts of seriesList) {
    const siteCode = ts.sourceInfo?.siteCode?.[0]?.value?.trim();
    const siteName = ts.sourceInfo?.siteName?.trim();
    const lat = ts.sourceInfo?.geoLocation?.geogLocation?.latitude;
    const lng = ts.sourceInfo?.geoLocation?.geogLocation?.longitude;

    if (
      !siteCode ||
      typeof lat !== 'number' ||
      !Number.isFinite(lat) ||
      typeof lng !== 'number' ||
      !Number.isFinite(lng)
    ) {
      continue;
    }

    const existing = bySite.get(siteCode) ?? {
      siteCode,
      siteName: siteName || `USGS ${siteCode}`,
      lat,
      lng,
      dischargeCfs: null,
      gageHeightFt: null,
      waterTempF: null,
      waterTempC: null,
      observedAt: null,
      fetchedAt: now,
      isStale: false,
      sourceStatus: status,
    };

    const paramCode = ts.variable?.variableCode?.[0]?.value?.trim();
    const noDataValue = ts.variable?.noDataValue;
    const entries = Array.isArray(ts.values)
      ? ts.values.flatMap((vg) => (Array.isArray(vg?.value) ? vg.value : []))
      : [];

    if (Array.isArray(entries) && entries.length > 0) {
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const entry = entries[i];
        const numeric = parseValidUsgsValue(entry?.value, noDataValue);
        if (numeric === null) {
          continue;
        }

        const obs = entry.dateTime?.trim() || null;
        if (
          obs &&
          (!existing.observedAt ||
            Date.parse(obs) > Date.parse(existing.observedAt))
        ) {
          existing.observedAt = obs;
        }

        if (paramCode === '00060') {
          existing.dischargeCfs = Math.round(numeric * 100) / 100;
        } else if (paramCode === '00065') {
          existing.gageHeightFt = Math.round(numeric * 100) / 100;
        } else if (paramCode === '00010') {
          existing.waterTempC = Math.round(numeric * 10) / 10;
          existing.waterTempF = celsiusToFahrenheit(numeric);
        }
        break;
      }
    }

    const hasValidReading =
      existing.dischargeCfs !== null ||
      existing.gageHeightFt !== null ||
      existing.waterTempF !== null;
    existing.isStale =
      !hasValidReading ||
      existing.observedAt === null ||
      isObservedTimestampStale(existing.observedAt);
    bySite.set(siteCode, existing);
  }

  return Array.from(bySite.values());
}

export function parseUsgsDvSparkline(json: unknown): UsgsSparklinePoint[] {
  const payload = json as UsgsRawPayload | null | undefined;
  const seriesList = payload?.value?.timeSeries;
  if (!Array.isArray(seriesList)) {
    return [];
  }

  const byDate = new Map<string, UsgsSparklinePoint>();

  for (const ts of seriesList) {
    const paramCode = ts.variable?.variableCode?.[0]?.value?.trim();
    const noDataValue = ts.variable?.noDataValue;
    const entries = Array.isArray(ts.values)
      ? ts.values.flatMap((vg) => (Array.isArray(vg?.value) ? vg.value : []))
      : [];

    if (!Array.isArray(entries)) {
      continue;
    }

    for (const entry of entries) {
      const dateRaw = entry?.dateTime?.trim();
      if (!dateRaw) {
        continue;
      }
      const date = dateRaw.slice(0, 10);
      const numeric = parseValidUsgsValue(entry.value, noDataValue);
      if (numeric === null) {
        continue;
      }

      const point = byDate.get(date) ?? {
        date,
        dischargeCfs: null,
        waterTempF: null,
      };

      if (paramCode === '00060') {
        point.dischargeCfs = Math.round(numeric * 10) / 10;
      } else if (paramCode === '00010') {
        point.waterTempF = celsiusToFahrenheit(numeric);
      }

      byDate.set(date, point);
    }
  }

  return Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );
}

interface UsgsOgcDailyFeature {
  properties?: {
    monitoring_location_id?: string;
    time?: string;
    parameter_code?: string;
    value?: string | number | null;
    unit_of_measure?: string;
  };
}

export interface ParseUsgsOgcDailyOptions {
  maxAgeDays?: number;
  nowMs?: number;
}

/**
 * Parse the modern USGS Water Data OGC API `daily` collection response into
 * ascending sparkline points (last 7 days). 00010 arrives in degC → °F.
 * Supports optional `siteCode` and `{ maxAgeDays }` filtering while staying
 * backwards-compatible with 1-argument fixture calls.
 */
export function parseUsgsOgcDailySparkline(
  json: unknown,
  siteCodeOrOptions?: string | ParseUsgsOgcDailyOptions,
  maybeOptions?: ParseUsgsOgcDailyOptions
): UsgsSparklinePoint[] {
  const features = (
    json as { features?: UsgsOgcDailyFeature[] } | null | undefined
  )?.features;
  if (!Array.isArray(features)) {
    return [];
  }

  const expectedSite =
    typeof siteCodeOrOptions === 'string' ? siteCodeOrOptions.trim() : '';
  const options =
    typeof siteCodeOrOptions === 'object' && siteCodeOrOptions !== null
      ? siteCodeOrOptions
      : maybeOptions;

  const cutoffDate =
    typeof options?.maxAgeDays === 'number' &&
    Number.isFinite(options.maxAgeDays) &&
    options.maxAgeDays > 0
      ? new Date(
          (options.nowMs ?? Date.now()) - options.maxAgeDays * 86_400_000
        )
          .toISOString()
          .slice(0, 10)
      : null;

  const byDate = new Map<string, UsgsSparklinePoint>();
  for (const feature of features) {
    const props = feature?.properties;
    if (
      expectedSite &&
      typeof props?.monitoring_location_id === 'string' &&
      props.monitoring_location_id.trim().length > 0
    ) {
      const locId = props.monitoring_location_id.trim();
      if (locId !== expectedSite && locId !== `USGS-${expectedSite}`) {
        continue;
      }
    }

    const date = props?.time?.trim().slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      continue;
    }
    if (cutoffDate && date < cutoffDate) {
      continue;
    }

    const numeric = parseValidUsgsValue(props?.value);
    if (numeric === null) {
      continue;
    }
    const point = byDate.get(date) ?? {
      date,
      dischargeCfs: null,
      waterTempF: null,
    };
    if (props?.parameter_code === '00060') {
      point.dischargeCfs = Math.round(numeric * 10) / 10;
    } else if (props?.parameter_code === '00010') {
      const unit = (props.unit_of_measure ?? 'degC').toLowerCase();
      point.waterTempF = unit.includes('f')
        ? Math.round(numeric * 10) / 10
        : celsiusToFahrenheit(numeric);
    } else {
      continue;
    }
    byDate.set(date, point);
  }

  return Array.from(byDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-7);
}

function isLocalhostBrowser(): boolean {
  if (typeof window === 'undefined' || !window.location) {
    return false;
  }
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1';
}

interface UsgsFetchResult {
  data: unknown;
  upstreamDegradedStatus: string | null;
}

async function fetchJsonWithTimeout(
  url: string,
  externalSignal?: AbortSignal,
  timeoutMs: number = USGS_TIMEOUT_MS
): Promise<UsgsFetchResult> {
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
    controller.abort(new Error(`USGS request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`USGS HTTP ${response.status}`);
    }
    const upstreamDegradedStatus =
      typeof response.headers?.get === 'function'
        ? response.headers.get('x-usgs-upstream-status')
        : null;
    const data = (await response.json()) as unknown;
    return { data, upstreamDegradedStatus };
  } catch (error) {
    if (externalAborted || (externalSignal?.aborted && isAbortError(error))) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function fetchUsgsEndpoints(
  pathSuffix: string,
  directBase: string,
  signal?: AbortSignal
): Promise<unknown> {
  const startMs = Date.now();
  const cleanDirect = directBase.replace(/\/+$/, '');
  const queryStart = pathSuffix.indexOf('?');
  const query = queryStart >= 0 ? pathSuffix.slice(queryStart) : '';
  const directUrl = `${cleanDirect}/${query}`;
  const proxyUrl = `${MICHIGAN_ENDPOINTS.usgsDevProxyBase}${pathSuffix}`;
  const isIvRequest = pathSuffix.startsWith('/nwis/iv');

  let lastError: unknown = new Error('USGS endpoints unreachable');

  let skipDirectRetry = false;

  if (isLocalhostBrowser() && !proxyUnavailableInSession) {
    const proxyTimeoutMs = Math.min(11_000, USGS_TIMEOUT_MS);
    try {
      const { data, upstreamDegradedStatus } = await fetchJsonWithTimeout(
        proxyUrl,
        signal,
        proxyTimeoutMs
      );
      const seriesList = (data as UsgsRawPayload | null | undefined)?.value
        ?.timeSeries;
      const isEmptySeries =
        !Array.isArray(seriesList) || seriesList.length === 0;

      if (upstreamDegradedStatus) {
        lastError = new Error(
          `USGS proxy upstream degraded: ${upstreamDegradedStatus}`
        );
        if (/timeout|aborted|failed/i.test(upstreamDegradedStatus)) {
          proxyUnavailableInSession = true;
        }
        const elapsed = Date.now() - startMs;
        if (/timeout|aborted/i.test(upstreamDegradedStatus) && elapsed >= 8_500) {
          skipDirectRetry = true;
        }
      } else if (isIvRequest && isEmptySeries) {
        lastError = new Error('USGS proxy returned empty NWIS IV timeSeries');
      } else {
        return data;
      }
    } catch (error) {
      if (isAbortError(error) && signal?.aborted) {
        throw error;
      }
      lastError = error;
      proxyUnavailableInSession = true;
      const elapsed = Date.now() - startMs;
      if (elapsed >= 9_500) {
        skipDirectRetry = true;
      }
    }
  }

  if (skipDirectRetry) {
    throw lastError;
  }

  const elapsed = Date.now() - startMs;
  const remainingBudgetMs = Math.max(4_000, USGS_TIMEOUT_MS + 1_000 - elapsed);
  try {
    const { data } = await fetchJsonWithTimeout(
      directUrl,
      signal,
      Math.min(USGS_TIMEOUT_MS, remainingBudgetMs)
    );
    return data;
  } catch (error) {
    if (isAbortError(error) && signal?.aborted) {
      throw error;
    }
    throw error ?? lastError;
  }
}

export async function fetchMichiganLiveGauges(
  options: { signal?: AbortSignal; forceOffline?: boolean } = {}
): Promise<{ gauges: UsgsGaugeReading[]; isFallback: boolean }> {
  if (options.signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (options.forceOffline) {
    const bundle = await loadFallbackBundle(options.signal);
    return { gauges: bundle.gauges, isFallback: true };
  }

  try {
    const payload = await fetchUsgsEndpoints(
      '/nwis/iv/?format=json&stateCd=MI&parameterCd=00060,00065,00010&siteStatus=active&siteType=ST',
      MICHIGAN_ENDPOINTS.usgsInstantaneousValues,
      options.signal
    );
    const gauges = parseUsgsIvResponse(payload, 'live');
    const hasValidReading = gauges.some(
      (g) =>
        g.dischargeCfs !== null ||
        g.gageHeightFt !== null ||
        g.waterTempF !== null
    );
    if (gauges.length > 0 && hasValidReading) {
      return { gauges, isFallback: false };
    }
  } catch (error) {
    if (isAbortError(error) && options.signal?.aborted) {
      throw error;
    }
  }

  const bundle = await loadFallbackBundle(options.signal);
  return { gauges: bundle.gauges, isFallback: true };
}

export async function fetchGauge7DaySparkline(
  siteCode: string,
  options: { signal?: AbortSignal; forceOffline?: boolean } = {}
): Promise<UsgsGaugeTrend> {
  if (options.signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const trimmedSite = siteCode.trim();
  if (options.forceOffline || !trimmedSite) {
    return {
      siteCode,
      points: [],
      fetchedAt: Date.now(),
    };
  }

  const encodedSite = encodeURIComponent(trimmedSite);
  const startIsoDate = new Date(
    Date.now() - GIS_GUARDRAILS.usgsOgcLookbackDays * 86_400_000
  )
    .toISOString()
    .slice(0, 10);

  let ogcReached = false;

  try {
    const ogcUrl =
      `${MICHIGAN_ENDPOINTS.usgsOgcDailyValues}?f=json` +
      `&monitoring_location_id=USGS-${encodedSite}` +
      `&parameter_code=00060,00010&statistic_id=00003` +
      `&time=${startIsoDate}/..&sortby=-time&limit=50`;
    const { data: ogcPayload } = await fetchJsonWithTimeout(
      ogcUrl,
      options.signal,
      USGS_TIMEOUT_MS
    );
    ogcReached = true;
    const ogcPoints = parseUsgsOgcDailySparkline(ogcPayload, trimmedSite, {
      maxAgeDays: GIS_GUARDRAILS.usgsOgcMaxAgeDays,
    });
    if (ogcPoints.length > 0) {
      return {
        siteCode,
        points: ogcPoints,
        fetchedAt: Date.now(),
        isFallback: false,
      };
    }
  } catch (error) {
    if (isAbortError(error) && options.signal?.aborted) {
      throw error;
    }
  }

  try {
    const cleanDvBase = MICHIGAN_ENDPOINTS.usgsDailyValues.replace(/\/+$/, '');
    const dvDirectUrl =
      `${cleanDvBase}/?format=json&sites=${encodedSite}` +
      `&parameterCd=00060,00010&period=P7D&statCd=00003`;
    const { data: payload } = await fetchJsonWithTimeout(
      dvDirectUrl,
      options.signal,
      11_000
    );
    const dvPoints = parseUsgsDvSparkline(payload);
    if (dvPoints.length > 0) {
      return {
        siteCode,
        points: dvPoints,
        fetchedAt: Date.now(),
        isFallback: false,
      };
    }
  } catch (error) {
    if (isAbortError(error) && options.signal?.aborted) {
      throw error;
    }
  }

  if (!ogcReached) {
    try {
      const bundle = await loadFallbackBundle(options.signal);
      const fallbackPoints = bundle.gaugeTrends?.[trimmedSite] ?? [];
      if (fallbackPoints.length > 0) {
        return {
          siteCode,
          points: fallbackPoints,
          fetchedAt: Date.now(),
          isFallback: true,
        };
      }
    } catch (error) {
      if (isAbortError(error) && options.signal?.aborted) {
        throw error;
      }
    }
  }

  return {
    siteCode,
    points: [],
    fetchedAt: Date.now(),
    isFallback: false,
  };
}

function tokenizeStreamName(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\bau\s+sable\b/g, 'ausable')
    .replace(
      /\b(river|creek|brook|branch|north|south|east|west|middle|main|stream|trout)\b/g,
      ' '
    )
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

export function findNearestGaugeForStream(
  lat: number,
  lng: number,
  streamName: string,
  gauges: UsgsGaugeReading[]
): { gauge: UsgsGaugeReading; distanceMiles: number } | null {
  const validGauges = gauges.filter(
    (g) => Number.isFinite(g.lat) && Number.isFinite(g.lng)
  );
  if (validGauges.length === 0) {
    return null;
  }

  const activeGauges = validGauges.filter(
    (g) =>
      g.dischargeCfs !== null ||
      g.gageHeightFt !== null ||
      g.waterTempF !== null
  );
  const candidates = activeGauges.length > 0 ? activeGauges : validGauges;
  const streamTokens = tokenizeStreamName(streamName || '');

  let bestAny: {
    gauge: UsgsGaugeReading;
    distanceMiles: number;
    score: number;
  } | null = null;
  let bestFlowTemp: {
    gauge: UsgsGaugeReading;
    distanceMiles: number;
    score: number;
  } | null = null;

  for (const gauge of candidates) {
    const dist = haversineMiles(lat, lng, gauge.lat, gauge.lng);
    const siteLower = gauge.siteName
      .toLowerCase()
      .replace(/\bau\s+sable\b/g, 'ausable');
    const nameMatches =
      streamTokens.length > 0 &&
      streamTokens.some((tok) => siteLower.includes(tok));

    // Give a small 2-mile preference to a gauge explicitly located on the same river
    const score = nameMatches ? Math.max(0, dist - 2) : dist;
    const roundedDist = Math.round(dist * 10) / 10;

    if (!bestAny || score < bestAny.score) {
      bestAny = { gauge, distanceMiles: roundedDist, score };
    }

    const hasFlowOrTemp =
      gauge.dischargeCfs !== null || gauge.waterTempF !== null;
    if (hasFlowOrTemp && (!bestFlowTemp || score < bestFlowTemp.score)) {
      bestFlowTemp = { gauge, distanceMiles: roundedDist, score };
    }
  }

  if (!bestAny) {
    return null;
  }

  if (
    bestAny.gauge.dischargeCfs === null &&
    bestAny.gauge.waterTempF === null &&
    bestFlowTemp &&
    bestFlowTemp.distanceMiles <= 25 &&
    bestFlowTemp.score <= bestAny.score + 10
  ) {
    return {
      gauge: bestFlowTemp.gauge,
      distanceMiles: bestFlowTemp.distanceMiles,
    };
  }

  return { gauge: bestAny.gauge, distanceMiles: bestAny.distanceMiles };
}
