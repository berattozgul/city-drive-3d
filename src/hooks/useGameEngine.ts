import { useEffect, useState, type RefObject } from 'react';
import { GameEngine } from '../game/engine/GameEngine';
import type { GameConfig } from '../types/config';
import type { EngineTelemetry, LoadingProgress } from '../types/simulation';

const INITIAL_LOADING: LoadingProgress = {
  progress: 0,
  stage: 'Bootstrapping engine...',
  isReady: false,
  error: null,
};

const INITIAL_TELEMETRY: EngineTelemetry = {
  fps: 0,
  frameTimeMs: 0,
  mode: 'overview',
  cameraPositionEnu: { east: 0, up: 0, north: 0 },
  physicsReady: false,
  cesiumConfigured: false,
  loadedAssetsCount: 0,
};

export interface UseGameEngineResult {
  readonly loading: LoadingProgress;
  readonly telemetry: EngineTelemetry;
}

/**
 * Thin React bridge that mounts, initializes, and disposes GameEngine
 * without placing any rendering or physics logic inside React components.
 */
export function useGameEngine(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  config: GameConfig,
): UseGameEngineResult {
  const [loading, setLoading] = useState<LoadingProgress>(INITIAL_LOADING);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>(INITIAL_TELEMETRY);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const engine = new GameEngine(canvas, config);
    const unsubLoading = engine.subscribeLoading(setLoading);
    const unsubTelemetry = engine.subscribeTelemetry(setTelemetry);

    void engine.initializeAndStart();

    return () => {
      unsubLoading();
      unsubTelemetry();
      engine.dispose();
    };
  }, [canvasRef, config]);

  return { loading, telemetry };
}
