import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type {
  CharacterAnimationState,
  CharacterInputState,
  CharacterTelemetry,
} from '../../types/character';
import type { PhysicsManager } from '../physics/PhysicsManager';

export const VEHICLE_INTERACTION_RADIUS_M = 4.2;

const CAPSULE_HALF_HEIGHT = 0.55;
const CAPSULE_RADIUS = 0.3;
const CAPSULE_CENTER_OFFSET_Y = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS; // 0.85 m above feet
const WALK_SPEED_MPS = 2.3;
const RUN_SPEED_MPS = 5.6;
const GRAVITY_MPS2 = -18.0;
const PARKED_HIDDEN_Y = -500;

function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Rapier.js KinematicCharacterController driving the on-foot player character with
 * capsule collision against buildings/obstacles, ground snapping, and Idle/Walk/Run animations.
 */
export class RapierCharacterController {
  private readonly physics: PhysicsManager;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;

  private active = false;
  private yawRadians = 0;
  private verticalVelocityMps = 0;
  private horizontalSpeedMps = 0;
  private grounded = true;
  private animationState: CharacterAnimationState = 'idle';

  private rootObject: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private readonly actions = new Map<CharacterAnimationState, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;

  constructor(physics: PhysicsManager) {
    const world = physics.getWorld();
    if (!world) {
      throw new Error(
        'PhysicsManager must be initialized before creating RapierCharacterController',
      );
    }

    this.physics = physics;

    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
      0,
      PARKED_HIDDEN_Y,
      0,
    );
    this.body = world.createRigidBody(bodyDesc);

