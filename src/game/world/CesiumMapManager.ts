import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Cesium3DTileset,
  Color,
  createGooglePhotorealistic3DTileset,
  createOsmBuildingsAsync,
  CustomDataSource,
  Entity,
  HeadingPitchRange,
  HeightReference,
  Math as CesiumMath,
  Matrix4,
  PolygonHierarchy,
  Rectangle,
  Viewer,
} from 'cesium';
import {
  createBuildingFacadeMaterial,
  createBuildingRoofMaterial,
  hasPitchedRoofSilhouette,
} from '../../services/buildingMaterials';
import { configureCesium } from '../../services/cesiumConfig';
import { clearBuildingsCache, fetchKielceBuildings } from '../../services/kielceBuildingsService';
import { createImageryLayer, resolveTerrainConfig } from '../../services/mapProviders';
import type { GameConfig, GraphicsQuality } from '../../types/config';
import type { BoundingBoxWgs84 } from '../../types/geo';
import type {
  BuildingSourceStatus,
  CameraBookmark,
  ImageryLayerId,
  KielceBuildingFeature,
  MapErrorInfo,
  MapLoadingState,
  MapProviderId,
  MapTelemetry,
  TerrainSourceStatus,
} from '../../types/map';
import { KIELCE_CAMERA_BOOKMARKS } from './kielceBookmarks';

export type MapTelemetryListener = (telemetry: MapTelemetry) => void;
export type MapLoadingListener = (loading: MapLoadingState) => void;
export type MapErrorListener = (error: MapErrorInfo | null) => void;

/**
 * Manages the CesiumJS 3D Kielce map outside of React.
 * Handles configurable map providers, imagery fallback, terrain, 3D buildings,
 * smooth camera navigation, configurable Kielce bounding area, and live telemetry.
 */
export class CesiumMapManager {
  private readonly container: HTMLElement;
  private readonly config: GameConfig;

  private viewer: Viewer | null = null;
  private osmTileset: Cesium3DTileset | null = null;
  private extrudedBuildingsSource: CustomDataSource | null = null;
  private boundsEntity: Entity | null = null;

  private activeProvider: MapProviderId;
  private activeImagery: ImageryLayerId;
  private runtimeIonToken: string | null;
  private terrainSource: TerrainSourceStatus = 'ellipsoid';
  private buildingSource: BuildingSourceStatus = 'loading';
  private buildingCount = 0;
  private buildingsVisible = true;
  private boundsVisible: boolean;
  private constrainToBounds: boolean;
  private activeBounds: BoundingBoxWgs84;
  private pendingTiles = 0;
  private isInitialLoading = true;
  private buildingsLoading = true;
  private isDisposed = false;

  private buildingsAbortController: AbortController | null = null;
  private removeTileProgressListener: (() => void) | null = null;
  private removeCameraChangedListener: (() => void) | null = null;
  private removeImageryErrorListener: (() => void) | null = null;

  private readonly telemetryListeners = new Set<MapTelemetryListener>();
  private readonly loadingListeners = new Set<MapLoadingListener>();
  private readonly errorListeners = new Set<MapErrorListener>();
  private readonly terrainChangedListeners = new Set<() => void>();
  private readonly buildingsLoadedListeners = new Set<
    (features: readonly KielceBuildingFeature[]) => void
  >();
  private lastLoadedBuildings: readonly KielceBuildingFeature[] = [];

  constructor(container: HTMLElement, config: GameConfig) {
    this.container = container;
    this.config = config;
    this.activeProvider = config.map.provider;
    this.activeImagery = config.map.imageryLayer;
    this.runtimeIonToken = config.cesiumIonToken;
    this.boundsVisible = config.map.showBoundsOverlay;
    this.constrainToBounds = config.map.constrainCameraToBounds;
    this.activeBounds = config.world.testAreaBounds;
  }

  public subscribeTelemetry(listener: MapTelemetryListener): () => void {
    this.telemetryListeners.add(listener);
    return () => this.telemetryListeners.delete(listener);
  }

  public subscribeLoading(listener: MapLoadingListener): () => void {
    this.loadingListeners.add(listener);
    return () => this.loadingListeners.delete(listener);
  }

