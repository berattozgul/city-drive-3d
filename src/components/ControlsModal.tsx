interface ControlsModalProps {
  readonly onClose: () => void;
}

export function ControlsModal({ onClose }: ControlsModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Keyboard Controls">
      <div className="sim-panel sim-panel-medium">
        <header className="sim-panel-header">
          <div>
            <p className="sim-eyebrow">INPUT REFERENCE</p>
            <h2 className="sim-heading">Controls</h2>
          </div>
          <button type="button" className="sim-close-btn" onClick={onClose}>
            Done
          </button>
        </header>

        <div className="controls-columns">
          <div>
            <h3 className="controls-group-title">Vehicle Driving</h3>
            <ul className="controls-list">
              <li>
                <span>Accelerate</span>
                <kbd>W / ↑</kbd>
              </li>
              <li>
                <span>Brake / Reverse</span>
                <kbd>S / ↓</kbd>
              </li>
              <li>
                <span>Steer Left / Right</span>
                <kbd>A / D</kbd>
              </li>
              <li>
                <span>Handbrake</span>
                <kbd>Space</kbd>
              </li>
              <li>
                <span>Change Camera</span>
                <kbd>C</kbd>
              </li>
              <li>
                <span>Reset Vehicle</span>
                <kbd>R</kbd>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="controls-group-title">On-Foot &amp; System</h3>
            <ul className="controls-list">
              <li>
                <span>Walk</span>
                <kbd>W A S D</kbd>
              </li>
              <li>
                <span>Run</span>
                <kbd>Shift</kbd>
              </li>
              <li>
                <span>Camera Look</span>
                <kbd>Mouse Drag</kbd>
              </li>
              <li>
                <span>Enter / Exit Vehicle</span>
                <kbd>E</kbd>
              </li>
              <li>
                <span>Pause Menu</span>
                <kbd>Esc</kbd>
              </li>
              <li>
                <span>Developer Telemetry</span>
                <kbd>F3</kbd>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
