import type { LoadingProgress } from '../types/simulation';

interface LoadingScreenProps {
  readonly title: string;
  readonly state: LoadingProgress;
}

export function LoadingScreen({ title, state }: LoadingScreenProps) {
  if (state.isReady) {
    return null;
  }

  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <div className="loading-card">
        <p className="loading-eyebrow">KIELCE, POLAND · 3D DRIVING SIMULATOR</p>
        <h1 className="loading-title">{title}</h1>

        {state.error ? (
          <p className="loading-error" role="alert">
            {state.error}
          </p>
        ) : (
          <>
            <div className="loading-bar-track" aria-hidden="true">
              <div className="loading-bar-fill" style={{ width: `${state.progress}%` }} />
            </div>
            <div className="loading-meta">
              <span>{state.stage}</span>
              <span>{state.progress}%</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
