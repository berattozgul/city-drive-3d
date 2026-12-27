import type { GameSettings, VehiclePresetId } from '../types/settings';

const STORAGE_KEY = 'kielce-city-drive.settings.v1';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  graphics: {
    quality: 'high',
    showShadows: true,
    showBuildings: true,
    showDeveloperTools: false,
  },
  audio: {
    masterVolume: 70,
    engineVolume: 65,
    ambientVolume: 50,
    muted: false,
  },
  camera: {
    defaultVehicleCamera: 'chase',
    mouseSensitivity: 1.0,
    invertY: false,
  },
  hud: {
    speedUnit: 'kmh',
    showMinimap: true,
    showControlsHint: true,
  },
  selectedVehicleId: 'kielce-sedan',
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function parseVehicleId(value: unknown): VehiclePresetId {
  if (value === 'kielce-sedan' || value === 'kielce-coupe' || value === 'kielce-suv') {
    return value;
  }
  return DEFAULT_GAME_SETTINGS.selectedVehicleId;
}

export function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_GAME_SETTINGS;
  }
  const obj = raw as Record<string, unknown>;
  const g = (obj.graphics ?? {}) as Record<string, unknown>;
  const a = (obj.audio ?? {}) as Record<string, unknown>;
  const c = (obj.camera ?? {}) as Record<string, unknown>;
  const h = (obj.hud ?? {}) as Record<string, unknown>;

  const quality =
    g.quality === 'low' || g.quality === 'medium' || g.quality === 'high'
      ? g.quality
      : DEFAULT_GAME_SETTINGS.graphics.quality;

  return {
    graphics: {
      quality,
      showShadows:
        typeof g.showShadows === 'boolean'
          ? g.showShadows
          : DEFAULT_GAME_SETTINGS.graphics.showShadows,
      showBuildings:
        typeof g.showBuildings === 'boolean'
          ? g.showBuildings
          : DEFAULT_GAME_SETTINGS.graphics.showBuildings,
      showDeveloperTools:
        typeof g.showDeveloperTools === 'boolean'
          ? g.showDeveloperTools
          : DEFAULT_GAME_SETTINGS.graphics.showDeveloperTools,
    },
    audio: {
      masterVolume: clampNumber(a.masterVolume, 0, 100, DEFAULT_GAME_SETTINGS.audio.masterVolume),
      engineVolume: clampNumber(a.engineVolume, 0, 100, DEFAULT_GAME_SETTINGS.audio.engineVolume),
      ambientVolume: clampNumber(
        a.ambientVolume,
        0,
        100,
        DEFAULT_GAME_SETTINGS.audio.ambientVolume,
      ),
      muted: typeof a.muted === 'boolean' ? a.muted : DEFAULT_GAME_SETTINGS.audio.muted,
    },
    camera: {
      defaultVehicleCamera:
        c.defaultVehicleCamera === 'cockpit' || c.defaultVehicleCamera === 'chase'
          ? c.defaultVehicleCamera
          : DEFAULT_GAME_SETTINGS.camera.defaultVehicleCamera,
      mouseSensitivity: clampNumber(
        c.mouseSensitivity,
        0.4,
        2.5,
        DEFAULT_GAME_SETTINGS.camera.mouseSensitivity,
      ),
      invertY: typeof c.invertY === 'boolean' ? c.invertY : DEFAULT_GAME_SETTINGS.camera.invertY,
    },
    hud: {
      speedUnit:
        h.speedUnit === 'mph' || h.speedUnit === 'kmh'
          ? h.speedUnit
          : DEFAULT_GAME_SETTINGS.hud.speedUnit,
      showMinimap:
        typeof h.showMinimap === 'boolean' ? h.showMinimap : DEFAULT_GAME_SETTINGS.hud.showMinimap,
      showControlsHint:
        typeof h.showControlsHint === 'boolean'
          ? h.showControlsHint
          : DEFAULT_GAME_SETTINGS.hud.showControlsHint,
    },
    selectedVehicleId: parseVehicleId(obj.selectedVehicleId),
  };
}

export function loadGameSettings(): GameSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_GAME_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_GAME_SETTINGS;
    }
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

export function saveGameSettings(settings: GameSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully
  }
}
