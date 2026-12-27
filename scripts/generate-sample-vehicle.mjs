/**
 * Generates a clean, real-world-scale binary glTF 2.0 (.glb) sample sedan vehicle
 * at public/assets/vehicles/sample-sedan.glb.
 *
 * Conventions:
 * - Metric scale: 1 unit = 1 meter (4.40 m long x 1.86 m wide x 1.44 m tall)
 * - Right-handed Y-up (+Y up, -Z forward / North, +X right / East)
 * - Origin (0, 0, 0) sits flush at ground level beneath the wheel contact patch
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Minimal FileReader polyfill for GLTFExporter binary mode in Node.js
if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class NodeFileReader {
    constructor() {
      this.result = null;
      this.onloadend = null;
      this.onload = null;
    }

    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buffer) => {
        this.result = buffer;
        if (this.onload) this.onload({ target: this });
        if (this.onloadend) this.onloadend({ target: this });
      });
    }

    readAsDataURL(blob) {
      blob.arrayBuffer().then((buffer) => {
        const base64 = Buffer.from(buffer).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${base64}`;
        if (this.onload) this.onload({ target: this });
        if (this.onloadend) this.onloadend({ target: this });
      });
    }
  };
}

function buildSampleSedan() {
  const vehicle = new THREE.Group();
  vehicle.name = 'KielceSampleSedan';

  const paintMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.55,
  });
  const cabinGlassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.12,
    metalness: 0.75,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.7,
    metalness: 0.15,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.25,
    metalness: 0.85,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.7,
    roughness: 0.25,
  });

  // Lower body chassis (length 4.4m along Z, width 1.84m along X, height 0.58m)
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.56, 4.36), paintMat);
  lowerBody.position.set(0, 0.58, 0);
  lowerBody.name = 'ChassisBody';
  vehicle.add(lowerBody);

  // Front & rear bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.16), trimMat);
  frontBumper.position.set(0, 0.36, -2.18);
  vehicle.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.16), trimMat);
  rearBumper.position.set(0, 0.36, 2.18);
  vehicle.add(rearBumper);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.54, 2.15), paintMat);
  cabin.position.set(0, 1.13, 0.12);
  cabin.name = 'CabinRoof';
  vehicle.add(cabin);

  // Glass band wrapping cabin
  const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 2.02), cabinGlassMat);
  glassBand.position.set(0, 1.1, 0.12);
  glassBand.name = 'CabinGlass';
  vehicle.add(glassBand);

  // Headlights (-Z is forward / North)
  for (const side of [-0.64, 0.64]) {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headlightMat);
    headlight.position.set(side, 0.66, -2.18);
    vehicle.add(headlight);

    const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), taillightMat);
    taillight.position.set(side, 0.68, 2.18);
    vehicle.add(taillight);
  }

  // 4 wheels (radius 0.33m, width 0.24m)
  const wheelRadius = 0.33;
  const wheelPositions = [
    { name: 'Wheel_FL', x: -0.9, z: -1.36 },
    { name: 'Wheel_FR', x: 0.9, z: -1.36 },
    { name: 'Wheel_RL', x: -0.9, z: 1.36 },
    { name: 'Wheel_RR', x: 0.9, z: 1.36 },
  ];

  const tireGeom = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.24, 24);
  tireGeom.rotateZ(Math.PI / 2);
  const rimGeom = new THREE.CylinderGeometry(0.2, 0.2, 0.255, 16);
  rimGeom.rotateZ(Math.PI / 2);

  for (const wp of wheelPositions) {
    const wheelGroup = new THREE.Group();
    wheelGroup.name = wp.name;
    wheelGroup.position.set(wp.x, wheelRadius, wp.z);

    const tire = new THREE.Mesh(tireGeom, tireMat);
    const rim = new THREE.Mesh(rimGeom, rimMat);
    wheelGroup.add(tire, rim);
    vehicle.add(wheelGroup);
  }

  return vehicle;
}

async function main() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outPath = path.resolve(__dirname, '../public/assets/vehicles/sample-sedan.glb');
  await mkdir(path.dirname(outPath), { recursive: true });

  const scene = new THREE.Scene();
  scene.add(buildSampleSedan());

  const exporter = new GLTFExporter();
  const glbBuffer = await new Promise((resolve, reject) => {
    exporter.parse(
      scene,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          reject(new Error('Expected binary ArrayBuffer from GLTFExporter'));
        }
      },
      reject,
      { binary: true },
    );
  });

  await writeFile(outPath, Buffer.from(glbBuffer));
  console.log(`Generated ${outPath} (${glbBuffer.byteLength} bytes)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
