# Project: MI TroutRoutes

## Architecture
Client-first mobile-first React 18 + TypeScript + Vite 6 Progressive Web App (`MapLibre GL JS` + `Tailwind CSS v4` + `Dexie.js` IndexedDB + `vite-plugin-pwa` Workbox Service Worker) for Michigan trout stream mapping, regulations, USGS telemetry, field waypoints/GPX, and offline watershed caching.

Data flow:
1. **Configuration Hub (`src/config/michiganData.ts`)**: Single-file source of truth for Michigan bounds (`44.3148, -85.6024, z=6.6`), GIS zoom/debounce thresholds (`GIS_GUARDRAILS`), all ArcGIS/USGS/basemap URLs (`MICHIGAN_ENDPOINTS`, `BASEMAP_CONFIGS`), and Michigan DNR FO-200 / FO-210 regulations (`FO200_REGULATIONS`, `DNR_REGULATION_META`, `lastVerifiedYear: 2026`).
2. **GIS & USGS Adapters (`src/services/gis/*`, `src/services/usgs/*`)**: Debounced (`300ms`) viewport `bbox` (`esriGeometryEnvelope`, `EPSG:4326`, `f=geojson`) ArcGIS FeatureServer/MapServer queries with `AbortController` cancellation, strict zoom gates (`zoom >= 11` public lands, `zoom >= 10.5` crossings, multi-zoom stream generalization), USGS `nwis/iv` + OGC Daily (`api.waterdata.usgs.gov`) + `nwis/dv` adapters with `00010` °C→°F conversion and `-999999` sentinel rejection, and graceful degradation to `public/data/fallback-mi-watersheds.json` when upstream is unreachable/throttled.
3. **Map & Field UI (`src/components/{map,drawer,filters}/*`, `src/App.tsx`)**: MapLibre GL JS rendering across 3 modes (`Guide`, `Access`, `Regulations`), 3 no-key basemaps (`Topo`, `Satellite`, `Outdoors`), high-contrast light/dark themes (zero purple-on-dark colors), Stream Detail Drawer with FO-200 rules + `2026` badge + live USGS gauge/7-day SVG sparkline + crossings/access Maps links, Filter Panel, and Field Tools Drawer (Measure, Waypoints, Offline Maps).
4. **Offline & Storage (`src/storage/*`, `src/pwa/*`, `src/utils/gpx.ts`, `vite.config.ts`)**: Dexie IndexedDB (`mi_troutroutes_db`) storing waypoints, offline raster tiles, cached viewport vectors, and cached gauges/trends; `cachedhttps://` MapLibre protocol with in-memory `forcedOfflineMode` (so reloads always boot Online); GPX 1.1 XML export; Workbox Service Worker (`dist/sw.js`) & web manifest (`dist/manifest.webmanifest`).

## Code Layout & Module Ownership
Per `/home/antigravity/GEMINI.md`:
- `@gis-adapters`:
  - `src/config/michiganData.ts`
  - `src/services/gis/` (`arcgisClient.ts`, `streamService.ts`, `accessService.ts`, `fallbackLoader.ts`, `spatialUtils.ts`)
  - `src/services/usgs/` (`usgsService.ts`)
  - `public/data/fallback-mi-watersheds.json`
- `@map-ui`:
  - `src/components/map/` (`TroutMap.tsx`, `ModeSwitcherBar.tsx`, `MapLegend.tsx`)
  - `src/components/drawer/` (`StreamDetailDrawer.tsx`, `FieldToolsDrawer.tsx`, `Sparkline.tsx`)
  - `src/components/filters/` (`FilterPanel.tsx`)
  - `src/App.tsx` (exclusively owned by `@map-ui` remediation worker during Iteration 1)
- `@offline-sync`:
  - `src/storage/` (`db.ts`, `offlineRegionManager.ts`, `waypointStore.ts`)
  - `src/pwa/` (`offlineTileProtocol.ts`, `registerPwa.ts`)
  - `src/utils/gpx.ts`
  - `vite.config.ts` (exclusively owned by `@offline-sync` worker during Iteration 1)
- `@verifier`:
  - `src/__tests__/` (`geminiRulesAndConfig.test.ts`, `gisAndRegulations.test.ts`, `usgsService.test.ts`, `storageAndGpx.test.ts`, plus expanded UI/protocol/regression tests)
  - CLI checks (`npm run typecheck`, `npm run test`, `npm run build`) and automated browser acceptance verification

