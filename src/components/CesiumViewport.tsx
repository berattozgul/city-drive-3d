import 'cesium/Build/Cesium/Widgets/widgets.css';
import type { RefObject } from 'react';

interface CesiumViewportProps {
  readonly containerRef: RefObject<HTMLDivElement | null>;
}

export function CesiumViewport({ containerRef }: CesiumViewportProps) {
  return (
    <div ref={containerRef} className="cesium-viewport" aria-label="Kielce 3D Geographical Map" />
  );
}
