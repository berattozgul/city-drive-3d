import {
  Cartesian3,
  Cartographic,
  EllipsoidTerrainProvider,
  Math as CesiumMath,
  PerspectiveFrustum,
  sampleTerrainMostDetailed,
  type Viewer,
} from 'cesium';
import * as THREE from 'three';
import { AssetManager } from '../../services/AssetManager';
import { EngineAudioService } from '../../services/EngineAudioService';
import { PerformanceMonitor } from '../../services/PerformanceMonitor';
import type { CharacterTelemetry, PlayerControlMode } from '../../types/character';
import type { GameConfig } from '../../types/config';
import type { Wgs84Coordinate } from '../../types/geo';
import type { GameWorldTelemetry, KielceBuildingFeature } from '../../types/map';
import type { GameSettings, VehiclePresetId } from '../../types/settings';
import type { RoadSurfaceType, VehicleCameraMode, VehicleTelemetry } from '../../types/vehicle';
import { CharacterCameraRig } from '../camera/CharacterCameraRig';
import { VehicleCameraRig } from '../camera/VehicleCameraRig';
import { RapierCharacterController } from '../characters/RapierCharacterController';
import { InputManager } from '../input/InputManager';
import { PhysicsDebugRenderer } from '../physics/PhysicsDebugRenderer';
import { PhysicsManager, type StaticBoxColliderOptions } from '../physics/PhysicsManager';
import { RapierVehicleController } from '../vehicles/RapierVehicleController';
import { getVehiclePreset } from '../vehicles/vehicleCatalog';
import { EnvironmentPropManager } from './EnvironmentPropManager';
import { GeoTransform } from './GeoTransform';
import { RegionStreamer } from './RegionStreamer';

export interface PlaceGeoObjectOptions {
  readonly id: string;
  readonly object: THREE.Object3D;
  readonly coordinate: Wgs84Coordinate;
  readonly headingDegrees?: number;
  readonly scale?: number;
  readonly verticalOffsetMeters?: number;
  readonly alignToTerrain?: boolean;
}

interface PlacedGeoObjectRecord {
  readonly id: string;
  readonly object: THREE.Object3D;
  coordinate: Wgs84Coordinate;
  readonly headingDegrees: number;
  readonly scale: number;
  readonly verticalOffsetMeters: number;
  readonly alignToTerrain: boolean;
}

export type GameWorldTelemetryListener = (telemetry: GameWorldTelemetry) => void;
export type VehicleTelemetryListener = (telemetry: VehicleTelemetry) => void;
export type CharacterTelemetryListener = (telemetry: CharacterTelemetry) => void;
export type PlayerModeListener = (mode: PlayerControlMode) => void;

export const SAMPLE_VEHICLE_GEO_POSITION: Wgs84Coordinate = {
  latitude: 50.87005,
  longitude: 20.62775,
  elevationMeters: 0,
};

export const SAMPLE_VEHICLE_HEADING_DEGREES = 15;

const CAMERA_MODE_CYCLE: readonly VehicleCameraMode[] = ['chase', 'cockpit', 'free-orbit'];

/**
 * Dedicated GameWorld module integrating Three.js 3D objects, Rapier.js physics,
 * RapierVehicleController, InputManager, and VehicleCameraRig into CesiumJS.
 *
 * Physics updates run strictly inside fixed 60 Hz steps on Cesium's preUpdate,
 * while visual transforms and debug wireframes sync on postRender.
 */
export class GameWorld {
  private readonly canvas: HTMLCanvasElement;
  private readonly config: GameConfig;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly geoTransform: GeoTransform;
  private readonly assetManager: AssetManager;
  private readonly inputManager: InputManager;
  private readonly physicsManager: PhysicsManager;
  private readonly physicsDebugRenderer: PhysicsDebugRenderer;
  private readonly cameraRig: VehicleCameraRig;
  private readonly characterCameraRig: CharacterCameraRig;
  private readonly audioService: EngineAudioService;
  private readonly perfMonitor: PerformanceMonitor;
  private readonly regionStreamer: RegionStreamer;
  private readonly propManager: EnvironmentPropManager;
  private readonly placedObjects = new Map<string, PlacedGeoObjectRecord>();
  private readonly buildingCollidersByRegion = new Map<string, StaticBoxColliderOptions[]>();
  private lastCanvasWidth = 0;
  private lastCanvasHeight = 0;

  private viewer: Viewer | null = null;
  private vehicleController: RapierVehicleController | null = null;
  private vehicleWrapper: THREE.Group | null = null;
  private vehicleModel: THREE.Group | null = null;
  private selectedVehicleId: VehiclePresetId = 'kielce-sedan';
  private characterController: RapierCharacterController | null = null;
  private characterRootMesh: THREE.Group | null = null;
  private calibrationBeacon: THREE.Object3D | null = null;
  private speedBumpMesh: THREE.Mesh | null = null;
  private playerMode: PlayerControlMode = 'driving';
  private cameraMode: VehicleCameraMode = 'chase';
  private paused = true;
  private calibrationVisible = false;
  private vehicleLoaded = false;
  private vehicleError: string | null = null;
  private isSynced = false;
  private isDisposed = false;

  private lastFrameMs = 0;
  private lastRenderMs = 0;
  private telemetryAccumMs = 0;
  private terrainSampleAccumMs = 0;
  private terrainSamplingInFlight = false;
  private targetGroundElevationY: number | null = null;
  private pendingBuildingFeatures: readonly KielceBuildingFeature[] = [];

