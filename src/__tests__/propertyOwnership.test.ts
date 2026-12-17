import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COUNTY_PARCEL_ENDPOINTS,
  DEFAULT_LAYER_VISIBILITY,
  GIS_GUARDRAILS,
  MICHIGAN_ENDPOINTS,
  MICHIGAN_STATE_BBOX,
  PROPERTY_PARCEL_COLORS,
  PUBLIC_LAND_COLORS,
} from '../config/michiganData';
import { loadPublicLandsForViewport } from '../services/gis/accessService';
import {
  buildPropertyFromPublicLand,
  loadParcelsForViewport,
} from '../services/gis/propertyService';
import { db } from '../storage/db';
import {
  cacheViewportData,
  loadCachedViewportData,
} from '../storage/offlineRegionManager';
import type {
  BoundingBox,
  GeoJsonFeature,
  PropertyParcelProperties,
  PublicLandProperties,
} from '../types/trout';

const KENT_OTTAWA_BORDER_BBOX: BoundingBox = [-85.81, 42.9, -85.76, 42.95];
const GRAYLING_BBOX: BoundingBox = [-84.76, 44.63, -84.66, 44.7];

const SAMPLE_POLY = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [-85.8, 42.91],
      [-85.79, 42.91],
      [-85.79, 42.92],
      [-85.8, 42.92],
      [-85.8, 42.91],
    ],
  ] as [number, number][][],
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Milestone M2 — Property Ownership Config, GIS Adapters & Dexie v2 Cache', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await Promise.all([
      db.cachedParcels.clear(),
      db.cachedPublicLands.clear(),
      db.cachedStreams.clear(),
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('michiganData.ts M2/M3 configuration contract', () => {
    it('configures verified USFS surface ownership, CFA, DNR LOTS, PAD-US, Regrid Z15–Z17 tiles, and all 31 Michigan county parcel endpoints', () => {
      expect(MICHIGAN_ENDPOINTS.usfsNationalForests).toContain(
        'EDW_SurfaceOwnership_01/MapServer/0',
      );
      expect(MICHIGAN_ENDPOINTS.usfsNationalForests).not.toContain(
        'EDW_ForestSystemBoundaries_01',
      );
      expect(MICHIGAN_ENDPOINTS.commercialForestParcels).toContain(
        'CommercialForestParcels_View/FeatureServer/0',
      );
      expect(MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels).toContain(
        'DNRLOTSParcelsOPENDATA/FeatureServer/4',
      );
      expect(MICHIGAN_ENDPOINTS.padUsFeeManagers).toContain(
        'Fee_Managers_PADUS/FeatureServer/0',
      );
      expect(MICHIGAN_ENDPOINTS.regridParcelBoundaryTiles).toBe(
        'https://tiles.arcgis.com/tiles/KzeiCaQsMoeCfoCq/arcgis/rest/services/Regrid_Nationwide_Parcel_Boundaries_v1/MapServer/tile/{z}/{y}/{x}',
      );

      expect(COUNTY_PARCEL_ENDPOINTS).toHaveLength(37);
      const counties = COUNTY_PARCEL_ENDPOINTS.map((c) => c.county);
      expect(counties).toContain('Jackson');
      expect(counties).toContain('Lake');
      expect(COUNTY_PARCEL_ENDPOINTS.find((c) => c.county === 'Jackson')?.hasOwnerName).toBe(true);
      expect(counties.slice(0, 5)).toEqual(['Kent', 'Ottawa', 'Emmet', 'Antrim', 'Marquette']);
      expect(counties).toContain('Kalamazoo');
      expect(counties).toContain('Calhoun (Battle Creek)');
      expect(counties).toContain('Allegan');
      expect(counties).toContain('Newaygo');
      expect(counties).toContain('Kalkaska');
      expect(counties).toContain('Roscommon');
      expect(counties).toContain('Oakland');
      expect(counties).toContain('Schoolcraft');
      expect(counties).toContain('Mackinac');

      const [miW, miS, miE, miN] = MICHIGAN_STATE_BBOX;
      for (const cfg of COUNTY_PARCEL_ENDPOINTS) {
        const [w, s, e, n] = cfg.bbox;
        expect(w).toBeLessThan(e);
        expect(s).toBeLessThan(n);
        expect(w).toBeGreaterThanOrEqual(miW);
        expect(e).toBeLessThanOrEqual(miE);
        expect(s).toBeGreaterThanOrEqual(miS);
        expect(n).toBeLessThanOrEqual(miN);
        expect(cfg.url.startsWith('https://')).toBe(true);
        expect(cfg.outFields.length).toBeGreaterThan(0);
        expect(cfg.sourceLabel.length).toBeGreaterThan(0);
        if (cfg.hasOwnerName) {
          expect(cfg.fieldMap.ownerName).toBeTruthy();
        } else {
          expect(cfg.fieldMap.ownerName).toBeUndefined();
        }
      }
    });

    it('enforces M2/M3 GIS zoom guardrails, ownership color tokens, and default layer visibility', () => {
      expect(GIS_GUARDRAILS.publicLandsMinZoom).toBe(11);
      expect(GIS_GUARDRAILS.commercialForestMinZoom).toBe(11);
      expect(GIS_GUARDRAILS.dnrParcelDetailMinZoom).toBe(13);
      expect(GIS_GUARDRAILS.countyParcelsMinZoom).toBe(13.5);
      expect(GIS_GUARDRAILS.regridParcelTilesMinZoom).toBe(15);
      expect(GIS_GUARDRAILS.regridParcelTilesMaxZoom).toBe(17);

      expect(PUBLIC_LAND_COLORS.federal_wildlife_park).toMatchObject({
        fill: expect.stringMatching(/^#/),
        stroke: expect.stringMatching(/^#/),
        darkFill: expect.stringMatching(/^#/),
        darkStroke: expect.stringMatching(/^#/),
      });
      expect(PUBLIC_LAND_COLORS.commercial_forest).toMatchObject({
        fill: expect.stringMatching(/^#/),
        stroke: expect.stringMatching(/^#/),
        darkFill: expect.stringMatching(/^#/),
        darkStroke: expect.stringMatching(/^#/),
      });

      expect(PROPERTY_PARCEL_COLORS.private.stroke).toMatch(/^#/);
      expect(PROPERTY_PARCEL_COLORS.private.darkStroke).toMatch(/^#/);
      expect(PROPERTY_PARCEL_COLORS.dnrParcel.stroke).toMatch(/^#/);
      expect(PROPERTY_PARCEL_COLORS.selected.stroke).toMatch(/^#/);

      expect(DEFAULT_LAYER_VISIBILITY).toEqual({
        publicLands: true,
        commercialForest: true,
        privateParcels: true,
        gauges: true,
        boatingAccess: true,
        crossings: true,
        troutTrails: true,
        waypoints: true,
        flyShops: true,
        coldFeedersAndDams: false,
        multiSpeciesHotspots: false,
        zoomFade: true,
      });
    });
  });

  describe('loadPublicLandsForViewport (Z11 gate, USFS, PAD-US, DNR CFA, resilience)', () => {
    it('enforces strict Z11 gate with zero fetch calls below zoom 11', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const res = await loadPublicLandsForViewport(GRAYLING_BBOX, 10.9);
      expect(res.skippedBelowMinZoom).toBe(true);
      expect(res.isFallback).toBe(false);
      expect(res.publicLands.features).toHaveLength(0);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('queries USFS surface ownership, PAD-US (excluding DOD/MIL), and Active DNR CFA with real owner & PLSS mapping', async () => {
      const seenUrls: string[] = [];

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        seenUrls.push(url);

        if (url.startsWith(MICHIGAN_ENDPOINTS.publicConservationLands)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 11,
                geometry: SAMPLE_POLY,
                properties: {
                  OBJECTID: 11,
                  SiteName: 'Au Sable State Forest',
                  Ownership: 'State',
                  Manager: 'MI DNR',
                  ManagementDescription: 'State Forest',
                  PublicAccess: 'Open',
                  Acres: 640,
                },
              },
            ],
          });
        }

        if (url.startsWith(MICHIGAN_ENDPOINTS.usfsNationalForests)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 21,
                geometry: SAMPLE_POLY,
                properties: {
                  objectid: 21,
                  ownerclassification: 'USDA FOREST SERVICE',
                  nfslandunitname: 'Huron-Manistee National Forests',
                  gis_acres: 320.5,
                },
              },
              {
                // Private inholding must be filtered out at runtime even if upstream returns it
                type: 'Feature',
                id: 22,
                geometry: SAMPLE_POLY,
                properties: {
                  objectid: 22,
                  ownerclassification: 'NON-FS',
                  nfslandunitname: 'Private Inholding',
                  gis_acres: 40,
                },
              },
            ],
          });
        }

        if (url.startsWith(MICHIGAN_ENDPOINTS.padUsFeeManagers)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 31,
                geometry: SAMPLE_POLY,
                properties: {
                  OBJECTID: 31,
                  Own_Name: 'FWS',
                  Mang_Name: 'FWS',
                  Des_Tp: 'NWR',
                  Unit_Nm: 'Seney National Wildlife Refuge',
                  State_Nm: 'MI',
                  GIS_Acres: 95212,
                },
              },
              {
                // DOD/MIL must be excluded at runtime
                type: 'Feature',
                id: 32,
                geometry: SAMPLE_POLY,
                properties: {
                  OBJECTID: 32,
                  Own_Name: 'DOD',
                  Mang_Name: 'DOD',
                  Des_Tp: 'MIL',
                  Unit_Nm: 'Camp Grayling Restricted Range',
                  State_Nm: 'MI',
                  GIS_Acres: 5000,
                },
              },
            ],
          });
        }

        if (url.startsWith(MICHIGAN_ENDPOINTS.commercialForestParcels)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 41,
                geometry: SAMPLE_POLY,
                properties: {
                  ObjectId: 41,
                  parid: 90041,
                  FullLegalName: 'WEYERHAEUSER NR COMPANY',
                  OwnerTypeText: 'Corporate Timber',
                  ParcelStatusText: 'Active',
                  CountyName: 'Crawford',
                  Town: '26N',
                  Range_: '03W',
                  Section: 14,
                  Acres: 80.25,
                  TaxPin: '020-014-100-00',
                },
              },
              {
                // Withdrawn parcel must be excluded at runtime
                type: 'Feature',
                id: 42,
                geometry: SAMPLE_POLY,
                properties: {
                  ObjectId: 42,
                  FullLegalName: 'FORMER TIMBER LLC',
                  ParcelStatusText: 'Withdrawn',
                  CountyName: 'Crawford',
                  Town: '26N',
                  Range_: '03W',
                  Section: 15,
                  Acres: 40,
                },
              },
            ],
          });
        }

        throw new Error(`Unexpected URL: ${url}`);
      });

      const res = await loadPublicLandsForViewport(GRAYLING_BBOX, 11.5);
      expect(res.skippedBelowMinZoom).toBe(false);
      expect(res.isFallback).toBe(false);

      // Verify exact ArcGIS SQL where clauses in query URLs
      const usfsUrl = seenUrls.find((u) => u.startsWith(MICHIGAN_ENDPOINTS.usfsNationalForests));
      expect(usfsUrl).toBeDefined();
      expect(new URL(usfsUrl!).searchParams.get('where')).toBe(
        "ownerclassification = 'USDA FOREST SERVICE'",
      );

      const padUsUrl = seenUrls.find((u) => u.startsWith(MICHIGAN_ENDPOINTS.padUsFeeManagers));
      expect(padUsUrl).toBeDefined();
      expect(new URL(padUsUrl!).searchParams.get('where')).toBe(
        "State_Nm = 'MI' AND Own_Name IN ('FWS','NPS','BLM')",
      );

      const cfaUrl = seenUrls.find((u) =>
        u.startsWith(MICHIGAN_ENDPOINTS.commercialForestParcels),
      );
      expect(cfaUrl).toBeDefined();
      expect(new URL(cfaUrl!).searchParams.get('where')).toBe("ParcelStatusText = 'Active'");

      // 4 valid features: USFS (1), PAD-US FWS (1), EGLE (1), Active CFA (1)
      expect(res.publicLands.features).toHaveLength(4);

      const usfs = res.publicLands.features.find((f) => f.properties.id === 'usfs-21');
      expect(usfs?.properties.category).toBe('national_forest');
      expect(usfs?.properties.ownerName).toBe('USDA Forest Service');
      expect(res.publicLands.features.find((f) => f.properties.id === 'usfs-22')).toBeUndefined();

      const padus = res.publicLands.features.find((f) => f.properties.id === 'padus-31');
      expect(padus?.properties.category).toBe('federal_wildlife_park');
      expect(padus?.properties.manager).toBe('U.S. Fish & Wildlife Service');
      expect(res.publicLands.features.find((f) => f.properties.id === 'padus-32')).toBeUndefined();

      const cfa = res.publicLands.features.find((f) => f.properties.id === 'cfa-41');
      expect(cfa?.properties.category).toBe('commercial_forest');
      expect(cfa?.properties.ownerName).toBe('WEYERHAEUSER NR COMPANY');
      expect(cfa?.properties.plss).toBe('T26N R03W Sec 14');
      expect(cfa?.properties.parcelId).toBe('020-014-100-00');
      expect(cfa?.properties.county).toBe('Crawford');
      expect(cfa?.properties.acres).toBe(80.25);
      expect(res.publicLands.features.find((f) => f.properties.id === 'cfa-42')).toBeUndefined();
    });

    it('survives partial agency outages via Promise.allSettled without triggering fallback', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (
          url.startsWith(MICHIGAN_ENDPOINTS.usfsNationalForests) ||
          url.startsWith(MICHIGAN_ENDPOINTS.padUsFeeManagers)
        ) {
          return jsonResponse({ error: 'Upstream timeout' }, 503);
        }
        if (url.startsWith(MICHIGAN_ENDPOINTS.publicConservationLands)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 99,
                geometry: SAMPLE_POLY,
                properties: {
                  OBJECTID: 99,
                  SiteName: 'Pere Marquette State Forest',
                  Ownership: 'State',
                  Manager: 'MI DNR',
                  ManagementDescription: 'State Forest',
                  PublicAccess: 'Open',
                },
              },
            ],
          });
        }
        if (url.startsWith(MICHIGAN_ENDPOINTS.commercialForestParcels)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 77,
                geometry: SAMPLE_POLY,
                properties: {
                  ObjectId: 77,
                  FullLegalName: 'NORTHWOODS TIMBER LLC',
                  ParcelStatusText: 'Active',
                  CountyName: 'Lake',
                },
              },
            ],
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const res = await loadPublicLandsForViewport(GRAYLING_BBOX, 12.0);
      expect(res.isFallback).toBe(false);
      expect(res.publicLands.features).toHaveLength(2);
      expect(res.publicLands.features.map((f) => f.properties.id).sort()).toEqual([
        'cfa-77',
        'land-99',
      ]);
    });
  });

  describe('loadParcelsForViewport (Z13 DNR LOTS & Z13.5 County Parcels)', () => {
    it('enforces strict Z13 gate with skippedBelowMinZoom === true and zero fetch calls', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const res = await loadParcelsForViewport(KENT_OTTAWA_BORDER_BBOX, 12.9);
      expect(res.skippedBelowMinZoom).toBe(true);
      expect(res.parcels.features).toHaveLength(0);
      expect(res.activeCountySources).toEqual([]);
      expect(res.countyCoverageAvailable).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();

      const outsideRes = await loadParcelsForViewport(GRAYLING_BBOX, 12.0);
      expect(outsideRes.skippedBelowMinZoom).toBe(true);
      expect(outsideRes.countyCoverageAvailable).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('queries ONLY DNR LOTS at Z13.0–13.4, filters surface rights, and rejects Mineral-only parcels at runtime', async () => {
      const seenUrls: string[] = [];

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        seenUrls.push(url);
        if (url.startsWith(MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 1,
                geometry: SAMPLE_POLY,
                properties: {
                  ObjectID: 1,
                  ParID: 'DNR-101',
                  County: 'Kent',
                  ParcelType: 'Fee Simple',
                  CurrentRights: 'Surface',
                  LegalDescription: 'T07N R12W Sec 4',
                },
              },
              {
                type: 'Feature',
                id: 2,
                geometry: SAMPLE_POLY,
                properties: {
                  ObjectID: 2,
                  ParID: 'DNR-102',
                  County: 'Kent',
                  ParcelType: 'Fee Simple',
                  CurrentRights: 'Surface and Mineral',
                  LegalDescription: 'T07N R12W Sec 5',
                },
              },
              {
                // Mineral-only rights under private surface MUST be rejected
                type: 'Feature',
                id: 3,
                geometry: SAMPLE_POLY,
                properties: {
                  ObjectID: 3,
                  ParID: 'DNR-103',
                  County: 'Kent',
                  ParcelType: 'Mineral Only',
                  CurrentRights: 'Mineral',
                  LegalDescription: 'T07N R12W Sec 6',
                },
              },
            ],
          });
        }
        throw new Error(`Unexpected non-DNR URL at Z13.2: ${url}`);
      });

      const res = await loadParcelsForViewport(KENT_OTTAWA_BORDER_BBOX, 13.2);
      expect(res.skippedBelowMinZoom).toBe(false);
      expect(seenUrls).toHaveLength(1);
      expect(seenUrls[0]!.startsWith(MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels)).toBe(true);
      expect(new URL(seenUrls[0]!).searchParams.get('where')).toBe(
        "CurrentRights IN ('Surface', 'Surface and Mineral')",
      );

      expect(res.activeCountySources).toEqual([]);
      expect(res.parcels.features).toHaveLength(2);
      expect(res.parcels.features.map((f) => f.properties.parcelId)).toEqual([
        'DNR-101',
        'DNR-102',
      ]);
      expect(res.parcels.features[0]?.properties.ownershipClass).toBe('public_state');
      expect(res.parcels.features[0]?.properties.ownerName).toBe('State of Michigan (DNR)');
      expect(res.parcels.features[0]?.properties.plss).toBe('T07N R12W Sec 4');
    });

    it('queries intersecting counties non-blockingly at Z13.5+ and keeps ownerName === null when hasOwnerName is false', async () => {
      const seenUrls: string[] = [];
      const kentCfg = COUNTY_PARCEL_ENDPOINTS.find((c) => c.county === 'Kent')!;
      const ottawaCfg = COUNTY_PARCEL_ENDPOINTS.find((c) => c.county === 'Ottawa')!;

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        seenUrls.push(url);

        if (url.startsWith(MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels)) {
          return jsonResponse({ type: 'FeatureCollection', features: [] });
        }

        if (url.startsWith(kentCfg.url)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 501,
                geometry: SAMPLE_POLY,
                properties: {
                  OBJECTID: 501,
                  PNUM: '41-02-14-100-001',
                  PROPERTYADDRESS: '1234 ROGUE RIVER RD',
                  PROPADDRESSCITY: 'ROCKFORD',
                  PROPERTYCLASS: '401 Residential',
                  ACREAGE: 4.5,
                  // Even if a stray owner field appeared, hasOwnerName: false must yield null
                  OwnerName: 'SHOULD NOT BE READ',
                },
              },
            ],
          });
        }

        if (url.startsWith(ottawaCfg.url)) {
          // Simulate Ottawa endpoint outage to verify non-blocking Promise.allSettled
          return jsonResponse({ error: 'Ottawa GIS temporarily unavailable' }, 503);
        }

        throw new Error(`Unexpected non-intersecting county URL: ${url}`);
      });

      const res = await loadParcelsForViewport(KENT_OTTAWA_BORDER_BBOX, 13.6);
      expect(res.skippedBelowMinZoom).toBe(false);
      expect(res.countyCoverageAvailable).toBe(true);
      expect(res.activeCountySources).toEqual(['Kent']);
      // Should have queried DNR LOTS + Kent + Ottawa (NOT Emmet/Antrim/Marquette)
      expect(seenUrls).toHaveLength(3);

      expect(res.parcels.features).toHaveLength(1);
      const kentParcel = res.parcels.features[0]!.properties;
      expect(kentParcel.source).toBe('county_gis');
      expect(kentParcel.ownershipClass).toBe('private_or_county');
      expect(kentParcel.ownerName).toBeNull();
      expect(kentParcel.parcelId).toBe('41-02-14-100-001');
      expect(kentParcel.county).toBe('Kent');
      expect(kentParcel.address).toBe('1234 ROGUE RIVER RD, ROCKFORD');
      expect(kentParcel.acres).toBe(4.5);
      expect(kentParcel.sourceLabel).toBe('Kent County GIS');
    });

    it('maps real county owner names when hasOwnerName is true (Ottawa)', async () => {
      const ottawaCfg = COUNTY_PARCEL_ENDPOINTS.find((c) => c.county === 'Ottawa')!;
      const ottawaOnlyBbox: BoundingBox = [-86.1, 42.9, -86.0, 42.98];

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.startsWith(MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels)) {
          return jsonResponse({ type: 'FeatureCollection', features: [] });
        }
        if (url.startsWith(ottawaCfg.url)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 701,
                geometry: SAMPLE_POLY,
                properties: {
                  FinalPIN: '70-03-22-300-012',
                  OwnerName: 'GRAND RIVER TRUST',
                  PropertyAddress: '4500 RIVERBEND DR',
                  PropertyCity: 'ALLENDALE',
                },
              },
            ],
          });
        }
        throw new Error(`Unexpected URL: ${url}`);
      });

      const res = await loadParcelsForViewport(ottawaOnlyBbox, 14.0);
      expect(res.activeCountySources).toEqual(['Ottawa']);
      expect(res.parcels.features).toHaveLength(1);
      expect(res.parcels.features[0]?.properties.ownerName).toBe('GRAND RIVER TRUST');
      expect(res.parcels.features[0]?.properties.parcelId).toBe('70-03-22-300-012');
    });

    it('normalizes Kalamazoo dual owner names and keeps Oakland ownerName === null', async () => {
      const kzooCfg = COUNTY_PARCEL_ENDPOINTS.find((c) => c.county === 'Kalamazoo')!;
      const oaklandCfg = COUNTY_PARCEL_ENDPOINTS.find((c) => c.county === 'Oakland')!;
      const kzooBbox: BoundingBox = [-85.62, 42.26, -85.54, 42.31];
      const oaklandBbox: BoundingBox = [-83.25, 42.65, -83.18, 42.71];

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.startsWith(MICHIGAN_ENDPOINTS.dnrLotsSurfaceParcels)) {
          return jsonResponse({ type: 'FeatureCollection', features: [] });
        }
        if (url.startsWith(kzooCfg.url)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 901,
                geometry: SAMPLE_POLY,
                properties: {
                  objectid: 901,
                  pelnumber: '06-14-200-010',
                  onername1: 'SMITH JOHN',
                  onername2: 'SMITH JANE',
                  pcombined: '100 SPRING BROOK RD',
                  presscity: 'RICHLAND',
                  prtyclstxt: 'Residential',
                },
              },
            ],
          });
        }
        if (url.startsWith(oaklandCfg.url)) {
          return jsonResponse({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                id: 902,
                geometry: SAMPLE_POLY,
                properties: {
                  OBJECTID_12: 902,
                  PIN: '10-22-300-001',
                  SITEADDRESS: '500 PAINT CREEK TRL',
                  SITECITY: 'ROCHESTER',
                  CLASSCODE: '401',
                },
              },
            ],
          });
        }
        return jsonResponse({ type: 'FeatureCollection', features: [] });
      });

      const kzooRes = await loadParcelsForViewport(kzooBbox, 14.5);
      expect(kzooRes.activeCountySources).toContain('Kalamazoo');
      const kzooParcel = kzooRes.parcels.features[0]!.properties;
      expect(kzooParcel.ownerName).toBe('SMITH JOHN / SMITH JANE');
      expect(kzooParcel.parcelId).toBe('06-14-200-010');
      expect(kzooParcel.address).toBe('100 SPRING BROOK RD, RICHLAND');
      expect(kzooParcel.propertyClass).toBe('Residential');

      const oakRes = await loadParcelsForViewport(oaklandBbox, 14.5);
      expect(oakRes.activeCountySources).toContain('Oakland');
      const oakParcel = oakRes.parcels.features[0]!.properties;
      expect(oakParcel.ownerName).toBeNull();
      expect(oakParcel.parcelId).toBe('10-22-300-001');
      expect(oakParcel.address).toBe('500 PAINT CREEK TRL, ROCHESTER');
    });
  });

  describe('buildPropertyFromPublicLand mapping', () => {
    function makePublicFeature(
      overrides: Partial<PublicLandProperties>,
    ): GeoJsonFeature<PublicLandProperties> {
      return {
        type: 'Feature',
        id: overrides.id ?? 'pub-1',
        geometry: SAMPLE_POLY,
        properties: {
          id: 'pub-1',
          siteName: 'Au Sable State Forest',
          category: 'state_forest',
          ownership: 'State',
          manager: 'MI DNR',
          managementDescription: 'State Forest',
          publicAccess: 'Open',
          acres: 160,
          centerLat: 44.66,
          centerLng: -84.7,
          ...overrides,
        },
      };
    }

    it('maps state_forest, national_forest, federal_wildlife_park, commercial_forest, and local_conservancy accurately', () => {
      const stateProp = buildPropertyFromPublicLand(makePublicFeature({ category: 'state_forest' }));
      expect(stateProp.source).toBe('public_land');
      expect(stateProp.ownershipClass).toBe('public_state');
      expect(stateProp.ownerName).toBe('MI DNR');

      const usfsProp = buildPropertyFromPublicLand(
        makePublicFeature({
          id: 'usfs-1',
          category: 'national_forest',
          siteName: 'Manistee National Forest',
          ownership: 'Federal',
          manager: 'USDA Forest Service',
        }),
      );
      expect(usfsProp.source).toBe('public_land');
      expect(usfsProp.ownershipClass).toBe('public_federal');
      expect(usfsProp.ownerName).toBe('USDA Forest Service');

      const fwsProp = buildPropertyFromPublicLand(
        makePublicFeature({
          id: 'padus-1',
          category: 'federal_wildlife_park',
          siteName: 'Seney National Wildlife Refuge',
          ownership: 'Federal',
          manager: 'U.S. Fish & Wildlife Service',
        }),
      );
      expect(fwsProp.ownershipClass).toBe('public_federal');
      expect(fwsProp.ownerName).toBe('U.S. Fish & Wildlife Service');

      const cfaProp = buildPropertyFromPublicLand(
        makePublicFeature({
          id: 'cfa-41',
          category: 'commercial_forest',
          siteName: 'Commercial Forest — WEYERHAEUSER NR COMPANY',
          ownership: 'Corporate Timber',
          ownerName: 'WEYERHAEUSER NR COMPANY',
          parcelId: '020-014-100-00',
          county: 'Crawford',
          plss: 'T26N R03W Sec 14',
          acres: 80.25,
        }),
      );
      expect(cfaProp.source).toBe('commercial_forest');
      expect(cfaProp.ownershipClass).toBe('cfa_public_foot_access');
      expect(cfaProp.ownerName).toBe('WEYERHAEUSER NR COMPANY');
      expect(cfaProp.plss).toBe('T26N R03W Sec 14');
      expect(cfaProp.publicAccessNote).toContain('foot');

      const localProp = buildPropertyFromPublicLand(
        makePublicFeature({
          id: 'local-1',
          category: 'local_conservancy',
          siteName: 'Grand Traverse Regional Land Conservancy',
          ownership: 'Conservancy',
          manager: 'GTRLC',
        }),
      );
      expect(localProp.source).toBe('public_land');
      expect(localProp.ownershipClass).toBe('public_local_conservancy');
      expect(localProp.ownerName).toBe('GTRLC');
    });
  });

  describe('Dexie v2 cachedParcels round-trip', () => {
    it('stores and retrieves intersecting parcels via cacheViewportData and loadCachedViewportData', async () => {
      const insideParcel: GeoJsonFeature<PropertyParcelProperties> = {
        type: 'Feature',
        id: 'county-kent-501',
        geometry: SAMPLE_POLY,
        properties: {
          id: 'county-kent-501',
          source: 'county_gis',
          ownershipClass: 'private_or_county',
          ownerName: null,
          ownerType: null,
          parcelId: '41-02-14-100-001',
          county: 'Kent',
          address: '1234 ROGUE RIVER RD, ROCKFORD',
          propertyClass: '401 Residential',
          acres: 4.5,
          plss: null,
          publicAccessNote: 'County tax parcel — presumed private.',
          sourceLabel: 'Kent County GIS',
        },
      };

      const outsideParcel: GeoJsonFeature<PropertyParcelProperties> = {
        type: 'Feature',
        id: 'dnr-lots-999',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-87.5, 46.4],
              [-87.45, 46.4],
              [-87.45, 46.45],
              [-87.5, 46.45],
              [-87.5, 46.4],
            ],
          ],
        },
        properties: {
          id: 'dnr-lots-999',
          source: 'dnr_lots',
          ownershipClass: 'public_state',
          ownerName: 'State of Michigan (DNR)',
          ownerType: 'State of Michigan',
          parcelId: 'DNR-999',
          county: 'Marquette',
          address: null,
          propertyClass: 'Fee Simple',
          acres: null,
          plss: 'T46N R25W Sec 12',
          publicAccessNote: 'State of Michigan DNR surface parcel.',
          sourceLabel: 'MI DNR LOTS Surface Ownership',
        },
      };

      await cacheViewportData({ parcels: [insideParcel, outsideParcel] });
      expect(await db.cachedParcels.count()).toBe(2);

      const loaded = await loadCachedViewportData(KENT_OTTAWA_BORDER_BBOX, 14);
      expect(loaded.parcels).toHaveLength(1);
      expect(loaded.parcels[0]?.properties).toEqual(insideParcel.properties);
    });
  });
});
