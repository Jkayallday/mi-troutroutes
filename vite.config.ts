import dns from 'node:dns';
import type { Connect, Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

dns.setDefaultResultOrder('ipv4first');

const USGS_PROXY_TIMEOUT_MS = 10_000;
const USGS_PROXY_CACHE_TTL_MS = 5 * 60_000;
const USGS_PROXY_EMPTY_PAYLOAD = JSON.stringify({ value: { timeSeries: [] } });

const PRECACHE_PUBLIC_ASSETS = [
  'favicon.svg',
  'pwa-192.svg',
  'pwa-512.svg',
  'data/fallback-mi-watersheds.json',
];

function sanitizeHeaderValue(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7E]/g, '').slice(0, 80) || 'failed';
}

function usgsCleanProxyPlugin(): Plugin {
  const cache = new Map<string, { body: string; expiresAt: number }>();

  const handleUsgsProxy: Connect.NextHandleFunction = async (req, res) => {
    const rawUrl = req.url || '/';
    const suffix = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
    const now = Date.now();
    const cached = cache.get(suffix);
    if (cached && cached.expiresAt > now) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(cached.body);
      return;
    }

    try {
      const upstream = await fetch(`https://waterservices.usgs.gov${suffix}`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MITroutRoutes/1.0',
        },
        signal: AbortSignal.timeout(USGS_PROXY_TIMEOUT_MS),
      });
      const body = await upstream.text();
      if (upstream.ok) {
        if (cache.size > 100) {
          for (const [key, entry] of cache) {
            if (entry.expiresAt <= now) {
              cache.delete(key);
            }
          }
          if (cache.size > 100) {
            cache.clear();
          }
        }
        cache.set(suffix, { body, expiresAt: now + USGS_PROXY_CACHE_TTL_MS });
        res.statusCode = upstream.status;
        res.setHeader(
          'Content-Type',
          upstream.headers.get('content-type') || 'application/json; charset=utf-8',
        );
        res.end(body);
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('X-Usgs-Upstream-Status', String(upstream.status));
      res.end(USGS_PROXY_EMPTY_PAYLOAD);
    } catch (err) {
      if (res.writableEnded) {
        return;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'X-Usgs-Upstream-Status',
        err instanceof Error ? sanitizeHeaderValue(err.message) : 'failed',
      );
      res.end(USGS_PROXY_EMPTY_PAYLOAD);
    }
  };

  return {
    name: 'usgs-clean-proxy',
    configureServer(server) {
      server.middlewares.use('/api/usgs', handleUsgsProxy);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/usgs', handleUsgsProxy);
    },
  };
}

/**
 * Public base path. Defaults to `/` for local dev/preview; set `VITE_BASE_PATH`
 * (e.g. `/mi-troutroutes/`) when deploying under a GitHub Pages project subpath.
 */
const BASE_PATH = (() => {
  const raw = (process.env.VITE_BASE_PATH || '/').trim() || '/';
  const withLead = raw.startsWith('/') ? raw : `/${raw}`;
  return withLead.endsWith('/') ? withLead : `${withLead}/`;
})();

export default defineConfig({
  base: BASE_PATH,
  server: {
    watch: {
      ignored: ['**/.agents/**'],
    },
  },
  plugins: [
    usgsCleanProxyPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: PRECACHE_PUBLIC_ASSETS,
      manifest: {
        name: 'MI TroutRoutes — Michigan Trout Stream Field Map',
        short_name: 'MI TroutRoutes',
        description:
          'Offline-capable Michigan trout stream mapping, DNR FO-200 regulations, public land access, and live USGS stream gauges.',
        theme_color: '#0f2d24',
        background_color: '#f5f2eb',
        display: 'standalone',
        orientation: 'portrait',
        start_url: BASE_PATH,
        scope: BASE_PATH,
        icons: [
          {
            src: 'pwa-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'pwa-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json,woff2}'],
        globIgnores: ['**/node_modules/**/*', ...PRECACHE_PUBLIC_ASSETS],
        navigateFallbackDenylist: [/^\/api\//],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/(gisagoegle\.state\.mi\.us|services3\.arcgis\.com|apps\.fs\.usda\.gov)\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'mi-gis-api-cache',
              networkTimeoutSeconds: 8,
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
            },
          },
          {
            urlPattern:
              /^https:\/\/(services[0-9]?\.arcgis\.com|gis\.kentcountymi\.gov|gis\.miottawa\.org|gis\.emmetcounty\.org|gis\.kalcounty\.com|gis\.battlecreekmi\.gov|gis\.allegancounty\.org|gisservices\.oakgov\.com)\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'mi-property-parcels-cache',
              expiration: {
                maxEntries: 250,
                maxAgeSeconds: 60 * 60 * 24 * 14,
              },
            },
          },
          {
            urlPattern: /^https:\/\/tiles\.arcgis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'regrid-parcel-tiles-cache',
              expiration: {
                maxEntries: 1500,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: /^https:\/\/waterservices\.usgs\.gov\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'usgs-telemetry-cache',
              networkTimeoutSeconds: 8,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 3,
              },
            },
          },
          {
            urlPattern: /^https:\/\/api\.waterdata\.usgs\.gov\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'usgs-ogc-api-cache',
              networkTimeoutSeconds: 8,
              expiration: {
                maxEntries: 60,
                maxAgeSeconds: 60 * 60 * 24 * 3,
              },
            },
          },
          {
            urlPattern: /^https:\/\/(basemap\.nationalmap\.gov|a\.tile\.opentopomap\.org|server\.arcgisonline\.com|basemaps\.cartocdn\.com|api\.maptiler\.com)\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'basemap-tiles-cache',
              expiration: {
                maxEntries: 2500,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'maplibre-glyphs-cache',
              expiration: {
                maxEntries: 300,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/__tests__/setup.ts'],
  },
});
