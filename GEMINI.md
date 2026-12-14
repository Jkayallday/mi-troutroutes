# MI TroutRoutes — Project Rules & Architecture Guardrails

## Target Stack
- **Framework:** React 18 + TypeScript + Vite (installable mobile-first PWA for iOS/Android field use)
- **Mapping:** MapLibre GL JS (open-source WebGL vector/raster maps; zero paid API keys required out of the box; optional `VITE_MAPTILER_KEY` env hook for higher-res basemaps)
- **Styling:** Tailwind CSS v4 (high-contrast sunlight-readable light & dark themes, one-handed mobile bottom-sheet drawer)
- **Offline Storage:** IndexedDB via Dexie.js + Workbox Service Worker (`vite-plugin-pwa`)

## GIS Performance Hard Limits
1. **Viewport Bounding-Box (`bbox`) Queries:** Every ArcGIS FeatureServer request MUST use debounced (`300ms`) viewport bounding-box (`geometryType=esriGeometryEnvelope`, `inSR=4326`, `outSR=4326`, `f=geojson`) queries with `AbortController` cancellation on rapid pan/zoom.
2. **Zoom-11 Public Land Gate:** Public land ownership polygons (Michigan State Forests, Huron-Manistee / Hiawatha / Ottawa National Forests, State Parks, Game/Wildlife Areas) MUST be strictly zoom-gated to **zoom level 11 and above (`minzoom: 11`)** with geometry simplification (`maxAllowableOffset`). Zero public land polygon network fetches may fire below zoom 11.
3. **Multi-Zoom Stream Generalization:** Stream polylines MUST generalize cleanly at statewide zoom levels (`Shape__Length > 3500` + higher `maxAllowableOffset` below zoom 8.5, mid-tier reaches below zoom 11) and load full-detail NHD reaches on zoom-in (`zoom >= 11`).
4. **Stream Crossings Zoom Gate:** Road/trail stream crossings (`34,790` statewide points) are gated to `zoom >= 10.5` via `bbox` queries.

## Authoritative Data & Single-File Config Rules
- **No Hardcoded Mock Data:** Runtime services query real public Michigan EGLE/MDNR ArcGIS FeatureServers and USGS Water Services (`nwis/iv` and `nwis/dv`), caching results locally in IndexedDB.
- **Bundled Fallback Policy:** `public/data/fallback-mi-watersheds.json` (real GeoJSON extract covering Au Sable, Manistee, Pere Marquette, and Grand/Rogue watersheds) activates **ONLY** when an upstream endpoint is unreachable or throttled, and MUST trigger a visible fallback indicator in the UI.
- **Single-File Annual Update Hub (`src/config/michiganData.ts`):** ALL ArcGIS/USGS/basemap endpoint URLs, zoom thresholds, and the plain-English Michigan DNR FO-200 / FO-210 regulation lookup table (season dates, gear restrictions, size limits, possession limits, `lastVerifiedYear`, and official DNR Fishing Guide links) MUST live exclusively in `src/config/michiganData.ts`.
- **Stream Detail Verification Badge:** The Stream Detail Drawer MUST display `lastVerifiedYear` alongside a reminder to confirm annual Michigan DNR regulation updates.
- **USGS Unit Conversion:** USGS parameter `00010` returns water temperature in `deg C`; adapters MUST convert to `°F` (`(c * 9) / 5 + 32`) and reject `-999999` sentinel values.

## Parallel Module Ownership
- `@gis-adapters`: `src/config/michiganData.ts`, `src/services/gis/`, `src/services/usgs/`
- `@map-ui`: `src/components/map/`, `src/components/drawer/`, `src/components/filters/`
- `@offline-sync`: `src/storage/`, `src/pwa/`, `src/utils/gpx.ts`
- `@verifier`: `src/__tests__/`, unit/integration tests, production build check, and automated browser acceptance verification

## Acceptance & Verification Gate
Before reporting completion, verify all of the following pass:
1. `npm run typecheck` exits `0`.
2. `npm run test` (Vitest) passes all unit and IndexedDB/GPX tests.
3. `npm run build` exits `0` and generates the Workbox PWA service worker (`sw.js`) and web manifest.
4. Automated browser verification confirms:
   - App boots centered on Michigan (`44.3148, -85.6024`), renders real Designated Trout Streams, and switches cleanly between Guide, Access, and Regulations modes with zero console errors.
   - Public land polygons do NOT fetch below zoom 11 and fetch/render smoothly at zoom 11+ via `bbox`.
   - Clicking a stream opens the detail drawer with FO-200 rules, `lastVerifiedYear`, and nearest live USGS gauge CFS/temp + 7-day sparkline.
   - Filtering by Gear Restricted and Blue Ribbon updates the visible map layer.
   - Waypoints persist across page reloads in IndexedDB and export to valid `.gpx`.
   - Offline region download caches map tiles + vector stream data + rules and serves them cleanly when offline.
