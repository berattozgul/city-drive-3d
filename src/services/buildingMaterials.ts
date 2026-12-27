import { Cartesian2, Color, ImageMaterialProperty, type MaterialProperty } from 'cesium';
import type { KielceBuildingFeature } from '../types/map';

export type BuildingStyleCategory = 'historic' | 'residential' | 'commercial' | 'default';
type WallTextureKind = 'plaster' | 'brick' | 'stone' | 'glass';
type RoofTextureKind = 'tiles' | 'metal' | 'flat';

const KIELCE_OLD_TOWN_WALL_PALETTE: readonly string[] = [
  '#e7dac4', // warm sandstone
  '#e4c9a0', // Kielce ochre
  '#dfd5c6', // lime plaster
  '#d9b99b', // muted terracotta cream
  '#d8d2c7', // pale stone
  '#e6d2b5', // warm cream
  '#cfd3d6', // light slate plaster
  '#d7c3ae', // soft beige
];

const KIELCE_ROOF_PALETTE: Readonly<Record<BuildingStyleCategory, readonly string[]>> = {
  historic: ['#9b4c36', '#8d4330', '#5c8471'],
  residential: ['#8b4a39', '#6e5f56', '#5e5a57'],
  commercial: ['#5c6672', '#4c5661', '#6b7280'],
  default: ['#7a5244', '#6d6660', '#5f6770'],
};

const facadeCanvasCache = new Map<string, HTMLCanvasElement>();
const roofCanvasCache = new Map<string, HTMLCanvasElement>();

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  if (Number.isNaN(num)) {
    return hex;
  }
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + delta));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + delta));
  const b = Math.min(255, Math.max(0, (num & 255) + delta));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function classifyBuildingStyle(buildingType: string): BuildingStyleCategory {
  switch (buildingType.toLowerCase()) {
    case 'historic':
    case 'cathedral':
    case 'church':
    case 'public':
    case 'civic':
    case 'palace':
    case 'museum':
    case 'townhall':
      return 'historic';
    case 'commercial':
    case 'office':
    case 'retail':
    case 'supermarket':
    case 'industrial':
      return 'commercial';
    case 'apartments':
    case 'residential':
    case 'house':
    case 'detached':
    case 'terrace':
      return 'residential';
    default:
      return 'default';
  }
}

function resolveWallTextureKind(
  category: BuildingStyleCategory,
  wallMaterial: string | null,
): WallTextureKind {
  if (wallMaterial) {
    if (wallMaterial.includes('brick')) return 'brick';
    if (wallMaterial.includes('stone') || wallMaterial.includes('limestone')) return 'stone';
    if (wallMaterial.includes('glass') || wallMaterial.includes('metal')) return 'glass';
    return 'plaster';
  }
  if (category === 'commercial') return 'glass';
  if (category === 'historic') return 'stone';
  return 'plaster';
}

function resolveRoofTextureKind(
  category: BuildingStyleCategory,
  roofMaterial: string | null,
  roofShape: string | null,
): RoofTextureKind {
  if (roofMaterial) {
    if (roofMaterial.includes('tile') || roofMaterial.includes('slate')) return 'tiles';
    if (
      roofMaterial.includes('metal') ||
      roofMaterial.includes('copper') ||
      roofMaterial.includes('zinc')
    ) {
      return 'metal';
    }
    if (
      roofMaterial.includes('tar') ||
      roofMaterial.includes('gravel') ||
      roofMaterial.includes('concrete')
    ) {
      return 'flat';
    }
  }
  if (roofShape === 'flat') return 'flat';
  if (category === 'commercial') return 'flat';
  return 'tiles';
}

function paintWallSurfaceGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  kind: WallTextureKind,
): void {
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (kind === 'brick') {
    const brickH = 12;
    const brickW = 28;
    ctx.strokeStyle = shadeHex(baseHex, -28);
    ctx.lineWidth = 1.2;
    for (let row = 0; row < size / brickH; row += 1) {
      const y = row * brickH;
      const offset = (row % 2) * (brickW / 2);
      for (let x = -brickW; x < size + brickW; x += brickW) {
        const tone = ((row * 7 + x * 3) % 15) - 7;
        ctx.fillStyle = shadeHex(baseHex, tone);
        ctx.fillRect(x + offset + 1, y + 1, brickW - 2, brickH - 2);
      }
    }
    return;
  }

  if (kind === 'stone') {
    const blockH = 24;
    const blockW = 48;
    for (let row = 0; row < size / blockH; row += 1) {
      const y = row * blockH;
      const offset = (row % 2) * (blockW / 2);
      for (let x = -blockW; x < size + blockW; x += blockW) {
        const tone = ((row * 11 + x * 5) % 13) - 6;
        ctx.fillStyle = shadeHex(baseHex, tone);
        ctx.fillRect(x + offset + 1, y + 1, blockW - 2, blockH - 2);
      }
    }
    return;
  }

  if (kind === 'glass') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, shadeHex(baseHex, 14));
    grad.addColorStop(0.5, shadeHex(baseHex, -12));
    grad.addColorStop(1, shadeHex(baseHex, 8));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return;
  }

  // Subtle lime plaster weathering & tonal variation
  for (let i = 0; i < 420; i += 1) {
    const px = (i * 97) % size;
    const py = (i * 53) % size;
    const w = 10 + (i % 24);
    const h = 8 + (i % 18);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.035)';
    ctx.fillRect(px, py, w, h);
  }
}

function getOrCreateFacadeCanvas(
  category: BuildingStyleCategory,
  wallHex: string,
  kind: WallTextureKind,
  seed: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const key = `${category}|${wallHex}|${kind}|${seed % 3}`;
  const cached = facadeCanvasCache.get(key);
  if (cached) {
    return cached;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  paintWallSurfaceGrain(ctx, size, wallHex, kind);

  const cols = kind === 'glass' ? 6 : category === 'historic' ? 4 : 5;
  const rows = 4;
  const cellW = size / cols;
  const cellH = size / rows;

  const trimLight = shadeHex(wallHex, 24);
  const trimDark = shadeHex(wallHex, -34);

  // Ground-floor stone plinth band (bottom row)
  const groundY = size - cellH;
  ctx.fillStyle = shadeHex(wallHex, -18);
  ctx.fillRect(0, groundY, size, cellH);

  // Subtle ambient occlusion gradient along top eaves and ground base
  const topAo = ctx.createLinearGradient(0, 0, 0, 34);
  topAo.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  topAo.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, size, 34);

  const bottomAo = ctx.createLinearGradient(0, size - 26, 0, size);
  bottomAo.addColorStop(0, 'rgba(15, 23, 42, 0)');
  bottomAo.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
  ctx.fillStyle = bottomAo;
  ctx.fillRect(0, size - 26, size, 26);

  // Horizontal cornices / stringcourses between stories
  for (let r = 0; r < rows; r += 1) {
    const y = Math.round(r * cellH);
    ctx.fillStyle = trimLight;
    ctx.fillRect(0, y, size, 4);
    ctx.fillStyle = trimDark;
    ctx.fillRect(0, y + 4, size, 2);
  }

  // Render windows per floor
  const arched = category === 'historic';
  for (let r = 0; r < rows; r += 1) {
    const isGround = r === rows - 1;
    for (let c = 0; c < cols; c += 1) {
      const padX = kind === 'glass' ? cellW * 0.08 : cellW * 0.22;
      const padY = isGround ? cellH * 0.14 : cellH * 0.2;
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = isGround ? cellH * 0.72 : cellH * 0.58;

      // Exterior stucco surround & lintel shadow
      ctx.fillStyle = trimLight;
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
      ctx.fillRect(wx, wy, ww, 5);

      // Deep recessed glass gradient
      const glassGrad = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      const litRoom = (r * 13 + c * 7 + seed) % 7 === 0;
      if (kind === 'glass') {
        glassGrad.addColorStop(0, '#335c81');
        glassGrad.addColorStop(0.5, '#1d3557');
        glassGrad.addColorStop(1, '#0f172a');
      } else if (litRoom) {
        glassGrad.addColorStop(0, '#475569');
        glassGrad.addColorStop(0.6, '#64594a');
        glassGrad.addColorStop(1, '#9c8358');
      } else {
        glassGrad.addColorStop(0, '#2b3b4e');
        glassGrad.addColorStop(0.55, '#1b2635');
        glassGrad.addColorStop(1, '#111827');
      }

      ctx.fillStyle = glassGrad;
      if (arched && !isGround) {
        ctx.beginPath();
        const radius = ww / 2;
        ctx.arc(wx + radius, wy + radius, radius, Math.PI, 0, false);
        ctx.lineTo(wx + ww, wy + wh);
        ctx.lineTo(wx, wy + wh);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(wx, wy, ww, wh);
      }

      // Sky reflection diagonal sheen
      ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.beginPath();
      ctx.moveTo(wx + 2, wy + 2);
      ctx.lineTo(wx + ww * 0.6, wy + 2);
      ctx.lineTo(wx + 2, wy + wh * 0.55);
      ctx.closePath();
      ctx.fill();

      // Window mullions & sill
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.45, ww, 2.5);

      // Protruding window sill + drop shadow
      ctx.fillStyle = trimLight;
      ctx.fillRect(wx - 5, wy + wh + 2, ww + 10, 5);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(wx - 4, wy + wh + 7, ww + 8, 3);
    }
  }

  if (facadeCanvasCache.size < 24) {
    facadeCanvasCache.set(key, canvas);
  }
  return canvas;
}

