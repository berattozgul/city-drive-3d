import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { VehicleInputState } from '../../types/vehicle';
import { PhysicsManager } from '../physics/PhysicsManager';
import { RapierVehicleController } from './RapierVehicleController';

const IDLE: VehicleInputState = { throttle: 0, brakeReverse: 0, steer: 0, handbrake: false };

function stepSimulation(
  physics: PhysicsManager,
  vehicle: RapierVehicleController,
  input: VehicleInputState,
  seconds: number,
): void {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    physics.stepFixed(dt, (fixedDt) => {
      vehicle.stepPhysics(input, fixedDt);
    });
  }
}

describe('RapierVehicleController (Rapier.js 3D Physics)', () => {
  let physics: PhysicsManager;

  beforeEach(async () => {
    physics = new PhysicsManager({
      fixedStepSeconds: 1 / 60,
      maxDeltaSeconds: 0.1,
      gravityY: -9.81,
    });
    await physics.initialize();
  });

  afterEach(() => {
    physics.dispose();
  });

  it('settles stably on the ground collider with 4-wheel contact without falling through', () => {
    const vehicle = new RapierVehicleController(physics, new THREE.Vector3(0, 0, 0), 0);
    stepSimulation(physics, vehicle, IDLE, 0.8);

    const pos = vehicle.getPosition();
    expect(pos.y).toBeGreaterThan(-0.3);
    expect(pos.y).toBeLessThan(0.6);
    expect(vehicle.getWheelsInContactCount()).toBe(4);
  });

  it('accelerates forward (-Z) on W, brakes on S, and reverses when holding S', () => {
    const vehicle = new RapierVehicleController(physics, new THREE.Vector3(0, 0, 0), 0);
    stepSimulation(physics, vehicle, IDLE, 0.3);

    stepSimulation(physics, vehicle, { ...IDLE, throttle: 1 }, 1.5);
    expect(vehicle.getSpeedMps()).toBeGreaterThan(3);
    expect(vehicle.getPosition().z).toBeLessThan(-2);

    // Brake and continue holding S into reverse
    stepSimulation(physics, vehicle, { ...IDLE, brakeReverse: 1 }, 2.5);
    expect(vehicle.getSpeedMps()).toBeLessThan(-1);
    expect(vehicle.getTelemetry('chase').gear).toBe('R');
  });

  it('steers left (+yaw, -X) when holding A while driving forward', () => {
    const vehicle = new RapierVehicleController(physics, new THREE.Vector3(0, 0, 0), 0);
    stepSimulation(physics, vehicle, IDLE, 0.3);
    stepSimulation(physics, vehicle, { ...IDLE, throttle: 1, steer: 1 }, 1.5);

    expect(vehicle.getYawRadians()).toBeGreaterThan(0.15);
    expect(vehicle.getPosition().x).toBeLessThan(-0.5);
  });

  it('produces physical collision response against a static barrier collider', () => {
    const vehicle = new RapierVehicleController(physics, new THREE.Vector3(0, 0, 0), 0);
    physics.addStaticBoxCollider({
      id: 'test-wall',
      center: { x: 0, y: 1.5, z: -8 },
      halfExtents: { x: 6, y: 1.5, z: 0.5 },
    });

    stepSimulation(physics, vehicle, IDLE, 0.3);
    stepSimulation(physics, vehicle, { ...IDLE, throttle: 1 }, 2.2);

    // Car must be stopped in front of the wall at z = -8 (front bumper ~2.2m ahead of center)
    expect(vehicle.getPosition().z).toBeGreaterThan(-7.8);
  });
});
