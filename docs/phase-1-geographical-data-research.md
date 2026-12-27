# Phase 1 — Kielce Geographical Data & 3D Asset Research
**Project:** Kielce City Drive  
**Target Location:** Kielce, Poland (Świętokrzyskie Voivodeship, TERYT: `2661`)  
**Architecture Constraint:** **Database-free static file pipeline** (no PostgreSQL, PostGIS, SQLite, or Supabase) and **no restricted Google Maps assets**.  
**Status:** Research complete — awaiting approval before implementation.

> [!NOTE]
> Every dataset's coverage of Kielce, official URL, access model, and license terms below has been verified. Restricted Google Maps / Google Photorealistic 3D Tiles are explicitly excluded due to caching/extraction prohibitions and EEA Map Tiles API restrictions.

---

## 1. Data Source & 3D Asset Comparison Table

### A. Geographical & Terrain Datasets

| Category | Dataset / Source | Verified Kielce Coverage | Access Model | Native Format(s) | License | Commercial Use | Attribution & Key Restrictions |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Roads, Sidewalks, POIs & Building Tags** | **OpenStreetMap (Geofabrik Świętokrzyskie)** | **Verified** (daily regional extract for *Województwo świętokrzyskie*) | **Downloadable** (bulk) | `.osm.pbf` (~85–95 MB), `.gpkg.zip`, `.shp.zip` | ODbL 1.0 | **Yes** | Mandatory: `© OpenStreetMap contributors`. Rendered 3D scenes are Produced Works; keep raw OSM derivative files separated if redistributed. |
| **Roads & POIs (Targeted Clip)** | **Overpass API** | **Verified** (live global OSM data) | **API Query** (offline/build-time only) | JSON / OSM XML | ODbL 1.0 | **Yes** | Public rate limits apply — use only for offline/build-time extraction of small test bboxes, **never** from live browser clients. |
| **3D Buildings (Primary)** | **GUGiK Modele 3D Budynków (LoD2 & LoD1)** | **Verified** (Kielce TERYT `2661`; Świętokrzyskie is covered by CAPAP **LoD2** sloped roofs + updated **LoD1**) | **Downloadable** (bulk per powiat) | CityGML 2.0 (`EPSG:2180`) | Polish Open Data (*Prawo geodezyjne i kartograficzne*, 2020 amendment) | **Yes** (free) | Free of charge, modification & redistribution allowed. Citation: *Źródło: Główny Urząd Geodezji i Kartografii (geoportal.gov.pl)*. |
| **Terrain / Elevation (Primary)** | **GUGiK NMT (Numeryczny Model Terenu) — 1 m Grid** | **Verified** (nationwide Poland, including Kielce) | **Downloadable** (tiles) + **WFS/WCS** | ARC/INFO ASCII GRID, ASCII XYZ (`EPSG:2180`, vertical `PL-EVRF2007-NH`) | Polish Open Data (2020 amendment) | **Yes** (free) | 1 m horizontal spacing — accurate enough for smooth drivable road slopes and hills (e.g., Wzgórze Zamkowe). |
| **Topographic Reference** | **GUGiK BDOT10k** | **Verified** (nationwide Poland, powiat `2661`) | **Downloadable** + **WMTS/WMS** | GML / SHP / GPKG; WMTS tiles | Polish Open Data (2020 amendment) | **Yes** (free) | Official Polish road classes, building footprints, water bodies, and parks — useful QA cross-check against OSM. |
| **Aerial Ground Imagery** | **GUGiK Ortofotomapa (High & Standard Res)** | **Verified** (high-resolution urban orthophoto for Kielce) | **Streamable** (WMTS/WMS) + **Downloadable** | WMTS / WMS / GeoTIFF | Polish Open Data (2020 amendment) | **Yes** (free) | Ideal for ground textures outside roads and visual QA of intersections. |
| **Terrain (Horizon Backdrop)** | **Copernicus DEM GLO-30 (30 m)** | **Verified** (Poland / Europe) | **Downloadable** (AWS Open Data S3, no account needed) | Cloud Optimized GeoTIFF (COG) | Copernicus DEM License (Full, Free & Open) | **Yes** (free) | Credit: *Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.* Too coarse (30 m) for city streets; great for distant Góry Świętokrzyskie horizon. |
| **3D Buildings (Cloud Stream)** | **Cesium OSM Buildings** (via Cesium ion) | **Verified** (global OSM-derived; depends on OSM height/level tags in Kielce) | **API Stream Only** (Cesium ion) | 3D Tiles (`b3dm` / `glTF`) | Cesium ion ToS + ODbL 1.0 | **Paid Only** (Free Community plan is strictly non-commercial) | Streaming-only; cannot extract physics colliders. Commercial use requires paid plan (~$149+/mo). Optional non-commercial prototype layer only. |
| **Terrain (Cloud Stream)** | **Cesium World Terrain** (via Cesium ion) | **Verified** (global ~10–30 m) | **API Stream Only** (Cesium ion) | Quantized-Mesh 1.0 | Cesium ion ToS | **Paid Only** (Free Community plan is strictly non-commercial) | Coarser than GUGiK NMT 1 m in Poland and streaming-only. |
| **Municipal 3D Mesh (Reference Only)** | **Kielce 4D / IDEA Kielce** | **Verified** (photogrammetric mesh) | **Web Viewer Only** | Proprietary web stream (OBLIVIEW) | Municipal Public Sector Reuse | **Restricted** | No bulk download; raw data requires formal municipal request & fees. Visual reference only. |

