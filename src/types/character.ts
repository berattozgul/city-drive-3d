export type PlayerControlMode = 'driving' | 'walking';

export type CharacterAnimationState = 'idle' | 'walk' | 'run';

export interface CharacterInputState {
  readonly forward: number;
  readonly right: number;
  readonly run: boolean;
}

export interface MouseLookDelta {
  readonly dx: number;
  readonly dy: number;
}

export interface CharacterTelemetry {
  readonly active: boolean;
  readonly animationState: CharacterAnimationState;
  readonly speedMps: number;
  readonly grounded: boolean;
  readonly distanceToVehicleMeters: number;
  readonly canEnterVehicle: boolean;
  readonly positionEnu: { readonly x: number; readonly y: number; readonly z: number };
}
