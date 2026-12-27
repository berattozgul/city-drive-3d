import type { SimulationSystem } from '../../types/simulation';

export interface VehicleEntry {
  readonly id: string;
  readonly displayName: string;
}

/**
 * Owns vehicle spawning, wheel/suspension synchronization, and vehicle entry/exit state.
 * Gameplay logic will be implemented in the Vehicle Systems phase.
 */
export class VehicleManager implements SimulationSystem {
  public readonly name = 'VehicleManager';

  private readonly vehicles = new Map<string, VehicleEntry>();

  public initialize(): void {
    // No vehicles spawned during Phase 2 initialization.
  }

  public getVehicleCount(): number {
    return this.vehicles.size;
  }

  public update(_deltaTimeSeconds: number): void {
    // Reserved for vehicle physics & visual updates.
  }

  public dispose(): void {
    this.vehicles.clear();
  }
}