### B. Downloadable 3D Vehicles, Characters & Environment Assets

| Asset Category | Source | What It Provides | Format(s) | License | Commercial Use | Attribution & Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Vehicles (Starter / Traffic)** | **Kenney.nl — Car Kit** | Clean low-poly sedans, hatchbacks, vans, trucks, taxis, police cars | GLB / glTF / FBX / OBJ | **CC0 1.0** | **Yes** | No attribution required. Lightweight geometry ideal for early driving physics & AI traffic. |
| **Vehicles (Stylized)** | **Quaternius / Poly Pizza** | Stylized low-poly vehicle packs | FBX / OBJ / GLB | **CC0** (older packs) or **QAL** (newer site packs) | **Yes** | Verify per pack. QAL allows commercial games; no standalone redistribution of raw files. |
| **Vehicles (Realistic)** | **Sketchfab (strictly filtered)** | Detailed realistic European/Polish-style vehicles | glTF / GLB | **Mixed** — filter strictly to **CC0** or **CC BY 4.0** | **Conditional** | **Never** use Editorial, Standard, or Non-Commercial (`NC`) models. Log every `CC BY` author in `assets/ATTRIBUTION.md`. |
| **Characters (Rigged & Animated)** | **Quaternius — Universal Base Characters & Ultimate Animated Character Pack** | Pre-rigged humanoid characters + Universal Animation Library (idle, walk, run) | GLB / FBX / `.blend` | **CC0 1.0** | **Yes** | No attribution required. Ready for vehicle enter/exit and third-person walking. |
| **Characters (Stylized)** | **Kenney.nl — Blocky / Mini Characters** | Lightweight stylized humanoid characters | GLB / FBX / OBJ | **CC0 1.0** | **Yes** | No attribution required. |
| **Character Rigging & Animations** | **Adobe Mixamo** | Auto-rigger for custom humanoid meshes + mocap animations (walk, run, enter/exit car, idle) | FBX (convert to GLB via Blender) | Adobe Mixamo ToS (free Adobe account) | **Yes** (games & renders) | Free for commercial games; cannot be used to train AI/ML models or redistributed standalone. |
| **Streetlights, Traffic Signs & Roads** | **Kenney.nl — City Kit (Roads, Commercial, Suburban)** | Streetlights, traffic lights, road signs, crosswalk props, benches, hydrants, barriers | GLB / FBX / OBJ | **CC0 1.0** | **Yes** | Modular, consistent scale; convert to instanced `.glb` sheets for high WebGL FPS. |
| **Trees & Parks (Stylized)** | **Quaternius — Ultimate Nature Pack / Stylized Nature MegaKit** & **Kenney Nature Kit** | Deciduous/conifer trees, bushes, rocks, park foliage (great for Park Miejski) | FBX / OBJ / GLB | **CC0 1.0** | **Yes** | Low-poly, ideal for `THREE.InstancedMesh` rendering across Kielce parks. |
| **Trees, Street Furniture & Skies (Realistic)** | **Poly Haven** | Photogrammetry trees, benches, bollards, outdoor props, PBR textures, sky HDRIs | glTF / GLB, HDR, PNG | **CC0 1.0** | **Yes** | No sign-up, no attribution required. Best source for realistic lighting HDRIs and hero props. |
| **Road, Sidewalk & Facade PBR Materials** | **ambientCG** | Seamless PBR asphalt, Polish cobblestones (Rynek), concrete sidewalks, brick/plaster facades | PNG / JPG (Albedo, Normal, Roughness) | **CC0 1.0** | **Yes** | No attribution required. Compress to KTX2 / WebP during asset build. |

