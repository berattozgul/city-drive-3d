# Offline Geographical & Asset Build Scripts

This directory holds offline CLI preprocessing scripts (zero database) that convert raw downloaded datasets for **Kielce, Poland** into browser-ready static chunks under `public/data/`:

- `public/data/roads/` — Clipped GeoJSON road networks, lanes, sidewalks, and crosswalks (from OSM Świętokrzyskie via `osmium-tool` + `ogr2ogr`).
- `public/data/buildings/` — Static ENU-aligned `.glb` building chunks and simplified footprint colliders (from GUGiK LoD2 CityGML via `citygml-tools` + `gltf-transform`).
- `public/data/terrain/` — Static `Float32` heightfield `.bin` chunks and terrain meshes (from GUGiK NMT 1 m via GDAL).

Scripts will be implemented in the Geographical Data Pipeline phase.
