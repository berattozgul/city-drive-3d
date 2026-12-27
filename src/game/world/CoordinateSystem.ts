import type { BoundingBoxWgs84, LocalEnuPosition, Wgs84Coordinate } from '../../types/geo';

const WGS84_SEMI_MAJOR_AXIS_M = 6_378_137.0;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Local tangent-plane WGS84 <-> ENU metric converter anchored at Kielce Rynek.
 * Keeps Three.js rendering and Rapier.js physics near (0, 0, 0) to prevent 32-bit float jitter.
 */
export class CoordinateSystem {
  private readonly origin: Wgs84Coordinate;
  private readonly cosOriginLat: number;

  constructor(origin: Wgs84Coordinate) {
    this.origin = origin;
    this.cosOriginLat = Math.cos(origin.latitude * DEG_TO_RAD);
  }

  public getOrigin(): Wgs84Coordinate {
    return this.origin;
  }

  public wgs84ToEnu(coord: Wgs84Coordinate): LocalEnuPosition {
    const dLatRad = (coord.latitude - this.origin.latitude) * DEG_TO_RAD;
    const dLonRad = (coord.longitude - this.origin.longitude) * DEG_TO_RAD;

    const north = dLatRad * WGS84_SEMI_MAJOR_AXIS_M;
    const east = dLonRad * WGS84_SEMI_MAJOR_AXIS_M * this.cosOriginLat;
    const up = coord.elevationMeters - this.origin.elevationMeters;

    return { east, up, north };
  }

  public enuToWgs84(pos: LocalEnuPosition): Wgs84Coordinate {
    const dLat = (pos.north / WGS84_SEMI_MAJOR_AXIS_M) * RAD_TO_DEG;
    const dLon = (pos.east / (WGS84_SEMI_MAJOR_AXIS_M * this.cosOriginLat)) * RAD_TO_DEG;

    return {
      latitude: this.origin.latitude + dLat,
      longitude: this.origin.longitude + dLon,
      elevationMeters: this.origin.elevationMeters + pos.up,
    };
  }

  public isWithinBounds(coord: Wgs84Coordinate, bounds: BoundingBoxWgs84): boolean {
    return (
      coord.latitude >= bounds.south &&
      coord.latitude <= bounds.north &&
      coord.longitude >= bounds.west &&
      coord.longitude <= bounds.east
    );
  }
}