  public subscribeError(listener: MapErrorListener): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  public subscribeTerrainChanged(listener: () => void): () => void {
    this.terrainChangedListeners.add(listener);
    return () => this.terrainChangedListeners.delete(listener);
  }

  public subscribeBuildingsLoaded(
    listener: (features: readonly KielceBuildingFeature[]) => void,
  ): () => void {
    this.buildingsLoadedListeners.add(listener);
    if (this.lastLoadedBuildings.length > 0) {
      listener(this.lastLoadedBuildings);
    }
    return () => this.buildingsLoadedListeners.delete(listener);
  }

  public getViewer(): Viewer | null {
    return this.viewer;
  }

  public async initialize(): Promise<void> {
    if (this.isDisposed || this.viewer) {
      return;
    }

    this.emitLoading('Configuring CesiumJS & Kielce map provider...', 15);
    configureCesium(this.runtimeIonToken);

    try {
      const imagerySetup = createImageryLayer(this.activeImagery);
      const terrainSetup = resolveTerrainConfig(
        this.activeProvider,
        this.runtimeIonToken,
        this.config.map.customTerrainUrl,
      );
      if (
        (this.activeProvider === 'cesium-ion' || this.activeProvider === 'photorealistic-3d') &&
        !this.runtimeIonToken
      ) {
        this.activeProvider = 'open-data';
      }
      this.terrainSource = terrainSetup.source;

      const viewer = new Viewer(this.container, {
        baseLayer: imagerySetup.layer,
        ...(terrainSetup.terrain
          ? { terrain: terrainSetup.terrain }
          : { terrainProvider: terrainSetup.fallbackProvider }),
        animation: false,
        timeline: false,
        geocoder: false,
        homeButton: false,
        sceneModePicker: false,
        baseLayerPicker: false,
        navigationHelpButton: false,
        fullscreenButton: false,
        selectionIndicator: false,
        infoBox: false,
        shadows: false,
        msaaSamples: this.config.render.quality === 'low' ? 1 : 2,
        requestRenderMode: true,
        maximumRenderTimeChange: Infinity,
      });

      this.viewer = viewer;

      // Optimize initial map loading & runtime memory footprint
      viewer.scene.globe.maximumScreenSpaceError = this.config.render.quality === 'low' ? 3 : 2;
      viewer.scene.globe.tileCacheSize = 200;
      viewer.scene.globe.preloadSiblings = false;
      viewer.scene.globe.depthTestAgainstTerrain = terrainSetup.source !== 'ellipsoid';
      if (viewer.scene.skyAtmosphere) {
        viewer.scene.skyAtmosphere.show = true;
      }

      // Configure smooth navigation, zoom, tilt, and rotation controls
      const controller = viewer.scene.screenSpaceCameraController;
      controller.enableRotate = true;
      controller.enableTranslate = true;
      controller.enableZoom = true;
      controller.enableTilt = true;
      controller.enableLook = true;
      controller.enableCollisionDetection = true;
      controller.minimumZoomDistance = this.config.map.minZoomMeters;
      controller.maximumZoomDistance = this.config.map.maxZoomMeters;
      controller.inertiaSpin = 0.88;
      controller.inertiaTranslate = 0.88;
      controller.inertiaZoom = 0.85;

      this.attachImageryErrorHandler(imagerySetup.provider.errorEvent);

      if (terrainSetup.warning) {
        this.emitError({
          code: 'MISSING_ION_TOKEN',
          message: terrainSetup.warning,
          recoverable: true,
        });
      }

      this.removeTileProgressListener = viewer.scene.globe.tileLoadProgressEvent.addEventListener(
        (queueLength: number) => {
          this.pendingTiles = queueLength;
          if (this.isInitialLoading && queueLength === 0) {
            this.isInitialLoading = false;
            this.emitLoading('Kielce map ready', 100);
          }
          this.emitTelemetry();
        },
      );

      viewer.camera.percentageChanged = 0.01;
      this.removeCameraChangedListener = viewer.camera.changed.addEventListener(() => {
        // Only clamp camera altitude/bounds in free-orbit map mode; never fight VehicleCameraRig
        if (this.constrainToBounds && viewer.scene.screenSpaceCameraController.enableInputs) {
          this.enforceCameraBounds();
        }
        this.emitTelemetry();
      });

      this.renderBoundsOverlay();
      this.positionInitialCamera();

      this.emitLoading('Loading Kielce 3D buildings...', 60);
      await this.loadBuildingsLayer();

      if (this.isDisposed) {
        return;
      }

      this.isInitialLoading = false;
      this.emitLoading('Kielce 3D map ready', 100);
      this.emitTelemetry();
      viewer.scene.requestRender();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to initialize CesiumJS';
      this.isInitialLoading = false;
      this.buildingsLoading = false;
      this.emitError({
        code: 'INIT_ERROR',
        message,
        recoverable: false,
      });
      this.emitLoading('Map initialization failed', 0);
    }
  }