  private readonly scratchEyeEcef = new Cartesian3();
  private readonly scratchTargetEcef = new Cartesian3();
  private readonly scratchDirEcef = new Cartesian3();
  private readonly scratchUpEcef = new Cartesian3();

  private removePreUpdateListener: (() => void) | null = null;
  private removePostRenderListener: (() => void) | null = null;
  private readonly telemetryListeners = new Set<GameWorldTelemetryListener>();
  private readonly vehicleTelemetryListeners = new Set<VehicleTelemetryListener>();
  private readonly characterTelemetryListeners = new Set<CharacterTelemetryListener>();
  private readonly playerModeListeners = new Set<PlayerModeListener>();
  private readonly handleResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, config: GameConfig) {
    this.canvas = canvas;
    this.config = config;

    this.geoTransform = new GeoTransform({
      latitude: config.world.origin.latitude,
      longitude: config.world.origin.longitude,
      elevationMeters: 0,
    });

    this.scene = new THREE.Scene();
    this.assetManager = new AssetManager();
    this.physicsManager = new PhysicsManager(config.physics);
    this.physicsDebugRenderer = new PhysicsDebugRenderer(this.scene);
    this.inputManager = new InputManager(() => {
      this.viewer?.scene.requestRender();
    });
    this.cameraRig = new VehicleCameraRig();
    this.characterCameraRig = new CharacterCameraRig();
    this.audioService = new EngineAudioService();
    this.perfMonitor = new PerformanceMonitor();
    this.regionStreamer = new RegionStreamer(config.world.chunkSizeMeters, 1, 2);
    this.propManager = new EnvironmentPropManager(this.scene);

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(60, width / Math.max(height, 1), 0.2, 100_000);
    this.camera.matrixAutoUpdate = true;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: config.render.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = config.render.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.setupLighting();
    this.handleResizeBound = this.handleResize.bind(this);
  }

  public getGeoTransform(): GeoTransform {
    return this.geoTransform;
  }

  public subscribeTelemetry(listener: GameWorldTelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    return () => this.telemetryListeners.delete(listener);
  }

  public subscribeVehicleTelemetry(listener: VehicleTelemetryListener): () => void {
    this.vehicleTelemetryListeners.add(listener);
    return () => this.vehicleTelemetryListeners.delete(listener);
  }

  public subscribeCharacterTelemetry(listener: CharacterTelemetryListener): () => void {
    this.characterTelemetryListeners.add(listener);
    return () => this.characterTelemetryListeners.delete(listener);
  }

  public subscribePlayerMode(listener: PlayerModeListener): () => void {
    this.playerModeListeners.add(listener);
    return () => this.playerModeListeners.delete(listener);
  }

  public async attachToCesiumViewer(viewer: Viewer): Promise<void> {
    if (this.isDisposed) {
      return;
    }

    this.viewer = viewer;
    await this.physicsManager.initialize();
    if (this.isDisposed) {
      return;
    }

    this.inputManager.initialize();
    window.addEventListener('resize', this.handleResizeBound);
    this.handleResize();

    this.removePreUpdateListener?.();
    this.removePreUpdateListener = viewer.scene.preUpdate.addEventListener(() => {
      this.stepDrivingFrame(performance.now());
    });

    this.removePostRenderListener?.();
    this.removePostRenderListener = viewer.scene.postRender.addEventListener(() => {
      this.syncAndRender();
    });
    this.isSynced = true;

    await this.placeCalibrationBeacon();
    await this.loadAndPlaceSampleVehicle();
    await this.loadPlayerCharacter();

    if (this.isDisposed) {
      return;
    }

    if (this.pendingBuildingFeatures.length > 0) {
      this.registerBuildingColliders(this.pendingBuildingFeatures);
    }

    this.applyCameraModeToCesium();
    if (this.vehicleController && this.cameraMode !== 'free-orbit') {
      this.cameraRig.snapToVehicle(this.vehicleController, this.cameraMode);
      const pose = this.cameraRig.update(this.vehicleController, this.cameraMode, 0.016);
      if (pose) {
        this.applyEnuCameraToCesium(pose.eye, pose.target);
      }
    }

    this.lastFrameMs = performance.now();
    this.lastRenderMs = this.lastFrameMs;
    this.emitTelemetry();
    this.emitVehicleTelemetry();
    this.emitCharacterTelemetry();
    this.emitPlayerMode();
    viewer.scene.requestRender();
  }

  /**
   * Indexes Kielce building footprints into 250m x 250m spatial regions and streams
   * only nearby Rapier static colliders around the player for optimal physics performance.
   */
  public registerBuildingColliders(features: readonly KielceBuildingFeature[]): void {
    this.pendingBuildingFeatures = features;
    if (!this.physicsManager.isReady() || this.isDisposed) {
      return;
    }

    this.physicsManager.removeStaticCollidersByPrefix('building-');
    this.buildingCollidersByRegion.clear();
    this.regionStreamer.reset();

    const groundY = this.physicsManager.getGroundElevationY();
    const spawnLocal = this.geoTransform.wgs84ToThreeLocal(SAMPLE_VEHICLE_GEO_POSITION);

    for (const b of features) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;

      for (let i = 0; i < b.ringDegrees.length; i += 2) {
        const lon = b.ringDegrees[i];
        const lat = b.ringDegrees[i + 1];
        if (typeof lon !== 'number' || typeof lat !== 'number') continue;
        const pt = this.geoTransform.wgs84ToThreeLocal({
          latitude: lat,
          longitude: lon,
          elevationMeters: 0,
        });
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.z < minZ) minZ = pt.z;
        if (pt.z > maxZ) maxZ = pt.z;
      }

      if (!Number.isFinite(minX) || !Number.isFinite(maxX)) continue;
      const hx = (maxX - minX) * 0.5;
      const hz = (maxZ - minZ) * 0.5;
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      if (hx < 1.5 || hz < 1.5) continue;
      if (Math.abs(cx - spawnLocal.x) < hx + 3.5 && Math.abs(cz - spawnLocal.z) < hz + 3.5) {
        continue;
      }

      const region = this.regionStreamer.worldToRegion(cx, cz);
      const list = this.buildingCollidersByRegion.get(region.key) ?? [];
      list.push({
        id: `building-${region.key}-${b.id}`,
        center: { x: cx, y: groundY + b.heightMeters * 0.5, z: cz },
        halfExtents: { x: hx, y: b.heightMeters * 0.5, z: hz },
        friction: 0.6,
        restitution: 0.15,
      });
      this.buildingCollidersByRegion.set(region.key, list);
    }

    const focusPos = this.vehicleController?.getPosition() ?? spawnLocal;
    this.syncStreamedRegions(focusPos.x, focusPos.z, true);
    this.emitTelemetry();
  }

  private syncStreamedRegions(focusX: number, focusZ: number, force = false): void {
    const delta = this.regionStreamer.updateFocus(focusX, focusZ, force);
    for (const region of delta.unloaded) {
      this.physicsManager.removeStaticCollidersByPrefix(`building-${region.key}-`);
    }
    for (const region of delta.loaded) {
      const colliders = this.buildingCollidersByRegion.get(region.key);
      if (colliders) {
        for (const c of colliders) {
          this.physicsManager.addStaticBoxCollider(c);
        }
      }
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.audioService.unlock();
    }
    this.audioService.setPaused(paused);
    this.applyCameraModeToCesium();
    this.viewer?.scene.requestRender();
  }

  public applySettings(settings: GameSettings): void {
    const pixelRatio =
      settings.graphics.quality === 'low' ? 1 : settings.graphics.quality === 'medium' ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatio));
    this.renderer.shadowMap.enabled = settings.graphics.showShadows;
    this.propManager.setQuality(settings.graphics.quality);
    this.characterCameraRig.configure(settings.camera.mouseSensitivity, settings.camera.invertY);
    this.audioService.setSettings(settings.audio);

    if (this.selectedVehicleId !== settings.selectedVehicleId) {
      this.selectVehicle(settings.selectedVehicleId);
    }

    this.viewer?.scene.requestRender();
  }

  public selectVehicle(presetId: VehiclePresetId): void {
    this.selectedVehicleId = presetId;
    const preset = getVehiclePreset(presetId);

    if (this.vehicleModel) {
      this.vehicleModel.scale.set(preset.bodyScale.x, preset.bodyScale.y, preset.bodyScale.z);
      const paintColor = new THREE.Color(preset.paintHex);
      this.vehicleModel.traverse((node) => {
        if (
          node instanceof THREE.Mesh &&
          (node.name === 'ChassisBody' || node.name === 'CabinRoof') &&
          node.material instanceof THREE.MeshStandardMaterial
        ) {
          node.material.color.copy(paintColor);
        }
      });
    }

    if (
      this.vehicleController &&
      this.vehicleWrapper &&
      this.vehicleModel &&
      this.physicsManager.isReady()
    ) {
      const currPos = this.vehicleController.getPosition();
      const currYaw = this.vehicleController.getYawRadians();
      const surface = this.vehicleController.getRoadSurface();
      this.vehicleController.dispose();

      this.vehicleController = new RapierVehicleController(
        this.physicsManager,
        currPos,
        currYaw,
        preset.physics,
      );
      this.vehicleController.attachModel(this.vehicleWrapper, this.vehicleModel);
      this.vehicleController.setRoadSurface(surface);
      this.emitVehicleTelemetry();
      this.viewer?.scene.requestRender();
    }
  }

  public setPhysicsDebugVisible(visible: boolean): void {
    this.physicsDebugRenderer.setVisible(visible);
    this.emitTelemetry();
    this.viewer?.scene.requestRender();
  }

  public setRoadSurface(surface: RoadSurfaceType): void {
    this.vehicleController?.setRoadSurface(surface);
    this.emitVehicleTelemetry();
  }

  public setCameraMode(mode: VehicleCameraMode): void {
    if (this.cameraMode === mode || this.isDisposed) {
      return;
    }
    this.cameraMode = mode;
    this.applyCameraModeToCesium();

    if (this.vehicleController && mode !== 'free-orbit') {
      this.cameraRig.snapToVehicle(this.vehicleController, mode);
      const pose = this.cameraRig.update(this.vehicleController, mode, 0.016);
      if (pose) {
        this.applyEnuCameraToCesium(pose.eye, pose.target);
      }
    }

    this.emitVehicleTelemetry();
    this.viewer?.scene.requestRender();
  }

  public cycleCameraMode(): void {
    const idx = CAMERA_MODE_CYCLE.indexOf(this.cameraMode);
    const next = CAMERA_MODE_CYCLE[(idx + 1) % CAMERA_MODE_CYCLE.length] ?? 'chase';
    this.setCameraMode(next);
  }

  public toggleVehicleEntry(): void {
    if (!this.vehicleController || !this.characterController || this.isDisposed) {
      return;
    }

    if (this.playerMode === 'driving') {
      const carPos = this.vehicleController.getPosition();
      const carYaw = this.vehicleController.getYawRadians();
      this.characterController.spawnBesideVehicle(carPos, carYaw);
      this.playerMode = 'walking';
      this.applyCameraModeToCesium();

      const charPos = this.characterController.getPosition();
      this.characterCameraRig.snapBehindCharacter(
        charPos,
        this.characterController.getYawRadians(),
      );
      const pose = this.characterCameraRig.update(charPos, { dx: 0, dy: 0 }, 0.016);
      this.applyEnuCameraToCesium(pose.eye, pose.target);

      this.emitPlayerMode();
      this.emitCharacterTelemetry();
      this.viewer?.scene.requestRender();
      return;
    }

    // Walking -> Driving (only when within interaction radius of the parked vehicle)
    const carPos = this.vehicleController.getPosition();
    if (!this.characterController.canEnterVehicle(carPos)) {
      return;
    }

    this.characterController.deactivate();
    this.playerMode = 'driving';
    if (this.cameraMode === 'free-orbit') {
      this.cameraMode = 'chase';
    }
    this.applyCameraModeToCesium();
    this.cameraRig.snapToVehicle(this.vehicleController, this.cameraMode);
    const pose = this.cameraRig.update(this.vehicleController, this.cameraMode, 0.016);
    if (pose) {
      this.applyEnuCameraToCesium(pose.eye, pose.target);
    }

    this.emitPlayerMode();
    this.emitVehicleTelemetry();
    this.emitCharacterTelemetry();
    this.viewer?.scene.requestRender();
  }

  public resetVehicle(): void {
    if (!this.vehicleController || this.isDisposed) {
      return;
    }
    if (this.playerMode === 'walking' && this.characterController) {
      this.characterController.deactivate();
      this.playerMode = 'driving';
      this.applyCameraModeToCesium();
      this.emitPlayerMode();
    }
    this.targetGroundElevationY = null;
    this.terrainSamplingInFlight = false;
    this.vehicleController.reset();
    if (this.cameraMode !== 'free-orbit') {
      this.cameraRig.snapToVehicle(this.vehicleController, this.cameraMode);
      const pose = this.cameraRig.update(this.vehicleController, this.cameraMode, 0.016);
      if (pose) {
        this.applyEnuCameraToCesium(pose.eye, pose.target);
      }
    }
    this.emitTelemetry();
    this.emitVehicleTelemetry();
    this.emitCharacterTelemetry();
    this.viewer?.scene.requestRender();
  }

  public async placeObjectAtGeo(options: PlaceGeoObjectOptions): Promise<void> {
    if (this.isDisposed) {
      return;
    }

    const existing = this.placedObjects.get(options.id);
    if (existing) {
      this.scene.remove(existing.object);
      this.placedObjects.delete(options.id);
    }

    const alignToTerrain = options.alignToTerrain ?? true;
    const verticalOffsetMeters = options.verticalOffsetMeters ?? 0;
    const headingDegrees = options.headingDegrees ?? 0;
    const scale = options.scale ?? 1;

    const resolvedElevation = alignToTerrain
      ? await this.sampleGroundHeight(options.coordinate)
      : options.coordinate.elevationMeters;

    if (this.isDisposed) {
      return;
    }

    const alignedCoordinate: Wgs84Coordinate = {
      latitude: options.coordinate.latitude,
      longitude: options.coordinate.longitude,
      elevationMeters: resolvedElevation + verticalOffsetMeters,
    };

    const localPos = this.geoTransform.wgs84ToThreeLocal(alignedCoordinate);
    options.object.position.copy(localPos);
    options.object.rotation.set(0, this.geoTransform.headingDegreesToYawRadians(headingDegrees), 0);
    options.object.scale.setScalar(scale);

    this.scene.add(options.object);
    this.placedObjects.set(options.id, {
      id: options.id,
      object: options.object,
      coordinate: alignedCoordinate,
      headingDegrees,
      scale,
      verticalOffsetMeters,
      alignToTerrain,
    });

    this.emitTelemetry();
    this.viewer?.scene.requestRender();
  }

  public async realignAllObjectsToTerrain(): Promise<void> {
    if (this.isDisposed) {
      return;
    }

    this.targetGroundElevationY = null;
    this.terrainSamplingInFlight = false;

    for (const record of this.placedObjects.values()) {
      if (!record.alignToTerrain) {
        continue;
      }
      const coordToSample =
        record.id === 'sample-sedan' && this.vehicleController
          ? this.geoTransform.threeLocalToWgs84(this.vehicleController.getPosition())
          : record.coordinate;

      const groundHeight = await this.sampleGroundHeight(coordToSample);
      if (this.isDisposed) {
        return;
      }
      const nextCoord: Wgs84Coordinate = {
        latitude: coordToSample.latitude,
        longitude: coordToSample.longitude,
        elevationMeters: groundHeight + record.verticalOffsetMeters,
      };
      record.coordinate = nextCoord;
      const nextLocal = this.geoTransform.wgs84ToThreeLocal(nextCoord);
      if (record.id === 'sample-sedan' && this.vehicleController) {
        this.physicsManager.setGroundElevation(nextLocal.y);
        this.vehicleController.setSpawnElevation(nextLocal.y);
        this.placeTestSpeedBump(nextLocal.y);
        if (this.pendingBuildingFeatures.length > 0) {
          this.registerBuildingColliders(this.pendingBuildingFeatures);
        }
      } else {
        record.object.position.copy(nextLocal);
      }
    }

    this.emitTelemetry();
    this.emitVehicleTelemetry();
    this.viewer?.scene.requestRender();
  }

  public setCalibrationVisible(visible: boolean): void {
    this.calibrationVisible = visible;
    if (this.calibrationBeacon) {
      this.calibrationBeacon.visible = visible;
    }
    this.emitTelemetry();
    this.viewer?.scene.requestRender();
  }

  private applyCameraModeToCesium(): void {
    if (!this.viewer || this.viewer.isDestroyed()) {
      return;
    }
    const isFreeOrbit =
      !this.paused && this.playerMode === 'driving' && this.cameraMode === 'free-orbit';
    this.viewer.scene.screenSpaceCameraController.enableInputs = isFreeOrbit;
    this.viewer.scene.requestRenderMode = this.paused || isFreeOrbit;
  }

  private stepDrivingFrame(nowMs: number): void {
    if (this.isDisposed) {
      return;
    }

    const frameMs = Math.max(nowMs - this.lastFrameMs, 1);
    const dt = Math.min(frameMs / 1000, 0.05);
    this.lastFrameMs = nowMs;
    this.perfMonitor.recordFrame(frameMs);

    if (this.paused) {
      this.inputManager.consumeVehicleToggle();
      this.inputManager.consumeCameraSwitch();
      this.inputManager.consumeVehicleReset();
      this.inputManager.consumeMouseLookDelta();
      return;
    }

    if (this.inputManager.consumeVehicleToggle()) {
      this.toggleVehicleEntry();
    }
    if (this.playerMode === 'driving' && this.inputManager.consumeCameraSwitch()) {
      this.cycleCameraMode();
    }
    if (this.inputManager.consumeVehicleReset()) {
      this.resetVehicle();
    }

    if (this.vehicleController && this.physicsManager.isReady()) {
      const activeVehicle = this.vehicleController;
      const activeCharacter = this.characterController;

      if (this.targetGroundElevationY !== null) {
        const currGround = this.physicsManager.getGroundElevationY();
        const nextGround =
          currGround + (this.targetGroundElevationY - currGround) * (1 - Math.exp(-8 * dt));
        this.physicsManager.setGroundElevation(nextGround);
      }

      const vehicleInput =
        this.playerMode === 'driving'
          ? this.inputManager.getVehicleInput()
          : { throttle: 0, brakeReverse: 0, steer: 0, handbrake: true };

      const charInput =
        this.playerMode === 'walking'
          ? this.inputManager.getCharacterInput()
          : { forward: 0, right: 0, run: false };

      const charCamYaw = this.characterCameraRig.getYawRadians();

      // Fixed-timestep physics updates strictly separated from rendering
      const physStart = performance.now();
      this.physicsManager.stepFixed(dt, (fixedDt) => {
        activeVehicle.stepPhysics(vehicleInput, fixedDt);
        if (this.playerMode === 'walking' && activeCharacter) {
          activeCharacter.stepPhysics(charInput, charCamYaw, fixedDt);
        }
      });
      this.perfMonitor.recordPhysicsTime(performance.now() - physStart);

      const focusPos =
        this.playerMode === 'walking' && activeCharacter
          ? activeCharacter.getPosition()
          : activeVehicle.getPosition();
      this.syncStreamedRegions(focusPos.x, focusPos.z);
      this.propManager.setGroundElevation(this.physicsManager.getGroundElevationY());
      this.propManager.updateVisibility(focusPos.x, focusPos.z);

      const currSpeed = Math.abs(activeVehicle.getSpeedMps());
      this.audioService.update(currSpeed, this.playerMode === 'driving');
      const activeMoving =
        this.playerMode === 'driving'
          ? currSpeed > 0.05 || vehicleInput.throttle > 0 || vehicleInput.brakeReverse > 0
          : Math.abs(charInput.forward) > 0 || Math.abs(charInput.right) > 0;

      const record = this.placedObjects.get('sample-sedan');
      if (record) {
        record.coordinate = this.geoTransform.threeLocalToWgs84(activeVehicle.getPosition());
      }

      const needsHeightSampling =
        this.viewer !== null &&
        (!this.viewer.scene.globe.show ||
          !(this.viewer.terrainProvider instanceof EllipsoidTerrainProvider));

      if (activeMoving && needsHeightSampling) {
        this.terrainSampleAccumMs += frameMs;
        if (this.terrainSampleAccumMs >= 180 && !this.terrainSamplingInFlight) {
          this.terrainSampleAccumMs = 0;
          this.terrainSamplingInFlight = true;
          const focusPos =
            this.playerMode === 'walking' && activeCharacter
              ? activeCharacter.getPosition()
              : activeVehicle.getPosition();
          const geoPos = this.geoTransform.threeLocalToWgs84(focusPos);
          void this.sampleGroundHeight(geoPos).then((h) => {
            this.terrainSamplingInFlight = false;
            if (!this.isDisposed) {
              const alignedLocal = this.geoTransform.wgs84ToThreeLocal({
                latitude: geoPos.latitude,
                longitude: geoPos.longitude,
                elevationMeters: h,
              });
              this.targetGroundElevationY = alignedLocal.y;
            }
          });
        }
      }

      if (this.playerMode === 'walking' && activeCharacter) {
        const mouseDelta = this.inputManager.consumeMouseLookDelta();
        const pose = this.characterCameraRig.update(activeCharacter.getPosition(), mouseDelta, dt);
        this.applyEnuCameraToCesium(pose.eye, pose.target);
      } else {
        // Discard accumulated mouse delta while driving
        this.inputManager.consumeMouseLookDelta();
        if (this.cameraMode !== 'free-orbit') {
          const pose = this.cameraRig.update(activeVehicle, this.cameraMode, dt);
          if (pose) {
            this.applyEnuCameraToCesium(pose.eye, pose.target);
          }
        }
      }

      this.telemetryAccumMs += frameMs;
      if (this.telemetryAccumMs >= 75) {
        this.telemetryAccumMs = 0;
        this.emitVehicleTelemetry();
        this.emitCharacterTelemetry();
        if (activeMoving) {
          this.emitTelemetry();
        }
      }
    }
  }

  private applyEnuCameraToCesium(eyeEnu: THREE.Vector3, targetEnu: THREE.Vector3): void {
    if (!this.viewer || this.viewer.isDestroyed()) {
      return;
    }

    this.geoTransform.threeLocalToEcef(eyeEnu, this.scratchEyeEcef);
    this.geoTransform.threeLocalToEcef(targetEnu, this.scratchTargetEcef);
    Cartesian3.subtract(this.scratchTargetEcef, this.scratchEyeEcef, this.scratchDirEcef);
    Cartesian3.normalize(this.scratchDirEcef, this.scratchDirEcef);
    this.geoTransform.getLocalUpEcef(this.scratchUpEcef);

    this.viewer.camera.setView({
      destination: this.scratchEyeEcef,
      orientation: {
        direction: this.scratchDirEcef,
        up: this.scratchUpEcef,
      },
    });
  }

  private setupLighting(): void {
    const hemiLight = new THREE.HemisphereLight(0xf0f9ff, 0x334155, 1.1);
    hemiLight.position.set(0, 100, 0);
    this.scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.8);
    sunLight.position.set(60, 120, 45);
    sunLight.castShadow = this.config.render.shadowsEnabled;
    sunLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.55);
    fillLight.position.set(-50, 40, -60);
    this.scene.add(fillLight);
  }

  private placeTestSpeedBump(groundY: number): void {
    const spawnLocal = this.geoTransform.wgs84ToThreeLocal(SAMPLE_VEHICLE_GEO_POSITION);
    const yaw = this.geoTransform.headingDegreesToYawRadians(SAMPLE_VEHICLE_HEADING_DEGREES);
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);

    // Place a subtle 0.12m suspension-test speed bump 14 m ahead of the vehicle spawn
    const bx = spawnLocal.x + forwardX * 14;
    const bz = spawnLocal.z + forwardZ * 14;

    if (!this.speedBumpMesh) {
      const geom = new THREE.BoxGeometry(5.2, 0.12, 0.9);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.75,
        metalness: 0.1,
      });
      this.speedBumpMesh = new THREE.Mesh(geom, mat);
      this.speedBumpMesh.name = 'SuspensionTestSpeedBump';
      this.speedBumpMesh.receiveShadow = true;
      this.scene.add(this.speedBumpMesh);
    }

    this.speedBumpMesh.position.set(bx, groundY + 0.06, bz);
    this.speedBumpMesh.rotation.set(0, yaw, 0);

    this.physicsManager.addStaticBoxCollider({
      id: 'kielce-test-speedbump',
      center: { x: bx, y: groundY + 0.06, z: bz },
      halfExtents: { x: 2.6, y: 0.06, z: 0.45 },
      yawRadians: yaw,
      friction: 0.95,
      restitution: 0.05,
    });
  }

  private async placeCalibrationBeacon(): Promise<void> {
    const beacon = new THREE.Group();
    beacon.name = 'KielceEnuCalibrationBeacon';
    beacon.visible = this.calibrationVisible;

    const ringGeom = new THREE.RingGeometry(3.2, 3.6, 48);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const ring = new THREE.Mesh(ringGeom, ringMat);
    ring.position.y = 0.08;
    beacon.add(ring);

    const axisLength = 6;
    const axisThickness = 0.14;

    const eastRod = new THREE.Mesh(
      new THREE.BoxGeometry(axisLength, axisThickness, axisThickness),
      new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    );
    eastRod.position.set(axisLength / 2, 0.16, 0);
    beacon.add(eastRod);

    const upRod = new THREE.Mesh(
      new THREE.BoxGeometry(axisThickness, axisLength, axisThickness),
      new THREE.MeshBasicMaterial({ color: 0x22c55e }),
    );
    upRod.position.set(0, axisLength / 2, 0);
    beacon.add(upRod);

    const northRod = new THREE.Mesh(
      new THREE.BoxGeometry(axisThickness, axisThickness, axisLength),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 }),
    );
    northRod.position.set(0, 0.16, -axisLength / 2);
    beacon.add(northRod);

    this.calibrationBeacon = beacon;

    await this.placeObjectAtGeo({
      id: 'kielce-origin-calibration',
      object: beacon,
      coordinate: {
        latitude: this.config.world.origin.latitude,
        longitude: this.config.world.origin.longitude,
        elevationMeters: 0,
      },
      headingDegrees: 0,
      scale: 1,
      alignToTerrain: true,
    });
  }

  private async loadAndPlaceSampleVehicle(): Promise<void> {
    const vehicleUrl = `${this.config.assetPaths.vehiclesDir}/sample-sedan.glb`;
    try {
      const gltf = await this.assetManager.loadGltf(vehicleUrl);
      if (this.isDisposed) {
        return;
      }

      const wrapper = new THREE.Group();
      wrapper.name = 'SampleSedanGeoRoot';

      const model = gltf.scene.clone(true);
      model.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = this.config.render.shadowsEnabled;
          node.receiveShadow = this.config.render.shadowsEnabled;
        }
      });
      wrapper.add(model);

      const shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(2.4, 32),
        new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        }),
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.scale.set(0.55, 1.05, 1);
      shadowDisc.position.y = 0.04;
      wrapper.add(shadowDisc);

      await this.placeObjectAtGeo({
        id: 'sample-sedan',
        object: wrapper,
        coordinate: SAMPLE_VEHICLE_GEO_POSITION,
        headingDegrees: SAMPLE_VEHICLE_HEADING_DEGREES,
        scale: 1.0,
        alignToTerrain: true,
      });

      const groundY = wrapper.position.y;
      this.physicsManager.setGroundElevation(groundY);
      this.placeTestSpeedBump(groundY);

      const spawnYaw = this.geoTransform.headingDegreesToYawRadians(SAMPLE_VEHICLE_HEADING_DEGREES);
      const preset = getVehiclePreset(this.selectedVehicleId);
      model.scale.set(preset.bodyScale.x, preset.bodyScale.y, preset.bodyScale.z);
      const paintColor = new THREE.Color(preset.paintHex);
      model.traverse((node) => {
        if (
          node instanceof THREE.Mesh &&
          (node.name === 'ChassisBody' || node.name === 'CabinRoof') &&
          node.material instanceof THREE.MeshStandardMaterial
        ) {
          node.material.color.copy(paintColor);
        }
      });

      this.vehicleWrapper = wrapper;
      this.vehicleModel = model;
      this.vehicleController = new RapierVehicleController(
        this.physicsManager,
        wrapper.position.clone(),
        spawnYaw,
        preset.physics,
      );
      this.vehicleController.attachModel(wrapper, model);

      this.vehicleLoaded = true;
      this.vehicleError = null;
    } catch (error) {
      this.vehicleLoaded = false;
      this.vehicleError =
        error instanceof Error ? error.message : `Failed to load vehicle asset (${vehicleUrl})`;
    }
  }

  private async loadPlayerCharacter(): Promise<void> {
    const charUrl = `${this.config.assetPaths.charactersDir}/player-character.glb`;
    try {
      const gltf = await this.assetManager.loadGltf(charUrl);
      if (this.isDisposed || !this.physicsManager.isReady()) {
        return;
      }

      const wrapper = new THREE.Group();
      wrapper.name = 'PlayerCharacterGeoRoot';
      wrapper.visible = false;

      const model = gltf.scene.clone(true);
      model.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = this.config.render.shadowsEnabled;
          node.receiveShadow = this.config.render.shadowsEnabled;
        }
      });
      wrapper.add(model);
      this.scene.add(wrapper);
      this.characterRootMesh = wrapper;

      this.characterController = new RapierCharacterController(this.physicsManager);
      this.characterController.attachModel(wrapper, gltf.animations);
    } catch {
      // Non-fatal: driving remains fully functional even if character asset fails to load
    }
  }

  private async sampleGroundHeight(coordinate: Wgs84Coordinate): Promise<number> {
    if (!this.viewer || this.viewer.isDestroyed()) {
      return 0;
    }

    const cartographic = Cartographic.fromDegrees(coordinate.longitude, coordinate.latitude);

    if (!this.viewer.scene.globe.show && this.viewer.scene.sampleHeightSupported) {
      try {
        const sampled = await this.viewer.scene.sampleHeightMostDetailed([cartographic]);
        const h = sampled[0]?.height;
        if (typeof h === 'number' && Number.isFinite(h)) {
          return h;
        }
      } catch {
        // Fall through to terrainProvider sampling
      }
    }

    const terrainProvider = this.viewer.terrainProvider;
    if (terrainProvider instanceof EllipsoidTerrainProvider) {
      return 0;
    }

    try {
      const sampled = await sampleTerrainMostDetailed(terrainProvider, [cartographic]);
      const height = sampled[0]?.height;
      return typeof height === 'number' && Number.isFinite(height) ? height : 0;
    } catch {
      return 0;
    }
  }

  private syncAndRender(): void {
    if (!this.viewer || this.viewer.isDestroyed() || this.isDisposed) {
      return;
    }

    const nowMs = performance.now();
    const renderDt = Math.min(Math.max((nowMs - this.lastRenderMs) / 1000, 0), 0.05);
    this.lastRenderMs = nowMs;

    // Sync visual meshes, character animations, and physics debug wireframes on render pass
    this.vehicleController?.syncVisualModel();
    this.characterController?.syncVisualModel(renderDt);
    this.physicsDebugRenderer.update(this.physicsManager);

    const cesiumCamera = this.viewer.camera;
    const frustum = cesiumCamera.frustum;
    if (
      frustum instanceof PerspectiveFrustum &&
      typeof frustum.fovy === 'number' &&
      typeof frustum.aspectRatio === 'number'
    ) {
      const fovDeg = CesiumMath.toDegrees(frustum.fovy);
      if (
        Math.abs(this.camera.fov - fovDeg) > 1e-4 ||
        Math.abs(this.camera.aspect - frustum.aspectRatio) > 1e-4 ||
        Math.abs(this.camera.near - frustum.near) > 1e-4 ||
        Math.abs(this.camera.far - frustum.far) > 1e-2
      ) {
        this.camera.fov = fovDeg;
        this.camera.aspect = frustum.aspectRatio;
        this.camera.near = Math.max(frustum.near, 0.1);
        this.camera.far = Math.min(frustum.far, 100_000);
        this.camera.updateProjectionMatrix();
      }
    }

    const renderStart = performance.now();
    this.geoTransform.syncThreeCameraFromCesiumView(cesiumCamera.viewMatrix, this.camera);
    this.renderer.render(this.scene, this.camera);
    this.perfMonitor.recordRenderTime(performance.now() - renderStart);
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth ?? window.innerWidth;
    const height = parent?.clientHeight ?? window.innerHeight;
    if (
      width <= 0 ||
      height <= 0 ||
      (width === this.lastCanvasWidth && height === this.lastCanvasHeight)
    ) {
      return;
    }
    this.lastCanvasWidth = width;
    this.lastCanvasHeight = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.viewer?.scene.requestRender();
  }

  private emitTelemetry(): void {
    const vehicleRecord = this.placedObjects.get('sample-sedan');
    const vehicleCoord = vehicleRecord?.coordinate ?? SAMPLE_VEHICLE_GEO_POSITION;
    const localPos =
      this.vehicleController?.getPosition() ??
      vehicleRecord?.object.position ??
      new THREE.Vector3();

    const telemetry: GameWorldTelemetry = {
      isSynced: this.isSynced,
      vehicleLoaded: this.vehicleLoaded,
      vehicleError: this.vehicleError,
      placedObjectsCount: this.placedObjects.size,
      physicsColliderCount: this.physicsManager.getStaticColliderCount(),
      activeRegionsCount: this.regionStreamer.getActiveCount(),
      physicsDebugVisible: this.physicsDebugRenderer.isVisible(),
      calibrationVisible: this.calibrationVisible,
      performance: this.perfMonitor.getSnapshot(this.renderer),
      vehicleCoordinate: vehicleCoord,
      vehicleLocalEnu: {
        x: localPos.x,
        y: localPos.y,
        z: localPos.z,
      },
    };

    for (const listener of this.telemetryListeners) {
      listener(telemetry);
    }
  }

  private emitVehicleTelemetry(): void {
    if (!this.vehicleController) {
      return;
    }
    const telemetry = this.vehicleController.getTelemetry(this.cameraMode);
    for (const listener of this.vehicleTelemetryListeners) {
      listener(telemetry);
    }
  }

  private emitCharacterTelemetry(): void {
    if (!this.characterController || !this.vehicleController) {
      return;
    }
    const telemetry = this.characterController.getTelemetry(this.vehicleController.getPosition());
    for (const listener of this.characterTelemetryListeners) {
      listener(telemetry);
    }
  }

  private emitPlayerMode(): void {
    for (const listener of this.playerModeListeners) {
      listener(this.playerMode);
    }
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;
    this.inputManager.dispose();
    this.removePreUpdateListener?.();
    this.removePreUpdateListener = null;
    this.removePostRenderListener?.();
    this.removePostRenderListener = null;
    window.removeEventListener('resize', this.handleResizeBound);

    this.vehicleController?.dispose();
    this.vehicleController = null;
    this.vehicleWrapper = null;
    this.vehicleModel = null;
    this.audioService.dispose();
    this.characterController?.dispose();
    this.characterController = null;
    if (this.characterRootMesh) {
      this.scene.remove(this.characterRootMesh);
      this.characterRootMesh = null;
    }
    this.propManager.dispose();
    this.physicsDebugRenderer.dispose(this.scene);
    this.physicsManager.dispose();
    this.buildingCollidersByRegion.clear();
    this.regionStreamer.reset();

    if (this.speedBumpMesh) {
      this.speedBumpMesh.geometry.dispose();
      if (Array.isArray(this.speedBumpMesh.material)) {
        this.speedBumpMesh.material.forEach((m) => m.dispose());
      } else {
        this.speedBumpMesh.material.dispose();
      }
      this.scene.remove(this.speedBumpMesh);
      this.speedBumpMesh = null;
    }

    for (const record of this.placedObjects.values()) {
      record.object.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => m.dispose());
          } else {
            node.material.dispose();
          }
        }
      });
      this.scene.remove(record.object);
    }
    this.placedObjects.clear();
    this.assetManager.dispose();
    this.telemetryListeners.clear();
    this.vehicleTelemetryListeners.clear();
    this.characterTelemetryListeners.clear();
    this.playerModeListeners.clear();
    this.renderer.dispose();
    this.viewer = null;
  }
}
