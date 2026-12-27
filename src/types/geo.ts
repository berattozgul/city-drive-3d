export interface Wgs84Coordinate {
  readonly latitude: number;
  readonly longitude: number;
  readonly elevationMeters: number;
}

/**
 * Local East-North-Up (ENU) metric coordinates mapped to Three.js right-handed space:
 * - east  -> +X
 * - up    -> +Y
 * - north -> -Z
 */
export interface LocalEnuPosition {
  readonly east: number;
  readonly up: number;
  readonly north: number;
}

export interface BoundingBoxWgs84 {
  readonly south: number;
  readonly north: number;
  readonly west: number;
  readonly east: number;
}