## Feature Inventory
Every feature identified across Step 0 Surveys (`survey_1`, `survey_2`, `survey_3`) is assigned to Milestone M1 (Final Remediation & Full Acceptance Verification, Step 2B cycle):

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Michigan Boot Center & Bounds | MapLibre boots centered on Michigan (`44.3148, -85.6024`, `z=6.6`), padded bounds, 0 console/page errors, reloads boot Online | M1 | survey_2, survey_3 |
| 2 | Debounced `bbox` ArcGIS Queries + `AbortController` | 300ms debounced `esriGeometryEnvelope` (`inSR=4326`, `outSR=4326`, `f=geojson`) queries with `AbortSignal` propagation across all stream/index/HUC8/access fetches, eliminating 12s statewide GR timeout stall | M1 | survey_1, survey_3 |
| 3 | Zoom-11 Public Land Ownership Gate | Strict `minzoom: 11` gate (0 network fetches below z11); debounced `bbox` + `maxAllowableOffset` at z11+ for EGLE Conservation Lands + USFS Forests | M1 | survey_1, survey_2, survey_3 |
| 4 | Multi-Zoom Stream Generalization & Supplementation | `Shape__Length > 3500` (`z < 8.5`), `> 1200` (`8.5 <= z < 11`), `1=1` (`z >= 11`) + `maxAllowableOffset`; non-stalling boot EGLE query + multi-reach `OBJECTID` GR dedupe + `GRPSeasonStart`/`GRPSeasonEnd` parsing + fast `returnGeometry=false` HUC8 lookup | M1 | survey_1, survey_3 |
| 5 | Zoom-10.5 Stream Crossings Gate & Access | Boating access + crossings (`z >= 10.5` gate); clean `RoadSurface` `'0'` filtering & DNR `ManagingDivision` (`PRD`/`FRD`/`WLD`/`Fish`) public classification | M1 | survey_1, survey_2, survey_3 |
| 6 | Map Modes, Basemaps & Light/Dark Themes | `Guide`, `Access`, `Regulations` modes; `Topo`, `Satellite`, `Outdoors` basemaps (no key required); high-contrast light/dark themes with 0 purple-on-dark colors and 0 desktop header/drawer overlap | M1 | survey_2, survey_3 |
| 7 | Search, Quick Watershed Hubs & GPS Locate | Stream search (top 8), 5 Michigan watershed quick hubs, GPS locate + Z11.5 Access banner shortcut | M1 | survey_2, survey_3 |
| 8 | Single-File Config Hub (`michiganData.ts`) & FO-200/210 Rules | Centralized endpoint URLs, zoom thresholds, `QUALITY_TIER_COLORS`, FO-200/210 regulations, `lastVerifiedYear: 2026` badge + DNR annual update reminder + Guide link | M1 | survey_1, survey_2, survey_3 |
| 9 | Live Michigan USGS Gauges (`nwis/iv`) & °C→°F | `00060`, `00065`, `00010` (`(c*9)/5+32`), `-999999` sentinel rejection, stale/all-null (`observedAt === null`) handling, preferring flow/temp gauges when nearby | M1 | survey_1, survey_3 |
| 10 | 7-Day USGS Sparkline (`OGC Daily` -> `nwis/dv`) | `time=YYYY-MM-DD/..` recency window (14d, `limit=50`) rejecting >21d retired history (`1993`/`Apr-2026`); conditional `hasDischargeTrend` / `hasTempTrend` rendering so temp-only gauges show Temp SVG without `"No 7-day history"` | M1 | survey_1, survey_2, survey_3 |
| 11 | Stream Detail Drawer Crossings & Maps Links | Nearby crossings & boating access within 8 miles with Google Maps & Apple Maps directions links and clean HUC-8 display | M1 | survey_2, survey_3 |
| 12 | Stream Filtering (`GR`, `Blue Ribbon`, Access, Proximity) | Live filtering by `GR`, `Blue Ribbon`, `Public Access`, reg types `Type 1–4`/`BTRA`/`RA`, and radius around GPS/anchor | M1 | survey_2, survey_3 |
| 13 | River Measure Tool | Interactive Haversine polyline distance measurement with Undo/Clear/Done | M1 | survey_3 |
| 14 | Field Waypoints Persistence (IDB) & GPX 1.1 Export | Dexie IndexedDB waypoint CRUD persisting across reloads + XML-escaped GPX 1.1 & JSON export | M1 | survey_2, survey_3 |
| 15 | Offline Region Downloader, `cachedhttps://` & Workbox SW | Z8–Z13 raster tiles + vectors + gauges/trends cached in IDB; in-memory `forcedOfflineMode` (reload boots Online); fallback banner (`gisFallback \|\| usgsFallback`); Workbox `runtimeCaching` incl. `api.waterdata.usgs.gov` + `tiles.openfreemap.org`, `/api/usgs` preview proxy & `navigateFallbackDenylist` | M1 | survey_1, survey_2, survey_3 |

