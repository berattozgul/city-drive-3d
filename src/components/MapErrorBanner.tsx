import type { MapErrorInfo } from '../types/map';

interface MapErrorBannerProps {
  readonly error: MapErrorInfo | null;
  readonly onRetryBuildings: () => void;
  readonly onDismiss: () => void;
}

export function MapErrorBanner({ error, onRetryBuildings, onDismiss }: MapErrorBannerProps) {
  if (!error) {
    return null;
  }

  return (
    <div className="map-error-banner" role="alert">
      <div className="map-error-copy">
        <strong>{error.code.replace(/_/g, ' ')}:</strong> {error.message}
      </div>
      <div className="map-error-actions">
        {error.code === 'BUILDINGS_ERROR' && (
          <button type="button" className="banner-btn" onClick={onRetryBuildings}>
            Retry
          </button>
        )}
        {error.recoverable && (
          <button type="button" className="banner-btn" onClick={onDismiss}>
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
