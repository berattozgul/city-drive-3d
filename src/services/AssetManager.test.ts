import { afterEach, describe, expect, it, vi } from 'vitest';
import { AssetManager } from './AssetManager';

describe('AssetManager', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads and caches JSON static data files', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const assets = new AssetManager();
    const first = await assets.loadJson<{ type: string }>('/data/roads/test.geojson');
    const second = await assets.loadJson<{ type: string }>('/data/roads/test.geojson');

    expect(first.type).toBe('FeatureCollection');
    expect(second).toBe(first);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(assets.getLoadedCount()).toBe(1);

    assets.dispose();
    expect(assets.getLoadedCount()).toBe(0);
  });
});