## Milestones
Assessment (Step 1): Remaining scope is targeted defect remediation in an already-implemented codebase plus comprehensive unit/UI tests and full CLI + automated browser acceptance verification (~12 files, <600 changed lines). Fits a single **Step 2B** cycle executed with strict module-ownership workers followed by an independent parallel verification wave (`2 Reviewers + 2 Challengers + 1 Forensic Auditor`).

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Final Remediation & Acceptance Gate | Fix P0/P1 GIS, USGS sparkline/recency, desktop header/drawer overlap, fallback tracking, and Workbox/preview config across exclusive-ownership Workers (`@gis-adapters`, `@map-ui`, `@offline-sync`), expand Vitest suite (`@verifier`), and pass full CLI + automated browser acceptance verification (`dev` + `vite preview` Workbox SW) | none | IN_PROGRESS |

## Interface Contracts
### `@gis-adapters` ↔ `@map-ui`
- `src/config/michiganData.ts` keeps all existing exported symbols (`MICHIGAN_DEFAULT_VIEW`, `GIS_GUARDRAILS`, `MICHIGAN_ENDPOINTS`, `FO200_REGULATIONS`, `DNR_REGULATION_META`, `QUALITY_TIER_COLORS`, `PUBLIC_LAND_COLORS`, `WAYPOINT_CATEGORY_META`, `MICHIGAN_QUICK_HUBS`) backwards-compatible.
- `loadStreamsForViewport(bbox, zoom, options)` keeps signature `(bbox, zoom, { signal?, forceOffline? }) => Promise<StreamViewportResult>` while resolving fast without 12s statewide GR timeout, preserving `AbortSignal`, deduplicating GR reaches by `OBJECTID`, and populating `specialSeason` cleanly.
- `fetchMichiganLiveGauges(options)` keeps signature returning `{ gauges, isFallback, fromCache }`; `App.tsx` tracks `usgsFallback` alongside `gisFallback` to drive `#fallback-status-banner`.
- `fetchGauge7DaySparkline(siteCode, options)` keeps signature returning `UsgsGaugeTrend | null`, adding ISO `time=YYYY-MM-DD/..` filter and filtering stale (>21 day) OGC rows while keeping `parseUsgsOgcDailySparkline(payload, siteCode, options?)` backwards-compatible for existing fixture unit tests.
- `StreamDetailDrawer.tsx` gates `<Sparkline metric="discharge" />` via `hasDischargeTrend` identically to `hasTempTrend`, rendering `"No 7-day history"` only when `!hasDischargeTrend && !hasTempTrend`, and parses `specialSeason` (`"Fishing: ... · Possession: ..."` / `"Possession: ..."`) into separate Fishing Season and Possession Season fields.
- `MapLegend.tsx` synchronizes dark-theme `Regulations` colors 1-for-1 with `TroutMap.tsx` using `FO200_REGULATIONS[code].darkColor`; all UI buttons, pills, and badges maintain WCAG AA `>= 4.5:1` text contrast in both light and dark modes with zero purple-on-dark colors.
- `App.tsx` enforces mutual exclusion between right-side drawers (`StreamDetailDrawer` vs `FieldToolsDrawer`), eliminates `<StrictMode>` duplicate statewide boot queries, pre-caches nearby 7-day `gaugeTrends` during offline region downloads, and coordinates `rightDrawerOpen` / `filterOpen` so `#map-zoom-*`, `#map-locate-btn`, `#stream-search-results`, and `#map-legend` remain unobstructed.

### `@offline-sync` / `vite.config.ts` ↔ `usgsService.ts`
- `/api/usgs` dev & preview proxy (`configureServer` and `configurePreviewServer`) uses upstream timeout `< 15_000ms` (specifically `10_000ms`), returning HTTP `200` `{ value: { timeSeries: [] } }` with `X-Usgs-Upstream-Status` on upstream error/timeout (avoiding browser 5xx console errors); Workbox `navigateFallbackDenylist` includes `/^\/api\//`; `server.watch.ignored` ignores `**/.agents/**`.
- `usgsService.ts` treats empty `{ value: { timeSeries: [] } }` from `/api/usgs` with degraded header cleanly (short-circuiting via `skipDirectRetry` when proxy spent `>= 8_500ms`, preventing 30s double-stalls).
- `offlineTileProtocol.ts` keeps `forcedOfflineMode` strictly in memory (`let forcedOfflineMode = false`) so reloads always boot Online; `gpx.ts` strips XML 1.0 C0 controls, `\uFFFE`/`\uFFFF` non-characters, and unpaired UTF-16 surrogates.