---

## 2. Official Source URLs

- **Geofabrik OSM Świętokrzyskie:** `https://download.geofabrik.de/europe/poland/swietokrzyskie.html`
- **Overpass API:** `https://overpass-api.de/api/interpreter`
- **OpenStreetMap License (ODbL 1.0):** `https://www.openstreetmap.org/copyright`
- **Poland National Geoportal (GUGiK):** `https://www.geoportal.gov.pl/`
- **GUGiK Open Data Downloads (3D Buildings & NMT):** `https://opendata.geoportal.gov.pl/`
- **GUGiK WMS/WMTS Services:** `https://www.geoportal.gov.pl/pl/usluga/uslugi-przegladania-wms-i-wmts/`
- **GUGiK Ortofotomapa High-Res WMTS:** `https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/HighResolution`
- **GUGiK BDOT10k WMTS:** `https://mapy.geoportal.gov.pl/wss/service/WMTS/guest/wmts/BDOT10k`
- **Copernicus DEM GLO-30 (AWS Open Data):** `https://registry.opendata.aws/copernicus-dem/` (`s3://copernicus-dem-30m`)
- **CesiumJS (Apache 2.0) & Cesium ion Terms:** `https://cesium.com/platform/cesiumjs/` · `https://cesium.com/legal/terms-of-service/`
- **Kenney.nl Assets:** `https://kenney.nl/assets`
- **Quaternius:** `https://quaternius.com/`
- **Poly Pizza:** `https://poly.pizza/`
- **Adobe Mixamo:** `https://www.mixamo.com/`
- **Poly Haven:** `https://polyhaven.com/`
- **ambientCG:** `https://ambientcg.com/`
- **Sketchfab:** `https://sketchfab.com/`

---

## 3. Format Comparison

| Format | Encoding | File Size & Browser Parse Speed | Semantic Data | Three.js / WebGL Support | CesiumJS Support | Role in Database-Free Pipeline |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GLB** (binary glTF 2.0) | Binary mesh + embedded PBR textures | **Smallest & fastest** (Draco/Meshopt + KTX2) | Basic (`extras`) | **Native** (`GLTFLoader`) | **Native** (3D Tiles 1.1) | **Primary runtime 3D format** for vehicles, characters, street props, and static building chunks. |
| **glTF** | JSON + external `.bin` & images | Medium (multiple HTTP requests) | Basic | **Native** | **Native** | Authoring/debugging only — pack into `.glb` for runtime. |
| **3D Tiles (1.1)** | Hierarchical `tileset.json` + `.glb` tiles | **Streamed by camera frustum & LOD** | **Rich** (property tables) | Via `3d-tiles-renderer` | **Native** | **City-scale building streaming** once expanding beyond the initial test zone. |
| **GeoJSON** | Text JSON (2D/2.5D features) | Medium (gzipped well over HTTP) | **Good** (OSM tags) | Parsed into procedural road/sidewalk/spawn meshes | Native (2D overlays) | **Primary runtime vector format** for road centerlines, lanes, sidewalks, pedestrian zones, and prop placement points. |
| **CityGML 2.0** | Verbose XML (OGC standard) | **Very large & slow** (never load in browser) | **Very rich** (roofs, walls, LoD1–4) | None natively | Offline conversion only | **Raw GUGiK download format** — convert offline via `citygml-tools`. |
| **CityJSON** | Compact JSON encoding of CityGML | ~6× smaller than CityGML; still not GPU-ready | **Very rich** | Needs triangulation to GLB | Offline conversion only | **Clean offline ETL intermediate** between GUGiK CityGML and GLB/3D Tiles. |

---

## 4. Recommended Database-Free Geographical & Asset Pipeline

