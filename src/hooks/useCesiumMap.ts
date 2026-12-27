import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { CesiumMapManager } from '../game/world/CesiumMapManager';
import { GameWorld, SAMPLE_VEHICLE_GEO_POSITION } from '../game/world/GameWorld';
import type { CharacterTelemetry, PlayerControlMode } from '../types/character';
import type { GameConfig } from '../types/config';
import type { GameSettings, VehiclePresetId } from '../types/settings';
import type {
  CameraBookmark,
  GameWorldTelemetry,
  ImageryLayerId,
  MapErrorInfo,
  MapLoadingState,
  MapProviderId,
  MapTelemetry,
} from '../types/map';
import type { RoadSurfaceType, VehicleCameraMode, VehicleTelemetry } from '../types/vehicle';

export interface CesiumMapActions {
  readonly setProvider: (provider: MapProviderId) => void;
  readonly setCesiumIonToken: (token: string) => void;
  readonly setImageryLayer: (layer: ImageryLayerId) => void;
  readonly setBuildingsVisible: (visible: boolean) => void;
  readonly setBoundsVisible: (visible: boolean) => void;
  readonly setConstrainToBounds: (constrain: boolean) => void;
  readonly setCalibrationVisible: (visible: boolean) => void;
  readonly setPhysicsDebugVisible: (visible: boolean) => void;
  readonly setRoadSurface: (surface: RoadSurfaceType) => void;
  readonly setCameraMode: (mode: VehicleCameraMode) => void;
  readonly cycleCameraMode: () => void;
  readonly toggleVehicleEntry: () => void;
  readonly setPaused: (paused: boolean) => void;
  readonly applySettings: (settings: GameSettings) => void;
  readonly selectVehicle: (presetId: VehiclePresetId) => void;
  readonly resetVehicle: () => void;
  readonly flyToBookmark: (bookmark: CameraBookmark) => void;
  readonly resetView: () => void;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly rotateLeft: () => void;
  readonly rotateRight: () => void;
  readonly tiltUp: () => void;
  readonly tiltDown: () => void;
  readonly retryBuildings: () => void;
  readonly dismissError: () => void;
}

export interface UseCesiumMapResult {
  readonly loading: MapLoadingState;
  readonly telemetry: MapTelemetry;
  readonly worldTelemetry: GameWorldTelemetry;
  readonly vehicleTelemetry: VehicleTelemetry;
  readonly characterTelemetry: CharacterTelemetry;
  readonly playerMode: PlayerControlMode;
  readonly error: MapErrorInfo | null;
  readonly actions: CesiumMapActions;
}

function createInitialTelemetry(config: GameConfig): MapTelemetry {
  return {
    camera: {
      latitude: config.world.origin.latitude,
      longitude: config.world.origin.longitude,
      altitudeMeters: 26,
      headingDegrees: 35,
      pitchDegrees: -24,
    },
    provider: config.map.provider,
    imagery: config.map.imageryLayer,
    terrainSource: 'ellipsoid',
    buildingSource: 'loading',
    buildingCount: 0,
    buildingsVisible: true,
    boundsVisible: config.map.showBoundsOverlay,
    constrainToBounds: config.map.constrainCameraToBounds,
    withinBounds: true,
    pendingTiles: 0,
  };
}

const INITIAL_LOADING: MapLoadingState = {
  isInitialLoading: true,
  pendingTiles: 0,
  buildingsLoading: true,
  stage: 'Initializing Kielce 3D Map...',
  progress: 5,
};

const INITIAL_WORLD_TELEMETRY: GameWorldTelemetry = {
  isSynced: false,
  vehicleLoaded: false,
  vehicleError: null,
  placedObjectsCount: 0,
  physicsColliderCount: 0,
  activeRegionsCount: 0,
  physicsDebugVisible: false,
  calibrationVisible: false,
  performance: {
    fps: 0,
    avgFrameMs: 0,
    p95FrameMs: 0,
    physicsMs: 0,
    renderMs: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    jsHeapMb: null,
  },
  vehicleCoordinate: SAMPLE_VEHICLE_GEO_POSITION,
  vehicleLocalEnu: { x: 0, y: 0, z: 0 },
};