  public async setCesiumIonToken(token: string): Promise<void> {
    const trimmed = token.trim();
    this.runtimeIonToken = trimmed.length > 0 ? trimmed : null;
    configureCesium(this.runtimeIonToken);
    if (this.runtimeIonToken) {
      await this.setProvider('cesium-ion');
    } else {
      await this.setProvider('open-data');
    }
  }

  public async setProvider(providerId: MapProviderId): Promise<void> {
    if (!this.viewer || this.isDisposed) {
      return;
    }

    this.emitError(null);

    if (
      (providerId === 'cesium-ion' || providerId === 'photorealistic-3d') &&
      !this.runtimeIonToken
    ) {
      this.activeProvider = 'open-data';
      this.emitError({
        code: 'MISSING_ION_TOKEN',
        message:
          'Cesium ion requires an access token. Paste your free token in the Debug Panel (from ion.cesium.com/tokens) or set VITE_CESIUM_ION_TOKEN in .env.',
        recoverable: true,
      });
      this.emitTelemetry();
      return;
    }

    this.activeProvider = providerId;
    this.viewer.scene.globe.show = providerId !== 'photorealistic-3d';

    const terrainSetup = resolveTerrainConfig(
      providerId === 'photorealistic-3d' ? 'cesium-ion' : providerId,
      this.runtimeIonToken,
      this.config.map.customTerrainUrl,
    );
    this.terrainSource = terrainSetup.source;

    if (terrainSetup.terrain) {
      terrainSetup.terrain.errorEvent.addEventListener(() => {
        if (this.isDisposed || !this.viewer) {
          return;
        }
        this.activeProvider = 'open-data';
        this.terrainSource = 'ellipsoid';
        this.viewer.terrainProvider = terrainSetup.fallbackProvider;
        this.viewer.scene.globe.depthTestAgainstTerrain = false;
        this.emitError({
          code: 'TERRAIN_ERROR',
          message:
            'Cesium ion terrain failed to load (check that your token is valid). Reverted to Open Data mode.',
          recoverable: true,
        });
        this.emitTelemetry();
      });
      this.viewer.scene.setTerrain(terrainSetup.terrain);
      this.viewer.scene.globe.depthTestAgainstTerrain = true;
    } else {
      this.viewer.terrainProvider = terrainSetup.fallbackProvider;
      this.viewer.scene.globe.depthTestAgainstTerrain = false;
    }

    await this.loadBuildingsLayer();
    for (const listener of this.terrainChangedListeners) {
      listener();
    }
    this.emitTelemetry();
    this.viewer.scene.requestRender();
  }

  public setImageryLayer(layerId: ImageryLayerId): void {
    if (!this.viewer || this.isDisposed || this.activeImagery === layerId) {
      return;
    }

    this.activeImagery = layerId;
    this.emitError(null);

    const imagerySetup = createImageryLayer(layerId);
    this.viewer.imageryLayers.removeAll(true);
    this.viewer.imageryLayers.add(imagerySetup.layer);
    this.attachImageryErrorHandler(imagerySetup.provider.errorEvent);
    this.emitTelemetry();
    this.viewer.scene.requestRender();
  }

  public setBuildingsVisible(visible: boolean): void {
    this.buildingsVisible = visible;
    if (this.osmTileset) {
      this.osmTileset.show = visible;
    }
    if (this.extrudedBuildingsSource) {
      this.extrudedBuildingsSource.show = visible;
    }
    this.emitTelemetry();
    this.viewer?.scene.requestRender();
  }

