import type { GraphicsQuality } from '../types/config';
import type { BoundingBoxWgs84 } from '../types/geo';
import type { ImageryLayerId, MapProviderId } from '../types/map';

export interface RuntimeEnv {
  readonly cesiumIonToken: string | null;
  readonly mapProvider: MapProviderId;
  readonly imageryLayer: ImageryLayerId;
  readonly customTerrainUrl: string | null;
  readonly kielceBoundsOverride: BoundingBoxWgs84 | null;
  readonly graphicsQuality: GraphicsQuality;
  readonly showDebugHud: boolean;
}

function parseQuality(value: string | undefined): GraphicsQuality {
  if (value === 'low' || value === 'medium' || value === 'high') {
    return value;
  }
  return 'high';
}

function parseMapProvider(value: string | undefined): MapProviderId {
  if (value === 'cesium-ion' || value === 'open-data' || value === 'photorealistic-3d') {
    return value;
  }
  return 'open-data';
}

function parseImageryLayer(value: string | undefined): ImageryLayerId {
  if (value === 'satellite' || value === 'gugik-orto') {
    return 'satellite';
  }
  return 'osm';
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return fallback;
}

function parseOptionalString(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function parseBoundingBox(value: string | undefined): BoundingBoxWgs84 | null {
  if (!value) {
    return null;
  }
  const parts = value.split(',').map((part) => Number(part.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [south, west, north, east] = parts as [number, number, number, number];
  if (south >= north || west >= east) {
    return null;
  }
  return { south, west, north, east };
}

export function readRuntimeEnv(
  env: Record<string, string | undefined> = import.meta.env,
): RuntimeEnv {
  return {
    cesiumIonToken: parseOptionalString(env.VITE_CESIUM_ION_TOKEN),
    mapProvider: parseMapProvider(env.VITE_MAP_PROVIDER),
    imageryLayer: parseImageryLayer(env.VITE_IMAGERY_LAYER),
    customTerrainUrl: parseOptionalString(env.VITE_TERRAIN_URL),
    kielceBoundsOverride: parseBoundingBox(env.VITE_KIELCE_BBOX),
    graphicsQuality: parseQuality(env.VITE_GRAPHICS_QUALITY),
    showDebugHud: parseBoolean(env.VITE_SHOW_DEBUG_HUD, true),
  };
}
