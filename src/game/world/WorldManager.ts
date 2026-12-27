import * as THREE from 'three';
import type { GameConfig } from '../../types/config';
import type { SimulationSystem } from '../../types/simulation';
import { configureCesium, wgs84ToCesiumCartesian } from '../../services/cesiumConfig';
import { CoordinateSystem } from './CoordinateSystem';

/**
 * Owns static environment lighting, reference ground plane, coordinate transforms,
 * and future spatial chunk loading (GUGiK NMT 1m terrain, LoD2 buildings, OSM roads).
 */
export class WorldManager implements SimulationSystem {
  public readonly name = 'WorldManager';

  private readonly scene: THREE.Scene;
  private readonly config: GameConfig;
  private readonly coordinates: CoordinateSystem;
  private readonly worldGroup: THREE.Group;
  private cesiumConfigured = false;

  constructor(scene: THREE.Scene, config: GameConfig) {
    this.scene = scene;
    this.config = config;
    this.coordinates = new CoordinateSystem(config.world.origin);
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'KielceWorldRoot';
  }

  public getCoordinateSystem(): CoordinateSystem {
    return this.coordinates;
  }

  public isCesiumConfigured(): boolean {
    return this.cesiumConfigured;
  }

  public initialize(): void {
    this.cesiumConfigured = configureCesium(this.config.cesiumIonToken);
    // Verify CesiumJS WGS84 Cartesian3 transform is available for geospatial alignment.
    wgs84ToCesiumCartesian(this.config.world.origin);

    this.scene.background = new THREE.Color(0x9ec5e8);
    this.scene.fog = new THREE.FogExp2(0x9ec5e8, 0.0012);

    const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x4b5563, 0.85);
    hemiLight.position.set(0, 120, 0);
    this.worldGroup.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff7e6, 1.35);
    sunLight.position.set(80, 140, 60);
    sunLight.castShadow = this.config.render.shadowsEnabled;
    sunLight.shadow.mapSize.set(this.config.render.shadowMapSize, this.config.render.shadowMapSize);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 400;
    const extent = 120;
    sunLight.shadow.camera.left = -extent;
    sunLight.shadow.camera.right = extent;
    sunLight.shadow.camera.top = extent;
    sunLight.shadow.camera.bottom = -extent;
    this.worldGroup.add(sunLight);

    // Reference ground plane (~900m x 800m matching Central Kielce test area)
    const groundGeometry = new THREE.PlaneGeometry(900, 800);
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x3f4a3c,
      roughness: 0.92,
      metalness: 0.0,
    });
    const groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = this.config.render.shadowsEnabled;
    groundMesh.name = 'KielceReferenceGround';
    this.worldGroup.add(groundMesh);

    const gridHelper = new THREE.GridHelper(400, 40, 0x1e293b, 0x64748b);
    gridHelper.position.y = 0.05;
    this.worldGroup.add(gridHelper);

    const markerGeometry = new THREE.CylinderGeometry(1.5, 1.5, 6, 16);
    const markerMaterial = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.4,
      metalness: 0.2,
    });
    const originMarker = new THREE.Mesh(markerGeometry, markerMaterial);
    originMarker.position.set(0, 3, 0);
    originMarker.castShadow = this.config.render.shadowsEnabled;
    originMarker.name = 'KielceRynekOriginMarker';
    this.worldGroup.add(originMarker);

    this.scene.add(this.worldGroup);
  }

  public update(_deltaTimeSeconds: number): void {
    // Future phases: load/unload 250m x 250m static chunks around the active camera/player.
  }

  public dispose(): void {
    this.worldGroup.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        if (Array.isArray(object.material)) {
          object.material.forEach((mat) => mat.dispose());
        } else {
          object.material.dispose();
        }
      }
    });
    this.scene.remove(this.worldGroup);
  }
}
