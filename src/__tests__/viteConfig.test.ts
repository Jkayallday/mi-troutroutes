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
