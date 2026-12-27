import type * as THREE from 'three';

export interface PerformanceSnapshot {
  readonly fps: number;
  readonly avgFrameMs: number;
  readonly p95FrameMs: number;
  readonly physicsMs: number;
  readonly renderMs: number;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly jsHeapMb: number | null;
}

interface ChromeMemoryInfo {
  readonly usedJSHeapSize: number;
}

/**
 * Low-overhead rolling-window CPU, GPU (WebGLRenderer.info), and JS heap profiler.
 * Uses fixed-size typed ring buffers to avoid per-frame GC allocations.
 */
export class PerformanceMonitor {
  private readonly windowSize = 60;
  private readonly frameSamples: Float32Array;
  private sampleIndex = 0;
  private sampleCount = 0;
  private lastPhysicsMs = 0;
  private lastRenderMs = 0;

  constructor() {
    this.frameSamples = new Float32Array(this.windowSize);
  }

  public recordFrame(frameMs: number): void {
    this.frameSamples[this.sampleIndex] = frameMs;
    this.sampleIndex = (this.sampleIndex + 1) % this.windowSize;
    if (this.sampleCount < this.windowSize) {
      this.sampleCount += 1;
    }
  }

  public recordPhysicsTime(ms: number): void {
    this.lastPhysicsMs = ms;
  }

  public recordRenderTime(ms: number): void {
    this.lastRenderMs = ms;
  }

  public getSnapshot(renderer: THREE.WebGLRenderer): PerformanceSnapshot {
    let sum = 0;
    const sorted: number[] = [];
    for (let i = 0; i < this.sampleCount; i += 1) {
      const val = this.frameSamples[i] ?? 16.67;
      sum += val;
      sorted.push(val);
    }

    const avgFrameMs = this.sampleCount > 0 ? sum / this.sampleCount : 16.67;
    const fps = avgFrameMs > 0 ? Math.round(1000 / avgFrameMs) : 0;

    sorted.sort((a, b) => a - b);
    const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    const p95FrameMs = sorted[p95Idx] ?? avgFrameMs;

    const perfWithMem = performance as Performance & { readonly memory?: ChromeMemoryInfo };
    const jsHeapMb = perfWithMem.memory
      ? Number((perfWithMem.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1))
      : null;

    return {
      fps,
      avgFrameMs: Number(avgFrameMs.toFixed(1)),
      p95FrameMs: Number(p95FrameMs.toFixed(1)),
      physicsMs: Number(this.lastPhysicsMs.toFixed(2)),
      renderMs: Number(this.lastRenderMs.toFixed(2)),
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      jsHeapMb,
    };
  }
}
