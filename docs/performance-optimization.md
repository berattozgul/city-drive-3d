# Phase 11 — Performance Optimization Report

## 1. Measurable Performance Targets

| Hardware / Resolution Tier                  | Viewport                 | Target FPS  | P95 Frame Time | Three.js Draw Calls | Active Rapier Colliders | JS Heap Budget |
| :------------------------------------------ | :----------------------- | :---------- | :------------- | :------------------ | :---------------------- | :------------- |
| **Desktop High** (Discrete GPU)             | `2560 × 1440` (`high`)   | `60 FPS`    | `< 18.0 ms`    | `< 40`              | `< 120`                 | `< 450 MB`     |
| **Desktop Standard** (Integrated / Mid GPU) | `1920 × 1080` (`medium`) | `55–60 FPS` | `< 20.0 ms`    | `< 40`              | `< 120`                 | `< 380 MB`     |
| **Laptop / Entry**                          | `1280 × 720` (`low`)     | `45–60 FPS` | `< 24.0 ms`    | `< 35`              | `< 100`                 | `< 320 MB`     |
| **Mobile / Narrow**                         | `390 × 844` (`low`)      | `30+ FPS`   | `< 33.3 ms`    | `< 35`              | `< 100`                 | `< 280 MB`     |

## 2. Bottlenecks Identified & Optimizations Implemented

| Bottleneck                                         | Root Cause                                                                                                      | Optimization Implemented                                                                                                                                                                                    | Measurable Impact                                                                               |
| :------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| **Unbounded Building Physics Colliders**           | Registering all Kielce OSM buildings simultaneously grew the Rapier broadphase linearly with bbox size.         | Implemented **`RegionStreamer`** (`src/game/world/RegionStreamer.ts`, `250 m × 250 m` chunks, load radius `1`, unload radius `2`) to dynamically load nearby building colliders and unload distant ones.    | Keeps active Rapier static colliders bounded to the local `3×3` neighborhood around the player. |
| **Repeated Environment Prop Draw Calls**           | Individual Three.js meshes for trees and streetlights multiply WebGL draw calls (`300+` calls).                 | Implemented **`EnvironmentPropManager`** (`src/game/world/EnvironmentPropManager.ts`) using `THREE.InstancedMesh` + distance-based visibility culling scaled by graphics quality (`160 m / 280 m / 420 m`). | Renders `~155` Kielce trees & streetlights in **3 total WebGL draw calls**.                     |
| **Procedural Facade Texture VRAM**                 | Generating `512 × 512` RGBA canvases cached up to 40 textures (~40 MB GPU memory).                              | Downscaled procedural facade canvases to `256 × 256` and bounded cache to `24` entries in `src/services/buildingMaterials.ts`.                                                                              | **75% VRAM reduction** per facade texture (~6 MB total cap).                                    |
| **Cesium + Three.js Frame Desync & Idle GPU Burn** | Running a separate `requestAnimationFrame` loop caused frame pacing jitter and unnecessary idle renders.        | Unified physics/driving into Cesium's `scene.preUpdate`, visual sync into `scene.postRender`, enabled `requestRenderMode = true` when paused or in `free-orbit`, and cached canvas resize dimensions.       | Single-loop lockstep rendering with near-0% GPU usage while paused or in menus.                 |
| **Duplicate Asset Loads & GPU Leaks**              | Concurrent calls to `loadGltf`/`loadTexture` could fetch twice; cached GLTF meshes weren't explicitly disposed. | Added in-flight promise deduplication and full geometry/material traversal disposal in `src/services/AssetManager.ts`.                                                                                      | Eliminates duplicate network/GPU uploads and prevents memory leaks on reload.                   |
| **Cesium LOD Tuning**                              | Fixed tile SSE and cache sizes overloaded lower-end GPUs.                                                       | Added `CesiumMapManager.applyGraphicsQuality(quality)` adjusting `maximumScreenSpaceError` (`3.5 / 2.5 / 1.8`), `tileCacheSize` (`100 / 160 / 220`), and 3D Tiles SSE (`24 / 16 / 10`).                     | Scales GPU fill-rate and memory cleanly across Low / Medium / High presets.                     |

## 3. GLB Asset Budget Audit (`scripts/audit-glb-assets.mjs`)

- `public/assets/vehicles/sample-sedan.glb`: **28.3 KB** (1:1 metric sedan, shared materials, well under 2 MB budget)
- `public/assets/characters/player-character.glb`: **22.6 KB** (humanoid + 3 embedded `Idle`/`Walk`/`Run` clips, well under 2 MB budget)

## 4. Live Profiling & Verification

- Press **`F3`** during gameplay to open the live **`PerformanceMonitor`** (`src/services/PerformanceMonitor.ts`) displaying:
  - Rolling **FPS**, **Average Frame Time (ms)**, and **P95 Frame Time (ms)**
  - **Physics Step CPU Time (ms)** and **Three.js Render Time (ms)**
  - **WebGL Draw Calls**, **Triangles**, **Active Streamed Regions**, **Active Rapier Colliders**, and **JS Heap (MB)** (Chromium).
