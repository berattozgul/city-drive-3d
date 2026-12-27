import { useEffect, useRef } from 'react';
import type { KielceRoadSegment } from '../services/kielceRoadsService';
import type { PlayerControlMode } from '../types/character';
import type { Wgs84Coordinate } from '../types/geo';

interface MinimapProps {
  readonly roads: readonly KielceRoadSegment[];
  readonly origin: Wgs84Coordinate;
  readonly playerMode: PlayerControlMode;
  readonly playerEnu: { readonly x: number; readonly z: number };
  readonly vehicleEnu: { readonly x: number; readonly z: number };
  readonly headingDegrees: number;
}

const WGS84_R = 6_378_137;
const DEG2RAD = Math.PI / 180;
const MAP_RADIUS_METERS = 260;

export function Minimap({
  roads,
  origin,
  playerMode,
  playerEnu,
  vehicleEnu,
  headingDegrees,
}: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssSize = 184;
    if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
      canvas.width = cssSize * dpr;
      canvas.height = cssSize * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const scale = (cssSize * 0.5) / MAP_RADIUS_METERS;
    const cosLat = Math.cos(origin.latitude * DEG2RAD);

    // Clean dark asphalt radar background
    ctx.clearRect(0, 0, cssSize, cssSize);
    ctx.fillStyle = '#0c111a';
    ctx.fillRect(0, 0, cssSize, cssSize);

    // Subtle concentric range rings
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (const r of [42, 82]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Draw Kielce OSM road network relative to player position
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const road of roads) {
      if (road.points.length < 2) continue;

      switch (road.roadClass) {
        case 'primary':
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
          ctx.lineWidth = 3.2;
          break;
        case 'secondary':
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
          ctx.lineWidth = 2.2;
          break;
        case 'pedestrian':
          ctx.strokeStyle = 'rgba(217, 168, 92, 0.55)';
          ctx.lineWidth = 1.6;
          break;
        default:
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
          ctx.lineWidth = 1.3;
          break;
      }

      ctx.beginPath();
      for (let i = 0; i < road.points.length; i += 1) {
        const pt = road.points[i];
        if (!pt) continue;
        const [lon, lat] = pt;
        const eastM = (lon - origin.longitude) * DEG2RAD * WGS84_R * cosLat;
        const southM = -(lat - origin.latitude) * DEG2RAD * WGS84_R;
        const sx = cx + (eastM - playerEnu.x) * scale;
        const sy = cy + (southM - playerEnu.z) * scale;
        if (i === 0) {
          ctx.moveTo(sx, sy);
        } else {
          ctx.lineTo(sx, sy);
        }
      }
      ctx.stroke();
    }

    // Parked car marker when walking on foot
    if (playerMode === 'walking') {
      const carX = cx + (vehicleEnu.x - playerEnu.x) * scale;
      const carY = cy + (vehicleEnu.z - playerEnu.z) * scale;
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#0c111a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(carX, carY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player heading chevron / dot at center
    ctx.save();
    ctx.translate(cx, cy);
    if (playerMode === 'driving') {
      ctx.rotate(headingDegrees * DEG2RAD);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0c111a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5.5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = '#0c111a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }, [roads, origin, playerMode, playerEnu, vehicleEnu, headingDegrees]);

  return (
    <div className="minimap-frame" aria-label="Kielce Road Minimap">
      <canvas ref={canvasRef} className="minimap-canvas" />
      <span className="minimap-north" aria-hidden="true">
        N
      </span>
      <span className="minimap-city">KIELCE · RYNEK</span>
    </div>
  );
}
