import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { VehicleInputState } from '../../types/vehicle';
import { VehicleController } from './VehicleController';

const IDLE: VehicleInputState = { throttle: 0, brakeReverse: 0, steer: 0, handbrake: false };

function stepSeconds(
  controller: VehicleController,
  input: VehicleInputState,
  totalSeconds: number,
  stepDt = 1 / 60,
): void {
  const steps = Math.round(totalSeconds / stepDt);
  for (let i = 0; i < steps; i += 1) {
    controller.update(input, stepDt);
  }
}

describe('VehicleController', () => {
  it('accelerates smoothly forward along -Z when yaw is 0 and coasts down when released', () => {
    const controller = new VehicleController(new THREE.Vector3(0, 0, 0), 0);

    stepSeconds(controller, { ...IDLE, throttle: 1 }, 1.5);
    const speedAfterAccel = controller.getSpeedMps();
    expect(speedAfterAccel).toBeGreaterThan(5);
    expect(controller.getPosition().z).toBeLessThan(-3);

    stepSeconds(controller, IDLE, 1.0);
    expect(controller.getSpeedMps()).toBeLessThan(speedAfterAccel);
  });

  it('brakes to a stop before engaging reverse when holding S', () => {
    const controller = new VehicleController(new THREE.Vector3(0, 0, 0), 0);
    stepSeconds(controller, { ...IDLE, throttle: 1 }, 1.0);
    expect(controller.getSpeedMps()).toBeGreaterThan(3);

    // Hold S briefly: should slow down without immediately jumping to reverse
    stepSeconds(controller, { ...IDLE, brakeReverse: 1 }, 0.25);
    expect(controller.getSpeedMps()).toBeGreaterThanOrEqual(0);

    // Continue holding S: should engage reverse
    stepSeconds(controller, { ...IDLE, brakeReverse: 1 }, 1.5);
    expect(controller.getSpeedMps()).toBeLessThan(-2);
    expect(controller.getTelemetry('chase').gear).toBe('R');
  });

  it('attenuates steering angle at higher speeds (speed-dependent steering sensitivity)', () => {
    const slowCar = new VehicleController(new THREE.Vector3(0, 0, 0), 0);
    stepSeconds(slowCar, { ...IDLE, throttle: 1 }, 0.3);
    stepSeconds(slowCar, { ...IDLE, throttle: 0.2, steer: 1 }, 0.5);

    const fastCar = new VehicleController(new THREE.Vector3(0, 0, 0), 0);
    stepSeconds(fastCar, { ...IDLE, throttle: 1 }, 4.0);
    stepSeconds(fastCar, { ...IDLE, throttle: 1, steer: 1 }, 0.5);

    expect(Math.abs(fastCar.getSteeringAngleRad())).toBeLessThan(
      Math.abs(slowCar.getSteeringAngleRad()),
    );
  });

  it('stops quickly under handbrake and resets cleanly to spawn pose', () => {
    const spawn = new THREE.Vector3(10, 0, -5);
    const controller = new VehicleController(spawn, 0.25);

    stepSeconds(controller, { ...IDLE, throttle: 1, steer: 1 }, 1.5);
    expect(controller.getSpeedMps()).toBeGreaterThan(4);

    stepSeconds(controller, { ...IDLE, handbrake: true }, 1.0);
    expect(controller.getSpeedMps()).toBeCloseTo(0, 2);

    controller.reset();
    expect(controller.getPosition().distanceTo(spawn)).toBeCloseTo(0, 6);
    expect(controller.getYawRadians()).toBeCloseTo(0.25, 6);
    expect(controller.getSpeedMps()).toBe(0);
  });
});