Because we are **not using any database** (no PostgreSQL, SQLite, or Supabase), all heavy GIS processing happens **offline in a reproducible CLI build pipeline** that outputs lightweight, spatially chunked **static files** served directly from `public/world/` (or any static CDN).

### Downloadable vs. Streamed Split
- **Downloaded & preprocessed offline into static files:** OSM Świętokrzyskie `.osm.pbf`, GUGiK LoD2 CityGML, GUGiK NMT 1 m ASCII GRID, Copernicus GLO-30 COG, and all CC0/CC-BY 3D vehicles, characters, props, and PBR textures.
- **Streamed at runtime (optional):** GUGiK Ortofotomapa WMTS tiles (for aerial ground/overview imagery) and static HTTP range/chunk fetches of our own pre-built `chunks/*.glb`, `chunks/*.geojson`, and `terrain/*.bin` files.

### End-to-End File-Based Pipeline

```mermaid
flowchart TD
    subgraph Raw ["1. Downloaded Open Data (Offline)"]
        OSM["OSM Świętokrzyskie (.osm.pbf)<br/>Roads, lanes, sidewalks, trees, signs"]
        BLD["GUGiK 3D Buildings LoD2 (CityGML 2.0)<br/>Real Kielce roofs & heights (EPSG:2180)"]
        NMT["GUGiK NMT 1 m (ASCII GRID)<br/>High-res terrain (PL-EVRF2007-NH)"]
        ASSETS["3D Assets (CC0 / CC BY / Mixamo)<br/>Vehicles, characters, props, PBR textures"]
    end

    subgraph CLI ["2. Offline File-Based ETL (Zero Database)"]
        OSMIUM["osmium-tool + GDAL ogr2ogr<br/>Clip Kielce bbox → roads.geojson, zones.geojson, props.geojson"]
        CITY["citygml-tools + Mesh Script<br/>CityGML → CityJSON → ENU chunk GLBs + 2.5D collider JSON"]
        GDAL_DEM["GDAL gdalwarp / Python<br/>Reproject EPSG:2180 → ENU Float32 heightfield (.bin) + terrain GLB"]
        GLTF["Blender / gltf-transform<br/>Normalize scale, Draco/Meshopt + KTX2 → optimized .glb"]
    end

    subgraph Static ["3. Static World Bundle (public/world/ or CDN)"]
        MANIFEST["world-manifest.json<br/>ENU origin, chunk grid index (250 m × 250 m)"]
        CHUNKS["Static Chunk Files<br/>buildings_x_y.glb · roads_x_y.geojson · height_x_y.bin"]
        MODELS["Optimized Asset Bundles<br/>vehicles/*.glb · characters/*.glb · props/*.glb"]
    end

    subgraph Browser ["4. Browser Runtime (Three.js + Rapier.js + optional CesiumJS)"]
        LOADER["WorldManager<br/>Loads nearby static chunks by player ENU tile"]
        VIS["Three.js Renderer<br/>Draco GLBs, procedural PBR roads, InstancedMesh trees/lights"]
        PHYS["Rapier.js Physics<br/>Float32 HeightField terrain + simplified building box/hull colliders"]
    end

    OSM --> OSMIUM --> CHUNKS
    BLD --> CITY --> CHUNKS
    NMT --> GDAL_DEM --> CHUNKS
    ASSETS --> GLTF --> MODELS

    MANIFEST --> LOADER
    CHUNKS --> LOADER
    MODELS --> LOADER
    LOADER --> VIS
    LOADER --> PHYS
```

### Offline CLI Toolchain (All Open Source, Zero Database)
1. **OSM Roads & Street Furniture Extraction:** `osmium extract --bbox 20.6210,50.8665,20.6345,50.8740 swietokrzyskie-latest.osm.pbf` → `ogr2ogr -f GeoJSON` for roads (`highway=*`), sidewalks, crosswalks, trees (`natural=tree`), and streetlights (`highway=street_lamp`).
2. **GUGiK 3D Buildings (LoD2):** `citygml-tools to-cityjson` → clip to Kielce test bbox → reproject `EPSG:2180` to local ENU meters → export 250 m × 250 m static `.glb` chunks (plus simplified footprint polygons for Rapier.js colliders).
3. **GUGiK NMT 1 m Terrain:** `gdalwarp` clip & resample to power-of-two + 1 grid (e.g., 257 × 257 per chunk) → export raw `Float32Array` `.bin` heightfields (consumed directly by both Three.js terrain mesh and Rapier.js `HeightField` collider).
4. **3D Asset Optimization:** `gltf-transform optimize --compress draco` (and KTX2/WebP textures) on all vehicle, character, and prop `.glb` files.

