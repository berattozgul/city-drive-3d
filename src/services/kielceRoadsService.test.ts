import { describe, expect, it } from 'vitest';
import { classifyHighwayTag, parseOverpassRoads } from './kielceRoadsService';

describe('kielceRoadsService', () => {
  it('classifies OSM highway tags into minimap road hierarchy', () => {
    expect(classifyHighwayTag('primary')).toBe('primary');
    expect(classifyHighwayTag('secondary')).toBe('secondary');
    expect(classifyHighwayTag('pedestrian')).toBe('pedestrian');
    expect(classifyHighwayTag('residential')).toBe('residential');
  });

  it('parses Overpass road ways into KielceRoadSegment polylines', () => {
    const segments = parseOverpassRoads({
      elements: [
        { type: 'node', id: 1, lat: 50.8703, lon: 20.6275 },
        { type: 'node', id: 2, lat: 50.8708, lon: 20.6295 },
        {
          type: 'way',
          id: 501,
          nodes: [1, 2],
          tags: { highway: 'pedestrian', name: 'ul. Henryka Sienkiewicza' },
        },
      ],
    });

    expect(segments).toHaveLength(1);
    expect(segments[0]?.name).toBe('ul. Henryka Sienkiewicza');
    expect(segments[0]?.roadClass).toBe('pedestrian');
    expect(segments[0]?.points).toHaveLength(2);
  });
});
