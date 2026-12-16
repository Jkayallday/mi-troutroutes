// @vitest-environment node
import path from 'node:path';
import type { VitePWAOptions } from 'vite-plugin-pwa';
import { describe, expect, it, vi } from 'vitest';

type ProxyHandler = (
  req: { url?: string },
  res: {
    statusCode: number;
    writableEnded: boolean;
    setHeader: (name: string, val: string) => void;
    end: (body?: string) => void;
  },
) => Promise<void> | void;

interface MockServer {
  middlewares: {
    use: (pathPrefix: string, handler: ProxyHandler) => void;
  };
}

describe('vite.config.ts Workbox PWA and /api/usgs dev/preview proxy config', () => {
  it('configures OGC Daily + OpenFreeMap glyphs runtimeCaching, /api/ denylist, deduplicated precache globs, and /api/usgs preview proxy', async () => {
    vi.resetModules();

    const captured: { pwaOptions: Partial<VitePWAOptions> | null } = {
      pwaOptions: null,
    };

    vi.doMock('vite-plugin-pwa', async () => {
      const actual = await vi.importActual<typeof import('vite-plugin-pwa')>('vite-plugin-pwa');
      return {
        ...actual,
        VitePWA: (options?: Partial<VitePWAOptions>) => {
          captured.pwaOptions = options ?? null;
          return actual.VitePWA(options);
        },
      };
    });

    const viteConfigPath = path.resolve(process.cwd(), 'vite.config.ts');
    const loaded = (await import(/* @vite-ignore */ viteConfigPath)) as {
      default: {
        server?: {
          watch?: {
            ignored?: string[];
          };
        };
        plugins?: Array<{
          name?: string;
          configureServer?: (server: MockServer) => void;
          configurePreviewServer?: (server: MockServer) => void;
        }>;
      };
    };

    vi.doUnmock('vite-plugin-pwa');

    expect(loaded.default.server?.watch?.ignored).toContain('**/.agents/**');

    expect(captured.pwaOptions).not.toBeNull();
    const pwaOptions = captured.pwaOptions!;
    const wb = pwaOptions.workbox!;

    // Precache deduplication: every includeAssets item is ignored by globIgnores
    const includeAssets = Array.isArray(pwaOptions.includeAssets)
      ? pwaOptions.includeAssets
      : [];
    expect(includeAssets).toEqual([
      'favicon.svg',
      'pwa-192.svg',
      'pwa-512.svg',
      'data/fallback-mi-watersheds.json',
    ]);
    for (const asset of includeAssets) {
      expect(wb.globIgnores).toContain(asset);
    }

    // navigateFallbackDenylist excludes /api/
    expect(
      wb.navigateFallbackDenylist?.some((rx) => rx.test('/api/usgs/nwis/iv/')),
    ).toBe(true);

    // runtimeCaching covers OGC Daily API & OpenFreeMap glyphs
    const ogcRule = wb.runtimeCaching?.find(
      (r) =>
        r.urlPattern instanceof RegExp &&
        r.urlPattern.test('https://api.waterdata.usgs.gov/ogcapi/v0/collections/daily/items'),
    );
    expect(ogcRule).toBeDefined();
    expect(ogcRule?.handler).toBe('NetworkFirst');
    expect(ogcRule?.options?.cacheName).toBe('usgs-ogc-api-cache');

    const glyphsRule = wb.runtimeCaching?.find(
      (r) =>
        r.urlPattern instanceof RegExp &&
        r.urlPattern.test('https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf'),
    );
    expect(glyphsRule).toBeDefined();
    expect(glyphsRule?.handler).toBe('CacheFirst');
    expect(glyphsRule?.options?.cacheName).toBe('maplibre-glyphs-cache');

    // runtimeCaching covers Regrid statewide parcel boundary tiles (Z15-Z17)
    const regridRule = wb.runtimeCaching?.find(
      (r) =>
        r.urlPattern instanceof RegExp &&
        r.urlPattern.test(
          'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/15/11912/8578',
        ),
    );
    expect(regridRule).toBeDefined();
    expect(regridRule?.handler).toBe('CacheFirst');
    expect(regridRule?.options?.cacheName).toBe('regrid-parcel-tiles-cache');

    // runtimeCaching covers live-verified MI county parcel domains & AGOL services[0-9]?.arcgis.com
    const parcelRule = wb.runtimeCaching?.find(
      (r) => r.options?.cacheName === 'mi-property-parcels-cache',
    );
    expect(parcelRule).toBeDefined();
    expect(parcelRule?.handler).toBe('StaleWhileRevalidate');
    expect(parcelRule?.urlPattern).toBeInstanceOf(RegExp);

    const parcelSampleUrls = [
      // Existing county GIS hosts
      'https://gis.kentcountymi.gov/arcgis/rest/services/Parcels/MapServer/0/query',
      'https://gis.miottawa.org/arcgis/rest/services/Parcels/MapServer/0/query',
      'https://gis.emmetcounty.org/arcgis/rest/services/Parcels/MapServer/0/query',
      // Newly verified M3 county GIS hosts
      'https://gis.kalcounty.com/server/rest/services/Hosted/Parcels_2026_Labels/FeatureServer/0/query',
      'https://gis.battlecreekmi.gov/mapping/rest/services/Basemap/MapServer/11/query',
      'https://gis.allegancounty.org/server/rest/services/Hosted/ParcelViewer_ParcelLayer_August2024/FeatureServer/3/query',
      'https://gisservices.oakgov.com/arcgis/rest/services/Enterprise/EnterpriseOpenParcelDataMapService/MapServer/1/query',
      // AGOL hosted MI county parcel FeatureServers across services[0-9]?.arcgis.com
      'https://services.arcgis.com/i0SsdDzLI3mLGmPR/arcgis/rest/services/Parcels_PublicViewer_View/FeatureServer/14/query',
      'https://services1.arcgis.com/4ezfu5dIwH83BUNL/arcgis/rest/services/Washtenaw_County_Parcel_Data/FeatureServer/0/query',
      'https://services2.arcgis.com/OHynDFZ1SVDsGFwm/arcgis/rest/services/BranchCountyParcels/FeatureServer/191/query',
      'https://services3.arcgis.com/fOViEAUKl91t9cT6/arcgis/rest/services/Parcels/FeatureServer/0/query',
      'https://services5.arcgis.com/lcdRo4JSOTVu3FMR/arcgis/rest/services/Benzie_County_Parcels/FeatureServer/1/query',
      'https://services6.arcgis.com/pcT1Mx8rlQHDmzpy/arcgis/rest/services/PivotPointParcelsNewaygo/FeatureServer/0/query',
      'https://services7.arcgis.com/fxYnXhgYKUlZqDAy/arcgis/rest/services/Leelanau_Parcels_2024/FeatureServer/0/query',
      'https://services8.arcgis.com/FmKMwUEmDSC75SQm/arcgis/rest/services/OsceolaCountyParcels_view20240111/FeatureServer/0/query',
      'https://services9.arcgis.com/i2awudUyJK8gxxEe/arcgis/rest/services/Ionia_County_Tax_Parcels/FeatureServer/0/query',
    ];
    for (const url of parcelSampleUrls) {
      expect((parcelRule!.urlPattern as RegExp).test(url), `expected parcel rule to match ${url}`).toBe(
        true,
      );
    }

    // Preserve mi-gis-api-cache NetworkFirst precedence for MI DNR / EGLE / USFS
    const gisApiRule = wb.runtimeCaching?.find(
      (r) =>
        r.urlPattern instanceof RegExp &&
        r.urlPattern.test(
          'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/arcgis/rest/services/DesignatedTroutStreams/FeatureServer/0/query',
        ),
    );
    expect(gisApiRule?.handler).toBe('NetworkFirst');
    expect(gisApiRule?.options?.cacheName).toBe('mi-gis-api-cache');

    // usgs-clean-proxy mounts on BOTH dev and preview servers
    const flatPlugins = (loaded.default.plugins ?? []).flat();
    const proxyPlugin = flatPlugins.find((p) => p?.name === 'usgs-clean-proxy');
    expect(proxyPlugin).toBeDefined();
    expect(typeof proxyPlugin?.configureServer).toBe('function');
    expect(typeof proxyPlugin?.configurePreviewServer).toBe('function');

    let devPath = '';
    proxyPlugin!.configureServer!({
      middlewares: {
        use: (prefix) => {
          devPath = prefix;
        },
      },
    });
    expect(devPath).toBe('/api/usgs');

    let previewPath = '';
    let previewHandler: ProxyHandler | null = null;
    proxyPlugin!.configurePreviewServer!({
      middlewares: {
        use: (prefix, handler) => {
          previewPath = prefix;
          previewHandler = handler;
        },
      },
    });
    expect(previewPath).toBe('/api/usgs');
    expect(previewHandler).not.toBeNull();

    // Verify upstream 503 degrades cleanly to HTTP 200 + X-Usgs-Upstream-Status
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Service Unavailable', { status: 503 }),
    );
    const headers503: Record<string, string> = {};
    let body503 = '';
    const res503 = {
      statusCode: 0,
      writableEnded: false,
      setHeader: (name: string, val: string) => {
        headers503[name.toLowerCase()] = val;
      },
      end: (body?: string) => {
        res503.writableEnded = true;
        body503 = body ?? '';
      },
    };
    await previewHandler!({ url: '/nwis/iv/?format=json&stateCd=MI' }, res503);
    expect(res503.statusCode).toBe(200);
    expect(headers503['x-usgs-upstream-status']).toBe('503');
    expect(JSON.parse(body503)).toEqual({ value: { timeSeries: [] } });

    // Verify upstream fetch throw degrades cleanly with sanitized X-Usgs-Upstream-Status
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('timeout\n\rerror'));
    const headersErr: Record<string, string> = {};
    let bodyErr = '';
    const resErr = {
      statusCode: 0,
      writableEnded: false,
      setHeader: (name: string, val: string) => {
        headersErr[name.toLowerCase()] = val;
      },
      end: (body?: string) => {
        resErr.writableEnded = true;
        bodyErr = body ?? '';
      },
    };
    await previewHandler!({ url: '/nwis/dv/?sites=04136500' }, resErr);
    expect(resErr.statusCode).toBe(200);
    expect(headersErr['x-usgs-upstream-status']).toBe('timeout error');
    expect(headersErr['x-usgs-upstream-status']).not.toMatch(/[\r\n]/);
    expect(JSON.parse(bodyErr)).toEqual({ value: { timeSeries: [] } });
  });
});