---

## 5. Recommended Initial Kielce Test Area

Start with a compact **~0.9 km × 0.8 km (~0.72 km²)** zone in central Kielce (4×4 grid of 250 m chunks) before scaling city-wide:

- **Local ENU Anchor (Kielce Rynek):** `50.8703° N, 20.6275° E`, elevation `~265 m ASL`
- **WGS84 Bounding Box:**
  - **South:** `50.8665° N` · **North:** `50.8740° N`
  - **West:** `20.6210° E` · **East:** `20.6345° E`
- **Why this zone is ideal for testing every gameplay pillar:**
  - **Rynek (Market Square):** Open cobblestone plaza for spawning, exiting the car, and walking exploration.
  - **ul. Henryka Sienkiewicza:** Pedestrian promenade for testing drivable vs. pedestrian-only zones.
  - **Wzgórze Zamkowe & Pałac Biskupów Krakowskich:** Real elevation gradient to validate GUGiK 1 m terrain and vehicle suspension/hill climbing.
  - **Park Miejski im. Stanisława Staszica:** Dense trees, paths, and park benches to test `InstancedMesh` foliage performance.
  - **Surrounding Drivable Loop** (*al. IX Wieków Kielc*, *ul. Jana Pawła II*, *ul. Ogrodowa*, *ul. Warszawska*): Multi-lane roads and intersections for core driving mechanics.

---

## 6. Technical Risks & Limitations

| Risk / Limitation | Impact | Mitigation |
| :--- | :--- | :--- |
| **No Spatial Database Querying at Runtime** | Without PostGIS, the client cannot run arbitrary SQL spatial queries on the fly. | Pre-partition all GeoJSON, GLB, and Float32 heightfield assets into a deterministic **250 m × 250 m ENU chunk grid** indexed by a tiny `world-manifest.json` file. |
| **CRS & Vertical Datum Offset** | GUGiK uses `EPSG:2180` (PL-1992) + `PL-EVRF2007-NH` orthometric heights, while WGS84/CesiumJS uses ellipsoidal heights (~35–40 m difference in Poland). | Normalize all GUGiK buildings and NMT 1 m heights into a single local ENU metric frame during offline ETL; apply geoid offset only if overlaying CesiumJS globe tiles. |
| **32-Bit WebGL & Physics Jitter** | Large global ECEF coordinates cause shaking meshes and unstable wheel contacts. | Keep Three.js and Rapier.js strictly in local ENU coordinates centered at `(0, 0, 0)` (Kielce Rynek). |
| **Untextured GUGiK LoD2 Buildings** | GUGiK CityGML provides accurate roofs and heights, but no facade photos. | Assign procedural/PBR materials (ambientCG / Poly Haven) by building height/type/OSM tags (`building:colour`, `roof:material`, `historic`). |
| **OSM Road Draping on Sloped Terrain** | Naive 2D road projection onto 1 m NMT can tilt road cross-sections sideways on hills or fail at bridges. | Level road cross-sections perpendicular to road direction during mesh generation and handle `bridge=yes` / `layer=*` tags explicitly. |
| **Mixed 3D Asset Styles & Scales** | Combining Kenney (stylized), Quaternius (low-poly), Poly Haven (photorealistic), and Sketchfab assets can cause inconsistent scale/materials. | Standardize on a single metric scale (`1 unit = 1 meter`, `+Y up`, `-Z forward`) and consistent PBR roughness/lighting in Blender/`gltf-transform` before committing to `assets/`. |
| **Cesium ion Commercial Restriction** | Free Cesium ion Community plan prohibits commercial use of Cesium OSM Buildings / World Terrain. | Treat self-hosted GUGiK + OSM static chunks as primary; keep Cesium ion strictly optional for non-commercial prototyping. |
| **Draw Calls & Memory in Browser** | Thousands of trees, streetlights, and buildings will drop FPS below 60. | Merge static buildings per 250 m chunk, use `THREE.InstancedMesh` for trees/streetlights/signs, apply Draco + KTX2 compression, and unload distant chunks. |
