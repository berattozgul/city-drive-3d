import { useState } from 'react';
import type { GraphicsQuality } from '../types/config';
import type { GameSettings, SpeedUnit } from '../types/settings';

interface SettingsModalProps {
  readonly settings: GameSettings;
  readonly onUpdate: (next: GameSettings) => void;
  readonly onResetDefaults: () => void;
  readonly onClose: () => void;
}

type SettingsTab = 'graphics' | 'audio' | 'camera';

export function SettingsModal({
  settings,
  onUpdate,
  onResetDefaults,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('graphics');

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Game Settings">
      <div className="sim-panel sim-panel-medium">
        <header className="sim-panel-header">
          <div>
            <p className="sim-eyebrow">PREFERENCES</p>
            <h2 className="sim-heading">Settings</h2>
          </div>
          <button type="button" className="sim-close-btn" onClick={onClose}>
            Done
          </button>
        </header>

        <div className="sim-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'graphics'}
            className={tab === 'graphics' ? 'sim-tab active' : 'sim-tab'}
            onClick={() => setTab('graphics')}
          >
            Graphics
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audio'}
            className={tab === 'audio' ? 'sim-tab active' : 'sim-tab'}
            onClick={() => setTab('audio')}
          >
            Audio
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'camera'}
            className={tab === 'camera' ? 'sim-tab active' : 'sim-tab'}
            onClick={() => setTab('camera')}
          >
            Camera &amp; HUD
          </button>
        </div>

        <div className="settings-body">
          {tab === 'graphics' && (
            <>
              <div className="setting-row">
                <div>
                  <span className="setting-title">Render Quality</span>
                  <span className="setting-sub">Controls pixel ratio and WebGL detail</span>
                </div>
                <div className="segmented-group">
                  {(['low', 'medium', 'high'] as readonly GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      className={settings.graphics.quality === q ? 'seg-btn active' : 'seg-btn'}
                      onClick={() =>
                        onUpdate({ ...settings, graphics: { ...settings.graphics, quality: q } })
                      }
                    >
                      {q.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">Dynamic Shadows</span>
                  <span className="setting-sub">Vehicle and character shadow maps</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.graphics.showShadows}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      graphics: { ...settings.graphics, showShadows: e.target.checked },
                    })
                  }
                />
              </label>

              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">3D City Buildings</span>
                  <span className="setting-sub">Render Kielce 3D building layer</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.graphics.showBuildings}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      graphics: { ...settings.graphics, showBuildings: e.target.checked },
                    })
                  }
                />
              </label>

              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">Developer Telemetry &amp; Map Tools (F3)</span>
                  <span className="setting-sub">
                    Show provider switcher, coordinates, and physics debug
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.graphics.showDeveloperTools}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      graphics: { ...settings.graphics, showDeveloperTools: e.target.checked },
                    })
                  }
                />
              </label>
            </>
          )}

          {tab === 'audio' && (
            <>
              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">Mute All Audio</span>
                  <span className="setting-sub">Silence procedural engine and ambient audio</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.audio.muted}
                  onChange={(e) =>
                    onUpdate({ ...settings, audio: { ...settings.audio, muted: e.target.checked } })
                  }
                />
              </label>

              <label className="setting-row">
                <div>
                  <span className="setting-title">Master Volume</span>
                  <span className="setting-sub">{settings.audio.masterVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.audio.masterVolume}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      audio: { ...settings.audio, masterVolume: Number(e.target.value) },
                    })
                  }
                />
              </label>

              <label className="setting-row">
                <div>
                  <span className="setting-title">Engine Volume</span>
                  <span className="setting-sub">{settings.audio.engineVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.audio.engineVolume}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      audio: { ...settings.audio, engineVolume: Number(e.target.value) },
                    })
                  }
                />
              </label>

              <label className="setting-row">
                <div>
                  <span className="setting-title">Ambient City Volume</span>
                  <span className="setting-sub">{settings.audio.ambientVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.audio.ambientVolume}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      audio: { ...settings.audio, ambientVolume: Number(e.target.value) },
                    })
                  }
                />
              </label>
            </>
          )}

          {tab === 'camera' && (
            <>
              <div className="setting-row">
                <div>
                  <span className="setting-title">Default Driving Camera</span>
                  <span className="setting-sub">Preferred view when entering vehicles</span>
                </div>
                <div className="segmented-group">
                  <button
                    type="button"
                    className={
                      settings.camera.defaultVehicleCamera === 'chase'
                        ? 'seg-btn active'
                        : 'seg-btn'
                    }
                    onClick={() =>
                      onUpdate({
                        ...settings,
                        camera: { ...settings.camera, defaultVehicleCamera: 'chase' },
                      })
                    }
                  >
                    Chase
                  </button>
                  <button
                    type="button"
                    className={
                      settings.camera.defaultVehicleCamera === 'cockpit'
                        ? 'seg-btn active'
                        : 'seg-btn'
                    }
                    onClick={() =>
                      onUpdate({
                        ...settings,
                        camera: { ...settings.camera, defaultVehicleCamera: 'cockpit' },
                      })
                    }
                  >
                    Cockpit
                  </button>
                </div>
              </div>

              <label className="setting-row">
                <div>
                  <span className="setting-title">On-Foot Mouse Sensitivity</span>
                  <span className="setting-sub">
                    {settings.camera.mouseSensitivity.toFixed(1)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.camera.mouseSensitivity}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      camera: { ...settings.camera, mouseSensitivity: Number(e.target.value) },
                    })
                  }
                />
              </label>

              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">Invert Vertical Look (Y)</span>
                  <span className="setting-sub">Reverse vertical mouse pitch while walking</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.camera.invertY}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      camera: { ...settings.camera, invertY: e.target.checked },
                    })
                  }
                />
              </label>

              <div className="setting-row">
                <div>
                  <span className="setting-title">Speed Units</span>
                  <span className="setting-sub">Speedometer readout format</span>
                </div>
                <div className="segmented-group">
                  {(['kmh', 'mph'] as readonly SpeedUnit[]).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      className={settings.hud.speedUnit === unit ? 'seg-btn active' : 'seg-btn'}
                      onClick={() =>
                        onUpdate({ ...settings, hud: { ...settings.hud, speedUnit: unit } })
                      }
                    >
                      {unit === 'kmh' ? 'km/h' : 'mph'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">Show Road Minimap</span>
                  <span className="setting-sub">Geographical Kielce street radar</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.hud.showMinimap}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      hud: { ...settings.hud, showMinimap: e.target.checked },
                    })
                  }
                />
              </label>

              <label className="setting-row setting-toggle">
                <div>
                  <span className="setting-title">Show Key Hints</span>
                  <span className="setting-sub">Subtle bottom control reminder strip</span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.hud.showControlsHint}
                  onChange={(e) =>
                    onUpdate({
                      ...settings,
                      hud: { ...settings.hud, showControlsHint: e.target.checked },
                    })
                  }
                />
              </label>
            </>
          )}
        </div>

        <footer className="sim-panel-footer">
          <button type="button" className="sim-ghost-btn" onClick={onResetDefaults}>
            Reset Defaults
          </button>
          <span className="sim-saved-note">Saved automatically</span>
        </footer>
      </div>
    </div>
  );
}
