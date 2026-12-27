/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CESIUM_ION_TOKEN?: string;
  readonly VITE_MAP_PROVIDER?: string;
  readonly VITE_IMAGERY_LAYER?: string;
  readonly VITE_TERRAIN_URL?: string;
  readonly VITE_KIELCE_BBOX?: string;
  readonly VITE_GRAPHICS_QUALITY?: string;
  readonly VITE_SHOW_DEBUG_HUD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
