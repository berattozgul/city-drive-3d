import RAPIER from '@dimforge/rapier3d-compat';
import type { PhysicsConfig } from '../../types/config';
import type { SimulationSystem } from '../../types/simulation';

export interface StaticBoxColliderOptions {
  readonly id: string;
  readonly center: { readonly x: number; readonly y: number; readonly z: number };
  readonly halfExtents: { readonly x: number; readonly y: number; readonly z: number };
  readonly yawRadians?: number;
  readonly friction?: number;
  readonly restitution?: number;
}

const GROUND_SLAB_HALF_EXTENT_XZ = 2000;
const GROUND_SLAB_HALF_THICKNESS_Y = 2.0;

/**
 * Manages the Rapier.js 3D WASM physics world with fixed-timestep stepping,
 * terrain ground plane contact, and static city/obstacle colliders.
 * Strictly decoupled from rendering updates.
 */
export class PhysicsManager implements SimulationSystem {
  public readonly name = 'PhysicsManager';

  private readonly config: PhysicsConfig;
  private world: RAPIER.World | null = null;
  private groundBody: RAPIER.RigidBody | null = null;
  private groundElevationY = 0;
  private readonly staticBodies = new Map<string, RAPIER.RigidBody>();

  private accumulatorSeconds = 0;
  private initialized = false;

  constructor(config: PhysicsConfig) {
    this.config = config;
  }

  public async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0.0, y: this.config.gravityY, z: 0.0 });
    this.world.timestep = this.config.fixedStepSeconds;
    this.accumulatorSeconds = 0;
    this.createGroundCollider(0);
    this.initialized = true;
  }

  public isReady(): boolean {
    return this.initialized && this.world !== null;
  }

  public getWorld(): RAPIER.World | null {
    return this.world;
  }

  public getGroundElevationY(): number {
    return this.groundElevationY;
  }

  public getStaticColliderCount(): number {
    return this.staticBodies.size + (this.groundBody ? 1 : 0);
  }

  /**
   * Moves the kinematic ground collider so its top surface sits at yMeters,
   * preventing the vehicle from falling through terrain on any provider mode.
   */
  public setGroundElevation(yMeters: number): void {
    this.groundElevationY = yMeters;
    if (this.groundBody) {
      this.groundBody.setTranslation(
        { x: 0, y: yMeters - GROUND_SLAB_HALF_THICKNESS_Y, z: 0 },
        true,
      );
    }
  }

  /**
   * Adds a static box collider (buildings, curbs, speed bumps, barriers) to the Rapier world.
   */
  public addStaticBoxCollider(options: StaticBoxColliderOptions): void {
    if (!this.world) {
      return;
    }

    this.removeStaticCollider(options.id);

    const yaw = options.yawRadians ?? 0;
    const halfYaw = yaw * 0.5;
    const bodyDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(options.center.x, options.center.y, options.center.z)
      .setRotation({ x: 0, y: Math.sin(halfYaw), z: 0, w: Math.cos(halfYaw) });

    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      Math.max(options.halfExtents.x, 0.05),
      Math.max(options.halfExtents.y, 0.02),
      Math.max(options.halfExtents.z, 0.05),
    )
      .setFriction(options.friction ?? 0.9)
      .setRestitution(options.restitution ?? 0.1);

    this.world.createCollider(colliderDesc, body);
    this.staticBodies.set(options.id, body);
  }

  public removeStaticCollider(id: string): void {
    if (!this.world) {
      return;
    }
    const existing = this.staticBodies.get(id);
    if (existing) {
      this.world.removeRigidBody(existing);
      this.staticBodies.delete(id);
    }
  }

  public removeStaticCollidersByPrefix(prefix: string): void {
    if (!this.world) {
      return;
    }
    for (const [id, body] of this.staticBodies.entries()) {
      if (id.startsWith(prefix)) {
        this.world.removeRigidBody(body);
        this.staticBodies.delete(id);
      }
    }
  }

  /**
   * Advances physics strictly at fixed 60 Hz steps, invoking beforeStep prior to each
   * world.step() so vehicle forces/raycasts stay deterministic and decoupled from FPS.
   */
  public stepFixed(deltaTimeSeconds: number, beforeStep?: (fixedDt: number) => void): number {
    if (!this.world) {
      return 0;
    }

    const clamped = Math.min(Math.max(deltaTimeSeconds, 0), this.config.maxDeltaSeconds);
    this.accumulatorSeconds += clamped;

    let steps = 0;
    const maxSubSteps = 4;
    while (this.accumulatorSeconds >= this.config.fixedStepSeconds && steps < maxSubSteps) {
      beforeStep?.(this.config.fixedStepSeconds);
      this.world.step();
      this.accumulatorSeconds -= this.config.fixedStepSeconds;
      steps += 1;
    }

    return steps;
  }

  public update(deltaTimeSeconds: number): void {
    this.stepFixed(deltaTimeSeconds);
  }

  public getDebugRenderBuffers(): RAPIER.DebugRenderBuffers | null {
    if (!this.world) {
      return null;
    }
    return this.world.debugRender();
  }

  private createGroundCollider(yMeters: number): void {
    if (!this.world) {
      return;
    }
    this.groundElevationY = yMeters;
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      0,
      yMeters - GROUND_SLAB_HALF_THICKNESS_Y,
      0,
    );
    const body = this.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.cuboid(
      GROUND_SLAB_HALF_EXTENT_XZ,
      GROUND_SLAB_HALF_THICKNESS_Y,
      GROUND_SLAB_HALF_EXTENT_XZ,
    )
      .setFriction(1.0)
      .setRestitution(0.0);
    this.world.createCollider(colliderDesc, body);
    this.groundBody = body;
  }

  public dispose(): void {
    if (this.world) {
      this.world.free();
      this.world = null;
    }
    this.groundBody = null;
    this.staticBodies.clear();
    this.initialized = false;
    this.accumulatorSeconds = 0;
  }
}
