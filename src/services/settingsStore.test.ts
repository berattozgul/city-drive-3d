import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_SETTINGS, sanitizeSettings } from './settingsStore';

describe('settingsStore', () => {
  it('returns default settings for null or malformed input', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_GAME_SETTINGS);
    expect(sanitizeSettings('invalid')).toEqual(DEFAULT_GAME_SETTINGS);
  });

  it('clamps numeric settings and validates enum values safely', () => {
    const result = sanitizeSettings({
      graphics: {
        quality: 'medium',
        showShadows: false,
        showBuildings: true,
        showDeveloperTools: true,
      },
      audio: { masterVolume: 180, engineVolume: -10, ambientVolume: 40, muted: true },
      camera: { defaultVehicleCamera: 'cockpit', mouseSensitivity: 5.0, invertY: true },
      hud: { speedUnit: 'mph', showMinimap: false, showControlsHint: false },
      selectedVehicleId: 'kielce-coupe',
    });

    expect(result.graphics.quality).toBe('medium');
    expect(result.audio.masterVolume).toBe(100);
    expect(result.audio.engineVolume).toBe(0);
    expect(result.camera.mouseSensitivity).toBe(2.5);
    expect(result.hud.speedUnit).toBe('mph');
    expect(result.selectedVehicleId).toBe('kielce-coupe');
  });
});