  public applyGraphicsQuality(quality: GraphicsQuality): void {
    if (!this.viewer || this.viewer.isDestroyed()) {
      return;
    }
    this.viewer.scene.globe.maximumScreenSpaceError =
      quality === 'low' ? 3.5 : quality === 'medium' ? 2.5 : 1.8;
    this.viewer.scene.globe.tileCacheSize =
      quality === 'low' ? 100 : quality === 'medium' ? 160 : 220;
    if (this.osmTileset) {
      this.osmTileset.maximumScreenSpaceError =
        quality === 'low' ? 24 : quality === 'medium' ? 16 : 10;
    }
    this.viewer.scene.requestRender();
  }

  public setBoundsVisible(visible: boolean): void {
    this.boundsVisible = visible;
    if (this.boundsEntity) {
      this.boundsEntity.show = visible;
    }
    this.emitTelemetry();
    this.viewer?.scene.requestRender();
  }

  public setConstrainToBounds(constrain: boolean): void {
    this.constrainToBounds = constrain;
    if (constrain) {
      this.enforceCameraBounds();
    }
    this.emitTelemetry();
  }

  public async retryBuildingsLoad(): Promise<void> {
    clearBuildingsCache();
    this.emitError(null);
    await this.loadBuildingsLayer();
  }

  public flyToBookmark(bookmark: CameraBookmark): void {
    if (!this.viewer || this.isDisposed) {
      return;
    }

    const center = Cartesian3.fromDegrees(
      bookmark.target.longitude,
      bookmark.target.latitude,
      this.terrainSource === 'ellipsoid' ? 0 : bookmark.target.elevationMeters,
    );

    this.viewer.camera.flyToBoundingSphere(new BoundingSphere(center, 15), {
      offset: new HeadingPitchRange(
        CesiumMath.toRadians(bookmark.headingDegrees),
        CesiumMath.toRadians(bookmark.pitchDegrees),
        bookmark.rangeMeters,
      ),
      duration: 1.2,
    });
  }

  public resetView(): void {
    const defaultBookmark = KIELCE_CAMERA_BOOKMARKS[0];
    if (defaultBookmark) {
      this.flyToBookmark(defaultBookmark);
    }
  }

  public zoomByFactor(factor: number): void {
    if (!this.viewer || this.isDisposed) {
      return;
    }
    const altitude = this.viewer.camera.positionCartographic.height;
    const step = Math.max(altitude * 0.25, 25);
    if (factor > 0) {
      this.viewer.camera.zoomIn(step);
    } else {
      this.viewer.camera.zoomOut(step);
    }
    this.viewer.scene.requestRender();
    this.emitTelemetry();
  }

  public rotateHeadingDegrees(deltaDegrees: number): void {
    if (!this.viewer || this.isDisposed) {
      return;
    }
    const target = this.getCameraLookTarget();
    const range = Cartesian3.distance(this.viewer.camera.position, target);
    const nextHeading = this.viewer.camera.heading + CesiumMath.toRadians(deltaDegrees);
    const currentPitch = this.viewer.camera.pitch;

    this.viewer.camera.lookAt(target, new HeadingPitchRange(nextHeading, currentPitch, range));
    this.viewer.camera.lookAtTransform(Matrix4.IDENTITY);
    this.viewer.scene.requestRender();
    this.emitTelemetry();
  }

  public tiltPitchDegrees(deltaDegrees: number): void {
    if (!this.viewer || this.isDisposed) {
      return;
    }
    const nextPitchRad = CesiumMath.clamp(
      this.viewer.camera.pitch + CesiumMath.toRadians(deltaDegrees),
      CesiumMath.toRadians(-85),
      CesiumMath.toRadians(-12),
    );
    this.viewer.camera.setView({
      destination: this.viewer.camera.position.clone(),
      orientation: {
        heading: this.viewer.camera.heading,
        pitch: nextPitchRad,
        roll: 0,
      },
    });
    this.viewer.scene.requestRender();
    this.emitTelemetry();
  }

  private getCameraLookTarget(): Cartesian3 {
    const fallback = Cartesian3.fromDegrees(
      this.config.world.origin.longitude,
      this.config.world.origin.latitude,
      0,
    );
    if (!this.viewer) {
      return fallback;
    }
    const centerScreen = this.viewer.camera.getPickRay(
      new Cartesian2(
        this.viewer.scene.canvas.clientWidth / 2,
        this.viewer.scene.canvas.clientHeight / 2,
      ),
    );
    if (!centerScreen) {
      return fallback;
    }
    return this.viewer.scene.globe.pick(centerScreen, this.viewer.scene) ?? fallback;
  }

