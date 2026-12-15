import Dexie, { type Table } from 'dexie';
import type {
  BoatingAccessProperties,
  GeoJsonFeature,
  OfflineRegionRecord,
  PropertyParcelProperties,
  PublicLandProperties,
  StreamCrossingProperties,
  StreamFeatureProperties,
  TroutTrailPointProperties,
  UsgsGaugeReading,
  UsgsGaugeTrend,
  WaypointRecord,
} from '../types/trout';

export interface CachedStreamRow {
  id: string;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  feature: GeoJsonFeature<StreamFeatureProperties>;
  updatedAt: number;
}

export interface CachedPublicLandRow {
  id: string;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  feature: GeoJsonFeature<PublicLandProperties>;
  updatedAt: number;
}

export interface CachedBoatingAccessRow {
  id: string;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  feature: GeoJsonFeature<BoatingAccessProperties>;
  updatedAt: number;
}

export interface CachedCrossingRow {
  id: string;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  feature: GeoJsonFeature<StreamCrossingProperties>;
  updatedAt: number;
}

export interface CachedTroutTrailRow {
  id: string;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  feature: GeoJsonFeature<TroutTrailPointProperties>;
  updatedAt: number;
}

export interface CachedParcelRecord {
  id: string;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
  cachedAt: number;
  feature: GeoJsonFeature<PropertyParcelProperties>;
}

export interface CachedGaugeRow {
  siteCode: string;
  reading: UsgsGaugeReading;
  updatedAt: number;
}

export interface CachedGaugeTrendRow {
  siteCode: string;
  trend: UsgsGaugeTrend;
}

export interface OfflineTileRow {
  tileKey: string;
  url: string;
  regionId: string;
  blob: Blob;
  bytes?: ArrayBuffer;
  createdAt: number;
}

export class TroutRoutesDB extends Dexie {
  waypoints!: Table<WaypointRecord, string>;
  cachedStreams!: Table<CachedStreamRow, string>;
  cachedPublicLands!: Table<CachedPublicLandRow, string>;
  cachedBoatingAccess!: Table<CachedBoatingAccessRow, string>;
  cachedCrossings!: Table<CachedCrossingRow, string>;
  cachedTroutTrails!: Table<CachedTroutTrailRow, string>;
  cachedParcels!: Table<CachedParcelRecord, string>;
  cachedGauges!: Table<CachedGaugeRow, string>;
  cachedGaugeTrends!: Table<CachedGaugeTrendRow, string>;
  offlineRegions!: Table<OfflineRegionRecord, string>;
  offlineTiles!: Table<OfflineTileRow, string>;

  constructor() {
    super('mi_troutroutes_db');

    this.version(1).stores({
      waypoints: 'id, category, streamName, createdAt, updatedAt',
      cachedStreams: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedPublicLands: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedBoatingAccess: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedCrossings: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedTroutTrails: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedGauges: 'siteCode, updatedAt',
      cachedGaugeTrends: 'siteCode',
      offlineRegions: 'id, name, createdAt',
      offlineTiles: 'tileKey, url, regionId, createdAt',
    });

    this.version(2).stores({
      waypoints: 'id, category, streamName, createdAt, updatedAt',
      cachedStreams: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedPublicLands: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedBoatingAccess: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedCrossings: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedTroutTrails: 'id, minLng, minLat, maxLng, maxLat, updatedAt',
      cachedParcels: 'id, minLng, minLat, maxLng, maxLat, cachedAt',
      cachedGauges: 'siteCode, updatedAt',
      cachedGaugeTrends: 'siteCode',
      offlineRegions: 'id, name, createdAt',
      offlineTiles: 'tileKey, url, regionId, createdAt',
    });
  }
}

export const db = new TroutRoutesDB();
