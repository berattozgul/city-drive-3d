import type { BoundingBoxWgs84 } from '../types/geo';

export type RoadClass = 'primary' | 'secondary' | 'residential' | 'pedestrian';

export interface KielceRoadSegment {
  readonly id: string;
  readonly name: string | null;
  readonly roadClass: RoadClass;
  /** Array of [lon, lat] pairs in WGS84 degrees */
  readonly points: readonly (readonly [number, number])[];
}

interface OverpassNode {
  readonly type: 'node';
  readonly id: number;
  readonly lat: number;
  readonly lon: number;
}

interface OverpassWay {
  readonly type: 'way';
  readonly id: number;
  readonly nodes: readonly number[];
  readonly tags?: Readonly<Record<string, string>>;
}

interface OverpassResponse {
  readonly elements: readonly (OverpassNode | OverpassWay)[];
}

interface GeoJsonRoadFeature {
  readonly id?: string | number;
  readonly properties?: Readonly<Record<string, string | undefined>>;
  readonly geometry?: {
    readonly type: string;
    readonly coordinates: readonly (readonly [number, number])[];
  };
}

interface GeoJsonRoadCollection {
  readonly type: 'FeatureCollection';
  readonly features: readonly GeoJsonRoadFeature[];
}

const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';
const FALLBACK_ROADS_URL = '/data/roads/kielce-roads-fallback.geojson';

const roadsCache = new Map<string, readonly KielceRoadSegment[]>();

export function classifyHighwayTag(highway: string | undefined): RoadClass {
  switch (highway) {
    case 'motorway':
    case 'trunk':
    case 'primary':
    case 'primary_link':
      return 'primary';
    case 'secondary':
    case 'secondary_link':
    case 'tertiary':
    case 'tertiary_link':
      return 'secondary';
    case 'pedestrian':
    case 'footway':
    case 'living_street':
      return 'pedestrian';
    default:
      return 'residential';
  }
}

export function parseOverpassRoads(data: OverpassResponse): readonly KielceRoadSegment[] {
  const nodes = new Map<number, readonly [number, number]>();
  for (const el of data.elements) {
    if (el.type === 'node') {
      nodes.set(el.id, [el.lon, el.lat]);
    }
  }

  const segments: KielceRoadSegment[] = [];
  for (const el of data.elements) {
    if (el.type !== 'way' || el.nodes.length < 2) continue;
    const pts: (readonly [number, number])[] = [];
    for (const nodeId of el.nodes) {
      const pt = nodes.get(nodeId);
      if (pt) pts.push(pt);
    }
    if (pts.length < 2) continue;

    segments.push({
      id: `road-${el.id}`,
      name: el.tags?.name ?? null,
      roadClass: classifyHighwayTag(el.tags?.highway),
      points: pts,
    });
  }

  return segments;
}

async function loadFallbackRoads(): Promise<readonly KielceRoadSegment[]> {
  try {
    const res = await fetch(FALLBACK_ROADS_URL, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const data = (await res.json()) as GeoJsonRoadCollection;
    const segments: KielceRoadSegment[] = [];
    for (const f of data.features) {
      if (f.geometry?.type !== 'LineString' || f.geometry.coordinates.length < 2) continue;
      segments.push({
        id: String(f.id ?? `fallback-road-${segments.length}`),
        name: f.properties?.name ?? null,
        roadClass: classifyHighwayTag(f.properties?.highway),
        points: f.geometry.coordinates,
      });
    }
    return segments;
  } catch {
    return [];
  }
}

/**
 * Loads real OpenStreetMap road geometry for the Kielce minimap,
 * falling back cleanly to local static Kielce road data if offline.
 */
export async function fetchKielceRoads(
  bounds: BoundingBoxWgs84,
): Promise<readonly KielceRoadSegment[]> {
  const key = `${bounds.south.toFixed(4)},${bounds.west.toFixed(4)},${bounds.north.toFixed(4)},${bounds.east.toFixed(4)}`;
  const cached = roadsCache.get(key);
  if (cached) {
    return cached;
  }

  const query = `[out:json][timeout:10];(way["highway"~"^(primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|service)$"](${bounds.south},${bounds.west},${bounds.north},${bounds.east}););(._;>;);out body;`;
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(OVERPASS_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as OverpassResponse;
    const segments = parseOverpassRoads(data);
    if (segments.length > 0) {
      roadsCache.set(key, segments);
      return segments;
    }
    return await loadFallbackRoads();
  } catch {
    return loadFallbackRoads();
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
