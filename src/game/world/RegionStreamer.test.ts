import { describe, expect, it } from 'vitest';
import { RegionStreamer } from './RegionStreamer';

describe('RegionStreamer', () => {
  it('loads a 3x3 ring (9 regions) around origin on initial focus', () => {
    const streamer = new RegionStreamer(250, 1, 2);
    const delta = streamer.updateFocus(0, 0);

    expect(delta.loaded).toHaveLength(9);
    expect(delta.unloaded).toHaveLength(0);
    expect(delta.activeCount).toBe(9);
  });

  it('returns no delta when moving within the same region', () => {
    const streamer = new RegionStreamer(250, 1, 2);
    streamer.updateFocus(10, 10);
    const delta = streamer.updateFocus(120, 80);

    expect(delta.loaded).toHaveLength(0);
    expect(delta.unloaded).toHaveLength(0);
  });

  it('loads new ahead regions and unloads distant behind regions when driving far', () => {
    const streamer = new RegionStreamer(250, 1, 2);
    streamer.updateFocus(0, 0);

    // Move 4 chunks east (~1000m)
    const delta = streamer.updateFocus(1050, 0);
    expect(delta.loaded.length).toBeGreaterThan(0);
    expect(delta.unloaded.length).toBe(9);
    expect(delta.activeCount).toBe(9);
  });
});
