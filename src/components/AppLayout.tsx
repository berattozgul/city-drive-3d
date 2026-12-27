import type { ReactNode } from 'react';
import type { GameConfig } from '../types/config';
import type { EngineTelemetry } from '../types/simulation';

interface AppLayoutProps {
  readonly config: GameConfig;
  readonly telemetry: EngineTelemetry;
  readonly children: ReactNode;
}

export function AppLayout({ config, telemetry, children }: AppLayoutProps) {
  const { origin, cityName, voivodeship } = config.world;

  return (
    <div className="app-layout">
      <main className="viewport-stage">{children}</main>

      {config.showDebugHud && (
        <aside className="hud-panel" aria-label="Simulation Telemetry">
          <header className="hud-header">
            <h1 className="hud-title">{config.appTitle}</h1>
            <span className={`badge ${telemetry.physicsReady ? 'badge-ok' : 'badge-warn'}`}>
              Rapier {telemetry.physicsReady ? 'Ready' : 'Init'}
            </span>
          </header>

          <dl className="hud-grid">
            <div>
              <dt>Location</dt>
              <dd>
                {cityName}, {voivodeship}
              </dd>
            </div>
            <div>
              <dt>ENU Origin</dt>
              <dd>
                {origin.latitude.toFixed(4)}° N, {origin.longitude.toFixed(4)}° E
              </dd>
            </div>
            <div>
              <dt>Mode / Quality</dt>
              <dd>
                {telemetry.mode} · {config.render.quality}
              </dd>
            </div>
            <div>
              <dt>Performance</dt>
              <dd>
                {telemetry.fps} FPS ({telemetry.frameTimeMs} ms)
              </dd>
            </div>
            <div>
              <dt>Camera ENU (m)</dt>
              <dd>
                E {telemetry.cameraPositionEnu.east.toFixed(1)} · N{' '}
                {telemetry.cameraPositionEnu.north.toFixed(1)} · U{' '}
                {telemetry.cameraPositionEnu.up.toFixed(1)}
              </dd>
            </div>
            <div>
              <dt>Cesium ion Token</dt>
              <dd>{telemetry.cesiumConfigured ? 'Configured' : 'Open-Data Mode'}</dd>
            </div>
          </dl>
        </aside>
      )}
    </div>
  );
}
