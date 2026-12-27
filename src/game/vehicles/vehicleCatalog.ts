import type { VehiclePresetId } from '../../types/settings';
import { DEFAULT_VEHICLE_PHYSICS_CONFIG, type VehiclePhysicsConfig } from './vehiclePhysicsConfig';

export interface VehiclePreset {
  readonly id: VehiclePresetId;
  readonly name: string;
  readonly category: string;
  readonly description: string;
  readonly paintHex: string;
  readonly bodyScale: { readonly x: number; readonly y: number; readonly z: number };
  readonly stats: {
    readonly topSpeedKmh: number;
    readonly powerRating: number;
    readonly handlingRating: number;
    readonly weightKg: number;
  };
  readonly physics: VehiclePhysicsConfig;
}

export const VEHICLE_CATALOG: readonly VehiclePreset[] = [
  {
    id: 'kielce-sedan',
    name: 'Kielce Touring 2.0',
    category: 'City Sedan',
    description:
      'Balanced front-biased handling tuned for tight Old Town streets and daily driving.',
    paintHex: '#c82333',
    bodyScale: { x: 1.0, y: 1.0, z: 1.0 },
    stats: {
      topSpeedKmh: 100,
      powerRating: 68,
      handlingRating: 78,
      weightKg: 1380,
    },
    physics: DEFAULT_VEHICLE_PHYSICS_CONFIG,
  },
  {
    id: 'kielce-coupe',
    name: 'Świętokrzyskie GT',
    category: 'Sport Coupe',
    description:
      'Lighter chassis, stiffer springs, and higher cornering grip for fast arterial roads.',
    paintHex: '#1d4ed8',
    bodyScale: { x: 1.02, y: 0.9, z: 0.98 },
    stats: {
      topSpeedKmh: 130,
      powerRating: 92,
      handlingRating: 94,
      weightKg: 1240,
    },
    physics: {
      ...DEFAULT_VEHICLE_PHYSICS_CONFIG,
      chassis: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.chassis,
        massKg: 1240,
        centerOfMassOffsetY: -0.26,
      },
      suspension: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.suspension,
        stiffness: 44,
        compressionDamping: 4.2,
        relaxationDamping: 5.0,
      },
      tires: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.tires,
        baseFrictionSlip: 3.1,
        baseSideFrictionStiffness: 1.65,
      },
      drivetrain: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.drivetrain,
        maxEngineForce: 7200,
        maxForwardSpeedMps: 36.1,
        serviceBrakeForce: 140,
      },
    },
  },
  {
    id: 'kielce-suv',
    name: 'Kadzielnia 4×4',
    category: 'Urban Utility',
    description: 'Longer suspension travel and planted stability across cobblestones and hills.',
    paintHex: '#64748b',
    bodyScale: { x: 1.08, y: 1.18, z: 1.04 },
    stats: {
      topSpeedKmh: 95,
      powerRating: 74,
      handlingRating: 70,
      weightKg: 1780,
    },
    physics: {
      ...DEFAULT_VEHICLE_PHYSICS_CONFIG,
      chassis: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.chassis,
        massKg: 1780,
        centerOfMassOffsetY: -0.2,
      },
      suspension: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.suspension,
        restLength: 0.42,
        maxTravel: 0.3,
        stiffness: 42,
        compressionDamping: 4.0,
        relaxationDamping: 4.8,
        maxForce: 30_000,
      },
      drivetrain: {
        ...DEFAULT_VEHICLE_PHYSICS_CONFIG.drivetrain,
        maxEngineForce: 6400,
        maxForwardSpeedMps: 26.4,
      },
    },
  },
];

export function getVehiclePreset(id: VehiclePresetId): VehiclePreset {
  return VEHICLE_CATALOG.find((v) => v.id === id) ?? VEHICLE_CATALOG[0]!;
}
