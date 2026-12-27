import { VEHICLE_CATALOG } from '../game/vehicles/vehicleCatalog';
import type { VehiclePresetId } from '../types/settings';

interface VehicleSelectModalProps {
  readonly selectedVehicleId: VehiclePresetId;
  readonly onSelect: (id: VehiclePresetId) => void;
  readonly onClose: () => void;
}

export function VehicleSelectModal({
  selectedVehicleId,
  onSelect,
  onClose,
}: VehicleSelectModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Vehicle Selection">
      <div className="sim-panel sim-panel-wide">
        <header className="sim-panel-header">
          <div>
            <p className="sim-eyebrow">GARAGE</p>
            <h2 className="sim-heading">Select Vehicle</h2>
          </div>
          <button type="button" className="sim-close-btn" onClick={onClose}>
            Done
          </button>
        </header>

        <div className="vehicle-grid">
          {VEHICLE_CATALOG.map((preset) => {
            const isSelected = preset.id === selectedVehicleId;
            return (
              <button
                key={preset.id}
                type="button"
                className={isSelected ? 'vehicle-card vehicle-card-active' : 'vehicle-card'}
                onClick={() => onSelect(preset.id)}
              >
                <div className="vehicle-card-top">
                  <span
                    className="vehicle-swatch"
                    style={{ backgroundColor: preset.paintHex }}
                    aria-hidden="true"
                  />
                  <span className="vehicle-cat">{preset.category}</span>
                  {isSelected && <span className="sim-chip sim-chip-active">Selected</span>}
                </div>

                <h3 className="vehicle-name">{preset.name}</h3>
                <p className="vehicle-desc">{preset.description}</p>

                <div className="vehicle-stats">
                  <div className="stat-row">
                    <span>Top Speed</span>
                    <strong>{preset.stats.topSpeedKmh} km/h</strong>
                  </div>
                  <div className="stat-bar">
                    <div
                      className="stat-bar-fill"
                      style={{ width: `${Math.min((preset.stats.topSpeedKmh / 140) * 100, 100)}%` }}
                    />
                  </div>

                  <div className="stat-row">
                    <span>Power</span>
                    <strong>{preset.stats.powerRating}</strong>
                  </div>
                  <div className="stat-bar">
                    <div
                      className="stat-bar-fill"
                      style={{ width: `${preset.stats.powerRating}%` }}
                    />
                  </div>

                  <div className="stat-row">
                    <span>Handling</span>
                    <strong>{preset.stats.handlingRating}</strong>
                  </div>
                  <div className="stat-bar">
                    <div
                      className="stat-bar-fill"
                      style={{ width: `${preset.stats.handlingRating}%` }}
                    />
                  </div>

                  <div className="stat-row stat-row-muted">
                    <span>Curb Weight</span>
                    <strong>{preset.stats.weightKg} kg</strong>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
