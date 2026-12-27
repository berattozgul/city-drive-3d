export type VehicleCameraMode = 'chase' | 'cockpit' | 'free-orbit';

export type VehicleGear = 'P' | 'R' | 'N' | 'D';

export type RoadSurfaceType = 'asphalt' | 'cobblestone' | 'wet';

export interface VehicleInputState {
  readonly throttle: number;
  readonly brakeReverse: number;
  readonly steer: number;
  readonly handbrake: boolean;
}

export interface VehicleSpecs {
  readonly maxForwardSpeedMps: number;
  readonly maxReverseSpeedMps: number;
  readonly accelerationMps2: number;
  readonly reverseAccelerationMps2: number;
  readonly brakeDecelerationMps2: number;
  readonly handbrakeDecelerationMps2: number;
  readonly rollingDragMps2: number;
  readonly aeroDragCoeff: number;
  readonly wheelbaseMeters: number;
  readonly maxSteerAngleRad: number;
  readonly steerResponseRate: number;
  readonly speedSteerSensitivity: number;
  readonly wheelRadiusMeters: number;
}

export interface VehicleTelemetry {
  readonly speedMps: number;
  readonly speedKmh: number;
  readonly gear: VehicleGear;
  readonly steeringAngleDeg: number;
  readonly handbrakeActive: boolean;
  readonly headingDegrees: number;
  readonly cameraMode: VehicleCameraMode;
  readonly wheelsInContact: number;
  readonly roadSurface: RoadSurfaceType;
  readonly physicsEngine: 'rapier3d' | 'kinematic';
  readonly positionEnu: { readonly x: number; readonly y: number; readonly z: number };
}