const INITIAL_VEHICLE_TELEMETRY: VehicleTelemetry = {
  speedMps: 0,
  speedKmh: 0,
  gear: 'N',
  steeringAngleDeg: 0,
  handbrakeActive: false,
  headingDegrees: 15,
  cameraMode: 'chase',
  wheelsInContact: 0,
  roadSurface: 'asphalt',
  physicsEngine: 'rapier3d',
  positionEnu: { x: 0, y: 0, z: 0 },
};

const INITIAL_CHARACTER_TELEMETRY: CharacterTelemetry = {
  active: false,
  animationState: 'idle',
  speedMps: 0,
  grounded: true,
  distanceToVehicleMeters: 0,
  canEnterVehicle: false,
  positionEnu: { x: 0, y: 0, z: 0 },
};

/**
 * Thin React bridge that mounts and disposes CesiumMapManager and GameWorld
 * without placing CesiumJS, Three.js, or vehicle control logic inside React components.
 */
export function useCesiumMap(
  containerRef: RefObject<HTMLDivElement | null>,
  threeCanvasRef: RefObject<HTMLCanvasElement | null>,
  config: GameConfig,
): UseCesiumMapResult {
  const managerRef = useRef<CesiumMapManager | null>(null);
  const worldRef = useRef<GameWorld | null>(null);
  const [loading, setLoading] = useState<MapLoadingState>(INITIAL_LOADING);
  const [telemetry, setTelemetry] = useState<MapTelemetry>(() => createInitialTelemetry(config));
  const [worldTelemetry, setWorldTelemetry] = useState<GameWorldTelemetry>(INITIAL_WORLD_TELEMETRY);
  const [vehicleTelemetry, setVehicleTelemetry] =
    useState<VehicleTelemetry>(INITIAL_VEHICLE_TELEMETRY);
  const [characterTelemetry, setCharacterTelemetry] = useState<CharacterTelemetry>(
    INITIAL_CHARACTER_TELEMETRY,
  );
  const [playerMode, setPlayerMode] = useState<PlayerControlMode>('driving');
  const [error, setError] = useState<MapErrorInfo | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const threeCanvas = threeCanvasRef.current;
    if (!container || !threeCanvas) {
      return;
    }

    let cancelled = false;
    const manager = new CesiumMapManager(container, config);
    const gameWorld = new GameWorld(threeCanvas, config);
    managerRef.current = manager;
    worldRef.current = gameWorld;

    const unsubLoading = manager.subscribeLoading(setLoading);
    const unsubTelemetry = manager.subscribeTelemetry(setTelemetry);
    const unsubError = manager.subscribeError(setError);
    const unsubWorld = gameWorld.subscribeTelemetry(setWorldTelemetry);
    const unsubVehicle = gameWorld.subscribeVehicleTelemetry(setVehicleTelemetry);
    const unsubCharacter = gameWorld.subscribeCharacterTelemetry(setCharacterTelemetry);
    const unsubMode = gameWorld.subscribePlayerMode(setPlayerMode);
    const unsubTerrain = manager.subscribeTerrainChanged(() => {
      void gameWorld.realignAllObjectsToTerrain();
    });
    const unsubBuildings = manager.subscribeBuildingsLoaded((features) => {
      gameWorld.registerBuildingColliders(features);
    });

    async function boot(): Promise<void> {
      await manager.initialize();
      if (cancelled) {
        return;
      }
      const viewer = manager.getViewer();
      if (viewer) {
        await gameWorld.attachToCesiumViewer(viewer);
      }
    }

    void boot();

    return () => {
      cancelled = true;
      unsubLoading();
      unsubTelemetry();
      unsubError();
      unsubWorld();
      unsubVehicle();
      unsubCharacter();
      unsubMode();
      unsubTerrain();
      unsubBuildings();
      gameWorld.dispose();
      manager.dispose();
      worldRef.current = null;
      managerRef.current = null;
    };
  }, [containerRef, threeCanvasRef, config]);

  const setProvider = useCallback((provider: MapProviderId) => {
    void managerRef.current?.setProvider(provider);
  }, []);

  const setCesiumIonToken = useCallback((token: string) => {
    void managerRef.current?.setCesiumIonToken(token);
  }, []);

  const setImageryLayer = useCallback((layer: ImageryLayerId) => {
    managerRef.current?.setImageryLayer(layer);
  }, []);

  const setBuildingsVisible = useCallback((visible: boolean) => {
    managerRef.current?.setBuildingsVisible(visible);
  }, []);

  const setBoundsVisible = useCallback((visible: boolean) => {
    managerRef.current?.setBoundsVisible(visible);
  }, []);

  const setConstrainToBounds = useCallback((constrain: boolean) => {
    managerRef.current?.setConstrainToBounds(constrain);
  }, []);

  const setCalibrationVisible = useCallback((visible: boolean) => {
    worldRef.current?.setCalibrationVisible(visible);
  }, []);

  const setPhysicsDebugVisible = useCallback((visible: boolean) => {
    worldRef.current?.setPhysicsDebugVisible(visible);
  }, []);

  const setRoadSurface = useCallback((surface: RoadSurfaceType) => {
    worldRef.current?.setRoadSurface(surface);
  }, []);

  const setCameraMode = useCallback((mode: VehicleCameraMode) => {
    worldRef.current?.setCameraMode(mode);
  }, []);

  const cycleCameraMode = useCallback(() => {
    worldRef.current?.cycleCameraMode();
  }, []);

  const toggleVehicleEntry = useCallback(() => {
    worldRef.current?.toggleVehicleEntry();
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    worldRef.current?.setPaused(paused);
  }, []);

  const applySettings = useCallback((settings: GameSettings) => {
    managerRef.current?.setBuildingsVisible(settings.graphics.showBuildings);
    managerRef.current?.applyGraphicsQuality(settings.graphics.quality);
    worldRef.current?.applySettings(settings);
  }, []);

  const selectVehicle = useCallback((presetId: VehiclePresetId) => {
    worldRef.current?.selectVehicle(presetId);
  }, []);

  const resetVehicle = useCallback(() => {
    worldRef.current?.resetVehicle();
  }, []);

  const flyToBookmark = useCallback((bookmark: CameraBookmark) => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.flyToBookmark(bookmark);
  }, []);

  const resetView = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.resetView();
  }, []);

  const zoomIn = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.zoomByFactor(1);
  }, []);

  const zoomOut = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.zoomByFactor(-1);
  }, []);

  const rotateLeft = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.rotateHeadingDegrees(-20);
  }, []);

  const rotateRight = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.rotateHeadingDegrees(20);
  }, []);

  const tiltUp = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.tiltPitchDegrees(8);
  }, []);

  const tiltDown = useCallback(() => {
    worldRef.current?.setCameraMode('free-orbit');
    managerRef.current?.tiltPitchDegrees(-8);
  }, []);

  const retryBuildings = useCallback(() => {
    void managerRef.current?.retryBuildingsLoad();
  }, []);

  const dismissError = useCallback(() => {
    setError(null);
  }, []);

  return {
    loading,
    telemetry,
    worldTelemetry,
    vehicleTelemetry,
    characterTelemetry,
    playerMode,
    error,
    actions: {
      setProvider,
      setCesiumIonToken,
      setImageryLayer,
      setBuildingsVisible,
      setBoundsVisible,
      setConstrainToBounds,
      setCalibrationVisible,
      setPhysicsDebugVisible,
      setRoadSurface,
      setCameraMode,
      cycleCameraMode,
      toggleVehicleEntry,
      setPaused,
      applySettings,
      selectVehicle,
      resetVehicle,
      flyToBookmark,
      resetView,
      zoomIn,
      zoomOut,
      rotateLeft,
      rotateRight,
      tiltUp,
      tiltDown,
      retryBuildings,
      dismissError,
    },
  };
}
