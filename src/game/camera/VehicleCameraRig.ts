import * as THREE from 'three';
import type { VehicleCameraMode } from '../../types/vehicle';
import type { VehicleCameraTarget } from '../vehicles/RapierVehicleController';

export interface CameraPoseEnu {
  readonly eye: THREE.Vector3;
  readonly target: THREE.Vector3;
}

function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Computes smooth, jitter-free local-ENU camera poses for third-person follow ('chase')
 * and first-person driver ('cockpit') modes using angular yaw damping so turns feel natural.
 */
export class VehicleCameraRig {
  private readonly currentEye = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();
  private readonly desiredEye = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  private followYawRad = 0;
  private smoothedSpeedPullback = 0;
  private initialized = false;

  public snapToVehicle(vehicle: VehicleCameraTarget, mode: VehicleCameraMode): void {
    if (mode === 'free-orbit') {
      return;
    }
    this.followYawRad = vehicle.getYawRadians();
    this.smoothedSpeedPullback = 0;
    this.computeDesiredPose(vehicle, mode, this.followYawRad);
    this.currentEye.copy(this.desiredEye);
    this.currentTarget.copy(this.desiredTarget);
    this.initialized = true;
  }

  public update(
    vehicle: VehicleCameraTarget,
    mode: VehicleCameraMode,
    deltaTimeSeconds: number,
  ): CameraPoseEnu | null {
    if (mode === 'free-orbit') {
      this.initialized = false;
      return null;
    }

    const dt = Math.min(Math.max(deltaTimeSeconds, 0.001), 0.05);
    const vehicleYaw = vehicle.getYawRadians();

    if (!this.initialized) {
      this.snapToVehicle(vehicle, mode);
      return { eye: this.currentEye, target: this.currentTarget };
    }

    if (mode === 'cockpit') {
      this.followYawRad = vehicleYaw;
      this.computeDesiredPose(vehicle, mode, vehicleYaw);
      this.currentEye.copy(this.desiredEye);
      this.currentTarget.copy(this.desiredTarget);
      return { eye: this.currentEye, target: this.currentTarget };
    }

    // Smooth angular yaw follow behind the car (tighter when moving, gentle settle when turning)
    const yawStiffness = Math.abs(vehicle.getSpeedMps()) > 0.5 ? 5.5 : 3.5;
    const yawAlpha = 1 - Math.exp(-yawStiffness * dt);
    this.followYawRad += shortestAngleDelta(this.followYawRad, vehicleYaw) * yawAlpha;

    const targetPullback = Math.min(Math.abs(vehicle.getSpeedMps()) * 0.075, 2.2);
    const pullbackAlpha = 1 - Math.exp(-4.0 * dt);
    this.smoothedSpeedPullback += (targetPullback - this.smoothedSpeedPullback) * pullbackAlpha;

    this.computeDesiredPose(vehicle, mode, this.followYawRad);

    // Tight positional tracking with smooth vertical damping (zero lag/rubber-banding)
    const horizAlpha = 1 - Math.exp(-14.0 * dt);
    const vertAlpha = 1 - Math.exp(-8.0 * dt);
    const targetAlpha = 1 - Math.exp(-16.0 * dt);

    this.currentEye.x += (this.desiredEye.x - this.currentEye.x) * horizAlpha;
    this.currentEye.z += (this.desiredEye.z - this.currentEye.z) * horizAlpha;
    this.currentEye.y += (this.desiredEye.y - this.currentEye.y) * vertAlpha;
    this.currentTarget.lerp(this.desiredTarget, targetAlpha);

    return {
      eye: this.currentEye,
      target: this.currentTarget,
    };
  }

  private computeDesiredPose(
    vehicle: VehicleCameraTarget,
    mode: VehicleCameraMode,
    yawRad: number,
  ): void {
    const pos = vehicle.getPosition();
    this.forward.set(-Math.sin(yawRad), 0, -Math.cos(yawRad));
    this.right.set(-this.forward.z, 0, this.forward.x);

    if (mode === 'cockpit') {
      // Driver eye positioned cleanly at windshield/hood perspective
      this.desiredEye
        .copy(pos)
        .addScaledVector(this.right, -0.36)
        .addScaledVector(this.forward, 0.65);
      this.desiredEye.y += 1.38;

      this.desiredTarget.copy(this.desiredEye).addScaledVector(this.forward, 32);
      this.desiredTarget.y -= 1.0;
      return;
    }

    // Third-person chase camera anchored smoothly behind the vehicle
    const backDistance = 9.0 + this.smoothedSpeedPullback;
    const heightOffset = 3.6 + this.smoothedSpeedPullback * 0.14;

    this.desiredEye.copy(pos).addScaledVector(this.forward, -backDistance);
    this.desiredEye.y += heightOffset;

    this.desiredTarget.copy(pos).addScaledVector(this.forward, 8.0);
    this.desiredTarget.y += 1.5;
  }
}
