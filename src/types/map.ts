import type { PerformanceSnapshot } from '../services/PerformanceMonitor';
import type { BoundingBoxWgs84, Wgs84Coordinate } from './geo';

export type MapProviderId = 'open-data' | 'cesium-ion' | 'photorealistic-3d';
export type ImageryLayerId = 'osm' | 'satellite';
export type BuildingSourceStatus =
  | 'loading'
  | 'osm-overpass'
  | 'cesium-osm'
  | 'google-photorealistic'
  | 'local-fallback'
  | 'unavailable';
export type TerrainSourceStatus = 'ellipsoid' | 'cesium-world-terrain' | 'custom-url';

export interface MapCameraState {
  readonly latitude: number;
  readonly longitude: number;
  readonly altitudeMeters: number;
  readonly headingDegrees: number;
  readonly pitchDegrees: number;
}

export interface MapLoadingState {
  readonly isInitialLoading: boolean;
  readonly pendingTiles: number;
  readonly buildingsLoading: boolean;
  readonly stage: string;
  readonly progress: number;
}

export interface MapErrorInfo {
  readonly code:
    'MISSING_ION_TOKEN' | 'IMAGERY_ERROR' | 'TERRAIN_ERROR' | 'BUILDINGS_ERROR' | 'INIT_ERROR';
  readonly message: string;
  readonly recoverable: boolean;
}

export interface MapTelemetry {
  readonly camera: MapCameraState;
  readonly provider: MapProviderId;
  readonly imagery: ImageryLayerId;
  readonly terrainSource: TerrainSourceStatus;
  readonly buildingSource: BuildingSourceStatus;
  readonly buildingCount: number;
  readonly buildingsVisible: boolean;
  readonly boundsVisible: boolean;
  readonly constrainToBounds: boolean;
  readonly withinBounds: boolean;
  readonly pendingTiles: number;
}

export interface CameraBookmark {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly target: Wgs84Coordinate;
  readonly rangeMeters: number;
  readonly headingDegrees: number;
  readonly pitchDegrees: number;
}

export interface KielceBuildingFeature {
  readonly id: string;
  readonly name: string | null;
  readonly buildingType: string;
  readonly heightMeters: number;
  readonly levels: number;
  readonly hasMeasuredHeight: boolean;
  readonly wallColor: string | null;
  readonly wallMaterial: string | null;
  readonly roofColor: string | null;
  readonly roofMaterial: string | null;
  readonly roofShape: string | null;
  /** Flat [lon, lat, lon, lat, ...] ring in WGS84 degrees */
  readonly ringDegrees: readonly number[];
}

export interface KielceBuildingsResult {
  readonly source: Exclude<BuildingSourceStatus, 'loading' | 'cesium-osm'>;
  readonly features: readonly KielceBuildingFeature[];
  readonly bounds: BoundingBoxWgs84;
  readonly warning: string | null;
}

export interface GameWorldTelemetry {
  readonly isSynced: boolean;
  readonly vehicleLoaded: boolean;
  readonly vehicleError: string | null;
  readonly placedObjectsCount: number;
  readonly physicsColliderCount: number;
  readonly activeRegionsCount: number;
  readonly physicsDebugVisible: boolean;
  readonly calibrationVisible: boolean;
  readonly performance: PerformanceSnapshot;
  readonly vehicleCoordinate: Wgs84Coordinate;
  readonly vehicleLocalEnu: { readonly x: number; readonly y: number; readonly z: number };
}
