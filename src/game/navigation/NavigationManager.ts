import type { SimulationSystem } from '../../types/simulation';

/**
 * Reserved for road-graph routing, minimap waypoints, and Kielce POI navigation.
 */
export class NavigationManager implements SimulationSystem {
  public readonly name = 'NavigationManager';

  public initialize(): void {
    // Road graph loading will be wired in the World & Roads phase.
  }

  public update(_deltaTimeSeconds: number): void {
    // Reserved for route progress tracking.
  }

  public dispose(): void {
    // Nothing to release in Phase 2.
  }
}