    const colliderDesc = RAPIER.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS);
    this.collider = world.createCollider(colliderDesc, this.body);

    this.controller = world.createCharacterController(0.04);
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(0.32, 0.25, false);
    this.controller.enableSnapToGround(0.35);
  }

  public attachModel(rootObject: THREE.Object3D, animations: readonly THREE.AnimationClip[]): void {
    this.rootObject = rootObject;
    this.rootObject.visible = this.active;

    if (animations.length > 0) {
      this.mixer = new THREE.AnimationMixer(rootObject);
      const byName = new Map<string, THREE.AnimationClip>();
      for (const clip of animations) {
        byName.set(clip.name.toLowerCase(), clip);
      }

      const idleClip = byName.get('idle');
      const walkClip = byName.get('walk');
      const runClip = byName.get('run');

      if (idleClip) this.actions.set('idle', this.mixer.clipAction(idleClip));
      if (walkClip) this.actions.set('walk', this.mixer.clipAction(walkClip));
      if (runClip) this.actions.set('run', this.mixer.clipAction(runClip));

      this.playAnimation('idle', true);
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public getPosition(): THREE.Vector3 {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y - CAPSULE_CENTER_OFFSET_Y, t.z);
  }

  public getYawRadians(): number {
    return this.yawRadians;
  }

  public getAnimationState(): CharacterAnimationState {
    return this.animationState;
  }

  /**
   * Places the player safely beside the vehicle (testing driver-left, passenger-right,
   * and rear positions so the player never spawns inside a building or obstacle).
   */
  public spawnBesideVehicle(vehiclePos: THREE.Vector3, vehicleYawRad: number): void {
    const forwardX = -Math.sin(vehicleYawRad);
    const forwardZ = -Math.cos(vehicleYawRad);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const groundY = Math.max(vehiclePos.y, this.physics.getGroundElevationY());

    // Candidate offsets relative to vehicle: driver left (-2.1m), passenger right (+2.1m), rear (+3.2m)
    const candidates = [
      { x: vehiclePos.x - rightX * 2.1, z: vehiclePos.z - rightZ * 2.1 },
      { x: vehiclePos.x + rightX * 2.1, z: vehiclePos.z + rightZ * 2.1 },
      { x: vehiclePos.x - forwardX * 3.2, z: vehiclePos.z - forwardZ * 3.2 },
    ];

    const world = this.physics.getWorld();
    let chosen = candidates[0] ?? { x: vehiclePos.x - 2.1, z: vehiclePos.z };

    if (world) {
      const probeShape = new RAPIER.Capsule(CAPSULE_HALF_HEIGHT * 0.9, CAPSULE_RADIUS);
      for (const c of candidates) {
        const hit = world.intersectionWithShape(
          { x: c.x, y: groundY + CAPSULE_CENTER_OFFSET_Y + 0.1, z: c.z },
          { x: 0, y: 0, z: 0, w: 1 },
          probeShape,
          undefined,
          undefined,
          this.collider,
        );
        if (!hit) {
          chosen = c;
          break;
        }
      }
    }

    this.active = true;
    this.yawRadians = vehicleYawRad;
    this.verticalVelocityMps = 0;
    this.horizontalSpeedMps = 0;
    this.grounded = true;

    this.body.setTranslation(
      { x: chosen.x, y: groundY + CAPSULE_CENTER_OFFSET_Y + 0.05, z: chosen.z },
      true,
    );

    if (this.rootObject) {
      this.rootObject.visible = true;
    }
    this.playAnimation('idle', true);
    this.syncVisualModel(0);
  }

  /**
   * Deactivates the character when entering a vehicle and parks the capsule out of the way.
   */
  public deactivate(): void {
    this.active = false;
    this.horizontalSpeedMps = 0;
    this.verticalVelocityMps = 0;
    this.animationState = 'idle';
    this.body.setTranslation({ x: 0, y: PARKED_HIDDEN_Y, z: 0 }, true);
    if (this.rootObject) {
      this.rootObject.visible = false;
    }
  }

  public distanceToVehicle(vehiclePos: THREE.Vector3): number {
    if (!this.active) {
      return 0;
    }
    return this.getPosition().distanceTo(vehiclePos);
  }

  public canEnterVehicle(vehiclePos: THREE.Vector3): boolean {
    return this.active && this.distanceToVehicle(vehiclePos) <= VEHICLE_INTERACTION_RADIUS_M;
  }

  /**
   * Fixed-timestep Rapier character movement using camera-relative WASD + Shift running.
   * Prevents passing through buildings and obstacles via Rapier's KinematicCharacterController.
   */
  public stepPhysics(input: CharacterInputState, cameraYawRad: number, fixedDt: number): void {
    if (!this.active) {
      return;
    }

    // Camera-relative horizontal movement axes (-Z forward at cameraYaw = 0)
    const camForwardX = -Math.sin(cameraYawRad);
    const camForwardZ = -Math.cos(cameraYawRad);
    const camRightX = -camForwardZ;
    const camRightZ = camForwardX;

    let moveX = camForwardX * input.forward + camRightX * input.right;
    let moveZ = camForwardZ * input.forward + camRightZ * input.right;
    const mag = Math.hypot(moveX, moveZ);

    const targetSpeed = mag > 0.01 ? (input.run ? RUN_SPEED_MPS : WALK_SPEED_MPS) : 0;
    if (mag > 0.01) {
      moveX /= mag;
      moveZ /= mag;

      // Smoothly turn character toward movement direction
      const desiredYaw = Math.atan2(-moveX, -moveZ);
      const turnAlpha = 1 - Math.exp(-12 * fixedDt);
      this.yawRadians += shortestAngleDelta(this.yawRadians, desiredYaw) * turnAlpha;
    }

    // Gravity
    if (this.grounded && this.verticalVelocityMps < 0) {
      this.verticalVelocityMps = -0.5;
    } else {
      this.verticalVelocityMps = Math.max(this.verticalVelocityMps + GRAVITY_MPS2 * fixedDt, -25);
    }

    const desiredDelta = {
      x: moveX * targetSpeed * fixedDt,
      y: this.verticalVelocityMps * fixedDt,
      z: moveZ * targetSpeed * fixedDt,
    };

    this.controller.computeColliderMovement(this.collider, desiredDelta);
    const resolved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();

    const curr = this.body.translation();
    const groundY = this.physics.getGroundElevationY();
    const nextY = Math.max(curr.y + resolved.y, groundY + CAPSULE_CENTER_OFFSET_Y);

    this.body.setNextKinematicTranslation({
      x: curr.x + resolved.x,
      y: nextY,
      z: curr.z + resolved.z,
    });

    const actualHorizDist = Math.hypot(resolved.x, resolved.z);
    this.horizontalSpeedMps = fixedDt > 0 ? actualHorizDist / fixedDt : 0;

    // Select Idle / Walk / Run animation state from actual resolved movement
    const nextAnim: CharacterAnimationState =
      this.horizontalSpeedMps < 0.25
        ? 'idle'
        : this.horizontalSpeedMps > (WALK_SPEED_MPS + RUN_SPEED_MPS) * 0.48
          ? 'run'
          : 'walk';

    if (nextAnim !== this.animationState) {
      this.playAnimation(nextAnim, false);
    }
  }

  public syncVisualModel(deltaTimeSeconds: number): void {
    if (!this.active || !this.rootObject) {
      return;
    }

    const t = this.body.translation();
    this.rootObject.position.set(t.x, t.y - CAPSULE_CENTER_OFFSET_Y, t.z);
    this.rootObject.rotation.set(0, this.yawRadians, 0);

    if (this.mixer && deltaTimeSeconds > 0) {
      this.mixer.update(deltaTimeSeconds);
    }
  }

  public getTelemetry(vehiclePos: THREE.Vector3): CharacterTelemetry {
    const pos = this.getPosition();
    const distance = this.distanceToVehicle(vehiclePos);
    return {
      active: this.active,
      animationState: this.animationState,
      speedMps: this.horizontalSpeedMps,
      grounded: this.grounded,
      distanceToVehicleMeters: distance,
      canEnterVehicle: this.canEnterVehicle(vehiclePos),
      positionEnu: { x: pos.x, y: pos.y, z: pos.z },
    };
  }

  private playAnimation(state: CharacterAnimationState, immediate: boolean): void {
    this.animationState = state;
    const nextAction = this.actions.get(state);
    if (!nextAction) {
      return;
    }

    if (this.currentAction === nextAction) {
      return;
    }

    nextAction.reset();
    nextAction.play();
    if (this.currentAction && !immediate) {
      this.currentAction.crossFadeTo(nextAction, 0.2, false);
    } else if (this.currentAction) {
      this.currentAction.stop();
    }
    this.currentAction = nextAction;
  }

  public dispose(): void {
    this.mixer?.stopAllAction();
    this.actions.clear();
    this.currentAction = null;

    const world = this.physics.getWorld();
    if (world) {
      world.removeCharacterController(this.controller);
      world.removeRigidBody(this.body);
    }
    this.rootObject = null;
  }
}
