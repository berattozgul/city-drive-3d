import { useState } from 'react';
import type { CesiumMapActions } from '../hooks/useCesiumMap';
import type { GameConfig } from '../types/config';
import type { GameWorldTelemetry, MapTelemetry } from '../types/map';
import type { VehicleTelemetry } from '../types/vehicle';

interface MapDebugPanelProps {
  readonly config: GameConfig;
  readonly telemetry: MapTelemetry;
  readonly worldTelemetry: GameWorldTelemetry;
  readonly vehicleTelemetry: VehicleTelemetry;
  readonly buildingsLoading: boolean;
  readonly actions: CesiumMapActions;
}

export function MapDebugPanel({
  config,
  telemetry,
  worldTelemetry,
  vehicleTelemetry,
  buildingsLoading,
  actions,
}: MapDebugPanelProps) {
  const { camera } = telemetry;
  const [tokenInput, setTokenInput] = useState(config.cesiumIonToken ?? '');
  const [showTokenForm, setShowTokenForm] = useState(false);

  return (
    <aside className="hud-panel hud-panel-interactive" aria-label="Kielce Map Debug Panel">
      <header className="hud-header">
        <div>
          <h1 className="hud-title">{config.appTitle}</h1>
          <p className="hud-subtitle">
            {config.world.cityName}, {config.world.voivodeship} (TERYT {config.world.terytCode})
          </p>
        </div>
        <span
          className={`badge ${telemetry.pendingTiles > 0 || buildingsLoading ? 'badge-warn' : 'badge-ok'}`}
        >
          {buildingsLoading
            ? 'Loading 3D'
            : telemetry.pendingTiles > 0
              ? `Tiles: ${telemetry.pendingTiles}`
              : 'Live'}
        </span>
      </header>

      <dl className="hud-grid">
        <div>
          <dt>Latitude</dt>
          <dd>{camera.latitude.toFixed(6)}° N</dd>
        </div>
        <div>
          <dt>Longitude</dt>
          <dd>{camera.longitude.toFixed(6)}° E</dd>
        </div>
        <div>
          <dt>Altitude</dt>
          <dd>{camera.altitudeMeters.toFixed(1)} m</dd>
        </div>
        <div>
          <dt>Heading / Pitch</dt>
          <dd>
            {camera.headingDegrees.toFixed(0)}° / {camera.pitchDegrees.toFixed(0)}°
          </dd>
        </div>
        <div>
          <dt>Terrain</dt>
          <dd>{telemetry.terrainSource}</dd>
        </div>
        <div>
          <dt>3D Buildings</dt>
          <dd>
            {telemetry.buildingSource}
            {telemetry.buildingCount > 0 ? ` (${telemetry.buildingCount})` : ''}
          </dd>
        </div>
        <div>
          <dt>Test Area</dt>
          <dd>{telemetry.withinBounds ? 'Inside Kielce BBox' : 'Outside BBox'}</dd>
        </div>
        <div>
          <dt>Three.js Sync</dt>
          <dd>
            {worldTelemetry.isSynced
              ? `Active (${worldTelemetry.placedObjectsCount} obj)`
              : 'Waiting'}
          </dd>
        </div>
        <div>
          <dt>Vehicle GLB</dt>
          <dd>
            {worldTelemetry.vehicleLoaded
              ? 'Loaded (1:1 m)'
              : worldTelemetry.vehicleError
                ? 'Load Error'
                : 'Loading...'}
          </dd>
        </div>
        <div>
          <dt>Vehicle ENU (m)</dt>
          <dd>
            E {worldTelemetry.vehicleLocalEnu.x.toFixed(1)} · N{' '}
            {(-worldTelemetry.vehicleLocalEnu.z).toFixed(1)} · U{' '}
            {worldTelemetry.vehicleLocalEnu.y.toFixed(1)}
          </dd>
        </div>
        <div>
          <dt>Rapier Physics</dt>
          <dd>
            {vehicleTelemetry.wheelsInContact}/4 wheels · {worldTelemetry.physicsColliderCount}{' '}
            colliders ({worldTelemetry.activeRegionsCount} regions)
          </dd>
        </div>
        <div>
          <dt>Performance</dt>
          <dd>
            {worldTelemetry.performance.fps} FPS · {worldTelemetry.performance.avgFrameMs} ms (p95{' '}
            {worldTelemetry.performance.p95FrameMs} ms)
          </dd>
        </div>
        <div>
          <dt>CPU / GPU</dt>
          <dd>
            Phys {worldTelemetry.performance.physicsMs} ms · Draw{' '}
            {worldTelemetry.performance.drawCalls} · Tris {worldTelemetry.performance.triangles}
          </dd>
        </div>
        {worldTelemetry.performance.jsHeapMb !== null && (
          <div>
            <dt>JS Heap</dt>
            <dd>{worldTelemetry.performance.jsHeapMb} MB</dd>
          </div>
        )}
      </dl>

      <div className="hud-controls">
        <div className="hud-control-row">
          <span className="hud-label">Provider</span>
          <div className="segmented-group">
            <button
              type="button"
              className={telemetry.provider === 'open-data' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => actions.setProvider('open-data')}
            >
              Open Data
            </button>
            <button
              type="button"
              className={telemetry.provider === 'cesium-ion' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => {
                if (!tokenInput.trim() && !config.cesiumIonToken) {
                  setShowTokenForm(true);
                }
                actions.setProvider('cesium-ion');
              }}
            >
              Cesium ion
            </button>
            <button
              type="button"
              className={telemetry.provider === 'photorealistic-3d' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => {
                if (!tokenInput.trim() && !config.cesiumIonToken) {
                  setShowTokenForm(true);
                }
                actions.setProvider('photorealistic-3d');
              }}
            >
              3D Photo
            </button>
          </div>
        </div>

        {showTokenForm && (
          <form
            className="token-form"
            onSubmit={(e) => {
              e.preventDefault();
              actions.setCesiumIonToken(tokenInput);
              setShowTokenForm(false);
            }}
          >
            <input
              type="password"
              className="token-input"
              placeholder="Paste Cesium ion token..."
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              aria-label="Cesium ion access token"
            />
            <button type="submit" className="seg-btn active">
              Apply
            </button>
          </form>
        )}

        <div className="hud-control-row">
          <span className="hud-label">Imagery</span>
          <div className="segmented-group">
            <button
              type="button"
              className={telemetry.imagery === 'osm' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => actions.setImageryLayer('osm')}
            >
              OSM
            </button>
            <button
              type="button"
              className={telemetry.imagery === 'satellite' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => actions.setImageryLayer('satellite')}
            >
              Satellite
            </button>
          </div>
        </div>

        <div className="hud-control-row">
          <span className="hud-label">Surface</span>
          <div className="segmented-group">
            <button
              type="button"
              className={vehicleTelemetry.roadSurface === 'asphalt' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => actions.setRoadSurface('asphalt')}
            >
              Asphalt
            </button>
            <button
              type="button"
              className={
                vehicleTelemetry.roadSurface === 'cobblestone' ? 'seg-btn active' : 'seg-btn'
              }
              onClick={() => actions.setRoadSurface('cobblestone')}
            >
              Cobble
            </button>
            <button
              type="button"
              className={vehicleTelemetry.roadSurface === 'wet' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => actions.setRoadSurface('wet')}
            >
              Wet
            </button>
          </div>
        </div>

        <div className="hud-toggles">
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={telemetry.buildingsVisible}
              onChange={(e) => actions.setBuildingsVisible(e.target.checked)}
            />
            <span>3D Buildings</span>
          </label>
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={telemetry.boundsVisible}
              onChange={(e) => actions.setBoundsVisible(e.target.checked)}
            />
            <span>Show Bounds</span>
          </label>
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={telemetry.constrainToBounds}
              onChange={(e) => actions.setConstrainToBounds(e.target.checked)}
            />
            <span>Lock to Kielce</span>
          </label>
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={worldTelemetry.calibrationVisible}
              onChange={(e) => actions.setCalibrationVisible(e.target.checked)}
            />
            <span>Origin Axes</span>
          </label>
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={worldTelemetry.physicsDebugVisible}
              onChange={(e) => actions.setPhysicsDebugVisible(e.target.checked)}
            />
            <span>Physics Debug</span>
          </label>
        </div>
      </div>
    </aside>
  );
}
