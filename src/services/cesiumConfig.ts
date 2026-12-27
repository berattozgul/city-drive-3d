import { Cartesian3, Ion } from 'cesium';
import type { Wgs84Coordinate } from '../types/geo';

/**
 * Configures CesiumJS geospatial utilities.
 * An ion token is optional; CesiumJS math, ellipsoid transforms, and self-hosted 3D Tiles
 * operate without any Cesium ion account.
 */
export function configureCesium(ionToken: string | null): boolean {
  if (ionToken) {
    Ion.defaultAccessToken = ionToken;
    return true;
  }
  return false;
}

export function wgs84ToCesiumCartesian(coord: Wgs84Coordinate): Cartesian3 {
  return Cartesian3.fromDegrees(coord.longitude, coord.latitude, coord.elevationMeters);
}