  private positionInitialCamera(): void {
    if (!this.viewer) {
      return;
    }
    const rynek = KIELCE_CAMERA_BOOKMARKS[0];
    if (!rynek) {
      return;
    }
    const target = Cartesian3.fromDegrees(rynek.target.longitude, rynek.target.latitude, 0);
    this.viewer.camera.lookAt(
      target,
      new HeadingPitchRange(
        CesiumMath.toRadians(rynek.headingDegrees),
        CesiumMath.toRadians(rynek.pitchDegrees),
        rynek.rangeMeters,
      ),
    );
    // Unlock lookAt transform so user has full free pan/rotate/zoom immediately
    this.viewer.camera.lookAtTransform(Matrix4.IDENTITY);
  }

  private renderBoundsOverlay(): void {
    if (!this.viewer) {
      return;
    }
    if (this.boundsEntity) {
      this.viewer.entities.remove(this.boundsEntity);
    }

    const { west, south, east, north } = this.activeBounds;
    this.boundsEntity = this.viewer.entities.add({
      name: 'Kielce Test Area Boundary',
      show: this.boundsVisible,
      rectangle: {
        coordinates: Rectangle.fromDegrees(west, south, east, north),
        fill: true,
        material: Color.fromCssColorString('#38bdf8').withAlpha(0.06),
        outline: true,
        outlineColor: Color.fromCssColorString('#38bdf8').withAlpha(0.85),
        outlineWidth: 2,
        height: 1,
      },
    });
  }

  private enforceCameraBounds(): void {
    if (!this.viewer) {
      return;
    }
    const carto = this.viewer.camera.positionCartographic;
    const lat = CesiumMath.toDegrees(carto.latitude);
    const lon = CesiumMath.toDegrees(carto.longitude);

    // Allow a small margin around the active Kielce test bbox so angled views of edges work smoothly
    const margin = 0.008;
    const clampedLat = CesiumMath.clamp(
      lat,
      this.activeBounds.south - margin,
      this.activeBounds.north + margin,
    );
    const clampedLon = CesiumMath.clamp(
      lon,
      this.activeBounds.west - margin,
      this.activeBounds.east + margin,
    );
    const clampedHeight = CesiumMath.clamp(
      carto.height,
      this.config.map.minZoomMeters,
      this.config.map.maxZoomMeters,
    );

    if (clampedLat !== lat || clampedLon !== lon || clampedHeight !== carto.height) {
      this.viewer.camera.setView({
        destination: Cartesian3.fromDegrees(clampedLon, clampedLat, clampedHeight),
        orientation: {
          heading: this.viewer.camera.heading,
          pitch: this.viewer.camera.pitch,
          roll: 0,
        },
      });
    }
  }

  private attachImageryErrorHandler(errorEvent: {
    addEventListener: (cb: (err: unknown) => void) => () => void;
  }): void {
    this.removeImageryErrorListener?.();
    let handled = false;
    this.removeImageryErrorListener = errorEvent.addEventListener(() => {
      if (handled || this.isDisposed) {
        return;
      }
      handled = true;
      if (this.activeImagery === 'satellite') {
        this.emitError({
          code: 'IMAGERY_ERROR',
          message:
            'Satellite imagery tiles could not be loaded. Automatically switched to OpenStreetMap imagery.',
          recoverable: true,
        });
        this.setImageryLayer('osm');
      } else {
        this.emitError({
          code: 'IMAGERY_ERROR',
          message: 'Map imagery tiles failed to load. Check your network connection.',
          recoverable: true,
        });
      }
    });
  }

