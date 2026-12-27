import { describe, expect, it } from 'vitest';
import { readRuntimeEnv } from './env';
import { createGameConfig } from './gameConfig';

describe('gameConfig & env parsing', () => {
  it('defaults to open-data provider, OSM imagery, high quality, and Kielce test bounds', () => {
    const env = readRuntimeEnv({});
    const config = createGameConfig(env);

    expect(config.cesiumIonToken).toBeNull();
    expect(config.map.provider).toBe('open-data');
    expect(config.map.imageryLayer).toBe('osm');
    expect(config.render.quality).toBe('high');
    expect(config.world.cityName).toBe('Kielce');
    expect(config.world.testAreaBounds.south).toBeCloseTo(50.8665, 4);
  });

  it('parses custom map provider, satellite imagery, and Kielce bounding box overrides', () => {
    const env = readRuntimeEnv({
      VITE_MAP_PROVIDER: 'cesium-ion',
      VITE_IMAGERY_LAYER: 'satellite',
      VITE_KIELCE_BBOX: '50.8600,20.6100,50.8800,20.6400',
      VITE_GRAPHICS_QUALITY: 'low',
      VITE_SHOW_DEBUG_HUD: 'false',
      VITE_CESIUM_ION_TOKEN: '  test-token  ',
    });
    const config = createGameConfig(env);

    expect(config.cesiumIonToken).toBe('test-token');
    expect(config.map.provider).toBe('cesium-ion');
    expect(config.map.imageryLayer).toBe('satellite');
    expect(config.world.testAreaBounds).toEqual({
      south: 50.86,
      west: 20.61,
      north: 50.88,
      east: 20.64,
    });
    expect(config.render.quality).toBe('low');
    expect(config.showDebugHud).toBe(false);
  });
});
