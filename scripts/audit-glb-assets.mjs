/**
 * Audits all binary glTF 2.0 (.glb) assets under public/assets/ for file size,
 * mesh count, material count, and browser performance budget compliance.
 */

import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_RECOMMENDED_GLB_BYTES = 2 * 1024 * 1024; // 2 MB per vehicle/character asset

async function walkGlb(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkGlb(full)));
    } else if (entry.name.endsWith('.glb')) {
      files.push(full);
    }
  }
  return files;
}

function parseGlbJsonChunk(buffer) {
  const magic = buffer.readUInt32LE(0);
  if (magic !== 0x46546c67) {
    throw new Error('Invalid GLB magic header');
  }
  const chunkLength = buffer.readUInt32LE(12);
  const jsonText = buffer.subarray(20, 20 + chunkLength).toString('utf8');
  return JSON.parse(jsonText);
}

async function main() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const assetsRoot = path.resolve(__dirname, '../public/assets');
  const glbFiles = await walkGlb(assetsRoot);

  console.log(`Auditing ${glbFiles.length} GLB asset(s) under public/assets/...`);
  for (const file of glbFiles) {
    const info = await stat(file);
    const buf = await readFile(file);
    const gltf = parseGlbJsonChunk(buf);
    const meshes = gltf.meshes?.length ?? 0;
    const materials = gltf.materials?.length ?? 0;
    const animations = gltf.animations?.length ?? 0;
    const kb = (info.size / 1024).toFixed(1);
    const status = info.size <= MAX_RECOMMENDED_GLB_BYTES ? 'OK' : 'WARN (>2MB)';
    console.log(
      ` - ${path.relative(assetsRoot, file)}: ${kb} KB | meshes=${meshes}, materials=${materials}, animations=${animations} [${status}]`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
