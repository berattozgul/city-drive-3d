import type { CharacterInputState, MouseLookDelta } from '../../types/character';
import type { SimulationSystem } from '../../types/simulation';
import type { VehicleInputState } from '../../types/vehicle';

/**
 * Centralized keyboard and mouse input manager decoupled from rendering and physics.
 * Ignores key presses when typing inside form inputs and ignores mouse drags over HUD controls.
 */
export class InputManager implements SimulationSystem {
  public readonly name = 'InputManager';

  private readonly pressedKeys = new Set<string>();
  private pendingCameraSwitch = false;
  private pendingVehicleReset = false;
  private pendingVehicleToggle = false;

  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private accumMouseDx = 0;
  private accumMouseDy = 0;

  private attached = false;
  private readonly onKeyActivity: (() => void) | undefined;

  constructor(onKeyActivity?: () => void) {
    this.onKeyActivity = onKeyActivity;
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private isUiControlTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) {
      return false;
    }
    return target.closest('aside, nav, section, button, input, label, form') !== null;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isEditableTarget(event.target)) {
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault();
    }

    if (!event.repeat) {
      if (event.code === 'KeyC') {
        this.pendingCameraSwitch = true;
      } else if (event.code === 'KeyR') {
        this.pendingVehicleReset = true;
      } else if (event.code === 'KeyE') {
        this.pendingVehicleToggle = true;
      }
    }

    this.pressedKeys.add(event.code);
    this.onKeyActivity?.();
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.code);
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    if (this.isUiControlTarget(event.target)) {
      return;
    }
    if (event.button === 0 || event.button === 2) {
      this.isMouseDragging = true;
      this.lastMouseX = event.clientX;
      this.lastMouseY = event.clientY;
    }
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (document.pointerLockElement !== null) {
      this.accumMouseDx += event.movementX;
      this.accumMouseDy += event.movementY;
      return;
    }

    if (!this.isMouseDragging) {
      return;
    }

    const dx = event.clientX - this.lastMouseX;
    const dy = event.clientY - this.lastMouseY;
    this.lastMouseX = event.clientX;
    this.lastMouseY = event.clientY;
    this.accumMouseDx += dx;
    this.accumMouseDy += dy;
  };

  private readonly handleMouseUp = (): void => {
    this.isMouseDragging = false;
  };

  private readonly handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.isMouseDragging = false;
  };

  public initialize(): void {
    if (this.attached || typeof window === 'undefined') {
      return;
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('blur', this.handleWindowBlur);
    this.attached = true;
  }

  public isKeyPressed(code: string): boolean {
    return this.pressedKeys.has(code);
  }

  public getPressedKeyCount(): number {
    return this.pressedKeys.size;
  }

  public getVehicleInput(): VehicleInputState {
    const throttle = this.isKeyPressed('KeyW') || this.isKeyPressed('ArrowUp') ? 1 : 0;
    const brakeReverse = this.isKeyPressed('KeyS') || this.isKeyPressed('ArrowDown') ? 1 : 0;
    const left = this.isKeyPressed('KeyA') || this.isKeyPressed('ArrowLeft') ? 1 : 0;
    const right = this.isKeyPressed('KeyD') || this.isKeyPressed('ArrowRight') ? 1 : 0;
    const handbrake = this.isKeyPressed('Space');

    return {
      throttle,
      brakeReverse,
      steer: left - right,
      handbrake,
    };
  }

  public getCharacterInput(): CharacterInputState {
    const forward =
      (this.isKeyPressed('KeyW') || this.isKeyPressed('ArrowUp') ? 1 : 0) -
      (this.isKeyPressed('KeyS') || this.isKeyPressed('ArrowDown') ? 1 : 0);
    const right =
      (this.isKeyPressed('KeyD') || this.isKeyPressed('ArrowRight') ? 1 : 0) -
      (this.isKeyPressed('KeyA') || this.isKeyPressed('ArrowLeft') ? 1 : 0);
    const run = this.isKeyPressed('ShiftLeft') || this.isKeyPressed('ShiftRight');

    return { forward, right, run };
  }

  public consumeMouseLookDelta(): MouseLookDelta {
    const delta: MouseLookDelta = {
      dx: this.accumMouseDx,
      dy: this.accumMouseDy,
    };
    this.accumMouseDx = 0;
    this.accumMouseDy = 0;
    return delta;
  }

  public consumeCameraSwitch(): boolean {
    if (!this.pendingCameraSwitch) {
      return false;
    }
    this.pendingCameraSwitch = false;
    return true;
  }

  public consumeVehicleReset(): boolean {
    if (!this.pendingVehicleReset) {
      return false;
    }
    this.pendingVehicleReset = false;
    return true;
  }

  public consumeVehicleToggle(): boolean {
    if (!this.pendingVehicleToggle) {
      return false;
    }
    this.pendingVehicleToggle = false;
    return true;
  }

  public setKeyStateForTest(code: string, pressed: boolean): void {
    if (pressed) {
      if (!this.pressedKeys.has(code)) {
        if (code === 'KeyC') this.pendingCameraSwitch = true;
        if (code === 'KeyR') this.pendingVehicleReset = true;
        if (code === 'KeyE') this.pendingVehicleToggle = true;
      }
      this.pressedKeys.add(code);
    } else {
      this.pressedKeys.delete(code);
    }
  }

  public update(_deltaTimeSeconds: number): void {
    // Keyboard & mouse state are event-driven.
  }

  public dispose(): void {
    if (this.attached && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('mousedown', this.handleMouseDown);
      window.removeEventListener('mousemove', this.handleMouseMove);
      window.removeEventListener('mouseup', this.handleMouseUp);
      window.removeEventListener('blur', this.handleWindowBlur);
    }
    this.attached = false;
    this.isMouseDragging = false;
    this.pressedKeys.clear();
    this.pendingCameraSwitch = false;
    this.pendingVehicleReset = false;
    this.pendingVehicleToggle = false;
    this.accumMouseDx = 0;
    this.accumMouseDy = 0;
  }
}