  private async loadBuildingsLayer(): Promise<void> {
    if (!this.viewer || this.isDisposed) {
      return;
    }

    this.buildingsAbortController?.abort();
    this.buildingsAbortController = new AbortController();
    this.buildingsLoading = true;
    this.buildingSource = 'loading';
    this.emitTelemetry();

    // Clean previous building layers
    if (this.osmTileset) {
      this.viewer.scene.primitives.remove(this.osmTileset);
      this.osmTileset = null;
    }
    if (this.extrudedBuildingsSource) {
      await this.viewer.dataSources.remove(this.extrudedBuildingsSource, true);
      this.extrudedBuildingsSource = null;
    }

    // Provider path 0: Google Photorealistic 3D Tiles via Cesium ion (real-life textured mesh)
    if (this.activeProvider === 'photorealistic-3d' && this.runtimeIonToken) {
      try {
        const tileset = await createGooglePhotorealistic3DTileset(
          { onlyUsingWithGoogleGeocoder: true },
          { showCreditsOnScreen: true },
        );
        if (this.isDisposed || !this.viewer) {
          return;
        }
        tileset.show = this.buildingsVisible;
        this.viewer.scene.globe.show = false;
        this.viewer.scene.primitives.add(tileset);
        this.osmTileset = tileset;
        this.buildingSource = 'google-photorealistic';
        this.buildingCount = 0;
        this.buildingsLoading = false;
        this.emitTelemetry();
        this.viewer.scene.requestRender();
        return;
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Photorealistic 3D Tiles error';
        this.viewer.scene.globe.show = true;
        this.activeProvider = 'cesium-ion';
        this.emitError({
          code: 'BUILDINGS_ERROR',
          message: `Google Photorealistic 3D Tiles failed (${reason}). Falling back to Cesium OSM Buildings.`,
          recoverable: true,
        });
      }
    }

    this.viewer.scene.globe.show = true;

    // Provider path 1: Cesium OSM Buildings (when Cesium ion + token configured)
    if (this.activeProvider === 'cesium-ion' && this.runtimeIonToken) {
      try {
        const tileset = await createOsmBuildingsAsync();
        if (this.isDisposed || !this.viewer) {
          return;
        }
        tileset.show = this.buildingsVisible;
        this.viewer.scene.primitives.add(tileset);
        this.osmTileset = tileset;
        this.buildingSource = 'cesium-osm';
        this.buildingCount = 0;
        this.buildingsLoading = false;
        this.emitTelemetry();
        this.viewer.scene.requestRender();
        return;
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Cesium ion request failed';
        this.emitError({
          code: 'BUILDINGS_ERROR',
          message: `Cesium OSM Buildings failed (${reason}). Falling back to OpenStreetMap open-data buildings.`,
          recoverable: true,
        });
      }
    }

    // Provider path 2: Open-Data OSM extruded buildings (Overpass API + local Kielce fallback)
    try {
      const result = await fetchKielceBuildings(
        this.activeBounds,
        this.buildingsAbortController.signal,
      );
      if (this.isDisposed || !this.viewer) {
        return;
      }

      const dataSource = new CustomDataSource('kielce-osm-buildings');
      dataSource.show = this.buildingsVisible;

      const outlineColor = Color.fromCssColorString('#475569').withAlpha(0.55);

      const useTerrainHeight = this.terrainSource !== 'ellipsoid';

      for (const b of result.features) {
        const positions = Cartesian3.fromDegreesArray([...b.ringDegrees]);
        const hierarchy = new PolygonHierarchy(positions);
        const facadeMaterial = createBuildingFacadeMaterial(b);
        const roofMaterial = createBuildingRoofMaterial(b);
        const pitched = hasPitchedRoofSilhouette(b);
        const eaveHeight = pitched ? Math.max(b.heightMeters * 0.84, 3.0) : b.heightMeters;

        // Textured vertical facade walls driven by OSM material/color/levels
        dataSource.entities.add({
          id: b.id,
          name: b.name ?? `Building (${b.buildingType})`,
          polygon: {
            hierarchy,
            height: 0,
            extrudedHeight: eaveHeight,
            closeTop: false,
            heightReference: useTerrainHeight
              ? HeightReference.CLAMP_TO_GROUND
              : HeightReference.NONE,
            extrudedHeightReference: useTerrainHeight
              ? HeightReference.RELATIVE_TO_GROUND
              : HeightReference.NONE,
            material: facadeMaterial,
            outline: true,
            outlineColor,
          },
        });

        // Textured roof cap / elevated crown for pitched Kielce silhouettes
        dataSource.entities.add({
          id: `${b.id}-roof`,
          name: b.name ?? `Roof (${b.buildingType})`,
          polygon: {
            hierarchy,
            height: eaveHeight,
            extrudedHeight: pitched ? b.heightMeters : eaveHeight + 0.35,
            heightReference: useTerrainHeight
              ? HeightReference.RELATIVE_TO_GROUND
              : HeightReference.NONE,
            extrudedHeightReference: useTerrainHeight
              ? HeightReference.RELATIVE_TO_GROUND
              : HeightReference.NONE,
            material: roofMaterial,
            outline: true,
            outlineColor,
          },
        });
      }

      await this.viewer.dataSources.add(dataSource);
      this.extrudedBuildingsSource = dataSource;
      this.buildingSource = result.source;
      this.buildingCount = result.features.length;
      this.lastLoadedBuildings = result.features;
      this.buildingsLoading = false;

      for (const listener of this.buildingsLoadedListeners) {
        listener(result.features);
      }

      if (result.warning) {
        this.emitError({
          code: 'BUILDINGS_ERROR',
          message: result.warning,
          recoverable: true,
        });
      }

      this.emitTelemetry();
      this.viewer.scene.requestRender();
    } catch (error) {
      if (this.buildingsAbortController.signal.aborted || this.isDisposed) {
        return;
      }
      const message = error instanceof Error ? error.message : 'Unable to load Kielce buildings';
      this.buildingSource = 'unavailable';
      this.buildingCount = 0;
      this.buildingsLoading = false;
      this.emitError({
        code: 'BUILDINGS_ERROR',
        message,
        recoverable: true,
      });
      this.emitTelemetry();
    }
  }

