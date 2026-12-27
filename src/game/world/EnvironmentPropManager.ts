import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/config';

interface PropPlacement {
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly yaw: number;
}

/**
 * Renders repeated Kielce urban environment props (streetlights & park trees)
 * using GPU Instancing (THREE.InstancedMesh) + distance-based visibility culling.
 *
 * Reduces ~160 repeated environment objects from 300+ draw calls down to 3 draw calls total.
 */
export class EnvironmentPropManager {
  private readonly scene: THREE.Scene;
  private readonly rootGroup: THREE.Group;

  private readonly treePlacements: PropPlacement[] = [];
  private readonly lampPlacements: PropPlacement[] = [];

  private readonly trunkMesh: THREE.InstancedMesh;
  private readonly crownMesh: THREE.InstancedMesh;
  private readonly lampPostMesh: THREE.InstancedMesh;

  private maxVisibleDistanceMeters = 360;
  private groundElevationY = 0;
  private lastCullX = Infinity;
  private lastCullZ = Infinity;

  private readonly dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'KielceInstancedProps';

    this.generateKielcePropLayout();

    // Shared geometries & materials for GPU instancing (3 draw calls total)
    const trunkGeom = new THREE.CylinderGeometry(0.18, 0.24, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
    this.trunkMesh = new THREE.InstancedMesh(trunkGeom, trunkMat, this.treePlacements.length);
    this.trunkMesh.frustumCulled = false;

    const crownGeom = new THREE.ConeGeometry(1.75, 4.2, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x3a6b43, roughness: 0.85 });
    this.crownMesh = new THREE.InstancedMesh(crownGeom, crownMat, this.treePlacements.length);
    this.crownMesh.frustumCulled = false;

    const lampGeom = new THREE.CylinderGeometry(0.08, 0.12, 6.0, 6);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.55,
      metalness: 0.65,
    });
    this.lampPostMesh = new THREE.InstancedMesh(lampGeom, lampMat, this.lampPlacements.length);
    this.lampPostMesh.frustumCulled = false;

    this.rootGroup.add(this.trunkMesh, this.crownMesh, this.lampPostMesh);
    this.scene.add(this.rootGroup);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.maxVisibleDistanceMeters = quality === 'low' ? 160 : quality === 'medium' ? 280 : 420;
    this.lastCullX = Infinity;
  }

  public setGroundElevation(yMeters: number): void {
    if (Math.abs(yMeters - this.groundElevationY) > 0.05) {
      this.groundElevationY = yMeters;
      this.lastCullX = Infinity;
    }
  }

  /**
   * Distance-based visibility & LOD culling: only writes visible instances within
   * maxVisibleDistanceMeters of the active player/camera, triggered every >= 15 m of travel.
   */
  public updateVisibility(focusX: number, focusZ: number): void {
    const dx = focusX - this.lastCullX;
    const dz = focusZ - this.lastCullZ;
    if (dx * dx + dz * dz < 225) {
      return;
    }
    this.lastCullX = focusX;
    this.lastCullZ = focusZ;

    const maxDistSq = this.maxVisibleDistanceMeters * this.maxVisibleDistanceMeters;
    const yBase = this.groundElevationY;

    let visibleTrees = 0;
    for (const p of this.treePlacements) {
      const distSq = (p.x - focusX) * (p.x - focusX) + (p.z - focusZ) * (p.z - focusZ);
      if (distSq > maxDistSq) continue;

      this.dummy.position.set(p.x, yBase + 1.1 * p.scale, p.z);
      this.dummy.rotation.set(0, p.yaw, 0);
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      this.trunkMesh.setMatrixAt(visibleTrees, this.dummy.matrix);

      this.dummy.position.set(p.x, yBase + 3.8 * p.scale, p.z);
      this.dummy.updateMatrix();
      this.crownMesh.setMatrixAt(visibleTrees, this.dummy.matrix);

      visibleTrees += 1;
    }
    this.trunkMesh.count = visibleTrees;
    this.crownMesh.count = visibleTrees;
    this.trunkMesh.instanceMatrix.needsUpdate = true;
    this.crownMesh.instanceMatrix.needsUpdate = true;

    let visibleLamps = 0;
    for (const p of this.lampPlacements) {
      const distSq = (p.x - focusX) * (p.x - focusX) + (p.z - focusZ) * (p.z - focusZ);
      if (distSq > maxDistSq) continue;

      this.dummy.position.set(p.x, yBase + 3.0, p.z);
      this.dummy.rotation.set(0, p.yaw, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.lampPostMesh.setMatrixAt(visibleLamps, this.dummy.matrix);
      visibleLamps += 1;
    }
    this.lampPostMesh.count = visibleLamps;
    this.lampPostMesh.instanceMatrix.needsUpdate = true;
  }

  private generateKielcePropLayout(): void {
    // Park Miejski (west-southwest of Rynek: x in [-340, -140], z in [90, 290])
    for (let i = 0; i < 95; i += 1) {
      const rx = ((i * 73) % 190) - 335;
      const rz = ((i * 137) % 190) + 95;
      this.treePlacements.push({
        x: rx,
        z: rz,
        scale: 0.85 + ((i * 29) % 45) / 100,
        yaw: (i * 1.1) % (Math.PI * 2),
      });
    }

    // Streetlights lining central ul. Sienkiewicza & arterial approaches (safe offset from spawn)
    for (let i = 0; i < 60; i += 1) {
      const t = (i / 60) * 520 - 240;
      const side = i % 2 === 0 ? 1 : -1;
      const x = t;
      const z = -95 + t * 0.28 + side * 8;
      if (Math.hypot(x - 18, z - 28) < 16) continue;
      this.lampPlacements.push({ x, z, scale: 1, yaw: 0 });
    }
  }

  public dispose(): void {
    this.trunkMesh.geometry.dispose();
    (this.trunkMesh.material as THREE.Material).dispose();
    this.crownMesh.geometry.dispose();
    (this.crownMesh.material as THREE.Material).dispose();
    this.lampPostMesh.geometry.dispose();
    (this.lampPostMesh.material as THREE.Material).dispose();
    this.scene.remove(this.rootGroup);
  }
}
