import * as THREE from 'three';
import type {
  VehicleCameraMode,
  VehicleGear,
  VehicleInputState,
  VehicleSpecs,
  VehicleTelemetry,
} from '../../types/vehicle';

export const DEFAULT_SEDAN_SPECS: VehicleSpecs = {
  maxForwardSpeedMps: 27.8, // ~100 km/h city cap
  maxReverseSpeedMps: 8.3, // ~30 km/h reverse cap
  accelerationMps2: 7.2,
  reverseAccelerationMps2: 4.8,
  brakeDecelerationMps2: 14.5,
  handbrakeDecelerationMps2: 19.0,
  rollingDragMps2: 1.6,
  aeroDragCoeff: 0.012,
  wheelbaseMeters: 2.72,
  maxSteerAngleRad: THREE.MathUtils.degToRad(32),
  steerResponseRate: 8.5,
  speedSteerSensitivity: 0.085,
  wheelRadiusMeters: 0.33,
};

export interface VehiclePose {
  readonly position: THREE.Vector3;
  readonly yawRadians: number;
}

/**
 * Modular kinematic-dynamic vehicle controller operating strictly in local ENU meters
 * (+X East, +Y Up, -Z North). Independent from React, CesiumJS, and raw DOM input.
 */
export class VehicleController {
  private readonly specs: VehicleSpecs;
  private readonly spawnPosition: THREE.Vector3;
  private readonly spawnYawRadians: number;

  private readonly position = new THREE.Vector3();
  private yawRadians = 0;
  private speedMps = 0;
  private smoothedThrottle = 0;
  private steerAngleRad = 0;
  private wheelSpinRad = 0;
  private bodyPitchRad = 0;
  private bodyRollRad = 0;
  private handbrakeActive = false;

  private rootObject: THREE.Object3D | null = null;
  private visualModel: THREE.Object3D | null = null;
  private frontWheelPivots: THREE.Object3D[] = [];
  private allWheels: THREE.Object3D[] = [];

  constructor(
    spawnPosition: THREE.Vector3,
    spawnYawRadians: number,
    specs: VehicleSpecs = DEFAULT_SEDAN_SPECS,
  ) {
    this.specs = specs;
    this.spawnPosition = spawnPosition.clone();
    this.spawnYawRadians = spawnYawRadians;
    this.reset();
  }

  public attachModel(rootObject: THREE.Object3D, visualModel: THREE.Object3D): void {
    this.rootObject = rootObject;
    this.visualModel = visualModel;
    this.frontWheelPivots = [];
    this.allWheels = [];

    // Locate wheels by standard naming convention (Wheel_FL, Wheel_FR, Wheel_RL, Wheel_RR)
    visualModel.traverse((node) => {
      if (node.name === 'Wheel_FL' || node.name === 'Wheel_FR') {
        this.frontWheelPivots.push(node);
        this.allWheels.push(node);
      } else if (node.name === 'Wheel_RL' || node.name === 'Wheel_RR') {
        this.allWheels.push(node);
      }
    });

    this.syncVisualTransform();
  }

  public setGroundElevation(yMeters: number): void {
    this.position.y = yMeters;
    this.spawnPosition.y = yMeters;
    if (this.rootObject) {
      this.rootObject.position.y = yMeters;
    }
  }

  public setCurrentElevation(yMeters: number): void {
    this.position.y = yMeters;
    if (this.rootObject) {
      this.rootObject.position.y = yMeters;
    }
  }

  public reset(): void {
    this.position.copy(this.spawnPosition);
    this.yawRadians = this.spawnYawRadians;
    this.speedMps = 0;
    this.smoothedThrottle = 0;
    this.steerAngleRad = 0;
    this.bodyPitchRad = 0;
    this.bodyRollRad = 0;
    this.handbrakeActive = false;
    this.syncVisualTransform();
  }

  public getPosition(): THREE.Vector3 {
    return this.position.clone();
  }

  public getYawRadians(): number {
    return this.yawRadians;
  }

  public getForwardVector(target = new THREE.Vector3()): THREE.Vector3 {
    // At yaw = 0, forward is -Z (North); positive yaw turns left toward -X (West)
    return target.set(-Math.sin(this.yawRadians), 0, -Math.cos(this.yawRadians));
  }

  public getSpeedMps(): number {
    return this.speedMps;
  }

  public getSteeringAngleRad(): number {
    return this.steerAngleRad;
  }

  public getTelemetry(cameraMode: VehicleCameraMode): VehicleTelemetry {
    const absSpeed = Math.abs(this.speedMps);
    let gear: VehicleGear = 'P';
    if (this.speedMps > 0.15) {
      gear = 'D';
    } else if (this.speedMps < -0.15) {
      gear = 'R';
    } else if (!this.handbrakeActive) {
      gear = 'N';
    }

    const normalizedHeading = ((-THREE.MathUtils.radToDeg(this.yawRadians) % 360) + 360) % 360;

    return {
      speedMps: this.speedMps,
      speedKmh: absSpeed * 3.6,
      gear,
      steeringAngleDeg: THREE.MathUtils.radToDeg(this.steerAngleRad),
      handbrakeActive: this.handbrakeActive,
      headingDegrees: normalizedHeading,
      cameraMode,
      wheelsInContact: 4,
      roadSurface: 'asphalt',
      physicsEngine: 'kinematic',
      positionEnu: {
        x: this.position.x,
        y: this.position.y,
        z: this.position.z,
      },
    };
  }

