import * as THREE from 'three';
import type { PhysicsManager } from './PhysicsManager';

/**
 * Renders Rapier.js collider wireframes (vehicle chassis, ground plane, obstacles,
 * and Kielce building colliders) directly into the Three.js scene for physics debugging.
 */
export class PhysicsDebugRenderer {
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.LineBasicMaterial;
  private readonly lineSegments: THREE.LineSegments;
  private visible = false;

  constructor(scene: THREE.Scene) {
    this.geometry = new THREE.BufferGeometry();
    this.material = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    this.lineSegments = new THREE.LineSegments(this.geometry, this.material);
    this.lineSegments.name = 'RapierPhysicsDebugLines';
    this.lineSegments.frustumCulled = false;
    this.lineSegments.visible = false;
    scene.add(this.lineSegments);
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.lineSegments.visible = visible;
  }

  public update(physicsManager: PhysicsManager): void {
    if (!this.visible || !physicsManager.isReady()) {
      return;
    }

    const buffers = physicsManager.getDebugRenderBuffers();
    if (!buffers || buffers.vertices.length === 0) {
      return;
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(buffers.vertices, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 4));
    this.geometry.computeBoundingSphere();
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.lineSegments);
    this.geometry.dispose();
    this.material.dispose();
  }
}
