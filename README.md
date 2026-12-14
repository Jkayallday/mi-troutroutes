# MI TroutRoutes

Michigan trout stream mapping & offline field PWA — React 18 + TypeScript + Vite, MapLibre GL JS, Tailwind CSS v4, Dexie (IndexedDB), and Workbox.

**Live app:** https://jkayallday.github.io/mi-troutroutes/

## Features
- Guide / Access / Regulations map modes with Topo, Satellite, and Outdoors basemaps
- Live Michigan EGLE/MDNR ArcGIS stream, public land, crossing, and boat access layers (debounced `bbox` queries, zoom-gated)
- Michigan DNR FO-200 / FO-210 regulation lookup (`src/config/michiganData.ts`, `lastVerifiedYear`)
- Live USGS gauge discharge, gage height, water temp (°F), and 7-day sparklines
- Waypoints & catch log in IndexedDB with GPX/JSON export
- Offline region downloads for no-signal areas

## Develop
```bash
npm install
npm run dev
npm run typecheck && npm run test && npm run build
```

Deploying under a subpath (e.g. GitHub Pages): `VITE_BASE_PATH=/mi-troutroutes/ npm run build`.

Optional: set `VITE_MAPTILER_KEY` for higher-resolution basemaps.
