import type { RefObject } from 'react';

interface ViewportCanvasProps {
  readonly canvasRef: RefObject<HTMLCanvasElement | null>;
}

export function ViewportCanvas({ canvasRef }: ViewportCanvasProps) {
  return (
    <canvas
      ref={canvasRef}
      className="viewport-canvas"
      aria-label="Kielce City Drive 3D Viewport"
    />
  );
}
