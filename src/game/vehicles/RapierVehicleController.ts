import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type {
  RoadSurfaceType,
  VehicleCameraMode,
  VehicleGear,
  VehicleInputState,
  VehicleTelemetry,
} from '../../types/vehicle';
import type { PhysicsManager } from '../physics/PhysicsManager';
import {
  DEFAULT_VEHICLE_PHYSICS_CONFIG,
  ROAD_SURFACE_PROFILES,
  type VehiclePhysicsConfig,
} from './vehiclePhysicsConfig';

export interface VehicleCameraTarget {
  getPosition(): THREE.Vector3;
  getYawRadians(): number;
  getSpeedMps(): number;
}

/**
 * Rapier.js rigid-body vehicle dynamics controller using DynamicRayCastVehicleController.
 *
 * Physics updates (stepPhysics) are strictly separated from rendering updates (syncVisualModel).
 * Uses compound chassis collision shapes, 4-wheel spring-damper suspension, configurable
 * tire grip / road surface friction, speed-dependent steering, and anti-fall-through safety.
 */
export class RapierVehicleController implements VehicleCameraTarget {
  private readonly physics: PhysicsManager;
  private readonly config: VehiclePhysicsConfig;
  private readonly spawnPosition: THREE.Vector3;
  private readonly spawnYawRadians: number;

  private readonly chassisBody: RAPIER.RigidBody;
  private readonly vehicle: RAPIER.DynamicRayCastVehicleController;

  private roadSurface: RoadSurfaceType = 'asphalt';
  private steerAngleRad = 0;
  private smoothedThrottle = 0;
  private handbrakeActive = false;
  private wheelSpinAngles: number[] = [0, 0, 0, 0];

  private rootObject: THREE.Object3D | null = null;
  private wheelMeshes: (THREE.Object3D | null)[] = [null, null, null, null];

