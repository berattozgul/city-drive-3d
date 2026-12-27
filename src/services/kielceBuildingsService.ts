import type { BoundingBoxWgs84 } from '../types/geo';
import type { KielceBuildingFeature, KielceBuildingsResult } from '../types/map';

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

interface GeoJsonFeature {
  readonly id?: string | number;
  readonly properties?: Readonly<Record<string, string | number | undefined>>;
  readonly geometry?: {
    readonly type: string;
    readonly coordinates: unknown;
  };
}

interface GeoJsonFeatureCollection {
  readonly type: 'FeatureCollection';
  readonly features: readonly GeoJsonFeature[];
}

const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';
const FALLBACK_GEOJSON_URL = '/data/buildings/kielce-fallback.geojson';
const DEFAULT_FLOOR_HEIGHT_M = 3.2;

const OSM_NAMED_COLORS: Readonly<Record<string, string>> = {
  white: '#f1efe9',
  cream: '#efe6d0',
  beige: '#e5d8be',
  ivory: '#f0ead6',
  yellow: '#e6c97a',
  ochre: '#d4a65a',
  orange: '#d99562',
  terracotta: '#b86246',
  red: '#a84c3e',
  brick: '#9e5340',
  brown: '#7e5a44',
  tan: '#cfb694',
  grey: '#b8bec4',
  gray: '#b8bec4',
  lightgrey: '#d3d7dc',
  lightgray: '#d3d7dc',
  darkgrey: '#646b73',
  darkgray: '#646b73',
  black: '#2f353d',
  green: '#8fa68a',
  blue: '#8aa4bc',
  pink: '#d9b5ae',
  salmon: '#d6a08b',
  copper: '#5e8c78',
};

const buildingsCache = new Map<string, KielceBuildingsResult>();

export function buildBoundsCacheKey(bounds: BoundingBoxWgs84): string {
  return [
    bounds.south.toFixed(4),
    bounds.west.toFixed(4),
    bounds.north.toFixed(4),
    bounds.east.toFixed(4),
  ].join(',');
}

/**
 * Normalizes OSM color tags (hex codes or common color words) into valid CSS hex strings.
 */
export function normalizeOsmColor(raw: string | undefined): string | null {
  if (!raw) {
    return null;
  }
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (/^#[0-9a-f]{6}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^#[0-9a-f]{3}$/.test(cleaned)) {
    const r = cleaned[1];
    const g = cleaned[2];
    const b = cleaned[3];
    if (r && g && b) {
      return `#${r}${r}${g}${g}${b}${b}`;
    }
  }
  return OSM_NAMED_COLORS[cleaned] ?? null;
}

/**
 * Estimates building height and floor count from OSM tags without assuming
 * every building has explicit 3D height data.
 */
export function resolveBuildingHeight(tags: Readonly<Record<string, string>> | undefined): {
  readonly heightMeters: number;
  readonly levels: number;
  readonly hasMeasuredHeight: boolean;
} {
  if (!tags) {
    return { heightMeters: 9.6, levels: 3, hasMeasuredHeight: false };
  }

  const rawLevels = tags['building:levels'];
  const parsedLevels = rawLevels ? Number.parseFloat(rawLevels) : Number.NaN;
  const validLevels =
    Number.isFinite(parsedLevels) && parsedLevels > 0 && parsedLevels < 80
      ? Math.max(1, Math.round(parsedLevels))
      : null;

  const rawHeight = tags.height ?? tags['building:height'];
  if (rawHeight) {
    const parsed = Number.parseFloat(rawHeight.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 1 && parsed < 250) {
      return {
        heightMeters: parsed,
        levels: validLevels ?? Math.max(1, Math.round(parsed / DEFAULT_FLOOR_HEIGHT_M)),
        hasMeasuredHeight: true,
      };
    }
  }

  if (validLevels !== null) {
    return {
      heightMeters: Math.max(validLevels * DEFAULT_FLOOR_HEIGHT_M, 3.5),
      levels: validLevels,
      hasMeasuredHeight: true,
    };
  }

  const buildingType = tags.building ?? 'yes';
  switch (buildingType) {
    case 'church':
    case 'cathedral':
      return { heightMeters: 22, levels: 5, hasMeasuredHeight: false };
    case 'apartments':
    case 'commercial':
    case 'office':
      return { heightMeters: 14, levels: 4, hasMeasuredHeight: false };
    case 'house':
    case 'detached':
    case 'residential':
      return { heightMeters: 8.5, levels: 2, hasMeasuredHeight: false };
    case 'garage':
    case 'shed':
    case 'kiosk':
      return { heightMeters: 3.5, levels: 1, hasMeasuredHeight: false };
    default:
      return { heightMeters: 10.5, levels: 3, hasMeasuredHeight: false };
  }
}

