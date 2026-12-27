import type { GameConfig, GraphicsQuality, RenderConfig } from '../types/config';
import type { BoundingBoxWgs84 } from '../types/geo';
import { readRuntimeEnv, type RuntimeEnv } from './env';

export const DEFAULT_KIELCE_TEST_BOUNDS: BoundingBoxWgs84 = {
  south: 50.8665,
  north: 50.874,
  west: 20.621,
  east: 20.6345,
};

function buildRenderConfig(quality: GraphicsQuality): RenderConfig {
  switch (quality) {
    case 'low':
      return {
        quality,
        maxPixelRatio: 1,
        shadowsEnabled: false,
        shadowMapSize: 512,
        antialias: false,
      };
    case 'medium':
      return {
        quality,
        maxPixelRatio: 1.5,
        shadowsEnabled: true,
        shadowMapSize: 1024,
        antialias: true,
      };
    case 'high':
      return {
        quality,
        maxPixelRatio: 2,
        shadowsEnabled: true,
        shadowMapSize: 2048,
        antialias: true,
      };
  }
}

export function createGameConfig(env: RuntimeEnv = readRuntimeEnv()): GameConfig {
  return {
    appTitle: 'Kielce City Drive',
    showDebugHud: env.showDebugHud,
    cesiumIonToken: env.cesiumIonToken,
    map: {
      provider: env.mapProvider,
      imageryLayer: env.imageryLayer,
      customTerrainUrl: env.customTerrainUrl,
      showBoundsOverlay: true,
      constrainCameraToBounds: true,
      minZoomMeters: 12,
      maxZoomMeters: 6500,
    },
    render: buildRenderConfig(env.graphicsQuality),
    physics: {
      fixedStepSeconds: 1 / 60,
      maxDeltaSeconds: 0.1,
      gravityY: -9.81,
    },
    world: {
      cityName: 'Kielce',
      voivodeship: 'Świętokrzyskie',
      terytCode: '2661',
      origin: {
        latitude: 50.8703,
        longitude: 20.6275,
        elevationMeters: 265.0,
      },
      testAreaBounds: env.kielceBoundsOverride ?? DEFAULT_KIELCE_TEST_BOUNDS,
      chunkSizeMeters: 250,
    },
    assetPaths: {
      vehiclesDir: '/assets/vehicles',
      charactersDir: '/assets/characters',
      environmentDir: '/assets/environment',
      texturesDir: '/assets/textures',
      roadsDataDir: '/data/roads',
      buildingsDataDir: '/data/buildings',
      terrainDataDir: '/data/terrain',
    },
  };
}