function getOrCreateRoofCanvas(roofHex: string, kind: RoofTextureKind): HTMLCanvasElement | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const key = `${roofHex}|${kind}`;
  const cached = roofCanvasCache.get(key);
  if (cached) {
    return cached;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  ctx.fillStyle = roofHex;
  ctx.fillRect(0, 0, size, size);

  if (kind === 'tiles') {
    const tileH = 16;
    const tileW = 20;
    for (let y = 0; y < size; y += tileH) {
      const offset = ((y / tileH) % 2) * (tileW / 2);
      for (let x = -tileW; x < size + tileW; x += tileW) {
        const tone = ((x * 3 + y * 5) % 15) - 7;
        ctx.fillStyle = shadeHex(roofHex, tone);
        ctx.fillRect(x + offset + 1, y + 1, tileW - 2, tileH - 2);
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.fillRect(0, y + tileH - 2, size, 2);
    }
  } else if (kind === 'metal') {
    // Standing-seam metal ribs
    for (let x = 0; x < size; x += 24) {
      ctx.fillStyle = shadeHex(roofHex, 16);
      ctx.fillRect(x, 0, 2, size);
      ctx.fillStyle = shadeHex(roofHex, -22);
      ctx.fillRect(x + 2, 0, 2, size);
    }
  } else {
    // Bitumen / gravel flat roof panels
    for (let i = 0; i < 350; i += 1) {
      const px = (i * 83) % size;
      const py = (i * 47) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.06)';
      ctx.fillRect(px, py, 4, 4);
    }
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, size - 16, size - 16);
  }

  if (roofCanvasCache.size < 24) {
    roofCanvasCache.set(key, canvas);
  }
  return canvas;
}

/**
 * Creates a realistic architectural facade MaterialProperty driven by real OSM
 * building:colour, building:material, building:levels, and Kielce regional palettes.
 */
export function createBuildingFacadeMaterial(
  feature: KielceBuildingFeature,
): MaterialProperty | Color {
  const category = classifyBuildingStyle(feature.buildingType);
  const seed = hashString(feature.id);
  const wallHex =
    feature.wallColor ??
    KIELCE_OLD_TOWN_WALL_PALETTE[seed % KIELCE_OLD_TOWN_WALL_PALETTE.length] ??
    '#e4d8c5';
  const kind = resolveWallTextureKind(category, feature.wallMaterial);

  const canvas = getOrCreateFacadeCanvas(category, wallHex, kind, seed);
  if (!canvas) {
    return Color.fromCssColorString(wallHex);
  }

  const verticalRepeat = Math.max(1, Number((feature.levels / 4).toFixed(2)));
  return new ImageMaterialProperty({
    image: canvas,
    repeat: new Cartesian2(2, verticalRepeat),
  });
}

/**
 * Creates a textured roof MaterialProperty driven by real OSM roof:colour, roof:material, and roof:shape.
 */
export function createBuildingRoofMaterial(
  feature: KielceBuildingFeature,
): MaterialProperty | Color {
  const category = classifyBuildingStyle(feature.buildingType);
  const seed = hashString(feature.id);
  const palette = KIELCE_ROOF_PALETTE[category];
  const roofHex = feature.roofColor ?? palette[seed % palette.length] ?? '#7a5244';
  const kind = resolveRoofTextureKind(category, feature.roofMaterial, feature.roofShape);

  const canvas = getOrCreateRoofCanvas(roofHex, kind);
  if (!canvas) {
    return Color.fromCssColorString(roofHex);
  }

  return new ImageMaterialProperty({
    image: canvas,
    repeat: new Cartesian2(2, 2),
  });
}

export function hasPitchedRoofSilhouette(feature: KielceBuildingFeature): boolean {
  if (feature.roofShape) {
    return ['gabled', 'hipped', 'pyramidal', 'mansard', 'half-hipped'].includes(feature.roofShape);
  }
  const category = classifyBuildingStyle(feature.buildingType);
  return category === 'historic' || feature.buildingType === 'house';
}
