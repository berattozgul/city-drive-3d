# Kielce City Drive — Frontend Architecture

## Core Principles

1. **100% Browser-Based (No Backend / No Database):** All simulation logic, physics, rendering, and static geospatial chunk loading run directly in the browser from static assets under `public/`.
2. **React vs. Engine Separation:** React renders only the application layout, loading screen, and HUD overlay. `GameEngine` owns the `requestAnimationFrame` loop, Three.js renderer/scene, Rapier.js WASM physics world, and all simulation managers.
3. **Local ENU Metric Coordinates:** World coordinates are anchored at **Kielce Rynek** (`50.8703° N, 20.6275° E`, ~265 m ASL) to eliminate 32-bit WebGL and physics jitter.

## Core Modules

- `src/game/engine/GameEngine.ts` — Top-level orchestrator for initialization, render loop, resize handling, and telemetry.
- `src/game/world/WorldManager.ts` & `CoordinateSystem.ts` — ENU coordinate math, CesiumJS geospatial setup, lighting, and future chunk streaming.
- `src/game/physics/PhysicsManager.ts` — `@dimforge/rapier3d-compat` WASM initialization and fixed-timestep (`60 Hz`) simulation stepping.
- `src/game/vehicles/VehicleManager.ts` — Vehicle registry and future driving physics/visual sync.
- `src/game/characters/CharacterManager.ts` — On-foot player controller and vehicle enter/exit transitions.
- `src/game/camera/CameraManager.ts` — Mode-aware Three.js `PerspectiveCamera` controller.
- `src/game/input/InputManager.ts` — Centralized keyboard/pointer input state capture.
- `src/game/navigation/NavigationManager.ts` — Future road-graph routing and POI waypoints.
- `src/services/AssetManager.ts` — Cached GLB/glTF, texture, JSON, and binary loader.
- `src/utils/gameConfig.ts` & `env.ts` — Centralized typed configuration and environment variable parsing.
