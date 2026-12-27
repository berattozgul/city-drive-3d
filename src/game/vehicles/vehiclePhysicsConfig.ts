import type { RoadSurfaceType } from '../../types/vehicle';

export interface Vec3Config {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface WheelMountConfig {
  readonly name: 'Wheel_FL' | 'Wheel_FR' | 'Wheel_RL' | 'Wheel_RR';
  readonly connectionPoint: Vec3Config;
  readonly isFront: boolean;
  readonly isDriven: boolean;
}

export interface RoadSurfaceProfile {
  readonly label: string;
  readonly gripMultiplier: number;
  readonly sideStiffnessMultiplier: number;
  readonly rollingResistance: number;
}

export interface VehiclePhysicsConfig {
  readonly chassis: {
    readonly massKg: number;
    readonly lowerHalfExtents: Vec3Config;
    readonly lowerOffsetY: number;
    readonly cabinHalfExtents: Vec3Config;
    readonly cabinOffset: Vec3Config;
    readonly centerOfMassOffsetY: number;
    readonly linearDamping: number;
    readonly angularDamping: number;
    readonly friction: number;
    readonly restitution: number;
  };
  readonly suspension: {
    readonly wheelRadius: number;
    readonly restLength: number;
    readonly maxTravel: number;
    readonly stiffness: number;
    readonly compressionDamping: number;
    readonly relaxationDamping: number;
    readonly maxForce: number;
  };
  readonly tires: {
    readonly baseFrictionSlip: number;
    readonly baseSideFrictionStiffness: number;
    readonly handbrakeRearFrictionSlip: number;
  };
  readonly drivetrain: {
    readonly maxEngineForce: number;
    readonly maxReverseForce: number;
    readonly serviceBrakeForce: number;
    readonly handbrakeForce: number;
    readonly maxForwardSpeedMps: number;
    readonly maxReverseSpeedMps: number;
    readonly coastDragAccel: number;
    readonly aeroDragCoeff: number;
  };
  readonly steering: {
    readonly maxSteerAngleDeg: number;
    readonly responseRate: number;
    readonly speedSensitivity: number;
  };
  readonly wheels: readonly WheelMountConfig[];
}

export const ROAD_SURFACE_PROFILES: Readonly<Record<RoadSurfaceType, RoadSurfaceProfile>> = {
  asphalt: {
    label: 'Dry Asphalt',
    gripMultiplier: 1.0,
    sideStiffnessMultiplier: 1.0,
    rollingResistance: 0.9,
  },
  cobblestone: {
    label: 'Rynek Cobblestone',
    gripMultiplier: 0.84,
    sideStiffnessMultiplier: 0.88,
    rollingResistance: 1.35,
  },
  wet: {
    label: 'Wet Road',
    gripMultiplier: 0.68,
    sideStiffnessMultiplier: 0.72,
    rollingResistance: 1.05,
  },
};

/**
 * Tunable sedan dynamics parameters for Rapier DynamicRayCastVehicleController.
 * Calibrated for a 1380 kg European compact sedan (4.4 m x 1.86 m x 1.44 m)
 * with low center of mass for realistic city cornering without artificial flipping.
 */
export const DEFAULT_VEHICLE_PHYSICS_CONFIG: VehiclePhysicsConfig = {
  chassis: {
    massKg: 1380,
    lowerHalfExtents: { x: 0.92, y: 0.28, z: 2.18 },
    lowerOffsetY: 0.58,
    cabinHalfExtents: { x: 0.76, y: 0.26, z: 1.06 },
    cabinOffset: { x: 0, y: 1.12, z: 0.12 },
    centerOfMassOffsetY: -0.22,
    linearDamping: 0.12,
    angularDamping: 0.75,
    friction: 0.4,
    restitution: 0.08,
  },
  suspension: {
    wheelRadius: 0.33,
    restLength: 0.36,
    maxTravel: 0.24,
    stiffness: 36,
    compressionDamping: 3.6,
    relaxationDamping: 4.4,
    maxForce: 24_000,
  },
  tires: {
    baseFrictionSlip: 2.5,
    baseSideFrictionStiffness: 1.35,
    handbrakeRearFrictionSlip: 0.6,
  },
  drivetrain: {
    maxEngineForce: 5600,
    maxReverseForce: 3400,
    serviceBrakeForce: 115,
    handbrakeForce: 165,
    maxForwardSpeedMps: 27.8, // ~100 km/h
    maxReverseSpeedMps: 8.3, // ~30 km/h
    coastDragAccel: 1.3,
    aeroDragCoeff: 0.008,
  },
  steering: {
    maxSteerAngleDeg: 32,
    responseRate: 7.5,
    speedSensitivity: 0.08,
  },
  wheels: [
    {
      name: 'Wheel_FL',
      connectionPoint: { x: -0.9, y: 0.62, z: -1.36 },
      isFront: true,
      isDriven: true,
    },
    {
      name: 'Wheel_FR',
      connectionPoint: { x: 0.9, y: 0.62, z: -1.36 },
      isFront: true,
      isDriven: true,
    },
    {
      name: 'Wheel_RL',
      connectionPoint: { x: -0.9, y: 0.62, z: 1.36 },
      isFront: false,
      isDriven: true,
    },
    {
      name: 'Wheel_RR',
      connectionPoint: { x: 0.9, y: 0.62, z: 1.36 },
      isFront: false,
      isDriven: true,
    },
  ],
};