  private emitLoading(stage: string, progress: number): void {
    const state: MapLoadingState = {
      isInitialLoading: this.isInitialLoading,
      pendingTiles: this.pendingTiles,
      buildingsLoading: this.buildingsLoading,
      stage,
      progress,
    };
    for (const listener of this.loadingListeners) {
      listener(state);
    }
  }

  private emitError(error: MapErrorInfo | null): void {
    for (const listener of this.errorListeners) {
      listener(error);
    }
  }

  private emitTelemetry(): void {
    if (!this.viewer || this.isDisposed) {
      return;
    }

    const carto: Cartographic = this.viewer.camera.positionCartographic;
    const latitude = CesiumMath.toDegrees(carto.latitude);
    const longitude = CesiumMath.toDegrees(carto.longitude);
    const altitudeMeters = carto.height;
    const headingDegrees = CesiumMath.toDegrees(this.viewer.camera.heading);
    const pitchDegrees = CesiumMath.toDegrees(this.viewer.camera.pitch);

    const withinBounds =
      latitude >= this.activeBounds.south &&
      latitude <= this.activeBounds.north &&
      longitude >= this.activeBounds.west &&
      longitude <= this.activeBounds.east;

    const telemetry: MapTelemetry = {
      camera: {
        latitude,
        longitude,
        altitudeMeters,
        headingDegrees,
        pitchDegrees,
      },
      provider: this.activeProvider,
      imagery: this.activeImagery,
      terrainSource: this.terrainSource,
      buildingSource: this.buildingSource,
      buildingCount: this.buildingCount,
      buildingsVisible: this.buildingsVisible,
      boundsVisible: this.boundsVisible,
      constrainToBounds: this.constrainToBounds,
      withinBounds,
      pendingTiles: this.pendingTiles,
    };

    for (const listener of this.telemetryListeners) {
      listener(telemetry);
    }
  }

  public dispose(): void {
    if (this.isDisposed) {
      return;
    }
    this.isDisposed = true;
    this.buildingsAbortController?.abort();
    this.removeTileProgressListener?.();
    this.removeCameraChangedListener?.();
    this.removeImageryErrorListener?.();

    if (this.viewer && !this.viewer.isDestroyed()) {
      this.viewer.destroy();
    }
    this.viewer = null;
    this.osmTileset = null;
    this.extrudedBuildingsSource = null;
    this.boundsEntity = null;
    this.telemetryListeners.clear();
    this.loadingListeners.clear();
    this.errorListeners.clear();
    this.terrainChangedListeners.clear();
    this.buildingsLoadedListeners.clear();
  }
}
