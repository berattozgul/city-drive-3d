import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CharacterInputState } from '../../types/character';
import { PhysicsManager } from '../physics/PhysicsManager';
import {
  RapierCharacterController,
  VEHICLE_INTERACTION_RADIUS_M,
} from './RapierCharacterController';

const IDLE: CharacterInputState = { forward: 0, right: 0, run: false };

function stepCharacter(
  physics: PhysicsManager,
  character: RapierCharacterController,
  input: CharacterInputState,
  cameraYawRad: number,
  seconds: number,
): void {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    physics.stepFixed(dt, (fixedDt) => {
      character.stepPhysics(input, cameraYawRad, fixedDt);
    });
  }
}

describe('RapierCharacterController (Rapier.js 3D Physics)', () => {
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

  it('spawns safely beside the vehicle and detects vehicle entry distance', () => {
    const character = new RapierCharacterController(physics);
    const carPos = new THREE.Vector3(0, 0, 0);
    character.spawnBesideVehicle(carPos, 0);

    expect(character.isActive()).toBe(true);
    expect(character.canEnterVehicle(carPos)).toBe(true);
    expect(character.distanceToVehicle(carPos)).toBeLessThan(VEHICLE_INTERACTION_RADIUS_M);
  });

  it('walks and runs with distinct speeds and transitions Idle -> Walk -> Run animations', () => {
    const character = new RapierCharacterController(physics);
    character.spawnBesideVehicle(new THREE.Vector3(0, 0, 0), 0);
    expect(character.getAnimationState()).toBe('idle');

    const startZ = character.getPosition().z;
    stepCharacter(physics, character, { forward: 1, right: 0, run: false }, 0, 0.8);
    const walkedDist = startZ - character.getPosition().z;
    expect(walkedDist).toBeGreaterThan(1.2);
    expect(character.getAnimationState()).toBe('walk');

    const runStartZ = character.getPosition().z;
    stepCharacter(physics, character, { forward: 1, right: 0, run: true }, 0, 0.8);
    const runDist = runStartZ - character.getPosition().z;
    expect(runDist).toBeGreaterThan(walkedDist * 1.6);
    expect(character.getAnimationState()).toBe('run');

    stepCharacter(physics, character, IDLE, 0, 0.2);
    expect(character.getAnimationState()).toBe('idle');
  });

  it('prevents the character from walking through a static building collider', () => {
    const character = new RapierCharacterController(physics);
    character.spawnBesideVehicle(new THREE.Vector3(2.1, 0, 0), 0); // spawns near x=0, z=0

    physics.addStaticBoxCollider({
      id: 'building-wall',
      center: { x: 0, y: 2.0, z: -2.0 },
      halfExtents: { x: 5.0, y: 2.0, z: 0.4 },
    });

    stepCharacter(physics, character, { forward: 1, right: 0, run: true }, 0, 1.5);

    // Wall front face is at z = -1.6; capsule radius 0.30 keeps character z > -1.45
    expect(character.getPosition().z).toBeGreaterThan(-1.55);
  });
});
