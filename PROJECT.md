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
| 16 | True USFS Surface Ownership (`EDW_SurfaceOwnership_01`) | Replace USFS proclamation boundary (`EDW_ForestSystemBoundaries_01`) with `EDW_SurfaceOwnership_01/MapServer/0` (`ownerclassification='USDA FOREST SERVICE'`) so private riverfront inholdings are never falsely shaded as Federal land | M2 | spec_miner_survey_v2_2 |
| 17 | Michigan Commercial Forest (CFA) & PAD-US 4.1 Ownership | Add statewide DNR Commercial Forest Act (`CommercialForestParcels_View/FeatureServer/0`, `ParcelStatusText='Active'`, real `FullLegalName` owner names, open to public foot fishing) + USGS PAD-US 4.1 (`Fee_Managers_PADUS/FeatureServer/0`, `Own_Name IN ('FWS','NPS','BLM')`, excluding DOD/MIL) at `zoom >= 11` | M2 | spec_miner_survey_v2_2 |
| 18 | Zoom-Gated Parcel Ownership (`DNR LOTS` Z13+ & County Parcels Z13.5+) | Add `DNRLOTSParcelsOPENDATA/FeatureServer/4` (`CurrentRights IN ('Surface','Surface and Mineral')`) at `zoom >= 13` and 5 live-verified zero-key CORS-enabled county parcel endpoints (Kent, Ottawa, Emmet, Antrim, Marquette) filtered by county bbox at `zoom >= 13.5` (non-blocking `Promise.allSettled`, zero mocked owner names) | M2 | spec_miner_survey_v2_2, explorer_survey_v2_3 |
| 19 | TroutRoutes Map-First Chrome (`ModeSwitcherBar` + `BottomNavBar` + `MapLayersSheet`) | Slim single-row top search/mode bar (`--header-drawer-top`), mobile/desktop bottom navigation ribbon (`Layers`, `Filters`, `Waypoints`, `Measure`, `Offline`), and unified `MapLayersSheet` (Base Layers, Map Modes, Property Ownership Z11+/Z13+ toggles, Overlays, `Zoom Fade` smart declutter) while keeping all existing tested DOM IDs directly reachable | M2 | spec_miner_survey_v2_1, explorer_survey_v2_3 |
| 20 | TroutRoutes Cartography & Tap-to-Inspect `ParcelDetailCard` | Z=1.5 `property-parcels` layers (crisp red private/county outlines `#dc2626`/`#f87171`, amber selection highlight, owner labels Z14.5+), CFA distinct dashed/amber styling, `streams-public-halo` corridor cue, tiered stream widths, line-following `streams-labels`, `ScaleControl`, deterministic click priority (Tools → POIs → Streams → Parcels → Public Lands), and `#parcel-detail-card` with legal disclaimer | M2 | spec_miner_survey_v2_1, spec_miner_survey_v2_2, explorer_survey_v2_3 |
| 21 | Redesigned TroutRoutes Stream Card (`StreamDetailDrawer`) | Mobile Peek ↔ Expand sheet, 4-stat summary strip (`Reach`, `Access Pts`, `Ramps`, `Public Access`), 1-tap Quick Actions (`Directions`, `Drop Pin`, `Offline Stream` pre-seeding offline bbox), preserving `#dnr-verified-badge` (`2026`), FO-200 rules, USGS gauge + 7-day `Sparkline`, and dual Google/Apple Maps links | M2 | spec_miner_survey_v2_1, explorer_survey_v2_3 |
| 22 | Dexie v2 `cachedParcels` & Workbox Parcel Caching | Bump `TroutRoutesDB` to `version(2)` adding `cachedParcels` (preserving v1 stores), cache/load parcels in `offlineRegionManager.ts`, and add verified GIS/county hostnames to `vite.config.ts` Workbox `runtimeCaching` (preserving `includeAssets` and existing rules) | M2 | spec_miner_survey_v2_2, explorer_survey_v2_3 |
| 23 | Statewide Parcel Boundaries (Regrid Z15–Z17) & 31 Live MI County Endpoints | Add zero-key CORS `Regrid_Nationwide_Parcel_Boundaries_v1` tile layer (`minzoom: 15, maxzoom: 17`, 100% of all 83 MI counties) and expand `COUNTY_PARCEL_ENDPOINTS` from 5 → 31 live-verified MI counties (24 with owner names, incl. Kalamazoo 2026, Calhoun, Allegan, Barry, Newaygo, Kalkaska, Roscommon, Benzie, Leelanau, Manistee, Oscoda Twp, etc.) + Workbox caching | M3 | survey_parcels_1 |
| 24 | Mode-Independent Ownership & 1-Tap On-Map Parcels Toggle | Remove `mapMode !== 'regulations'` suppression on Public Lands, CFA, and Priority 4 click-to-inspect in `TroutMap.tsx`; add 1-tap `#quick-toggle-parcels-btn` on map controls, elevate Property Ownership in `MapLayersSheet.tsx`, and show compact on-map parcel coverage/zoom status pill | M3 | survey_parcels_1, survey_symbols_3 |
| 25 | Location-Exclusive MI Trout Species & Barrier-Dam Reach Splitting (54+ Rivers + Live DNR Trout Trails) | Replace 4-regex watershed buckets in `michiganFieldGuide.ts` with 4-tier resolver: 54+ named MI river/branch profiles with HUC-8 duplicate-name disambiguation & barrier-dam reach-split coordinates + live DNR `TroutTrailPointsOpenData` biologist overlay + conservative HUC-8/FO-200/latitude fallback (zero cross-river landmarks, zero migratory fish above impassable dams) | M3 | survey_fisheries_2 |
| 26 | Exclusive Per-Season Fly & Hatch Calendar (`Spring`/`Summer`/`Fall`/`Winter`) | Structured `seasonalFlies: SeasonalFlyGuide[]` with MI regional hatch offsets, Type 1/2/BTRA Winter closure notices, and interactive Season Tabs in `StreamDetailDrawer.tsx` (defaulting to current calendar season) + passing `troutTrails` from `App.tsx` | M3 | survey_fisheries_2 |
| 27 | Custom MapLibre Symbol Icons for All POI Layers & Matching Legend/Sheet SVGs | Synchronous Canvas 2D `map.addImage` (`pixelRatio: 2`) in `src/components/map/mapIcons.tsx` + matching `MapSymbolSvg` React icons; convert all 7 POI circle layers (`wrd-dams`, `fishing-shops`, `usgs-gauges`, `boating-access`, `crossings`, `trout-trails`, `waypoints`) to `type: 'symbol'` (incl. `sym-tailwater` & `sym-cold-feeder`) and update `MapLegend.tsx` & `MapLayersSheet.tsx` | M3 | survey_symbols_3 |

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Final Remediation & Acceptance Gate (v1) | P0/P1 GIS, USGS sparkline/recency, desktop header/drawer overlap, fallback tracking, Workbox/preview config, 42 Vitest tests, CLI + browser verification | none | DONE |
| M2 | TroutRoutes UI/UX Upgrade & Michigan Property Ownership | True USFS Surface Ownership, MI Commercial Forest (CFA), PAD-US 4.1, Z13+ DNR LOTS & Z13.5+ County Parcels (Kent/Ottawa/Emmet/Antrim/Marquette), TroutRoutes map-first UI (`BottomNavBar`, `MapLayersSheet`, `ParcelDetailCard`, Peek/Expand `StreamDetailDrawer`), Dexie v2 `cachedParcels` & Workbox caching; `typecheck` 0, `29/29` test files (`144/144` tests), `build` 0 (`dist/sw.js`, `dist/manifest.webmanifest`), live Playwright Desktop+Mobile 0 console/page errors & HTTP 200 font glyphs, Forensic Auditor CLEAN | M1 | DONE |
| M3 | Screenshot Feedback Remediation: Statewide Parcels, Location-Accurate Fisheries/Seasonal Flies, Custom Map Symbols & Live Redeploy | Regrid Z15–Z17 statewide parcel boundaries + 31 live MI counties + mode-independent ownership & 1-tap Parcels toggle; 4-tier location-exclusive species & barrier-dam reach-split + live DNR Trout Trails + 4-season fly tabs; 14 custom MapLibre symbol icons + matching Legend/Sheet SVGs; full verification & `gh-pages` redeploy | M2 | IN_PROGRESS |