  /**
   * Advances vehicle motion using smoothed acceleration/deceleration, braking/reverse logic,
   * speed-dependent steering sensitivity, and bicycle-model yaw integration.
   */
  public update(input: VehicleInputState, deltaTimeSeconds: number): void {
    const dt = Math.min(Math.max(deltaTimeSeconds, 0), 0.05);
    if (dt <= 0) {
      return;
    }

    this.handbrakeActive = input.handbrake;
    const prevSpeed = this.speedMps;

    // 1. Smooth throttle ramp (faster lift-off when releasing W for crisp pedal feel)
    const throttleRate = input.throttle > this.smoothedThrottle ? 6.5 : 14.0;
    const throttleBlend = 1 - Math.exp(-throttleRate * dt);
    this.smoothedThrottle += (input.throttle - this.smoothedThrottle) * throttleBlend;

    // 2. Longitudinal acceleration, braking, reverse, handbrake, and continuous drag
    if (input.handbrake) {
      const decel = this.specs.handbrakeDecelerationMps2 * dt;
      if (Math.abs(this.speedMps) <= decel) {
        this.speedMps = 0;
      } else {
        this.speedMps -= Math.sign(this.speedMps) * decel;
      }
    } else if (input.brakeReverse > 0 && this.speedMps > 0.35) {
      // Service braking while moving forward
      const brakeDelta = this.specs.brakeDecelerationMps2 * input.brakeReverse * dt;
      this.speedMps = Math.max(0, this.speedMps - brakeDelta);
    } else if (input.brakeReverse > 0) {
      // Engaging reverse from stop or while moving backward
      this.speedMps -= this.specs.reverseAccelerationMps2 * input.brakeReverse * dt;
      this.speedMps = Math.max(this.speedMps, -this.specs.maxReverseSpeedMps);
    } else {
      // Engine drive when throttle is active
      if (this.smoothedThrottle > 0.01) {
        if (this.speedMps < -0.35) {
          // Pressing W while reversing brakes smoothly to a stop first
          const brakeDelta = this.specs.brakeDecelerationMps2 * this.smoothedThrottle * dt;
          this.speedMps = Math.min(0, this.speedMps + brakeDelta);
        } else {
          // Forward acceleration with mild power falloff near top speed
          const speedRatio = Math.max(0, this.speedMps / this.specs.maxForwardSpeedMps);
          const torqueCurve = Math.max(0.25, 1 - speedRatio * 0.65);
          this.speedMps += this.specs.accelerationMps2 * torqueCurve * this.smoothedThrottle * dt;
          this.speedMps = Math.min(this.speedMps, this.specs.maxForwardSpeedMps);
        }
      }

      // Natural rolling + aerodynamic resistance always opposes motion
      const absSpeed = Math.abs(this.speedMps);
      if (absSpeed > 0) {
        const dragDecel =
          (this.specs.rollingDragMps2 + this.specs.aeroDragCoeff * absSpeed * absSpeed) * dt;
        if (absSpeed <= dragDecel) {
          this.speedMps = 0;
        } else {
          this.speedMps -= Math.sign(this.speedMps) * dragDecel;
        }
      }
    }

    // 3. Speed-dependent steering sensitivity
    const absSpeed = Math.abs(this.speedMps);
    const speedAttenuation = 1 / (1 + absSpeed * this.specs.speedSteerSensitivity);
    const targetSteerAngle = input.steer * this.specs.maxSteerAngleRad * speedAttenuation;
    const steerBlend = 1 - Math.exp(-this.specs.steerResponseRate * dt);
    this.steerAngleRad += (targetSteerAngle - this.steerAngleRad) * steerBlend;

    // 4. Kinematic bicycle model yaw & planar position integration
    if (absSpeed > 0.02) {
      const yawRate = (this.speedMps / this.specs.wheelbaseMeters) * Math.tan(this.steerAngleRad);
      this.yawRadians += yawRate * dt;
    }

    const forwardX = -Math.sin(this.yawRadians);
    const forwardZ = -Math.cos(this.yawRadians);
    this.position.x += forwardX * this.speedMps * dt;
    this.position.z += forwardZ * this.speedMps * dt;

    // 5. Visual wheel spin & subtle chassis suspension pitch/roll
    const distanceMoved = this.speedMps * dt;
    this.wheelSpinRad -= distanceMoved / this.specs.wheelRadiusMeters;

    const longitudinalAccel = (this.speedMps - prevSpeed) / dt;
    const targetPitch = THREE.MathUtils.clamp(-longitudinalAccel * 0.004, -0.045, 0.045);
    const lateralFactor = (this.speedMps * Math.sin(this.steerAngleRad)) / 12;
    const targetRoll = THREE.MathUtils.clamp(lateralFactor * 0.08, -0.055, 0.055);
    const suspBlend = 1 - Math.exp(-8 * dt);
    this.bodyPitchRad += (targetPitch - this.bodyPitchRad) * suspBlend;
    this.bodyRollRad += (targetRoll - this.bodyRollRad) * suspBlend;

    this.syncVisualTransform();
  }

  private syncVisualTransform(): void {
    if (!this.rootObject) {
      return;
    }

    this.rootObject.position.copy(this.position);
    this.rootObject.rotation.set(0, this.yawRadians, 0);

    if (this.visualModel) {
      this.visualModel.rotation.set(this.bodyPitchRad, 0, this.bodyRollRad);
    }

    for (const wheel of this.allWheels) {
      const isFront = this.frontWheelPivots.includes(wheel);
      wheel.rotation.order = 'YXZ';
      wheel.rotation.y = isFront ? this.steerAngleRad : 0;
      wheel.rotation.x = this.wheelSpinRad;
    }
  }
}
