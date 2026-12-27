import type { CesiumMapActions } from '../hooks/useCesiumMap';
import type { CharacterTelemetry, PlayerControlMode } from '../types/character';
import type { VehicleCameraMode, VehicleTelemetry } from '../types/vehicle';

interface DrivingHudProps {
  readonly playerMode: PlayerControlMode;
  readonly vehicle: VehicleTelemetry;
  readonly character: CharacterTelemetry;
  readonly actions: CesiumMapActions;
}

const CAMERA_LABELS: Readonly<Record<VehicleCameraMode, string>> = {
  chase: 'Third-Person',
  cockpit: 'First-Person',
  'free-orbit': 'Free Map',
};

export function DrivingHud({ playerMode, vehicle, character, actions }: DrivingHudProps) {
  if (playerMode === 'walking') {
    return (
      <section className="driving-hud" aria-label="On-Foot Exploration HUD">
        <div className="speed-cluster">
          <div className="gear-box gear-box-walk" aria-label="Mode">
            ON FOOT
          </div>
          <div className="speed-readout">
            <span className="speed-value">{character.animationState.toUpperCase()}</span>
            <span className="speed-unit">
              {(character.speedMps * 3.6).toFixed(1)} km/h · Car{' '}
              {character.distanceToVehicleMeters.toFixed(1)} m
            </span>
          </div>
        </div>

        <div className="driving-actions">
          <button
            type="button"
            className={
              character.canEnterVehicle ? 'hud-action-btn hud-action-highlight' : 'hud-action-btn'
            }
            disabled={!character.canEnterVehicle}
            onClick={actions.toggleVehicleEntry}
          >
            {character.canEnterVehicle
              ? 'Enter Vehicle (E)'
              : `Move closer to Car (${character.distanceToVehicleMeters.toFixed(1)} m)`}
          </button>
          <button type="button" className="hud-action-btn" onClick={actions.resetVehicle}>
            Reset to Car (R)
          </button>
        </div>

        <div className="controls-legend">
          <span>
            <kbd>WASD</kbd> Walk
          </span>
          <span>
            <kbd>Shift</kbd> Run
          </span>
          <span>
            <kbd>Mouse Drag</kbd> Look
          </span>
          <span>
            <kbd>E</kbd> Enter Car
          </span>
          <span>
            <kbd>R</kbd> Reset
          </span>
        </div>
      </section>
    );
  }

  return (
    <section className="driving-hud" aria-label="Vehicle Driving HUD">
      <div className="speed-cluster">
        <div className="gear-box" aria-label="Gear">
          {vehicle.gear}
        </div>
        <div className="speed-readout">
          <span className="speed-value">{Math.round(vehicle.speedKmh)}</span>
          <span className="speed-unit">km/h</span>
        </div>
        <span className="badge badge-ok">Rapier {vehicle.wheelsInContact}/4</span>
        {vehicle.handbrakeActive && <span className="handbrake-badge">BRAKE</span>}
      </div>

      <div className="driving-actions">
        <button type="button" className="hud-action-btn" onClick={actions.toggleVehicleEntry}>
          Exit Car (E)
        </button>
        <button type="button" className="hud-action-btn" onClick={actions.cycleCameraMode}>
          Cam: {CAMERA_LABELS[vehicle.cameraMode]} (C)
        </button>
        <button type="button" className="hud-action-btn" onClick={actions.resetVehicle}>
          Reset Car (R)
        </button>
      </div>

      <div className="controls-legend">
        <span>
          <kbd>W</kbd>/<kbd>S</kbd> Drive/Rev
        </span>
        <span>
          <kbd>A</kbd>/<kbd>D</kbd> Steer
        </span>
        <span>
          <kbd>Space</kbd> Handbrake
        </span>
        <span>
          <kbd>E</kbd> Exit Car
        </span>
        <span>
          <kbd>C</kbd> Camera
        </span>
        <span>
          <kbd>R</kbd> Reset
        </span>
      </div>
    </section>
  );
}