## Interface Contracts
### M2 `@gis-adapters` ↔ `@map-ui` & `@offline-sync`
- `src/config/michiganData.ts` keeps ALL existing exports backwards-compatible, replaces `MICHIGAN_ENDPOINTS.usfsNationalForests` with `https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_SurfaceOwnership_01/MapServer/0`, and adds:
  - `MICHIGAN_ENDPOINTS.commercialForestParcels` (`CommercialForestParcels_View/FeatureServer/0`)
  - `MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels` (`DNRLOTSParcelsOPENDATA/FeatureServer/4`)
  - `MICHIGAN_ENDPOINTS.padUsFeeManagers` (`Fee_Managers_PADUS/FeatureServer/0`)
  - `COUNTY_PARCEL_ENDPOINTS` (Kent, Ottawa, Emmet, Antrim, Marquette — each with `county`, `bbox`, `url`, `outFields`, `fieldMap`, `hasOwnerName`)
  - `GIS_GUARDRAILS.commercialForestMinZoom = 11`, `dnrParcelDetailMinZoom = 13`, `countyParcelsMinZoom = 13.5` (keeping `publicLandsMinZoom = 11`, `crossingsMinZoom = 10.5`)
  - `PUBLIC_LAND_COLORS` entries for `federal_wildlife_park` and `commercial_forest`, plus `PROPERTY_PARCEL_COLORS`
