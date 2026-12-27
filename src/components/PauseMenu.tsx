interface PauseMenuProps {
  readonly vehicleName: string;
  readonly onResume: () => void;
  readonly onResetVehicle: () => void;
  readonly onOpenVehicles: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenControls: () => void;
  readonly onReturnToMainMenu: () => void;
}

export function PauseMenu({
  vehicleName,
  onResume,
  onResetVehicle,
  onOpenVehicles,
  onOpenSettings,
  onOpenControls,
  onReturnToMainMenu,
}: PauseMenuProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Pause Menu">
      <div className="sim-panel sim-panel-narrow">
        <header className="sim-panel-header">
          <div>
            <p className="sim-eyebrow">SIMULATION PAUSED</p>
            <h2 className="sim-heading">Kielce City Drive</h2>
          </div>
          <span className="sim-chip">{vehicleName}</span>
        </header>

        <div className="pause-actions">
          <button type="button" className="menu-item menu-item-primary" onClick={onResume}>
            <span>Resume</span>
            <span className="menu-item-meta">Esc</span>
          </button>
          <button type="button" className="menu-item" onClick={onResetVehicle}>
            <span>Reset Vehicle</span>
            <span className="menu-item-meta">Rynek Spawn</span>
          </button>
          <button type="button" className="menu-item" onClick={onOpenVehicles}>
            <span>Change Vehicle</span>
            <span className="menu-item-meta">Garage</span>
          </button>
          <button type="button" className="menu-item" onClick={onOpenSettings}>
            <span>Settings</span>
            <span className="menu-item-meta">Graphics · Audio · Camera</span>
          </button>
          <button type="button" className="menu-item" onClick={onOpenControls}>
            <span>Controls</span>
            <span className="menu-item-meta">Key Bindings</span>
          </button>
          <button type="button" className="menu-item menu-item-subtle" onClick={onReturnToMainMenu}>
            <span>Main Menu</span>
            <span className="menu-item-meta">Exit Session</span>
          </button>
        </div>
      </div>
    </div>
  );
}
