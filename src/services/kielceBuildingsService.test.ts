import { describe, expect, it } from 'vitest';
import {
  normalizeOsmColor,
  parseOverpassBuildings,
  resolveBuildingHeight,
} from './kielceBuildingsService';

describe('kielceBuildingsService', () => {
  it('resolves explicit height and building:levels tags accurately', () => {
    expect(resolveBuildingHeight({ height: '18.5' })).toEqual({
      heightMeters: 18.5,
      levels: 6,
      hasMeasuredHeight: true,
    });

    const levelsResult = resolveBuildingHeight({ 'building:levels': '4' });
    expect(levelsResult.hasMeasuredHeight).toBe(true);
    expect(levelsResult.levels).toBe(4);
    expect(levelsResult.heightMeters).toBeCloseTo(12.8, 4);
  });

  it('estimates realistic fallback height when OSM building lacks 3D height tags', () => {
    const cathedral = resolveBuildingHeight({ building: 'cathedral' });
    expect(cathedral.hasMeasuredHeight).toBe(false);
    expect(cathedral.heightMeters).toBeGreaterThan(15);

    const generic = resolveBuildingHeight({ building: 'yes' });
    expect(generic.hasMeasuredHeight).toBe(false);
    expect(generic.heightMeters).toBeGreaterThan(5);
  });

  it('normalizes OSM hex and named color tags safely', () => {
    expect(normalizeOsmColor('#E6C97A')).toBe('#e6c97a');
    expect(normalizeOsmColor('#abc')).toBe('#aabbcc');
    expect(normalizeOsmColor('terracotta')).toBe('#b86246');
    expect(normalizeOsmColor('not-a-color')).toBeNull();
  });

  it('parses Overpass node/way payload with real OSM wall/roof tags', () => {
    const features = parseOverpassBuildings({
      elements: [
        { type: 'node', id: 1, lat: 50.8701, lon: 20.6267 },
        { type: 'node', id: 2, lat: 50.8701, lon: 20.6272 },
        { type: 'node', id: 3, lat: 50.8705, lon: 20.6272 },
        { type: 'node', id: 4, lat: 50.8705, lon: 20.6267 },
        {
          type: 'way',
          id: 99,
          nodes: [1, 2, 3, 4, 1],
          tags: {
            building: 'public',
            name: 'Ratusz',
            'building:levels': '3',
            'building:colour': 'cream',
            'building:material': 'plaster',
            'roof:colour': 'terracotta',
            'roof:material': 'roof_tiles',
            'roof:shape': 'hipped',
          },
        },
      ],
    });

    expect(features).toHaveLength(1);
    const first = features[0];
    expect(first?.name).toBe('Ratusz');
    expect(first?.levels).toBe(3);
    expect(first?.wallColor).toBe('#efe6d0');
    expect(first?.wallMaterial).toBe('plaster');
    expect(first?.roofColor).toBe('#b86246');
    expect(first?.roofMaterial).toBe('roof_tiles');
    expect(first?.roofShape).toBe('hipped');
    expect(first?.ringDegrees).toHaveLength(10);
  });
});
