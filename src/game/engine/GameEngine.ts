import * as THREE from 'three';
import { AssetManager } from '../../services/AssetManager';
import type { GameConfig } from '../../types/config';
import type {
  EngineTelemetry,
  LoadingProgress,
  SimulationMode,
  SimulationSystem,
} from '../../types/simulation';
import { CameraManager } from '../camera/CameraManager';
import { CharacterManager } from '../characters/CharacterManager';
import { InputManager } from '../input/InputManager';
import { NavigationManager } from '../navigation/NavigationManager';
import { PhysicsManager } from '../physics/PhysicsManager';
import { VehicleManager } from '../vehicles/VehicleManager';
import { WorldManager } from '../world/WorldManager';

export type TelemetryListener = (telemetry: EngineTelemetry) => void;
export type LoadingListener = (state: LoadingProgress) => void;

/**
 * Core browser simulation runtime, completely decoupled from React.
 * Owns WebGL rendering, Rapier physics, world coordinates, asset loading, and system lifecycle.
 */
export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly config: GameConfig;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;

  private readonly assetManager: AssetManager;
  private readonly worldManager: WorldManager;
  private readonly physicsManager: PhysicsManager;
  private readonly vehicleManager: VehicleManager;
  private readonly characterManager: CharacterManager;
  private readonly cameraManager: CameraManager;
  private readonly inputManager: InputManager;
  private readonly navigationManager: NavigationManager;
  private readonly systems: readonly SimulationSystem[];

  private animationFrameId: number | null = null;
  private lastTimestampMs = 0;
  private telemetryElapsedMs = 0;
  private isDisposed = false;

  private readonly telemetryListeners = new Set<TelemetryListener>();
  private readonly loadingListeners = new Set<LoadingListener>();
  private readonly handleResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, config: GameConfig) {
    this.canvas = canvas;
    this.config = config;
    this.scene = new THREE.Scene();

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: config.render.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, config.render.maxPixelRatio));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = config.render.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.assetManager = new AssetManager();
    this.worldManager = new WorldManager(this.scene, config);
    this.physicsManager = new PhysicsManager(config.physics);
    this.vehicleManager = new VehicleManager();
    this.characterManager = new CharacterManager();
    this.cameraManager = new CameraManager(width / Math.max(height, 1));
    this.inputManager = new InputManager();
    this.navigationManager = new NavigationManager();

    this.systems = [
      this.inputManager,
      this.worldManager,
      this.physicsManager,
      this.vehicleManager,
      this.characterManager,
      this.navigationManager,
      this.cameraManager,
    ];

    this.handleResizeBound = this.handleResize.bind(this);
  }

  public getConfig(): GameConfig {
    return this.config;
  }

  public getAssetManager(): AssetManager {
    return this.assetManager;
  }

  public subscribeTelemetry(listener: TelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    return () => {
      this.telemetryListeners.delete(listener);
    };
  }

  public subscribeLoading(listener: LoadingListener): () => void {
    this.loadingListeners.add(listener);
    return () => {
      this.loadingListeners.delete(listener);
    };
  }

  public async initializeAndStart(): Promise<void> {
    if (this.isDisposed || this.animationFrameId !== null) {
      return;
    }

    try {
      const totalSteps = this.systems.length;
      for (let i = 0; i < totalSteps; i += 1) {
        const system = this.systems[i];
        if (!system) {
          continue;
        }
        this.emitLoading({
          progress: Math.round((i / totalSteps) * 100),
          stage: `Initializing ${system.name}...`,
          isReady: false,
          error: null,
        });
        await system.initialize();
        if (this.isDisposed) {
          return;
        }
      }

      this.emitLoading({
        progress: 100,
        stage: 'Ready',
        isReady: true,
        error: null,
      });

      window.addEventListener('resize', this.handleResizeBound);
      this.lastTimestampMs = performance.now();
      this.animationFrameId = window.requestAnimationFrame(this.tick);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown initialization error';
      this.emitLoading({
        progress: 0,
        stage: 'Initialization failed',
        isReady: false,
        error: message,
      });
    }
  }

  public setMode(mode: SimulationMode): void {
    this.cameraManager.setMode(mode);
  }

  public stop(): void {
    if (this.animationFrameId !== null) {
      window.cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    window.removeEventListener('resize', this.handleResizeBound);
  }

  private emitLoading(state: LoadingProgress): void {
    for (const listener of this.loadingListeners) {
      listener(state);
    }
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const width = parent?.clientWidth ?? window.innerWidth;
    const height = parent?.clientHeight ?? window.innerHeight;
    this.renderer.setSize(width, height, false);
    this.cameraManager.resize(width, height);
  }

  private readonly tick = (nowMs: number): void => {
    if (this.isDisposed) {
      return;
    }

    const frameTimeMs = Math.max(nowMs - this.lastTimestampMs, 0.001);
    const deltaTimeSeconds = Math.min(frameTimeMs / 1000, this.config.physics.maxDeltaSeconds);
    this.lastTimestampMs = nowMs;

    for (const system of this.systems) {
      system.update(deltaTimeSeconds);
    }

    this.renderer.render(this.scene, this.cameraManager.getCamera());

    this.telemetryElapsedMs += frameTimeMs;
    if (this.telemetryElapsedMs >= 250) {
      this.telemetryElapsedMs = 0;
      const telemetry: EngineTelemetry = {
        fps: Math.round(1000 / frameTimeMs),
        frameTimeMs: Number(frameTimeMs.toFixed(1)),
        mode: this.cameraManager.getMode(),
        cameraPositionEnu: this.cameraManager.getPositionEnu(),
        physicsReady: this.physicsManager.isReady(),
        cesiumConfigured: this.worldManager.isCesiumConfigured(),
        loadedAssetsCount: this.assetManager.getLoadedCount(),
      };
      for (const listener of this.telemetryListeners) {
        listener(telemetry);
      }
    }

    this.animationFrameId = window.requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;
    this.stop();
    for (const system of this.systems) {
      system.dispose();
    }
    this.assetManager.dispose();
    this.telemetryListeners.clear();
    this.loadingListeners.clear();
    this.renderer.dispose();
  }
}
