import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GeoTransform } from './GeoTransform';

describe('GeoTransform', () => {
  const kielceOrigin = {
    latitude: 50.8703,
    longitude: 20.6275,
    elevationMeters: 0,
  };

  it('maps the Kielce origin exactly to (0, 0, 0) in Three.js local space', () => {
    const geo = new GeoTransform(kielceOrigin);
    const local = geo.wgs84ToThreeLocal(kielceOrigin);

    expect(local.x).toBeCloseTo(0, 5);
    expect(local.y).toBeCloseTo(0, 5);
    expect(local.z).toBeCloseTo(0, 5);
  });

  it('maps East -> +X, North -> -Z, Up -> +Y with right-handed orientation', () => {
    const geo = new GeoTransform(kielceOrigin);

    const eastPoint = geo.wgs84ToThreeLocal({
      latitude: kielceOrigin.latitude,
      longitude: kielceOrigin.longitude + 0.001,
      elevationMeters: 0,
    });
    expect(eastPoint.x).toBeGreaterThan(60);
    expect(Math.abs(eastPoint.z)).toBeLessThan(1);

    const northPoint = geo.wgs84ToThreeLocal({
      latitude: kielceOrigin.latitude + 0.001,
      longitude: kielceOrigin.longitude,
      elevationMeters: 0,
    });
    expect(northPoint.z).toBeLessThan(-100);
    expect(Math.abs(northPoint.x)).toBeLessThan(1);

    const upPoint = geo.wgs84ToThreeLocal({
      latitude: kielceOrigin.latitude,
      longitude: kielceOrigin.longitude,
      elevationMeters: 50,
    });
    expect(upPoint.y).toBeCloseTo(50, 3);
  });

  it('round-trips WGS84 -> Three local -> WGS84 to sub-millimeter precision across Kielce', () => {
    const geo = new GeoTransform(kielceOrigin);
    const target = {
      latitude: 50.8732,
      longitude: 20.6318,
      elevationMeters: 274.25,
    };

    const local = geo.wgs84ToThreeLocal(target);
    const restored = geo.threeLocalToWgs84(local);

    expect(restored.latitude).toBeCloseTo(target.latitude, 7);
    expect(restored.longitude).toBeCloseTo(target.longitude, 7);
    expect(restored.elevationMeters).toBeCloseTo(target.elevationMeters, 3);
  });

  it('converts compass heading degrees to Three.js yaw radians', () => {
    const geo = new GeoTransform(kielceOrigin);
    expect(geo.headingDegreesToYawRadians(0)).toBeCloseTo(0, 6);
    expect(geo.headingDegreesToYawRadians(90)).toBeCloseTo(-Math.PI / 2, 6);
    expect(geo.headingDegreesToYawRadians(180)).toBeCloseTo(-Math.PI, 6);
  });

  it('produces a rigid right-handed transform matrix with determinant +1', () => {
    const geo = new GeoTransform(kielceOrigin);
    const mat = new THREE.Matrix4().fromArray(
      geo.getThreeToEcefMatrix() as unknown as readonly number[],
    );
    expect(mat.determinant()).toBeCloseTo(1, 6);
  });
});
