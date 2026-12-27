import { KIELCE_CAMERA_BOOKMARKS } from '../game/world/kielceBookmarks';
import type { CesiumMapActions } from '../hooks/useCesiumMap';

interface MapNavigationControlsProps {
  readonly actions: CesiumMapActions;
}

export function MapNavigationControls({ actions }: MapNavigationControlsProps) {
  return (
    <nav className="map-nav-controls" aria-label="Map Camera Controls">
      <div className="nav-card">
        <p className="nav-section-title">Kielce Landmarks</p>
        <div className="bookmark-list">
          {KIELCE_CAMERA_BOOKMARKS.map((bookmark) => (
            <button
              key={bookmark.id}
              type="button"
              className="nav-btn"
              title={bookmark.description}
              onClick={() => actions.flyToBookmark(bookmark)}
            >
              {bookmark.label}
            </button>
          ))}
        </div>
      </div>

      <div className="nav-card">
        <p className="nav-section-title">Camera Controls</p>
        <div className="camera-btn-grid">
          <button type="button" className="nav-btn" onClick={actions.zoomIn} aria-label="Zoom in">
            + Zoom
          </button>
          <button type="button" className="nav-btn" onClick={actions.zoomOut} aria-label="Zoom out">
            - Zoom
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={actions.rotateLeft}
            aria-label="Rotate left"
          >
            ↺ Rotate L
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={actions.rotateRight}
            aria-label="Rotate right"
          >
            ↻ Rotate R
          </button>
          <button type="button" className="nav-btn" onClick={actions.tiltUp} aria-label="Tilt up">
            ▲ Tilt Up
          </button>
          <button
            type="button"
            className="nav-btn"
            onClick={actions.tiltDown}
            aria-label="Tilt down"
          >
            ▼ Tilt Down
          </button>
        </div>
        <button type="button" className="nav-btn nav-btn-primary" onClick={actions.resetView}>
          Reset to Kielce Rynek
        </button>
      </div>
    </nav>
  );
}
