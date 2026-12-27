import * as THREE from 'three';
import type { MouseLookDelta } from '../../types/character';
import type { CameraPoseEnu } from './VehicleCameraRig';

/**
 * Smooth mouse-controlled third-person over-the-shoulder character camera.
 * Decoupled from CesiumJS and React; outputs local ENU eye & look target vectors.
 */
export class CharacterCameraRig {
  private yawRad = 0;
  private pitchRad = -0.28; // slightly looking down toward character & street
  private readonly distanceMeters = 4.8;
  private mouseSensitivity = 0.0045;
  private invertY = false;

  private readonly currentEye = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredEye = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private initialized = false;

  public configure(sensitivityMultiplier: number, invertY: boolean): void {
    this.mouseSensitivity = 0.0045 * sensitivityMultiplier;
    this.invertY = invertY;
  }

  public getYawRadians(): number {
    return this.yawRad;
  }

  public snapBehindCharacter(characterPos: THREE.Vector3, characterYawRad: number): void {
    this.yawRad = characterYawRad;
    this.pitchRad = -0.26;
    this.computeDesired(characterPos);
    this.currentEye.copy(this.desiredEye);
    this.currentTarget.copy(this.desiredTarget);
    this.initialized = true;
  }

  public update(
    characterPos: THREE.Vector3,
    mouseDelta: MouseLookDelta,
    deltaTimeSeconds: number,
  ): CameraPoseEnu {
    const dt = Math.min(Math.max(deltaTimeSeconds, 0.001), 0.05);

    const ySign = this.invertY ? -1 : 1;
    this.yawRad -= mouseDelta.dx * this.mouseSensitivity;
    this.pitchRad = THREE.MathUtils.clamp(
      this.pitchRad - mouseDelta.dy * this.mouseSensitivity * ySign,
      THREE.MathUtils.degToRad(-55),
      THREE.MathUtils.degToRad(20),
    );

    this.computeDesired(characterPos);

    if (!this.initialized) {
      this.currentEye.copy(this.desiredEye);
      this.currentTarget.copy(this.desiredTarget);
      this.initialized = true;
    } else {
      const alpha = 1 - Math.exp(-16 * dt);
      this.currentEye.lerp(this.desiredEye, alpha);
      this.currentTarget.lerp(this.desiredTarget, alpha);
    }

    return {
      eye: this.currentEye,
      target: this.currentTarget,
    };
  }

  private computeDesired(characterPos: THREE.Vector3): void {
    // Look target at shoulder/head height (+1.48 m)
    this.desiredTarget.set(characterPos.x, characterPos.y + 1.48, characterPos.z);

    // Spherical offset behind yawRad (+Z is behind when yaw = 0, -Z is forward)
    const horizDist = this.distanceMeters * Math.cos(this.pitchRad);
    const vertOffset = -this.distanceMeters * Math.sin(this.pitchRad);

    const backX = Math.sin(this.yawRad);
    const backZ = Math.cos(this.yawRad);

    this.desiredEye.set(
      this.desiredTarget.x + backX * horizDist,
      Math.max(this.desiredTarget.y + vertOffset, characterPos.y + 0.5),
      this.desiredTarget.z + backZ * horizDist,
    );
  }
}
