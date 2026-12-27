import { getVehiclePreset } from '../game/vehicles/vehicleCatalog';
import type { VehiclePresetId } from '../types/settings';

interface MainMenuProps {
  readonly selectedVehicleId: VehiclePresetId;
  readonly onStartDrive: () => void;
  readonly onOpenVehicles: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenControls: () => void;
}

export function MainMenu({
  selectedVehicleId,
  onStartDrive,
  onOpenVehicles,
  onOpenSettings,
  onOpenControls,
}: MainMenuProps) {
  const vehicle = getVehiclePreset(selectedVehicleId);

  return (
    <div className="menu-backdrop" role="dialog" aria-label="Main Menu">
      <div className="main-menu-rail">
        <div className="brand-block">
          <p className="brand-region">ŚWIĘTOKRZYSKIE, POLAND · 50.8703° N, 20.6275° E</p>
          <h1 className="brand-title">
            KIELCE
            <span>CITY DRIVE</span>
          </h1>
          <p className="brand-tagline">
            Real-scale 3D driving &amp; on-foot exploration simulator.
          </p>
        </div>

        <nav className="menu-nav" aria-label="Primary Navigation">
          <button type="button" className="menu-item menu-item-primary" onClick={onStartDrive}>
            <span>Drive</span>
            <span className="menu-item-meta">Enter Kielce</span>
          </button>
          <button type="button" className="menu-item" onClick={onOpenVehicles}>
            <span>Garage</span>
            <span className="menu-item-meta">{vehicle.name}</span>
          </button>
          <button type="button" className="menu-item" onClick={onOpenSettings}>
            <span>Settings</span>
            <span className="menu-item-meta">Graphics · Audio · Camera</span>
          </button>
          <button type="button" className="menu-item" onClick={onOpenControls}>
            <span>Controls</span>
            <span className="menu-item-meta">Keyboard &amp; Mouse</span>
          </button>
        </nav>

        <footer className="menu-footer">
          <span>OpenStreetMap · CesiumJS · Three.js · Rapier3D</span>
        </footer>
      </div>
    </div>
  );
}
