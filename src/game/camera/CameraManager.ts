import * as THREE from 'three';
import type { LocalEnuPosition } from '../../types/geo';
import type { SimulationMode, SimulationSystem } from '../../types/simulation';

/**
 * Manages the active Three.js PerspectiveCamera across overview, driving, and walking modes.
 */
export class CameraManager implements SimulationSystem {
  public readonly name = 'CameraManager';

  private readonly camera: THREE.PerspectiveCamera;
  private mode: SimulationMode = 'overview';
  private orbitAngleRad = Math.PI / 4;

  constructor(aspectRatio: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspectRatio, 0.5, 5000);
    this.camera.position.set(45, 30, 45);
    this.camera.lookAt(0, 2, 0);
  }

  public getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  public getMode(): SimulationMode {
    return this.mode;
  }

  public setMode(mode: SimulationMode): void {
    this.mode = mode;
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) {
      return;
    }
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public getPositionEnu(): LocalEnuPosition {
    return {
      east: this.camera.position.x,
      up: this.camera.position.y,
      north: -this.camera.position.z,
    };
  }

  public initialize(): void {
    this.orbitAngleRad = Math.PI / 4;
  }

  public update(deltaTimeSeconds: number): void {
    if (this.mode === 'overview') {
      this.orbitAngleRad += deltaTimeSeconds * 0.1;
      const radius = 58;
      this.camera.position.set(
        Math.cos(this.orbitAngleRad) * radius,
        30,
        Math.sin(this.orbitAngleRad) * radius,
      );
      this.camera.lookAt(0, 2, 0);
    }
  }

  public dispose(): void {
    // PerspectiveCamera holds no GPU resources requiring explicit disposal.
  }
}
