import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CesiumViewport } from './components/CesiumViewport';
import { ControlsModal } from './components/ControlsModal';
import { InGameHud } from './components/InGameHud';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import { MapDebugPanel } from './components/MapDebugPanel';
import { MapErrorBanner } from './components/MapErrorBanner';
import { MapNavigationControls } from './components/MapNavigationControls';
import { PauseMenu } from './components/PauseMenu';
import { SettingsModal } from './components/SettingsModal';
import { VehicleSelectModal } from './components/VehicleSelectModal';
import { getVehiclePreset } from './game/vehicles/vehicleCatalog';
import { useCesiumMap } from './hooks/useCesiumMap';
import { fetchKielceRoads, type KielceRoadSegment } from './services/kielceRoadsService';
import {
  DEFAULT_GAME_SETTINGS,
  loadGameSettings,
  saveGameSettings,
} from './services/settingsStore';
import type { GameSettings, VehiclePresetId } from './types/settings';
import { createGameConfig } from './utils/gameConfig';

type AppScreen = 'main-menu' | 'playing' | 'paused';
type ActiveModal = 'none' | 'vehicles' | 'settings' | 'controls';

export function App() {
  const cesiumContainerRef = useRef<HTMLDivElement | null>(null);
  const threeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const config = useMemo(() => createGameConfig(), []);

  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [screen, setScreen] = useState<AppScreen>('main-menu');
  const [modal, setModal] = useState<ActiveModal>('none');
  const [roads, setRoads] = useState<readonly KielceRoadSegment[]>([]);

  const {
    loading,
    telemetry,
    worldTelemetry,
    vehicleTelemetry,
    characterTelemetry,
    playerMode,
    error,
    actions,
  } = useCesiumMap(cesiumContainerRef, threeCanvasRef, config);

  // Fetch Kielce OSM road network once for the geographical minimap
  useEffect(() => {
    let cancelled = false;
    void fetchKielceRoads(config.world.testAreaBounds).then((loadedRoads) => {
      if (!cancelled) {
        setRoads(loadedRoads);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [config.world.testAreaBounds]);

  // Persist settings and push live changes to GameWorld & CesiumMapManager
  useEffect(() => {
    saveGameSettings(settings);
    actions.applySettings(settings);
  }, [settings, actions]);

  // Synchronize simulation pause state with active menu/modal
  const isSimulationPaused = screen !== 'playing' || modal !== 'none';
  useEffect(() => {
    actions.setPaused(isSimulationPaused);
  }, [isSimulationPaused, actions]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings(DEFAULT_GAME_SETTINGS);
  }, []);

  const handleSelectVehicle = useCallback((vehicleId: VehiclePresetId) => {
    setSettings((prev) => ({ ...prev, selectedVehicleId: vehicleId }));
  }, []);

  const handleToggleDevTools = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      graphics: {
        ...prev.graphics,
        showDeveloperTools: !prev.graphics.showDeveloperTools,
      },
    }));
  }, []);

  const handleStartDrive = useCallback(() => {
    actions.setCameraMode(settings.camera.defaultVehicleCamera);
    setModal('none');
    setScreen('playing');
  }, [actions, settings.camera.defaultVehicleCamera]);

  // Global Esc (Pause / Close Modal) and F3 (Developer Telemetry) hotkeys
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.code === 'Escape') {
        if (modal !== 'none') {
          setModal('none');
        } else if (screen === 'playing') {
          setScreen('paused');
        } else if (screen === 'paused') {
          setScreen('playing');
        }
      } else if (event.code === 'F3') {
        event.preventDefault();
        handleToggleDevTools();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal, screen, handleToggleDevTools]);

  const activeVehiclePreset = getVehiclePreset(settings.selectedVehicleId);
  const showDevOverlay =
    settings.graphics.showDeveloperTools && screen === 'playing' && modal === 'none';

  return (
    <div className="app-layout">
      <main className="viewport-stage">
        <CesiumViewport containerRef={cesiumContainerRef} />
        <canvas
          ref={threeCanvasRef}
          className="three-overlay-canvas"
          aria-label="Three.js GameWorld Overlay"
        />

        <LoadingScreen
          title={config.appTitle}
          state={{
            progress: loading.progress,
            stage: loading.stage,
            isReady: !loading.isInitialLoading,
            error: error && !error.recoverable ? error.message : null,
          }}
        />

        <MapErrorBanner
          error={error}
          onRetryBuildings={actions.retryBuildings}
          onDismiss={actions.dismissError}
        />

        {!loading.isInitialLoading && screen === 'main-menu' && modal === 'none' && (
          <MainMenu
            selectedVehicleId={settings.selectedVehicleId}
            onStartDrive={handleStartDrive}
            onOpenVehicles={() => setModal('vehicles')}
            onOpenSettings={() => setModal('settings')}
            onOpenControls={() => setModal('controls')}
          />
        )}

        {!loading.isInitialLoading && screen === 'playing' && worldTelemetry.vehicleLoaded && (
          <InGameHud
            settings={settings}
            roads={roads}
            origin={config.world.origin}
            playerMode={playerMode}
            vehicle={vehicleTelemetry}
            character={characterTelemetry}
            actions={actions}
            onOpenPause={() => setScreen('paused')}
            onToggleDevTools={handleToggleDevTools}
          />
        )}

        {showDevOverlay && (
          <>
            <MapDebugPanel
              config={config}
              telemetry={telemetry}
              worldTelemetry={worldTelemetry}
              vehicleTelemetry={vehicleTelemetry}
              buildingsLoading={loading.buildingsLoading}
              actions={actions}
            />
            <MapNavigationControls actions={actions} />
          </>
        )}

        {screen === 'paused' && modal === 'none' && (
          <PauseMenu
            vehicleName={activeVehiclePreset.name}
            onResume={() => setScreen('playing')}
            onResetVehicle={() => {
              actions.resetVehicle();
              setScreen('playing');
            }}
            onOpenVehicles={() => setModal('vehicles')}
            onOpenSettings={() => setModal('settings')}
            onOpenControls={() => setModal('controls')}
            onReturnToMainMenu={() => setScreen('main-menu')}
          />
        )}

        {modal === 'vehicles' && (
          <VehicleSelectModal
            selectedVehicleId={settings.selectedVehicleId}
            onSelect={handleSelectVehicle}
            onClose={() => setModal('none')}
          />
        )}

        {modal === 'settings' && (
          <SettingsModal
            settings={settings}
            onUpdate={handleUpdateSettings}
            onResetDefaults={handleResetSettings}
            onClose={() => setModal('none')}
          />
        )}

        {modal === 'controls' && <ControlsModal onClose={() => setModal('none')} />}
      </main>
    </div>
  );
}