- `src/types/trout.ts` adds `'federal_wildlife_park' | 'commercial_forest'` to `PublicLandCategory`, adds `PropertyParcelProperties`, `ParcelViewportResult`, and `LayerVisibilityState` (`publicLands`, `commercialForest`, `privateParcels`, `gauges`, `boatingAccess`, `crossings`, `troutTrails`, `waypoints`, `zoomFade`).
- `src/services/gis/accessService.ts`: `loadPublicLandsForViewport(bbox, zoom, options)` stays strictly gated at `zoom >= 11` (0 fetches below Z11), queries EGLE MiEnviro/16 + USFS `EDW_SurfaceOwnership_01` (`ownerclassification='USDA FOREST SERVICE'`) + USGS PAD-US 4.1 (`State_Nm='MI' AND Own_Name IN ('FWS','NPS','BLM')`) + active DNR Commercial Forest (`ParcelStatusText='Active'`).
- `src/services/gis/propertyService.ts`:
  - `loadParcelsForViewport(bbox, zoom, options?: { signal?: AbortSignal; forceOffline?: boolean }) => Promise<ParcelViewportResult>` (0 fetches and `skippedBelowMinZoom: true` below `zoom < 13`; fetches DNR LOTS Surface Parcels `CurrentRights IN ('Surface','Surface and Mineral')` at `zoom >= 13`; non-blockingly fetches intersecting `COUNTY_PARCEL_ENDPOINTS` at `zoom >= 13.5`).
  - `buildPropertyFromPublicLand(feature: GeoJsonFeature<PublicLandProperties>) => PropertyParcelProperties` for unified tap-to-inspect on public/CFA polygons at `zoom >= 11`.
- `@map-ui` preserves ALL existing `uiComponents.test.tsx` DOM IDs (`#stream-detail-drawer`, `#dnr-verified-badge`, `#fallback-status-banner`, `#access-zoom-gate-banner`, `#zoom-to-11-btn`, `#stream-search-input`, `#stream-search-results`, `#filter-panel`, `#field-tools-drawer`, `#map-legend`, `#map-legend-body`, `#visible-stream-count`, `#theme-toggle`, `#mode-guide`, `#mode-access`, `#mode-regulations`, `#basemap-topo`, `#basemap-satellite`, `#basemap-outdoors`, `#open-filters-btn`, `#open-waypoints-btn`, `#open-offline-btn`, `#toggle-measure-btn`, `#offline-mode-toggle`) and `--header-drawer-top`.
- `@offline-sync`: Dexie `version(2)` adds `cachedParcels` while keeping all v1 tables intact; `vite.config.ts` preserves `includeAssets` and existing `runtimeCaching` rules while adding new MI GIS/county parcel domains.

### M3 `@gis-adapters` ↔ `@map-ui` & `@offline-sync`
- `src/config/michiganData.ts`:
  - Adds `MICHIGAN_ENDPOINTS.regridParcelBoundaryTiles = 'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/{z}/{y}/{x}'`
  - Adds `GIS_GUARDRAILS.regridParcelTilesMinZoom = 15`, `GIS_GUARDRAILS.regridParcelTilesMaxZoom = 17`
  - Expands `COUNTY_PARCEL_ENDPOINTS` from 5 to 31 live-verified MI county endpoints (preserving existing 5).
- `src/services/gis/coldwaterAndShopsService.ts` & `src/types/trout.ts`:
  - Adds `isTailwater?: boolean` to `DamFeatureProperties` (deterministically tagging hydro/trout-river tailwater dams so `TroutMap` renders `sym-tailwater` vs `sym-dam`).
- `src/config/michiganFieldGuide.ts`:
  - Exports `FishingSeason = 'Spring' | 'Summer' | 'Fall' | 'Winter'`, `SeasonalFlyGuide`, `FieldGuideContext` (`{ troutTrails?: GeoJsonFeatureCollection<TroutTrailPointProperties> | null }`), and `getCurrentFishingSeason(date?: Date): FishingSeason`.
  - `StreamFieldGuide` preserves all existing fields (`summary`, `accessStyle`, `species`, `topFlies`, `topBaitsOrLures`, `isFliesOnly`, `primeLocations`, `hiddenSpotTip`, `tempVerdict`) and adds `reachLabel: string`, `profileSource: 'river_profile' | 'dnr_trout_trail' | 'watershed_estimate'`, `hasMigratoryAccess: boolean`, `seasonalFlies: SeasonalFlyGuide[]`, `dnrTroutTrailNote?: string | null`.
  - `getStreamFieldGuide(stream, nearestGauge, context?)` keeps 3rd argument optional for full backwards compatibility.
- `src/components/map/mapIcons.tsx`:
  - Exports `registerMapIcons(map)`, `registerSingleMapIcon(map, id)`, `MAP_SYMBOL_IDS`, and `MapSymbolSvg` React component for 1:1 symbol parity across `TroutMap`, `MapLegend`, and `MapLayersSheet`.
- `vite.config.ts`:
  - Preserves all existing `includeAssets` and `runtimeCaching` entries; adds new verified MI county parcel hostnames (`gis.kalcounty.com`, `gis.battlecreekmi.gov`, `gis.allegancounty.org`, `gisservices.oakgov.com`, `tiles.arcgis.com`, and `services[0-9]?.arcgis.com`).


