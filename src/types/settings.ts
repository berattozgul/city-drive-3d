import type { GraphicsQuality } from './config';

export type SpeedUnit = 'kmh' | 'mph';
export type VehiclePresetId = 'kielce-sedan' | 'kielce-coupe' | 'kielce-suv';

export interface GraphicsSettings {
  readonly quality: GraphicsQuality;
  readonly showShadows: boolean;
  readonly showBuildings: boolean;
  readonly showDeveloperTools: boolean;
}

export interface AudioSettings {
  readonly masterVolume: number;
  readonly engineVolume: number;
  readonly ambientVolume: number;
  readonly muted: boolean;
}

export interface CameraSettings {
  readonly defaultVehicleCamera: 'chase' | 'cockpit';
  readonly mouseSensitivity: number;
  readonly invertY: boolean;
}

export interface HudSettings {
  readonly speedUnit: SpeedUnit;
  readonly showMinimap: boolean;
  readonly showControlsHint: boolean;
}

export interface GameSettings {
  readonly graphics: GraphicsSettings;
  readonly audio: AudioSettings;
  readonly camera: CameraSettings;
  readonly hud: HudSettings;
  readonly selectedVehicleId: VehiclePresetId;
}
