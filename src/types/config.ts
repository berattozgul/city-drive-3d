import type { BoundingBoxWgs84, Wgs84Coordinate } from './geo';
import type { ImageryLayerId, MapProviderId } from './map';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface RenderConfig {
  readonly quality: GraphicsQuality;
  readonly maxPixelRatio: number;
  readonly shadowsEnabled: boolean;
  readonly shadowMapSize: number;
  readonly antialias: boolean;
}

export interface PhysicsConfig {
  readonly fixedStepSeconds: number;
  readonly maxDeltaSeconds: number;
  readonly gravityY: number;
}

export interface AssetPathsConfig {
  readonly vehiclesDir: string;
  readonly charactersDir: string;
  readonly environmentDir: string;
  readonly texturesDir: string;
  readonly roadsDataDir: string;
  readonly buildingsDataDir: string;
  readonly terrainDataDir: string;
}

export interface MapConfig {
  readonly provider: MapProviderId;
  readonly imageryLayer: ImageryLayerId;
  readonly customTerrainUrl: string | null;
  readonly showBoundsOverlay: boolean;
  readonly constrainCameraToBounds: boolean;
  readonly minZoomMeters: number;
  readonly maxZoomMeters: number;
}

export interface WorldGeoConfig {
  readonly cityName: string;
  readonly voivodeship: string;
  readonly terytCode: string;
  readonly origin: Wgs84Coordinate;
  readonly testAreaBounds: BoundingBoxWgs84;
  readonly chunkSizeMeters: number;
}

export interface GameConfig {
  readonly appTitle: string;
  readonly showDebugHud: boolean;
  readonly cesiumIonToken: string | null;
  readonly map: MapConfig;
  readonly render: RenderConfig;
  readonly physics: PhysicsConfig;
  readonly world: WorldGeoConfig;
  readonly assetPaths: AssetPathsConfig;
}