export function parseOverpassBuildings(data: OverpassResponse): readonly KielceBuildingFeature[] {
  const nodeMap = new Map<number, { readonly lon: number; readonly lat: number }>();

  for (const el of data.elements) {
    if (el.type === 'node') {
      nodeMap.set(el.id, { lon: el.lon, lat: el.lat });
    }
  }

  const features: KielceBuildingFeature[] = [];

  for (const el of data.elements) {
    if (el.type !== 'way' || el.nodes.length < 4) {
      continue;
    }

    const ringDegrees: number[] = [];
    for (const nodeId of el.nodes) {
      const pt = nodeMap.get(nodeId);
      if (pt) {
        ringDegrees.push(pt.lon, pt.lat);
      }
    }

    if (ringDegrees.length < 8) {
      continue;
    }

    const { heightMeters, levels, hasMeasuredHeight } = resolveBuildingHeight(el.tags);
    features.push({
      id: `osm-way-${el.id}`,
      name: el.tags?.name ?? null,
      buildingType: el.tags?.building ?? 'yes',
      heightMeters,
      levels,
      hasMeasuredHeight,
      wallColor: normalizeOsmColor(el.tags?.['building:colour'] ?? el.tags?.colour),
      wallMaterial: el.tags?.['building:material']?.toLowerCase() ?? null,
      roofColor: normalizeOsmColor(el.tags?.['roof:colour']),
      roofMaterial: el.tags?.['roof:material']?.toLowerCase() ?? null,
      roofShape: el.tags?.['roof:shape']?.toLowerCase() ?? null,
      ringDegrees,
    });
  }

  return features;
}

async function loadLocalFallbackBuildings(
  bounds: BoundingBoxWgs84,
  warning: string,
): Promise<KielceBuildingsResult> {
  try {
    const response = await fetch(FALLBACK_GEOJSON_URL, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const geojson = (await response.json()) as GeoJsonFeatureCollection;
    const features: KielceBuildingFeature[] = [];

    for (const feature of geojson.features) {
      if (feature.geometry?.type !== 'Polygon') {
        continue;
      }
      const rings = feature.geometry.coordinates as number[][][];
      const outerRing = rings[0];
      if (!outerRing || outerRing.length < 4) {
        continue;
      }

      const ringDegrees: number[] = [];
      for (const coord of outerRing) {
        const lon = coord[0];
        const lat = coord[1];
        if (typeof lon === 'number' && typeof lat === 'number') {
          ringDegrees.push(lon, lat);
        }
      }

      const rawHeight = Number(feature.properties?.height ?? 12);
      const heightMeters = Number.isFinite(rawHeight) ? rawHeight : 12;
      const rawLevels = Number(feature.properties?.levels ?? Math.round(heightMeters / 3.2));

      features.push({
        id: String(feature.id ?? `fallback-${features.length}`),
        name: typeof feature.properties?.name === 'string' ? feature.properties.name : null,
        buildingType:
          typeof feature.properties?.building === 'string' ? feature.properties.building : 'yes',
        heightMeters,
        levels: Number.isFinite(rawLevels) ? Math.max(1, rawLevels) : 3,
        hasMeasuredHeight: false,
        wallColor:
          typeof feature.properties?.wallColor === 'string'
            ? normalizeOsmColor(feature.properties.wallColor)
            : null,
        wallMaterial:
          typeof feature.properties?.wallMaterial === 'string'
            ? feature.properties.wallMaterial
            : null,
        roofColor:
          typeof feature.properties?.roofColor === 'string'
            ? normalizeOsmColor(feature.properties.roofColor)
            : null,
        roofMaterial:
          typeof feature.properties?.roofMaterial === 'string'
            ? feature.properties.roofMaterial
            : null,
        roofShape:
          typeof feature.properties?.roofShape === 'string' ? feature.properties.roofShape : null,
        ringDegrees,
      });
    }

    return {
      source: 'local-fallback',
      features,
      bounds,
      warning,
    };
  } catch {
    return {
      source: 'unavailable',
      features: [],
      bounds,
      warning: `${warning} Local fallback building dataset could not be loaded.`,
    };
  }
}

/**
 * Loads OpenStreetMap 3D buildings for the configured Kielce bounding box via Overpass API,
 * falling back to local static Kielce landmark footprints if offline or rate-limited.
 */
export async function fetchKielceBuildings(
  bounds: BoundingBoxWgs84,
  signal?: AbortSignal,
): Promise<KielceBuildingsResult> {
  const cacheKey = buildBoundsCacheKey(bounds);
  const cached = buildingsCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const query = `[out:json][timeout:12];(way["building"](${bounds.south},${bounds.west},${bounds.north},${bounds.east}););(._;>;);out body;`;
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 14_000);

  const onExternalAbort = (): void => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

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
      throw new Error(`Overpass API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as OverpassResponse;
    const features = parseOverpassBuildings(data);

    if (features.length === 0) {
      return await loadLocalFallbackBuildings(
        bounds,
        'No OSM buildings returned for this bounding area; displaying local Kielce landmark fallback.',
      );
    }

    const result: KielceBuildingsResult = {
      source: 'osm-overpass',
      features,
      bounds,
      warning: null,
    };
    buildingsCache.set(cacheKey, result);
    return result;
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    const reason = error instanceof Error ? error.message : 'Network error';
    return loadLocalFallbackBuildings(
      bounds,
      `Live OSM Overpass building load failed (${reason}). Showing local Kielce landmark fallback.`,
    );
  } finally {
    globalThis.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export function clearBuildingsCache(): void {
  buildingsCache.clear();
}
