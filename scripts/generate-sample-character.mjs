/**
 * Generates a metric-scale (1.76 m tall) animated humanoid binary glTF 2.0 (.glb)
 * at public/assets/characters/player-character.glb with embedded Idle, Walk, and Run AnimationClips.
 *
 * Conventions:
 * - Metric scale: 1 unit = 1 meter
 * - Right-handed Y-up (+Y up, -Z forward, +X right)
 * - Origin (0, 0, 0) sits flush at the soles of the feet
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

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

function makeEulerXQuatValues(anglesRad) {
  const values = [];
  const q = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, 0, 0);
  for (const a of anglesRad) {
    q.setFromAxisAngle(axis, a);
    values.push(q.x, q.y, q.z, q.w);
  }
  return values;
}

function buildHumanoidAndClips() {
  const root = new THREE.Group();
  root.name = 'PlayerCharacterRoot';

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  // Hips / Pelvis pivot at y = 0.92 m
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.set(0, 0.92, 0);
  root.add(hips);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.22), pantsMat);
  hips.add(pelvis);

  // Torso
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.set(0, 0.08, 0);
  hips.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.24), jacketMat);
  chest.position.set(0, 0.23, 0);
  torso.add(chest);

  // Head
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.52, 0);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), skinMat);
  skull.position.set(0, 0.14, 0);
  head.add(skull);

  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.24), hairMat);
  hair.position.set(0, 0.25, 0.01);
  head.add(hair);

  // Arms pivoted at shoulders
  const armGeom = new THREE.BoxGeometry(0.11, 0.54, 0.12);
  const handGeom = new THREE.BoxGeometry(0.09, 0.1, 0.09);

  const armL = new THREE.Group();
  armL.name = 'Arm_L';
  armL.position.set(-0.25, 0.42, 0);
  const armLMesh = new THREE.Mesh(armGeom, jacketMat);
  armLMesh.position.set(0, -0.25, 0);
  const handL = new THREE.Mesh(handGeom, skinMat);
  handL.position.set(0, -0.54, 0);
  armL.add(armLMesh, handL);
  torso.add(armL);

  const armR = new THREE.Group();
  armR.name = 'Arm_R';
  armR.position.set(0.25, 0.42, 0);
  const armRMesh = new THREE.Mesh(armGeom, jacketMat);
  armRMesh.position.set(0, -0.25, 0);
  const handR = new THREE.Mesh(handGeom, skinMat);
  handR.position.set(0, -0.54, 0);
  armR.add(armRMesh, handR);
  torso.add(armR);

  // Legs pivoted at hips
  const legGeom = new THREE.BoxGeometry(0.14, 0.78, 0.16);
  const shoeGeom = new THREE.BoxGeometry(0.15, 0.1, 0.24);

  const legL = new THREE.Group();
  legL.name = 'Leg_L';
  legL.position.set(-0.1, -0.04, 0);
  const legLMesh = new THREE.Mesh(legGeom, pantsMat);
  legLMesh.position.set(0, -0.39, 0);
  const shoeL = new THREE.Mesh(shoeGeom, shoeMat);
  shoeL.position.set(0, -0.83, -0.04);
  legL.add(legLMesh, shoeL);
  hips.add(legL);

  const legR = new THREE.Group();
  legR.name = 'Leg_R';
  legR.position.set(0.1, -0.04, 0);
  const legRMesh = new THREE.Mesh(legGeom, pantsMat);
  legRMesh.position.set(0, -0.39, 0);
  const shoeR = new THREE.Mesh(shoeGeom, shoeMat);
  shoeR.position.set(0, -0.83, -0.04);
  legR.add(legRMesh, shoeR);
  hips.add(legR);

  // --- Embedded AnimationClips ---
  // 1. Idle (2.0s subtle breathing)
  const idleTimes = [0, 1.0, 2.0];
  const idleClip = new THREE.AnimationClip('Idle', 2.0, [
    new THREE.VectorKeyframeTrack('Hips.position', idleTimes, [0, 0.92, 0, 0, 0.94, 0, 0, 0.92, 0]),
    new THREE.QuaternionKeyframeTrack(
      'Arm_L.quaternion',
      idleTimes,
      makeEulerXQuatValues([0.04, -0.03, 0.04]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Arm_R.quaternion',
      idleTimes,
      makeEulerXQuatValues([-0.04, 0.03, -0.04]),
    ),
  ]);

  // 2. Walk (0.8s smooth alternating stride)
  const walkTimes = [0, 0.2, 0.4, 0.6, 0.8];
  const walkClip = new THREE.AnimationClip('Walk', 0.8, [
    new THREE.VectorKeyframeTrack(
      'Hips.position',
      walkTimes,
      [0, 0.91, 0, 0, 0.95, 0, 0, 0.91, 0, 0, 0.95, 0, 0, 0.91, 0],
    ),
    new THREE.QuaternionKeyframeTrack(
      'Leg_L.quaternion',
      walkTimes,
      makeEulerXQuatValues([0.45, 0, -0.45, 0, 0.45]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Leg_R.quaternion',
      walkTimes,
      makeEulerXQuatValues([-0.45, 0, 0.45, 0, -0.45]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Arm_L.quaternion',
      walkTimes,
      makeEulerXQuatValues([-0.38, 0, 0.38, 0, -0.38]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Arm_R.quaternion',
      walkTimes,
      makeEulerXQuatValues([0.38, 0, -0.38, 0, 0.38]),
    ),
  ]);

  // 3. Run (0.52s energetic stride + forward torso lean)
  const runTimes = [0, 0.13, 0.26, 0.39, 0.52];
  const runClip = new THREE.AnimationClip('Run', 0.52, [
    new THREE.VectorKeyframeTrack(
      'Hips.position',
      runTimes,
      [0, 0.88, 0, 0, 0.97, 0, 0, 0.88, 0, 0, 0.97, 0, 0, 0.88, 0],
    ),
    new THREE.QuaternionKeyframeTrack(
      'Torso.quaternion',
      [0, 0.52],
      makeEulerXQuatValues([-0.18, -0.18]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Leg_L.quaternion',
      runTimes,
      makeEulerXQuatValues([0.82, 0, -0.82, 0, 0.82]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Leg_R.quaternion',
      runTimes,
      makeEulerXQuatValues([-0.82, 0, 0.82, 0, -0.82]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Arm_L.quaternion',
      runTimes,
      makeEulerXQuatValues([-0.75, 0, 0.75, 0, -0.75]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'Arm_R.quaternion',
      runTimes,
      makeEulerXQuatValues([0.75, 0, -0.75, 0, 0.75]),
    ),
  ]);

  return { root, animations: [idleClip, walkClip, runClip] };
}

async function main() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const outPath = path.resolve(__dirname, '../public/assets/characters/player-character.glb');
  await mkdir(path.dirname(outPath), { recursive: true });

  const { root, animations } = buildHumanoidAndClips();
  const scene = new THREE.Scene();
  scene.add(root);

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
      { binary: true, animations },
    );
  });

  await writeFile(outPath, Buffer.from(glbBuffer));
  console.log(
    `Generated ${outPath} (${glbBuffer.byteLength} bytes, ${animations.length} animations)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
