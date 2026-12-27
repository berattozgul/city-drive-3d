import { describe, expect, it } from 'vitest';
import { createGameConfig } from '../../utils/gameConfig';
import { CoordinateSystem } from './CoordinateSystem';

describe('CoordinateSystem', () => {
  const { origin, testAreaBounds } = createGameConfig().world;

  it('maps Kielce Rynek origin to (0, 0, 0) ENU', () => {
    const cs = new CoordinateSystem(origin);
    const enu = cs.wgs84ToEnu(origin);

    expect(enu.east).toBeCloseTo(0, 6);
    expect(enu.north).toBeCloseTo(0, 6);
    expect(enu.up).toBeCloseTo(0, 6);
  });

  it('round-trips WGS84 -> ENU -> WGS84 accurately within Central Kielce', () => {
    const cs = new CoordinateSystem(origin);
    const point = { latitude: 50.8725, longitude: 20.631, elevationMeters: 278.5 };

    const enu = cs.wgs84ToEnu(point);
    const restored = cs.enuToWgs84(enu);

    expect(restored.latitude).toBeCloseTo(point.latitude, 6);
    expect(restored.longitude).toBeCloseTo(point.longitude, 6);
    expect(restored.elevationMeters).toBeCloseTo(point.elevationMeters, 6);
  });

  it('checks coordinates against Kielce test area bounds', () => {
    const cs = new CoordinateSystem(origin);
    expect(cs.isWithinBounds(origin, testAreaBounds)).toBe(true);
    expect(
      cs.isWithinBounds(
        { latitude: 52.2297, longitude: 21.0122, elevationMeters: 100 },
        testAreaBounds,
      ),
    ).toBe(false);
  });
});
