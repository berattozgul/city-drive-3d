# Coordinate Transformation System (WGS84 ↔ ECEF ↔ Local Kielce ENU)

## Why a Local Coordinate Frame Is Required

CesiumJS represents Earth positions in **ECEF** (Earth-Centered, Earth-Fixed) Cartesian coordinates. Central Kielce sits at roughly `(3,777,000 m, 1,422,000 m, 4,924,000 m)` from Earth's center.

WebGL vertex shaders and Three.js matrices operate in **32-bit floating point (`Float32`)**, which only has ~7 significant decimal digits. At `~6.37 × 10⁶` meters, `Float32` precision degrades to ~0.5 meters, causing severe visual jitter on vehicles and camera movement.

## Local Kielce ENU Convention

All Three.js game objects (vehicles, characters, props, and future Rapier.js physics bodies) live in a **local metric East-North-Up (ENU)** frame anchored near **Kielce Rynek**:

- **Anchor Origin (`0, 0, 0`):** `50.8703° N, 20.6275° E` (`elevationMeters: 0` ellipsoid reference; terrain elevation is sampled per object).
- **Scale:** `1.0 unit = 1.0 meter`.
- **Axes (Right-Handed, Y-Up — standard glTF / Three.js):**
  - `+X` → **East**
  - `+Y` → **Up**
  - `-Z` → **North** (`+Z` → **South**)
- **Compass Heading:** `0°` faces North (`-Z`), `90°` faces East (`+X`), converted to Three.js Y-rotation via `yaw = -headingRad`.

## Precision-Safe Camera Synchronization

`src/game/world/GeoTransform.ts` computes the rigid transformation from Three.js local space to Cesium ECEF (`M_threeToEcef`) in **IEEE 754 `Float64`**:

```text
M_threeToEcef = Transforms.eastNorthUpToFixedFrame(originEcef) * M_threeToCesiumEnu
```

On every Cesium `scene.postRender` frame:

1. Multiply Cesium's `Float64` ECEF view matrix by `M_threeToEcef` on the CPU:
   `M_view_three = M_view_cesium * M_threeToEcef`
2. Invert in `Float64` to obtain the Three.js camera world pose relative to the Kielce origin:
   `M_world_threeCam = inv(M_view_three)`
3. Decompose into `threeCamera.position` and `threeCamera.quaternion`.

Because the ~6.37M meter ECEF translation cancels out in `Float64` **before** reaching WebGL, all Three.js camera and object coordinates remain within a few hundred meters of `(0, 0, 0)`, eliminating floating-point jitter completely.

## Terrain Height Alignment

When placing an object via `GameWorld.placeObjectAtGeo(...)`:

- If a real terrain provider is active (e.g., Cesium World Terrain or self-hosted GUGiK NMT 1 m), `sampleTerrainMostDetailed` queries the exact ground height at the object's `(longitude, latitude)` and updates its `elevationMeters` before converting to local ENU.
- On `EllipsoidTerrainProvider`, objects align cleanly to height `0 m` (plus any explicit vertical offset).
- Switching terrain providers automatically triggers re-alignment of all terrain-aligned objects.
