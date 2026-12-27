import {
  CesiumTerrainProvider,
  Credit,
  EllipsoidTerrainProvider,
  ImageryLayer,
  OpenStreetMapImageryProvider,
  Terrain,
  UrlTemplateImageryProvider,
  type ImageryProvider,
} from 'cesium';
import type { ImageryLayerId, MapProviderId, TerrainSourceStatus } from '../types/map';

export interface ImageryProviderResult {
  readonly layer: ImageryLayer;
  readonly provider: ImageryProvider;
  readonly id: ImageryLayerId;
}

export interface TerrainConfigResult {
  readonly terrain: Terrain | null;
  readonly fallbackProvider: EllipsoidTerrainProvider;
  readonly source: TerrainSourceStatus;
  readonly warning: string | null;
}

/**
 * Creates a CORS-safe, license-compliant Cesium imagery layer for Kielce.
 * - 'osm': OpenStreetMap Standard Tiles (ODbL 1.0, max zoom 19)
 * - 'satellite': Esri World Imagery aerial tiles (CORS-enabled CDN, max zoom 19)
 */
export function createImageryLayer(layerId: ImageryLayerId): ImageryProviderResult {
  if (layerId === 'satellite') {
    const provider = new UrlTemplateImageryProvider({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maximumLevel: 19,
      credit: new Credit(
        'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
      ),
    });

    return {
      layer: new ImageryLayer(provider),
      provider,
      id: 'satellite',
    };
  }

  const provider = new OpenStreetMapImageryProvider({
    url: 'https://tile.openstreetmap.org/',
    maximumLevel: 19,
    credit: new Credit('© OpenStreetMap contributors (ODbL 1.0)'),
  });

  return {
    layer: new ImageryLayer(provider),
    provider,
    id: 'osm',
  };
}

/**
 * Resolves terrain according to the configured map provider and available credentials.
 * Never throws on missing tokens — gracefully degrades to ellipsoid terrain with a warning.
 */
export function resolveTerrainConfig(
  providerId: MapProviderId,
  cesiumIonToken: string | null,
  customTerrainUrl: string | null,
): TerrainConfigResult {
  const fallbackProvider = new EllipsoidTerrainProvider();

  if (customTerrainUrl) {
    return {
      terrain: new Terrain(CesiumTerrainProvider.fromUrl(customTerrainUrl)),
      fallbackProvider,
      source: 'custom-url',
      warning: null,
    };
  }

  if (providerId === 'cesium-ion') {
    if (!cesiumIonToken) {
      return {
        terrain: null,
        fallbackProvider,
        source: 'ellipsoid',
        warning:
          'Cesium ion requires an access token. Paste your free token in the Debug Panel or set VITE_CESIUM_ION_TOKEN in .env.',
      };
    }

    return {
      terrain: Terrain.fromWorldTerrain({ requestVertexNormals: true }),
      fallbackProvider,
      source: 'cesium-world-terrain',
      warning: null,
    };
  }

  return {
    terrain: null,
    fallbackProvider,
    source: 'ellipsoid',
    warning: null,
  };
}
