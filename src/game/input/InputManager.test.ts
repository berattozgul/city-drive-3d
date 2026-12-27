import { describe, expect, it } from 'vitest';
import { InputManager } from './InputManager';

describe('InputManager', () => {
  it('maps WASD and Space into normalized VehicleInputState', () => {
    const input = new InputManager();
    input.setKeyStateForTest('KeyW', true);
    input.setKeyStateForTest('KeyA', true);
    input.setKeyStateForTest('Space', true);

    expect(input.getVehicleInput()).toEqual({
      throttle: 1,
      brakeReverse: 0,
      steer: 1,
      handbrake: true,
    });

    input.setKeyStateForTest('KeyA', false);
    input.setKeyStateForTest('KeyD', true);
    expect(input.getVehicleInput().steer).toBe(-1);
  });

  it('triggers one-shot camera switch (C), vehicle reset (R), and vehicle toggle (E) once per press', () => {
    const input = new InputManager();

    expect(input.consumeCameraSwitch()).toBe(false);
    input.setKeyStateForTest('KeyC', true);
    expect(input.consumeCameraSwitch()).toBe(true);
    expect(input.consumeCameraSwitch()).toBe(false);

    expect(input.consumeVehicleReset()).toBe(false);
    input.setKeyStateForTest('KeyR', true);
    expect(input.consumeVehicleReset()).toBe(true);
    expect(input.consumeVehicleReset()).toBe(false);

    expect(input.consumeVehicleToggle()).toBe(false);
    input.setKeyStateForTest('KeyE', true);
    expect(input.consumeVehicleToggle()).toBe(true);
    expect(input.consumeVehicleToggle()).toBe(false);
  });

  it('maps WASD and Shift into CharacterInputState', () => {
    const input = new InputManager();
    input.setKeyStateForTest('KeyW', true);
    input.setKeyStateForTest('KeyD', true);
    input.setKeyStateForTest('ShiftLeft', true);

    expect(input.getCharacterInput()).toEqual({
      forward: 1,
      right: 1,
      run: true,
    });
  });
});
