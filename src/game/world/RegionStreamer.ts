export interface RegionCoord {
  readonly cx: number;
  readonly cz: number;
  readonly key: string;
}

export interface RegionDelta {
  readonly loaded: readonly RegionCoord[];
  readonly unloaded: readonly RegionCoord[];
  readonly activeCount: number;
}

/**
 * Spatial 2D chunk streamer partitioning Kielce's local ENU world into fixed metric tiles.
 * Loads nearby chunks within loadRadius and unloads distant chunks beyond unloadRadius
 * to bound both physics collider count and GPU memory.
 */
export class RegionStreamer {
  private readonly chunkSizeMeters: number;
  private readonly loadRadius: number;
  private readonly unloadRadius: number;
  private readonly activeRegions = new Map<string, RegionCoord>();
  private lastCenterKey: string | null = null;

  constructor(chunkSizeMeters = 250, loadRadius = 1, unloadRadius = 2) {
    this.chunkSizeMeters = chunkSizeMeters;
    this.loadRadius = loadRadius;
    this.unloadRadius = Math.max(unloadRadius, loadRadius);
  }

  public worldToRegion(xMeters: number, zMeters: number): RegionCoord {
    const cx = Math.floor(xMeters / this.chunkSizeMeters);
    const cz = Math.floor(zMeters / this.chunkSizeMeters);
    return { cx, cz, key: `${cx}:${cz}` };
  }

  public getActiveKeys(): readonly string[] {
    return Array.from(this.activeRegions.keys());
  }

  public getActiveCount(): number {
    return this.activeRegions.size;
  }

  /**
   * Evaluates which regions should load or unload around (xMeters, zMeters).
   * Returns empty loaded/unloaded arrays on frames where the player stays inside the same chunk.
   */
  public updateFocus(xMeters: number, zMeters: number, force = false): RegionDelta {
    const center = this.worldToRegion(xMeters, zMeters);
    if (!force && center.key === this.lastCenterKey) {
      return { loaded: [], unloaded: [], activeCount: this.activeRegions.size };
    }
    this.lastCenterKey = center.key;

    const loaded: RegionCoord[] = [];
    const unloaded: RegionCoord[] = [];

    for (let dx = -this.loadRadius; dx <= this.loadRadius; dx += 1) {
      for (let dz = -this.loadRadius; dz <= this.loadRadius; dz += 1) {
        const cx = center.cx + dx;
        const cz = center.cz + dz;
        const key = `${cx}:${cz}`;
        if (!this.activeRegions.has(key)) {
          const coord: RegionCoord = { cx, cz, key };
          this.activeRegions.set(key, coord);
          loaded.push(coord);
        }
      }
    }

    for (const [key, region] of this.activeRegions.entries()) {
      const dist = Math.max(Math.abs(region.cx - center.cx), Math.abs(region.cz - center.cz));
      if (dist > this.unloadRadius) {
        this.activeRegions.delete(key);
        unloaded.push(region);
      }
    }

    return { loaded, unloaded, activeCount: this.activeRegions.size };
  }

  public reset(): void {
    this.activeRegions.clear();
    this.lastCenterKey = null;
  }
}
