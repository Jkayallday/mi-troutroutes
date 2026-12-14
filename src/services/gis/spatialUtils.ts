import type {
  BoundingBox,
  GeoJsonFeature,
  GeoJsonGeometry,
  StreamFeatureProperties,
} from '../../types/trout';

const EARTH_RADIUS_MILES = 3958.7613;
const DEG_TO_RAD = Math.PI / 180;

export function haversineMiles(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return Number.POSITIVE_INFINITY;
  }
  if (lat1 === lat2 && lng1 === lng2) {
    return 0;
  }

  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const rLat1 = lat1 * DEG_TO_RAD;
  const rLat2 = lat2 * DEG_TO_RAD;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_MILES * c;
}

export function computePolylineMiles(coords: [number, number][]): number {
  if (coords.length < 2) {
    return 0;
  }
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    total += haversineMiles(prev[1], prev[0], curr[1], curr[0]);
  }
  return total;
}

function collectCoords(geometry: GeoJsonGeometry): [number, number][] {
  switch (geometry.type) {
    case 'Point':
      return [geometry.coordinates];
    case 'MultiPoint':
    case 'LineString':
      return geometry.coordinates;
    case 'MultiLineString':
    case 'Polygon':
      return geometry.coordinates.flat();
    case 'MultiPolygon':
      return geometry.coordinates.flat(2);
  }
}

export function featureCenterAndBbox(geometry: GeoJsonGeometry): {
  centerLat: number;
  centerLng: number;
  bbox: BoundingBox;
} {
  if (geometry.type === 'Point') {
    const [lng, lat] = geometry.coordinates;
    return {
      centerLat: lat,
      centerLng: lng,
      bbox: [lng, lat, lng, lat],
    };
  }

  const allCoords = collectCoords(geometry);
  if (allCoords.length === 0) {
    return {
      centerLat: 44.3148,
      centerLng: -85.6024,
      bbox: [-85.6024, 44.3148, -85.6024, 44.3148],
    };
  }

  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;

  for (const [lng, lat] of allCoords) {
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }

  if (geometry.type === 'LineString' && geometry.coordinates.length > 0) {
    const mid =
      geometry.coordinates[Math.floor(geometry.coordinates.length / 2)];
    return {
      centerLat: mid[1],
      centerLng: mid[0],
      bbox: [west, south, east, north],
    };
  }

  if (geometry.type === 'MultiLineString' && geometry.coordinates.length > 0) {
    let longestPart = geometry.coordinates[0];
    let longestLen = -1;
    for (const part of geometry.coordinates) {
      if (part.length > longestLen) {
        longestLen = part.length;
        longestPart = part;
      }
    }
    if (longestPart.length > 0) {
      const mid = longestPart[Math.floor(longestPart.length / 2)];
      return {
        centerLat: mid[1],
        centerLng: mid[0],
        bbox: [west, south, east, north],
      };
    }
  }

  return {
    centerLat: (south + north) / 2,
    centerLng: (west + east) / 2,
    bbox: [west, south, east, north],
  };
}

export function bboxIntersects(a: BoundingBox, b: BoundingBox): boolean {
  return a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
}

export function pointInBbox(
  lng: number,
  lat: number,
  bbox: BoundingBox
): boolean {
  return (
    lng >= bbox[0] && lng <= bbox[2] && lat >= bbox[1] && lat <= bbox[3]
  );
}

function pointToSegmentDistanceMiles(
  lat: number,
  lng: number,
  start: [number, number],
  end: [number, number]
): number {
  const [lng1, lat1] = start;
  const [lng2, lat2] = end;

  if (lng1 === lng2 && lat1 === lat2) {
    return haversineMiles(lat, lng, lat1, lng1);
  }

  const cosLat = Math.cos(lat * DEG_TO_RAD);
  const dx = (lng2 - lng1) * cosLat;
  const dy = lat2 - lat1;
  const denom = dx * dx + dy * dy;

  if (denom === 0) {
    return haversineMiles(lat, lng, lat1, lng1);
  }

  const px = (lng - lng1) * cosLat;
  const py = lat - lat1;
  const t = Math.max(0, Math.min(1, (px * dx + py * dy) / denom));

  const projLng = lng1 + t * (lng2 - lng1);
  const projLat = lat1 + t * (lat2 - lat1);
  return haversineMiles(lat, lng, projLat, projLng);
}

export function distanceToStreamMiles(
  lat: number,
  lng: number,
  feature: GeoJsonFeature<StreamFeatureProperties>
): number {
  const { geometry, properties } = feature;
  let minMiles = Number.POSITIVE_INFINITY;

  const checkPolyline = (line: [number, number][]): void => {
    if (line.length === 1) {
      const d = haversineMiles(lat, lng, line[0][1], line[0][0]);
      if (d < minMiles) minMiles = d;
      return;
    }
    for (let i = 1; i < line.length; i += 1) {
      const d = pointToSegmentDistanceMiles(lat, lng, line[i - 1], line[i]);
      if (d < minMiles) minMiles = d;
    }
  };

  if (geometry.type === 'LineString') {
    checkPolyline(geometry.coordinates);
  } else if (geometry.type === 'MultiLineString') {
    for (const part of geometry.coordinates) {
      checkPolyline(part);
    }
  } else if (geometry.type === 'Point') {
    minMiles = haversineMiles(
      lat,
      lng,
      geometry.coordinates[1],
      geometry.coordinates[0]
    );
  } else {
    const coords = collectCoords(geometry);
    for (const [cLng, cLat] of coords) {
      const d = haversineMiles(lat, lng, cLat, cLng);
      if (d < minMiles) minMiles = d;
    }
  }

  if (!Number.isFinite(minMiles)) {
    return haversineMiles(
      lat,
      lng,
      properties.centerLat,
      properties.centerLng
    );
  }

  return minMiles;
}
