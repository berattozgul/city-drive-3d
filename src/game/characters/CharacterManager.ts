import type { SimulationSystem } from '../../types/simulation';

/**
 * Owns on-foot player character controller, animation state machine, and vehicle transitions.
 * Gameplay logic will be implemented in the Character Exploration phase.
 */
export class CharacterManager implements SimulationSystem {
  public readonly name = 'CharacterManager';

  private active = false;

  public initialize(): void {
    this.active = false;
  }

  public isActive(): boolean {
    return this.active;
  }

  public update(_deltaTimeSeconds: number): void {
    // Reserved for pedestrian movement & animations.
  }

  public dispose(): void {
    this.active = false;
  }
}