  private readonly scratchPos = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchForward = new THREE.Vector3();
  private readonly scratchVelocity = new THREE.Vector3();
  private readonly scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(
    physics: PhysicsManager,
    spawnPosition: THREE.Vector3,
    spawnYawRadians: number,
    config: VehiclePhysicsConfig = DEFAULT_VEHICLE_PHYSICS_CONFIG,
  ) {
    const world = physics.getWorld();
    if (!world) {
      throw new Error('PhysicsManager must be initialized before creating RapierVehicleController');
    }

    this.physics = physics;
    this.config = config;
    this.spawnPosition = spawnPosition.clone();
    this.spawnYawRadians = spawnYawRadians;

    const halfYaw = spawnYawRadians * 0.5;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawnPosition.x, spawnPosition.y + 0.12, spawnPosition.z)
      .setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) })
      .setLinearDamping(config.chassis.linearDamping)
      .setAngularDamping(config.chassis.angularDamping)
      .setCanSleep(false);

    this.chassisBody = world.createRigidBody(bodyDesc);

    // Compound collision shape: lower chassis + upper cabin with lowered center of mass
    const lowerCollider = RAPIER.ColliderDesc.cuboid(
      config.chassis.lowerHalfExtents.x,
      config.chassis.lowerHalfExtents.y,
      config.chassis.lowerHalfExtents.z,
    )
      .setTranslation(0, config.chassis.lowerOffsetY, 0)
      .setMassProperties(
        config.chassis.massKg * 0.85,
        { x: 0, y: config.chassis.lowerOffsetY + config.chassis.centerOfMassOffsetY, z: 0 },
        { x: 1800, y: 2400, z: 620 },
        { x: 0, y: 0, z: 0, w: 1 },
      )
      .setFriction(config.chassis.friction)
      .setRestitution(config.chassis.restitution);

    const cabinCollider = RAPIER.ColliderDesc.cuboid(
      config.chassis.cabinHalfExtents.x,
      config.chassis.cabinHalfExtents.y,
      config.chassis.cabinHalfExtents.z,
    )
      .setTranslation(
        config.chassis.cabinOffset.x,
        config.chassis.cabinOffset.y,
        config.chassis.cabinOffset.z,
      )
      .setMass(config.chassis.massKg * 0.15)
      .setFriction(config.chassis.friction)
      .setRestitution(config.chassis.restitution);

    world.createCollider(lowerCollider, this.chassisBody);
    world.createCollider(cabinCollider, this.chassisBody);

    // Initialize Rapier 4-wheel raycast vehicle controller
    this.vehicle = world.createVehicleController(this.chassisBody);
    this.vehicle.indexUpAxis = 1; // +Y up
    this.vehicle.setIndexForwardAxis = 2; // Z longitudinal axis (-Z forward)

    for (let i = 0; i < config.wheels.length; i += 1) {
      const w = config.wheels[i];
      if (!w) continue;
      this.vehicle.addWheel(
        w.connectionPoint,
        { x: 0, y: -1, z: 0 },
        { x: -1, y: 0, z: 0 },
        config.suspension.restLength,
        config.suspension.wheelRadius,
      );
      this.vehicle.setWheelMaxSuspensionTravel(i, config.suspension.maxTravel);
      this.vehicle.setWheelSuspensionStiffness(i, config.suspension.stiffness);
      this.vehicle.setWheelSuspensionCompression(i, config.suspension.compressionDamping);
      this.vehicle.setWheelSuspensionRelaxation(i, config.suspension.relaxationDamping);
      this.vehicle.setWheelMaxSuspensionForce(i, config.suspension.maxForce);
      this.vehicle.setWheelFrictionSlip(i, config.tires.baseFrictionSlip);
      this.vehicle.setWheelSideFrictionStiffness(i, config.tires.baseSideFrictionStiffness);
    }

    this.applyRoadSurfaceProfile();
  }

  public attachModel(rootObject: THREE.Object3D, visualModel: THREE.Object3D): void {
    this.rootObject = rootObject;
    this.wheelMeshes = [null, null, null, null];

    const names = this.config.wheels.map((w) => w.name);
    visualModel.traverse((node) => {
      const idx = names.indexOf(node.name as (typeof names)[number]);
      if (idx !== -1) {
        this.wheelMeshes[idx] = node;
      }
    });

    this.syncVisualModel();
  }

  public setRoadSurface(surface: RoadSurfaceType): void {
    this.roadSurface = surface;
    this.applyRoadSurfaceProfile();
  }

  public getRoadSurface(): RoadSurfaceType {
    return this.roadSurface;
  }

  public setSpawnElevation(yMeters: number): void {
    this.spawnPosition.y = yMeters;
    const t = this.chassisBody.translation();
    this.chassisBody.setTranslation({ x: t.x, y: yMeters + 0.12, z: t.z }, true);
    this.chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.syncVisualModel();
  }

  public reset(): void {
    const halfYaw = this.spawnYawRadians * 0.5;
    const groundY = this.physics.getGroundElevationY();
    this.spawnPosition.y = groundY;
    this.chassisBody.setTranslation(
      { x: this.spawnPosition.x, y: groundY + 0.14, z: this.spawnPosition.z },
      true,
    );
    this.chassisBody.setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) }, true);
    this.chassisBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.chassisBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    this.steerAngleRad = 0;
    this.smoothedThrottle = 0;
    this.handbrakeActive = false;
    this.wheelSpinAngles = [0, 0, 0, 0];

    for (let i = 0; i < this.config.wheels.length; i += 1) {
      this.vehicle.setWheelEngineForce(i, 0);
      this.vehicle.setWheelBrake(i, 0);
      this.vehicle.setWheelSteering(i, 0);
    }

    this.syncVisualModel();
  }

  /**
   * Fixed-timestep physics update invoked strictly inside PhysicsManager.stepFixed().
   */
  public stepPhysics(input: VehicleInputState, fixedDt: number): void {
    this.handbrakeActive = input.handbrake;
    const forwardSpeedMps = this.getSignedForwardSpeedMps();
    const absSpeed = Math.abs(forwardSpeedMps);
    const surface = ROAD_SURFACE_PROFILES[this.roadSurface];

    // 1. Smooth throttle response
    const throttleRate = input.throttle > this.smoothedThrottle ? 7.0 : 14.0;
    this.smoothedThrottle +=
      (input.throttle - this.smoothedThrottle) * (1 - Math.exp(-throttleRate * fixedDt));

    // 2. Speed-dependent steering sensitivity
    const maxSteerRad = THREE.MathUtils.degToRad(this.config.steering.maxSteerAngleDeg);
    const speedAttenuation = 1 / (1 + absSpeed * this.config.steering.speedSensitivity);
    const targetSteer = input.steer * maxSteerRad * speedAttenuation;
    const steerBlend = 1 - Math.exp(-this.config.steering.responseRate * fixedDt);
    this.steerAngleRad += (targetSteer - this.steerAngleRad) * steerBlend;

    // 3. Engine force, braking, reverse, and handbrake distribution
    let engineForcePerDrivenWheel = 0;
    let frontBrake = 0;
    let rearBrake = 0;

    const drivenCount = this.config.wheels.filter((w) => w.isDriven).length || 1;

    if (input.handbrake) {
      frontBrake = this.config.drivetrain.serviceBrakeForce * 0.25;
      rearBrake = this.config.drivetrain.handbrakeForce;
    } else if (input.brakeReverse > 0 && forwardSpeedMps > 0.4) {
      // Service braking while moving forward
      frontBrake = this.config.drivetrain.serviceBrakeForce * input.brakeReverse;
      rearBrake = this.config.drivetrain.serviceBrakeForce * 0.75 * input.brakeReverse;
    } else if (input.brakeReverse > 0) {
      // Reverse gear (+Z in chassis local space)
      if (forwardSpeedMps > -this.config.drivetrain.maxReverseSpeedMps) {
        engineForcePerDrivenWheel =
          (this.config.drivetrain.maxReverseForce * input.brakeReverse) / drivenCount;
      }
    } else if (this.smoothedThrottle > 0.01) {
      if (forwardSpeedMps < -0.4) {
        // Braking out of reverse when pressing W
        frontBrake = this.config.drivetrain.serviceBrakeForce * this.smoothedThrottle;
        rearBrake = this.config.drivetrain.serviceBrakeForce * 0.75 * this.smoothedThrottle;
      } else if (forwardSpeedMps < this.config.drivetrain.maxForwardSpeedMps) {
        const speedRatio = Math.max(0, forwardSpeedMps / this.config.drivetrain.maxForwardSpeedMps);
        const torqueCurve = Math.max(0.28, 1 - speedRatio * 0.6);
        // Negative force drives along -Z (our North/forward axis)
        engineForcePerDrivenWheel =
          -(this.config.drivetrain.maxEngineForce * torqueCurve * this.smoothedThrottle) /
          drivenCount;
      }
    } else if (absSpeed > 0.05) {
      // Gentle natural coasting resistance
      const coastBrake =
        (this.config.drivetrain.coastDragAccel * surface.rollingResistance +
          this.config.drivetrain.aeroDragCoeff * absSpeed * absSpeed) *
        0.55;
      frontBrake = coastBrake;
      rearBrake = coastBrake;
    }

    // 4. Apply wheel forces, steering, and tire friction slip
    for (let i = 0; i < this.config.wheels.length; i += 1) {
      const wheel = this.config.wheels[i];
      if (!wheel) continue;

      this.vehicle.setWheelEngineForce(i, wheel.isDriven ? engineForcePerDrivenWheel : 0);
      this.vehicle.setWheelBrake(i, wheel.isFront ? frontBrake : rearBrake);
      this.vehicle.setWheelSteering(i, wheel.isFront ? this.steerAngleRad : 0);

      const slip =
        !wheel.isFront && input.handbrake
          ? this.config.tires.handbrakeRearFrictionSlip * surface.gripMultiplier
          : this.config.tires.baseFrictionSlip * surface.gripMultiplier;
      this.vehicle.setWheelFrictionSlip(i, slip);
      this.vehicle.setWheelSideFrictionStiffness(
        i,
        this.config.tires.baseSideFrictionStiffness * surface.sideStiffnessMultiplier,
      );
    }

    // 5. Execute Rapier raycast suspension & tire impulse solver
    this.vehicle.updateVehicle(fixedDt);

    // Update wheel visual spin from actual forward speed
    const spinDelta = (forwardSpeedMps * fixedDt) / this.config.suspension.wheelRadius;
    for (let i = 0; i < this.wheelSpinAngles.length; i += 1) {
      this.wheelSpinAngles[i] = (this.wheelSpinAngles[i] ?? 0) - spinDelta;
    }

    // 6. Anti-fall-through terrain guard
    const pos = this.chassisBody.translation();
    const groundY = this.physics.getGroundElevationY();
    if (pos.y < groundY - 1.5) {
      this.chassisBody.setTranslation({ x: pos.x, y: groundY + 0.25, z: pos.z }, true);
      const v = this.chassisBody.linvel();
      this.chassisBody.setLinvel({ x: v.x * 0.5, y: 0, z: v.z * 0.5 }, true);
    }
  }

  /**
   * Synchronizes the Three.js chassis and all 4 independently suspended wheels
   * from the Rapier rigid body & raycast suspension lengths.
   */
  public syncVisualModel(): void {
    if (!this.rootObject) {
      return;
    }

    const t = this.chassisBody.translation();
    const r = this.chassisBody.rotation();

    this.rootObject.position.set(t.x, t.y, t.z);
    this.rootObject.quaternion.set(r.x, r.y, r.z, r.w);

    for (let i = 0; i < this.config.wheels.length; i += 1) {
      const wheelMesh = this.wheelMeshes[i];
      const mount = this.config.wheels[i];
      if (!wheelMesh || !mount) {
        continue;
      }

      const suspLen = this.vehicle.wheelSuspensionLength(i) ?? this.config.suspension.restLength;
      const wheelCenterY = mount.connectionPoint.y - suspLen;

      wheelMesh.position.set(mount.connectionPoint.x, wheelCenterY, mount.connectionPoint.z);
      wheelMesh.rotation.order = 'YXZ';
      wheelMesh.rotation.y = mount.isFront ? this.steerAngleRad : 0;
      wheelMesh.rotation.x = this.wheelSpinAngles[i] ?? 0;
    }
  }

  public getPosition(): THREE.Vector3 {
    const t = this.chassisBody.translation();
    return this.scratchPos.set(t.x, t.y, t.z).clone();
  }

  public getYawRadians(): number {
    const r = this.chassisBody.rotation();
    this.scratchQuat.set(r.x, r.y, r.z, r.w);
    this.scratchEuler.setFromQuaternion(this.scratchQuat, 'YXZ');
    return this.scratchEuler.y;
  }

  public getSpeedMps(): number {
    return this.getSignedForwardSpeedMps();
  }

  public getWheelsInContactCount(): number {
    let count = 0;
    for (let i = 0; i < this.config.wheels.length; i += 1) {
      if (this.vehicle.wheelIsInContact(i)) {
        count += 1;
      }
    }
    return count;
  }

  public getTelemetry(cameraMode: VehicleCameraMode): VehicleTelemetry {
    const speedMps = this.getSignedForwardSpeedMps();
    const absSpeed = Math.abs(speedMps);
    let gear: VehicleGear = 'P';
    if (speedMps > 0.15) {
      gear = 'D';
    } else if (speedMps < -0.15) {
      gear = 'R';
    } else if (!this.handbrakeActive) {
      gear = 'N';
    }

    const yaw = this.getYawRadians();
    const normalizedHeading = ((-THREE.MathUtils.radToDeg(yaw) % 360) + 360) % 360;
    const t = this.chassisBody.translation();

    return {
      speedMps,
      speedKmh: absSpeed * 3.6,
      gear,
      steeringAngleDeg: THREE.MathUtils.radToDeg(this.steerAngleRad),
      handbrakeActive: this.handbrakeActive,
      headingDegrees: normalizedHeading,
      cameraMode,
      wheelsInContact: this.getWheelsInContactCount(),
      roadSurface: this.roadSurface,
      physicsEngine: 'rapier3d',
      positionEnu: { x: t.x, y: t.y, z: t.z },
    };
  }

  private getSignedForwardSpeedMps(): number {
    const r = this.chassisBody.rotation();
    const v = this.chassisBody.linvel();
    this.scratchQuat.set(r.x, r.y, r.z, r.w);
    this.scratchForward.set(0, 0, -1).applyQuaternion(this.scratchQuat);
    this.scratchVelocity.set(v.x, v.y, v.z);
    return this.scratchVelocity.dot(this.scratchForward);
  }

  private applyRoadSurfaceProfile(): void {
    const profile = ROAD_SURFACE_PROFILES[this.roadSurface];
    for (let i = 0; i < this.config.wheels.length; i += 1) {
      this.vehicle.setWheelFrictionSlip(
        i,
        this.config.tires.baseFrictionSlip * profile.gripMultiplier,
      );
      this.vehicle.setWheelSideFrictionStiffness(
        i,
        this.config.tires.baseSideFrictionStiffness * profile.sideStiffnessMultiplier,
      );
    }
  }

  public dispose(): void {
    const world = this.physics.getWorld();
    if (world) {
      world.removeVehicleController(this.vehicle);
      world.removeRigidBody(this.chassisBody);
    }
    this.rootObject = null;
    this.wheelMeshes = [null, null, null, null];
  }
}
