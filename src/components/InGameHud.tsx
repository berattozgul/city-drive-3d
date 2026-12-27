import { getVehiclePreset } from '../game/vehicles/vehicleCatalog';
import type { CesiumMapActions } from '../hooks/useCesiumMap';
import type { KielceRoadSegment } from '../services/kielceRoadsService';
import type { CharacterTelemetry, PlayerControlMode } from '../types/character';
import type { Wgs84Coordinate } from '../types/geo';
import type { GameSettings } from '../types/settings';
import type { VehicleCameraMode, VehicleTelemetry } from '../types/vehicle';
import { Minimap } from './Minimap';

interface InGameHudProps {
  readonly settings: GameSettings;
  readonly roads: readonly KielceRoadSegment[];
  readonly origin: Wgs84Coordinate;
  readonly playerMode: PlayerControlMode;
  readonly vehicle: VehicleTelemetry;
  readonly character: CharacterTelemetry;
  readonly actions: CesiumMapActions;
  readonly onOpenPause: () => void;
  readonly onToggleDevTools: () => void;
}

const CAMERA_LABELS: Readonly<Record<VehicleCameraMode, string>> = {
  chase: 'CHASE',
  cockpit: 'COCKPIT',
  'free-orbit': 'FREE CAM',
};

export function InGameHud({
  settings,
  roads,
  origin,
  playerMode,
  vehicle,
  character,
  actions,
  onOpenPause,
  onToggleDevTools,
}: InGameHudProps) {
  const preset = getVehiclePreset(settings.selectedVehicleId);
  const speedValue =
    settings.hud.speedUnit === 'mph' ? vehicle.speedKmh * 0.621371 : vehicle.speedKmh;
  const speedUnitLabel = settings.hud.speedUnit === 'mph' ? 'MPH' : 'KM/H';
  const maxSpeedDisplay =
    settings.hud.speedUnit === 'mph'
      ? preset.stats.topSpeedKmh * 0.621371
      : preset.stats.topSpeedKmh;
  const speedRatio = Math.min(speedValue / Math.max(maxSpeedDisplay, 1), 1);

  const arcRadius = 46;
  const arcCircumference = Math.PI * arcRadius; // semi-circle gauge
  const dashOffset = arcCircumference * (1 - speedRatio);

  const activeEnu = playerMode === 'walking' ? character.positionEnu : vehicle.positionEnu;

  return (
    <div className="ingame-hud" aria-label="Simulator HUD">
      {/* Subtle Top-Right Action Bar */}
      <div className="hud-top-bar">
        <button type="button" className="hud-pill-btn" onClick={onToggleDevTools}>
          <kbd>F3</kbd> Telemetry
        </button>
        <button type="button" className="hud-pill-btn" onClick={onOpenPause}>
          <kbd>Esc</kbd> Menu
        </button>
      </div>

      {/* Bottom-Left: Geographical Road Minimap */}
      {settings.hud.showMinimap && (
        <div className="hud-bottom-left">
          <Minimap
            roads={roads}
            origin={origin}
            playerMode={playerMode}
            playerEnu={activeEnu}
            vehicleEnu={vehicle.positionEnu}
            headingDegrees={vehicle.headingDegrees}
          />
        </div>
      )}

      {/* Bottom-Center: Minimal Context Prompt / Key Hints */}
      <div className="hud-bottom-center">
        {playerMode === 'walking' && character.canEnterVehicle && (
          <button type="button" className="interaction-prompt" onClick={actions.toggleVehicleEntry}>
            <kbd>E</kbd> Enter {preset.name}
          </button>
        )}

        {settings.hud.showControlsHint && (
          <div className="hud-key-strip">
            {playerMode === 'driving' ? (
              <>
                <span>
                  <kbd>WASD</kbd> Drive
                </span>
                <span>
                  <kbd>Space</kbd> Brake
                </span>
                <span>
                  <kbd>C</kbd> {CAMERA_LABELS[vehicle.cameraMode]}
                </span>
                <span>
                  <kbd>E</kbd> Exit
                </span>
                <span>
                  <kbd>R</kbd> Reset
                </span>
              </>
            ) : (
              <>
                <span>
                  <kbd>WASD</kbd> Walk
                </span>
                <span>
                  <kbd>Shift</kbd> Run
                </span>
                <span>
                  <kbd>Drag</kbd> Look
                </span>
                <span>
                  <kbd>E</kbd> Enter Car
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Right: Minimal Realistic Speedometer / On-Foot Cluster */}
      <div className="hud-bottom-right">
        {playerMode === 'driving' ? (
          <div className="speedo-cluster">
            <div className="speedo-gauge">
              <svg viewBox="0 0 112 64" className="speedo-svg" aria-hidden="true">
                <path
                  d="M 10 56 A 46 46 0 0 1 102 56"
                  fill="none"
                  stroke="rgba(148, 163, 184, 0.2)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M 10 56 A 46 46 0 0 1 102 56"
                  fill="none"
                  stroke={vehicle.handbrakeActive ? '#ef4444' : '#f59e0b'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={arcCircumference}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="speedo-center">
                <span className="speedo-digits">{Math.round(speedValue)}</span>
                <span className="speedo-unit">{speedUnitLabel}</span>
              </div>
            </div>

            <div className="speedo-meta">
              <div className="speedo-meta-top">
                <span className="gear-indicator">{vehicle.gear}</span>
                {vehicle.handbrakeActive && <span className="brake-lamp">P-BRAKE</span>}
              </div>
              <div className="vehicle-info-name">{preset.name}</div>
              <div className="vehicle-info-sub">
                {preset.category} · {vehicle.roadSurface}
              </div>
            </div>
          </div>
        ) : (
          <div className="onfoot-cluster">
            <div className="onfoot-top">
              <span className="onfoot-dot" />
              <span className="onfoot-state">{character.animationState.toUpperCase()}</span>
            </div>
            <div className="vehicle-info-name">On Foot · Kielce</div>
            <div className="vehicle-info-sub">
              {preset.name} · {character.distanceToVehicleMeters.toFixed(1)} m away
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
