# Kielce City Drive

A portfolio-grade, browser-based 3D city driving and on-foot exploration simulator set in **Kielce, Poland** (Świętokrzyskie Voivodeship). Runs 100% client-side in the browser with zero backend or database dependencies.

## Features

- **Real-World Kielce 3D Geography (CesiumJS):**
  - **Open Data Mode (default, no API key):** OpenStreetMap & Esri Satellite aerial imagery with real OSM building footprints, heights, architectural colors, and procedural textured facades/roofs.
  - **Cesium ion & 3D Photorealistic Modes (optional token):** Full city-wide Cesium OSM Buildings, Cesium World Terrain elevation, or Google Photorealistic 3D Tiles.
- **Precision-Safe CesiumJS + Three.js Integration:** Double-precision (`Float64`) WGS84 ↔ ECEF ↔ Local Kielce ENU transformation anchored at Kielce Rynek (`50.8703° N, 20.6275° E`) eliminating 32-bit WebGL jitter.
- **Rapier.js 3D Vehicle Physics:** Dynamic rigid body, compound chassis colliders, 4-wheel raycast spring-damper suspension, speed-dependent steering, road surface friction profiles (`Asphalt`, `Cobblestone`, `Wet`), 3 selectable vehicles in the Garage, and real building/obstacle collisions.
- **On-Foot Character Exploration:** Animated humanoid `.glb` character (`Idle`, `Walk`, `Run`) powered by Rapier's `KinematicCharacterController` with building wall sliding, mouse-controlled third-person camera, and seamless `E` vehicle exit/entry.
- **Minimal Driving Simulator UI & HUD:** Main Menu over live 3D Kielce, geographical OSM road minimap, speedometer & gear cluster, Pause Menu, Garage selector, Controls reference, and `localStorage`-persisted Graphics, Audio (Web Audio engine synth), and Camera settings.
- **Performance Optimization:** `250 m × 250 m` spatial region collider streaming, GPU-instanced environment props (`THREE.InstancedMesh`) with distance culling, asset deduplication & disposal, and live `F3` CPU/GPU/FPS/Heap profiling.

## Technology Stack

- **UI & Build:** React 19, TypeScript (strict), Vite 6
- **3D & Geospatial:** Three.js, CesiumJS
- **Physics:** Rapier.js (`@dimforge/rapier3d-compat`)
- **Quality & Testing:** ESLint 9, Prettier, Vitest

## Controls

| Action                                                   | Key / Input              |
| :------------------------------------------------------- | :----------------------- |
| Accelerate / Walk Forward                                | `W` or `↑`               |
| Brake & Reverse / Walk Back                              | `S` or `↓`               |
| Steer / Strafe Left & Right                              | `A` / `D` (or `←` / `→`) |
| Handbrake (Driving)                                      | `Space`                  |
| Run (On Foot)                                            | `Shift`                  |
| Enter / Exit Vehicle                                     | `E`                      |
| Switch Driving Camera (`Chase` / `Cockpit` / `Free Cam`) | `C`                      |
| Look Around (On Foot)                                    | `Mouse Drag`             |
| Reset Vehicle to Kielce Rynek                            | `R`                      |
| Pause Menu                                               | `Esc`                    |
| Developer Telemetry & Physics Debug                      | `F3`                     |

## Project Structure

```text
├── public/
│   ├── assets/
│   │   ├── vehicles/        # sample-sedan.glb
│   │   ├── characters/      # player-character.glb (Idle/Walk/Run clips)
│   │   ├── environment/
│   │   ├── textures/
│   │   └── ATTRIBUTION.md   # Third-party data & asset licenses
│   └── data/
│       ├── roads/           # kielce-roads-fallback.geojson
│       ├── buildings/       # kielce-fallback.geojson
│       └── terrain/
├── src/
│   ├── components/          # Pure React UI (MainMenu, InGameHud, Minimap, Modals, DebugPanel)
│   ├── game/
│   │   ├── engine/          # Core engine runtime
│   │   ├── world/           # CesiumMapManager, GameWorld, GeoTransform, RegionStreamer, Props
│   │   ├── vehicles/        # RapierVehicleController, vehicleCatalog, vehiclePhysicsConfig
│   │   ├── characters/      # RapierCharacterController
│   │   ├── physics/         # PhysicsManager, PhysicsDebugRenderer
│   │   ├── camera/          # VehicleCameraRig, CharacterCameraRig
│   │   ├── input/           # InputManager
│   │   └── navigation/      # NavigationManager
│   ├── services/            # AssetManager, mapProviders, OSM loaders, settingsStore, Audio, Perf
│   ├── hooks/               # Thin React lifecycle bridges
│   ├── utils/               # Centralized gameConfig & env parsing
│   ├── types/               # Strict TypeScript domain interfaces
│   └── App.tsx
├── scripts/                 # GLB generators & asset performance audit scripts
├── docs/                    # Architecture, coordinate system, Phase 1 research, performance report
└── package.json
```

## Installation & Development

### Prerequisites

- **Node.js 22+** and **npm 10+**

### Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

### Environment Variables

See `.env.example`:

- `VITE_MAP_PROVIDER` — `open-data` | `cesium-ion` | `photorealistic-3d` (default: `open-data`).
- `VITE_IMAGERY_LAYER` — `osm` | `satellite` (default: `osm`).
- `VITE_CESIUM_ION_TOKEN` _(optional)_ — Required only for `cesium-ion` or `photorealistic-3d`. Never commit `.env`.
- `VITE_TERRAIN_URL` _(optional)_ — Self-hosted Quantized-Mesh terrain URL.
- `VITE_KIELCE_BBOX` — Bounding box override (`south,west,north,east`, default Central Kielce).
- `VITE_GRAPHICS_QUALITY` — `low` | `medium` | `high` (default: `high`).
- `VITE_SHOW_DEBUG_HUD` — `true` | `false` (default: `true`).

### Scripts

```bash
npm run dev                              # Start Vite dev server
npm run typecheck                        # Strict TypeScript check (tsc --noEmit)
npm run lint                             # ESLint check across src/
npm run format:check                     # Prettier formatting check
npm test                                 # Vitest unit & Rapier WASM physics tests
npm run build                            # Typecheck + production Vite bundle
node scripts/audit-glb-assets.mjs        # Audit GLB asset size & mesh budgets
```

## Documentation

- [Architecture Overview](docs/architecture.md)
- [Coordinate Transformation System (WGS84 ↔ ENU)](docs/coordinate-system.md)
- [Phase 1 — Kielce Geographical Data Research](docs/phase-1-geographical-data-research.md)
- [Phase 11 — Performance Optimization Report](docs/performance-optimization.md)
- [Data & Asset Attribution](public/assets/ATTRIBUTION.md)
