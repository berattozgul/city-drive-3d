import type { LocalEnuPosition } from './geo';

export type SimulationMode = 'overview' | 'driving' | 'walking';

export interface LoadingProgress {
  readonly progress: number;
  readonly stage: string;
  readonly isReady: boolean;
  readonly error: string | null;
}

export interface EngineTelemetry {
  readonly fps: number;
  readonly frameTimeMs: number;
  readonly mode: SimulationMode;
  readonly cameraPositionEnu: LocalEnuPosition;
  readonly physicsReady: boolean;
  readonly cesiumConfigured: boolean;
  readonly loadedAssetsCount: number;
}

export interface SimulationSystem {
  readonly name: string;
  initialize(): Promise<void> | void;
  update(deltaTimeSeconds: number): void;
  dispose(): void;
}
