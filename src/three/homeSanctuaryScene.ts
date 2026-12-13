import * as THREE from 'three';
import {
  Assistant3DEmote,
  Companion3DRig,
  buildCompanionCharacterRig,
  updateCompanionRigAnimation,
} from './companionBuilder';
import type { CompanionType } from '../utils/firestoreSync';

export type SanctuaryPortalId = 'classroom' | 'grammar' | 'games' | 'assistant';
export type SanctuaryCameraPreset = 'overview' | 'companion' | 'desk';
export type SanctuarySkyMood = 'day' | 'nap' | 'sulky' | 'celebrate';

export interface SanctuaryPortalMeta {
  id: SanctuaryPortalId;
  label: string;
  sublabel: string;
  accentHex: string;
  worldPos: THREE.Vector3;
  labelOffsetY: number;
}

export const SANCTUARY_PORTALS: ReadonlyArray<SanctuaryPortalMeta> = [
  {
    id: 'classroom',
    label: 'Lớp học',
    sublabel: 'Bài học & Nhiệm vụ',
    accentHex: '#0284C7',
    worldPos: new THREE.Vector3(-2.55, 0.04, -0.82),
    labelOffsetY: 1.78,
  },
  {
    id: 'grammar',
    label: 'Ngữ pháp',
    sublabel: 'Tháp Flyers',
    accentHex: '#059669',
    worldPos: new THREE.Vector3(2.55, 0.04, -0.82),
    labelOffsetY: 1.76,
  },
  {
    id: 'games',
    label: 'Mini Game',
    sublabel: '5 Trò chơi vui',
    accentHex: '#D97706',
    worldPos: new THREE.Vector3(2.2, 0.04, 1.32),
    labelOffsetY: 1.56,
  },
  {
    id: 'assistant',
    label: 'Hỏi Bubo',
    sublabel: 'Chat · Đố từ · Nhớ',
    accentHex: '#7C3AED',
    worldPos: new THREE.Vector3(-2.2, 0.04, 1.32),
    labelOffsetY: 1.56,
  },
];

export const ISLAND_CENTER_Y = 0.08;

export interface SanctuaryPortalNode {
  id: SanctuaryPortalId;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  floatingPart: THREE.Object3D;
  ringMesh: THREE.Mesh;
  baseFloatY: number;
  hoverAmount: number;
}

export interface SanctuaryFishNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  tailPivot: THREE.Group;
  leftFinPivot: THREE.Group;
  rightFinPivot: THREE.Group;
  radiusX: number;
  radiusZ: number;
  centerX: number;
  centerZ: number;
  baseY: number;
  speed: number;
  phase: number;
  direction: 1 | -1;
}

export interface SanctuaryFrogNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  throatMesh: THREE.Mesh;
  padMesh: THREE.Mesh;
  baseY: number;
  padBaseY: number;
  phase: number;
}

export interface SanctuaryBirdNode {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
  mode: 'perched' | 'flying';
  basePos: THREE.Vector3;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  flapPhase: number;
}

export interface StudySanctuaryWorld {
  worldGroup: THREE.Group;
  skyDomeMat: THREE.ShaderMaterial;
  sunGroup: THREE.Group;
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  deskLampLight: THREE.PointLight;
  rig: Companion3DRig;
  sanctuaryRing: THREE.Mesh;
  pondWaterDisc: THREE.Mesh;
  pondWaterBump: THREE.CanvasTexture;
  pondWaterNormal: THREE.CanvasTexture;
  waterfallStream: THREE.Mesh;
  pondFoamRing: THREE.Mesh;
  pondFish: SanctuaryFishNode[];
  pondFrog: SanctuaryFrogNode;
  sanctuaryBirds: SanctuaryBirdNode[];
  floatingBookGroup: THREE.Group;
  deskArmillary: THREE.Group;
  lanternOrb: THREE.Mesh;
  cloudsGroup: THREE.Group;
  distantIsletsGroup: THREE.Group;
  motesGroup: THREE.Group;
  portals: SanctuaryPortalNode[];
  hitProxies: THREE.Object3D[];
}

interface SkyPalette {
  top: THREE.Color;
  horizon: THREE.Color;
  bottom: THREE.Color;
  sunGlow: THREE.Color;
  fog: THREE.Color;
  keyColor: THREE.Color;
  keyIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
}

const SKY_PALETTES: Record<SanctuarySkyMood, SkyPalette> = {
  day: {
    top: new THREE.Color(0x1c69bd),
    horizon: new THREE.Color(0xdbeeff),
    bottom: new THREE.Color(0xe9dec9),
    sunGlow: new THREE.Color(0xffe9ba),
    fog: new THREE.Color(0xdceeff),
    keyColor: new THREE.Color(0xfff2db),
    keyIntensity: 2.95,
    hemiSky: new THREE.Color(0xc5e3ff),
    hemiGround: new THREE.Color(0x4a6638),
    hemiIntensity: 0.92,
  },
  celebrate: {
    top: new THREE.Color(0x1674c8),
    horizon: new THREE.Color(0xf6ecd6),
    bottom: new THREE.Color(0xf2e4c7),
    sunGlow: new THREE.Color(0xffdf99),
    fog: new THREE.Color(0xebeef2),
    keyColor: new THREE.Color(0xffecc7),
    keyIntensity: 3.1,
    hemiSky: new THREE.Color(0xd4ebff),
    hemiGround: new THREE.Color(0x5b753f),
    hemiIntensity: 0.98,
  },
  nap: {
    top: new THREE.Color(0x1f2854),
    horizon: new THREE.Color(0x886c9e),
    bottom: new THREE.Color(0xd49664),
    sunGlow: new THREE.Color(0xf5aa6c),
    fog: new THREE.Color(0x9a84a8),
    keyColor: new THREE.Color(0xfcd99d),
    keyIntensity: 1.85,
    hemiSky: new THREE.Color(0x7c8db8),
    hemiGround: new THREE.Color(0x3b4d3c),
    hemiIntensity: 0.78,
  },
  sulky: {
    top: new THREE.Color(0x3f648e),
    horizon: new THREE.Color(0xc2d5e6),
    bottom: new THREE.Color(0xd6dde4),
    sunGlow: new THREE.Color(0xe6ecf2),
    fog: new THREE.Color(0xc6d6e4),
    keyColor: new THREE.Color(0xecf2f8),
    keyIntensity: 2.15,
    hemiSky: new THREE.Color(0xb6cde2),
    hemiGround: new THREE.Color(0x4a5e44),
    hemiIntensity: 0.88,
  },
};

function seededHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function groundHeightAt(x: number, z: number): number {
  const distSq = x * x + z * z;
  if (distSq < 1.38 * 1.38) return ISLAND_CENTER_Y;
  // Back-right sunlit knoll smooth lift
  const kx = x - 1.65;
  const kz = z + 2.55;
  const kDist = Math.sqrt(kx * kx + kz * kz);
  if (kDist < 1.95) {
    const t = Math.max(0, 1 - kDist / 1.95);
    return 0.02 + t * t * 0.14;
  }
  return 0.02;
}

function displaceGeometryNoise(
  geo: THREE.BufferGeometry,
  radialAmp: number,
  verticalAmp: number,
  freq: number,
  seed: number,
  flattenTopY?: number
): THREE.BufferGeometry {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (flattenTopY !== undefined && y >= flattenTopY) continue;

    const ang = Math.atan2(z, x);
    const n1 = Math.sin(x * freq + seed * 3.1) * Math.cos(z * freq - seed * 2.3);
    const n2 = Math.sin(ang * 5 + y * freq * 1.4 + seed * 5.7) * 0.5;
    const n3 = Math.cos(ang * 9 - y * freq * 0.8 + seed) * 0.28;
    const combined = n1 * 0.55 + n2 + n3;

    const rLen = Math.hypot(x, z);
    if (rLen > 0.001) {
      const rScale = 1 + combined * radialAmp;
      pos.setX(i, x * rScale);
      pos.setZ(i, z * rScale);
    }
    pos.setY(i, y + combined * verticalAmp);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// PROCEDURAL PBR TEXTURES (Sobel normalMap + roughnessMap + botanical foliage)
// ============================================================================

function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  repeatWrap = true
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d');
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = w;
  normalCanvas.height = h;
  const nCtx = normalCanvas.getContext('2d');

  if (ctx && nCtx) {
    const src = ctx.getImageData(0, 0, w, h).data;
    const outImg = nCtx.createImageData(w, h);
    const dst = outImg.data;

    const sampleH = (x: number, y: number): number => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return src[(wy * w + wx) * 4] / 255;
    };

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const tl = sampleH(x - 1, y - 1);
        const t = sampleH(x, y - 1);
        const tr = sampleH(x + 1, y - 1);
        const l = sampleH(x - 1, y);
        const r = sampleH(x + 1, y);
        const bl = sampleH(x - 1, y + 1);
        const b = sampleH(x, y + 1);
        const br = sampleH(x + 1, y + 1);

        const dX = tr + 2 * r + br - (tl + 2 * l + bl);
        const dY = bl + 2 * b + br - (tl + 2 * t + tr);

        let nx = -dX * strength;
        let ny = -dY * strength;
        let nz = 1.0;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;

        const idx = (y * w + x) * 4;
        dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    nCtx.putImageData(outImg, 0, 0);
  }

  const tex = new THREE.CanvasTexture(normalCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  if (repeatWrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createContactShadowMap(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2 - 4);
    grad.addColorStop(0, 'rgba(15, 23, 18, 0.44)');
    grad.addColorStop(0.5, 'rgba(15, 23, 18, 0.16)');
    grad.addColorStop(1, 'rgba(15, 23, 18, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMeadowTurfTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (ctx && bCtx && rCtx) {
    // Rich natural botanical meadow olive-emerald gradient (zero neon toy green)
    const grad = ctx.createRadialGradient(size / 2, size / 2, 28, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#55853E');
    grad.addColorStop(0.55, '#4A7936');
    grad.addColorStop(1, '#3B652B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#DCDCDC';
    rCtx.fillRect(0, 0, size, size);

    // Subtle worn garden footpath paths radiating from central stone dais toward portals
    const center = size / 2;
    const pathAngles = [-2.4, -0.75, 0.68, 2.46];
    for (const ang of pathAngles) {
      for (let step = 0; step < 12; step += 1) {
        const dist = 85 + step * 11;
        const px = center + Math.cos(ang) * dist;
        const py = center + Math.sin(ang) * dist;
        const pathGrad = ctx.createRadialGradient(px, py, 2, px, py, 26);
        pathGrad.addColorStop(0, 'rgba(116, 102, 74, 0.24)');
        pathGrad.addColorStop(1, 'rgba(116, 102, 74, 0)');
        ctx.fillStyle = pathGrad;
        ctx.beginPath();
        ctx.arc(px, py, 26, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Organic loam soil, moss & clover patches
    for (let i = 0; i < 480; i += 1) {
      const x = seededHash(i * 1.37) * size;
      const y = seededHash(i * 2.91) * size;
      const r = 5 + seededHash(i * 4.13) * 16;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(104, 146, 68, 0.22)'
          : i % 4 === 1
          ? 'rgba(42, 82, 34, 0.22)'
          : i % 4 === 2
          ? 'rgba(98, 92, 62, 0.16)'
          : 'rgba(128, 162, 78, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = i % 2 === 0 ? 'rgba(175, 175, 175, 0.22)' : 'rgba(85, 85, 85, 0.22)';
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = i % 2 === 0 ? 'rgba(235, 235, 235, 0.25)' : 'rgba(195, 195, 195, 0.2)';
      rCtx.beginPath();
      rCtx.arc(x, y, r * 0.72, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Crisp organic turf grass blades for rich close-up surface grain
    ctx.lineCap = 'round';
    bCtx.lineCap = 'round';
    for (let i = 0; i < 3200; i += 1) {
      const x = seededHash(i * 7.11) * size;
      const y = seededHash(i * 11.43) * size;
      const len = 3 + seededHash(i * 3.77) * 6.5;
      const ang = -Math.PI / 2 + (seededHash(i * 5.29) - 0.5) * 1.1;
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;

      ctx.strokeStyle =
        i % 4 === 0
          ? 'rgba(132, 172, 82, 0.34)'
          : i % 4 === 1
          ? 'rgba(32, 66, 26, 0.3)'
          : 'rgba(86, 134, 62, 0.26)';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      bCtx.strokeStyle = i % 2 === 0 ? 'rgba(220, 220, 220, 0.38)' : 'rgba(62, 62, 62, 0.34)';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(ex, ey);
      bCtx.stroke();
    }
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTexture(bumpCanvas, 2.3, aniso, false);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = aniso;

  return { map, bumpMap, normalMap, roughnessMap };
}

function createRockStrataTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const height = document.createElement('canvas');
  height.width = size;
  height.height = size;
  const hCtx = height.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d');

  if (ctx && hCtx && rCtx) {
    ctx.fillStyle = '#5E554E';
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#DCDCDC';
    rCtx.fillRect(0, 0, size, size);

    // Sedimentary cliff strata layers
    for (let y = 0; y < size; y += 10) {
      const shade = Math.round((seededHash(y * 1.9) - 0.5) * 30);
      const baseR = 92 + shade;
      const baseG = 84 + Math.round(shade * 0.9);
      const baseB = 76 + Math.round(shade * 0.8);
      ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      ctx.fillRect(0, y, size, 9);

      const hVal = 128 + shade * 2;
      hCtx.fillStyle = `rgb(${hVal}, ${hVal}, ${hVal})`;
      hCtx.fillRect(0, y, size, 9);
    }

    // Rock fractures, mineral speckles & moss crevices
    for (let i = 0; i < 420; i += 1) {
      const x = seededHash(i * 4.3) * size;
      const y = seededHash(i * 8.1) * size;
      const w = 8 + seededHash(i * 2.9) * 32;
      const h = 3 + seededHash(i * 6.7) * 9;
      const dark = i % 3 !== 0;
      ctx.fillStyle = dark ? 'rgba(34, 30, 28, 0.34)' : 'rgba(138, 128, 118, 0.25)';
      ctx.fillRect(x, y, w, h);

      hCtx.fillStyle = dark ? 'rgba(42, 42, 42, 0.48)' : 'rgba(215, 215, 215, 0.35)';
      hCtx.fillRect(x, y, w, h);

      rCtx.fillStyle = dark ? 'rgba(240, 240, 240, 0.4)' : 'rgba(185, 185, 185, 0.35)';
      rCtx.fillRect(x, y, w, h);
    }

    // Diagonal rock fissure veins + sparse lichen
    ctx.strokeStyle = 'rgba(28, 24, 22, 0.55)';
    hCtx.strokeStyle = '#1E1E1E';
    for (let c = 0; c < 18; c += 1) {
      const sx = seededHash(c * 13.7) * size;
      const sy = seededHash(c * 5.9) * size;
      const ex = sx + (seededHash(c * 2.3) - 0.5) * 95;
      const ey = sy + 28 + seededHash(c * 7.1) * 65;
      ctx.lineWidth = 1.6;
      hCtx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      hCtx.beginPath();
      hCtx.moveTo(sx, sy);
      hCtx.lineTo(ex, ey);
      hCtx.stroke();
    }

    for (let m = 0; m < 48; m += 1) {
      const mx = seededHash(m * 9.7) * size;
      const my = seededHash(m * 3.1) * size * 0.45;
      ctx.fillStyle = 'rgba(72, 102, 54, 0.32)';
      ctx.beginPath();
      ctx.arc(mx, my, 4 + seededHash(m * 1.4) * 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTexture(height, 2.8, aniso, true);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = aniso;

  return { map, normalMap, roughnessMap };
}

function createLimestoneTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d');

  if (ctx && bCtx && rCtx) {
    ctx.fillStyle = '#DED8CA';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#B8B8B8';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#B8B8B8';
    rCtx.fillRect(0, 0, size, size);

    // Ashlar travertine masonry courses with subtle stone warmth variation
    const rows = 4;
    const rowH = size / rows;
    for (let r = 0; r < rows; r += 1) {
      const cols = 4;
      const colW = size / cols;
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let c = -1; c <= cols; c += 1) {
        const bx = c * colW + offset;
        const by = r * rowH;
        const shade = Math.round((seededHash(r * 13 + c * 7) - 0.5) * 18);
        ctx.fillStyle = `rgb(${218 + shade}, ${211 + shade}, ${198 + shade})`;
        ctx.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
      }
    }

    // Travertine pitting, fossils & mineral veining
    for (let i = 0; i < 800; i += 1) {
      const px = seededHash(i * 4.7) * size;
      const py = seededHash(i * 9.3) * size;
      const w = 2.5 + seededHash(i * 2.1) * 11;
      const h = 1.4 + seededHash(i * 6.4) * 3.2;
      const isDark = i % 3 === 0;
      ctx.fillStyle = isDark ? 'rgba(128, 118, 104, 0.26)' : 'rgba(245, 240, 230, 0.28)';
      ctx.fillRect(px, py, w, h);

      bCtx.fillStyle = isDark ? 'rgba(65, 65, 65, 0.42)' : 'rgba(225, 225, 225, 0.36)';
      bCtx.fillRect(px, py, w, h);

      rCtx.fillStyle = isDark ? 'rgba(225, 225, 225, 0.42)' : 'rgba(135, 135, 135, 0.35)';
      rCtx.fillRect(px, py, w, h);
    }

    // Weathering moss flecks near joints
    for (let i = 0; i < 40; i += 1) {
      const mx = seededHash(i * 15.1) * size;
      const my = Math.floor(seededHash(i * 3.7) * rows) * rowH + (seededHash(i) - 0.5) * 14;
      ctx.fillStyle = 'rgba(84, 108, 62, 0.2)';
      ctx.beginPath();
      ctx.arc(mx, my, 4 + seededHash(i * 6.1) * 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Recessed mortar joints
    ctx.strokeStyle = 'rgba(102, 95, 86, 0.52)';
    ctx.lineWidth = 4;
    bCtx.strokeStyle = '#262626';
    bCtx.lineWidth = 5;
    rCtx.strokeStyle = '#EBEBEB';
    rCtx.lineWidth = 5;

    for (let r = 0; r <= rows; r += 1) {
      const y = r * rowH;
      for (const target of [ctx, bCtx, rCtx]) {
        target.beginPath();
        target.moveTo(0, y);
        target.lineTo(size, y);
        target.stroke();
      }
    }
    for (let r = 0; r < rows; r += 1) {
      const offset = r % 2 === 0 ? 0 : size / 8;
      for (let c = 0; c < 4; c += 1) {
        const x = (c * size) / 4 + offset;
        for (const target of [ctx, bCtx, rCtx]) {
          target.beginPath();
          target.moveTo(x, r * rowH);
          target.lineTo(x, (r + 1) * rowH);
          target.stroke();
        }
      }
    }
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTexture(bump, 2.2, aniso, true);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = aniso;

  return { map, bumpMap, normalMap, roughnessMap };
}

function createOakTimberTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d');

  if (ctx && bCtx && rCtx) {
    ctx.fillStyle = '#7E4E2B';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#A8A8A8';
    rCtx.fillRect(0, 0, size, size);

    const plankCount = 4;
    const plankH = size / plankCount;
    for (let p = 0; p < plankCount; p += 1) {
      const tint = Math.round((seededHash(p * 17.3) - 0.5) * 18);
      ctx.fillStyle = `rgb(${126 + tint}, ${78 + Math.round(tint * 0.7)}, ${43 + Math.round(tint * 0.4)})`;
      ctx.fillRect(0, p * plankH, size, plankH - 2);

      for (let g = 0; g < 22; g += 1) {
        const y = p * plankH + 4 + (g / 22) * (plankH - 8);
        const wave = (seededHash(p * 31 + g) - 0.5) * 12;
        ctx.strokeStyle = g % 3 === 0 ? 'rgba(64, 32, 14, 0.38)' : 'rgba(176, 124, 78, 0.22)';
        ctx.lineWidth = g % 3 === 0 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
        ctx.stroke();

        bCtx.strokeStyle = g % 3 === 0 ? 'rgba(52, 52, 52, 0.42)' : 'rgba(182, 182, 182, 0.3)';
        bCtx.lineWidth = 1.5;
        bCtx.beginPath();
        bCtx.moveTo(0, y);
        bCtx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
        bCtx.stroke();

        rCtx.strokeStyle = g % 3 === 0 ? 'rgba(190, 190, 190, 0.35)' : 'rgba(130, 130, 130, 0.3)';
        rCtx.lineWidth = 1.5;
        rCtx.beginPath();
        rCtx.moveTo(0, y);
        rCtx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
        rCtx.stroke();
      }

      ctx.fillStyle = 'rgba(42, 20, 8, 0.62)';
      ctx.fillRect(0, (p + 1) * plankH - 3, size, 3);
      bCtx.fillStyle = '#222222';
      bCtx.fillRect(0, (p + 1) * plankH - 3, size, 4);
      rCtx.fillStyle = '#E0E0E0';
      rCtx.fillRect(0, (p + 1) * plankH - 3, size, 4);
    }
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTexture(bump, 2.1, aniso, true);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = aniso;

  return { map, bumpMap, normalMap, roughnessMap };
}

function createTreeBarkTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  if (ctx && bCtx) {
    ctx.fillStyle = '#5B4130';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#7E7E7E';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 72; i += 1) {
      const x = (i / 72) * size + (seededHash(i * 4.1) - 0.5) * 4;
      const w = 1.8 + seededHash(i * 7.9) * 4.5;
      const isFurrow = i % 2 === 0;
      ctx.fillStyle = isFurrow ? 'rgba(38, 25, 17, 0.62)' : 'rgba(118, 92, 70, 0.44)';
      ctx.fillRect(x, 0, w, size);

      bCtx.fillStyle = isFurrow ? '#262626' : '#DCDCDC';
      bCtx.fillRect(x, 0, w, size);
    }
    for (let i = 0; i < 55; i += 1) {
      const mx = seededHash(i * 12.3) * size;
      const my = seededHash(i * 5.7) * size;
      ctx.fillStyle = 'rgba(84, 122, 62, 0.34)';
      ctx.beginPath();
      ctx.arc(mx, my, 3 + seededHash(i * 2.2) * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTexture(bump, 2.7, aniso, true);

  return { map, bumpMap, normalMap };
}

function createLeatherTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  if (ctx && bCtx) {
    ctx.fillStyle = '#183C42';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Pebbled leather pores
    for (let i = 0; i < 1200; i += 1) {
      const x = seededHash(i * 3.1) * size;
      const y = seededHash(i * 6.7) * size;
      const r = 1.4 + seededHash(i * 2.1) * 2.2;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(14, 34, 38, 0.38)' : 'rgba(38, 86, 92, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = i % 2 === 0 ? '#5C5C5C' : '#ACACAC';
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Gold-tooled border inset
    ctx.strokeStyle = 'rgba(196, 152, 74, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(12, 12, size - 24, size - 24);
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = aniso;
  const normalMap = heightCanvasToNormalTexture(bump, 1.8, aniso, true);
  return { map, normalMap };
}

function createRoofSlateTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d');

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bCtx = bump.getContext('2d');

  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rCtx = rough.getContext('2d');

  if (ctx && bCtx && rCtx) {
    ctx.fillStyle = '#245247';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#9C9C9C';
    rCtx.fillRect(0, 0, size, size);

    const rows = 6;
    const cols = 8;
    const rowH = size / rows;
    const colW = size / cols;
    for (let r = 0; r < rows; r += 1) {
      const off = r % 2 === 0 ? 0 : colW * 0.5;
      for (let c = -1; c <= cols; c += 1) {
        const x = c * colW + off;
        const y = r * rowH;
        const v = Math.round((seededHash(r * 19 + c * 11) - 0.5) * 18);
        ctx.fillStyle = `rgb(${34 + v}, ${84 + v}, ${72 + v})`;
        ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 3);

        const g = ctx.createLinearGradient(x, y, x, y + rowH);
        g.addColorStop(0, 'rgba(255,255,255,0.06)');
        g.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);

        bCtx.fillStyle = '#B8B8B8';
        bCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 4);
        bCtx.fillStyle = '#383838';
        bCtx.fillRect(x, y + rowH - 3, colW, 3);
      }
    }
  }

  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  map.anisotropy = aniso;

  const normalMap = heightCanvasToNormalTexture(bump, 2.2, aniso, true);
  normalMap.repeat.set(2, 1);

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = aniso;

  return { map, normalMap, roughnessMap };
}

function createLeafFoliageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Paint 62 overlapping botanical leaves radiating cleanly inside circular branch silhouette
    for (let i = 0; i < 62; i += 1) {
      const frac = i / 62;
      const radius = (1 - Math.sqrt(frac) * 0.72) * (size * 0.34);
      const ang = i * 2.39996;
      const lx = cx + Math.cos(ang) * radius * (0.75 + seededHash(i * 4.1) * 0.35);
      const ly = cy + Math.sin(ang) * radius * (0.75 + seededHash(i * 7.3) * 0.35);
      const leafRot = ang + (seededHash(i * 2.7) - 0.5) * 0.9;
      const leafLen = 42 + seededHash(i * 9.1) * 28;
      const leafWid = 18 + seededHash(i * 5.3) * 11;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(leafRot);

      // Depth shading: inner/rear leaves slightly darker than sunlit outer tips
      const isDark = i < 24;
      const isHighlight = i > 46;
      const grad = ctx.createLinearGradient(0, -leafLen / 2, 0, leafLen / 2);
      if (isDark) {
        grad.addColorStop(0, '#1B4922');
        grad.addColorStop(1, '#265E2B');
      } else if (isHighlight) {
        grad.addColorStop(0, '#4E8738');
        grad.addColorStop(1, '#68A448');
      } else {
        grad.addColorStop(0, '#2C692F');
        grad.addColorStop(1, '#3E823A');
      }

      ctx.beginPath();
      ctx.moveTo(0, -leafLen * 0.52);
      ctx.quadraticCurveTo(leafWid * 0.95, -leafLen * 0.1, 0, leafLen * 0.52);
      ctx.quadraticCurveTo(-leafWid * 0.95, -leafLen * 0.1, 0, -leafLen * 0.52);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Central midrib vein
      ctx.strokeStyle = isDark ? 'rgba(92, 138, 72, 0.32)' : 'rgba(180, 212, 118, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -leafLen * 0.42);
      ctx.lineTo(0, leafLen * 0.44);
      ctx.stroke();

      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createCompassDaisTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    const stoneGrad = ctx.createRadialGradient(cx, cy, 30, cx, cy, size / 2);
    stoneGrad.addColorStop(0, '#EAE5DA');
    stoneGrad.addColorStop(0.62, '#DFD8C8');
    stoneGrad.addColorStop(1, '#CFC6B3');
    ctx.fillStyle = stoneGrad;
    ctx.fillRect(0, 0, size, size);

    // Natural marble/travertine stone speckling
    for (let i = 0; i < 420; i += 1) {
      const x = seededHash(i * 5.1) * size;
      const y = seededHash(i * 9.3) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 120, 106, 0.14)' : 'rgba(255, 252, 245, 0.18)';
      ctx.fillRect(x, y, 2 + seededHash(i) * 5, 2);
    }

    const rings = [235, 210, 165, 118, 62];
    rings.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = idx % 2 === 0 ? '#A8823A' : '#6E7A85';
      ctx.lineWidth = idx === 1 ? 4 : 2.5;
      ctx.stroke();
    });

    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const innerR = deg % 30 === 0 ? 190 : deg % 15 === 0 ? 198 : 204;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * innerR, cy + Math.sin(rad) * innerR);
      ctx.lineTo(cx + Math.cos(rad) * 210, cy + Math.sin(rad) * 210);
      ctx.strokeStyle = deg % 30 === 0 ? '#8E6224' : 'rgba(92, 104, 116, 0.52)';
      ctx.lineWidth = deg % 30 === 0 ? 3 : 1.5;
      ctx.stroke();
    }

    for (let p = 0; p < 8; p += 1) {
      const a = (p / 8) * Math.PI * 2 - Math.PI / 2;
      const tipR = p % 2 === 0 ? 156 : 112;
      const sideR = 32;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - 0.25) * sideR, cy + Math.sin(a - 0.25) * sideR);
      ctx.lineTo(cx + Math.cos(a) * tipR, cy + Math.sin(a) * tipR);
      ctx.closePath();
      ctx.fillStyle = p % 2 === 0 ? '#1C5F8C' : '#9C6D2E';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * tipR, cy + Math.sin(a) * tipR);
      ctx.lineTo(cx + Math.cos(a + 0.25) * sideR, cy + Math.sin(a + 0.25) * sideR);
      ctx.closePath();
      ctx.fillStyle = p % 2 === 0 ? '#6E9AB8' : '#C9A462';
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createPondBedTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#093440');
    grad.addColorStop(0.55, '#104957');
    grad.addColorStop(1, '#265852');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 320; i += 1) {
      const x = seededHash(i * 3.19) * size;
      const y = seededHash(i * 7.83) * size;
      const r = 3 + seededHash(i * 2.17) * 9.5;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(92, 114, 108, 0.36)'
          : i % 3 === 1
          ? 'rgba(54, 78, 74, 0.44)'
          : 'rgba(138, 134, 118, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.72, seededHash(i) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createWaterRippleBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 65; i += 1) {
      const cx = seededHash(i * 6.1) * size;
      const cy = seededHash(i * 9.7) * size;
      const r = 14 + seededHash(i * 3.3) * 42;
      const g = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r);
      g.addColorStop(0, 'rgba(220, 220, 220, 0.36)');
      g.addColorStop(0.55, 'rgba(65, 65, 65, 0.26)');
      g.addColorStop(1, 'rgba(128, 128, 128, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createWaterWaveNormalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  // Seamlessly periodic multi-directional Gerstner/capillary wave heightfield -> Sobel normal map
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const waves: Array<[number, number, number, number]> = [
      [2, 1, 0.28, 0.4],
      [-1, 3, 0.22, 1.3],
      [4, -2, 0.16, 2.2],
      [-3, -4, 0.13, 0.9],
      [6, 3, 0.09, 2.7],
      [-5, 6, 0.07, 1.8],
      [8, -5, 0.05, 0.2],
    ];
    for (let y = 0; y < size; y += 1) {
      const v = (y / size) * Math.PI * 2;
      for (let x = 0; x < size; x += 1) {
        const u = (x / size) * Math.PI * 2;
        let h = 0;
        for (const [kx, ky, amp, phase] of waves) {
          h += Math.sin(u * kx + v * ky + phase) * amp;
        }
        const val = Math.round(THREE.MathUtils.clamp((h * 0.5 + 0.5) * 255, 0, 255));
        const idx = (y * size + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const normalTex = heightCanvasToNormalTexture(canvas, 2.2, maxAnisotropy, true);
  normalTex.repeat.set(3.2, 3.2);
  return normalTex;
}

function createStorybookPageTexture(side: 'left' | 'right', maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const paper = ctx.createLinearGradient(0, 0, size, 0);
    if (side === 'left') {
      paper.addColorStop(0, '#FFFDF5');
      paper.addColorStop(0.88, '#FBF4E2');
      paper.addColorStop(1, '#E5DAC2');
    } else {
      paper.addColorStop(0, '#E5DAC2');
      paper.addColorStop(0.12, '#FBF4E2');
      paper.addColorStop(1, '#FFFDF5');
    }
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#C7D2FE';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, size - 36, size - 36);

    if (side === 'left') {
      ctx.fillStyle = '#0369A1';
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('FLYERS JOURNAL', 34, 48);

      // Botanical compass illustration box
      ctx.fillStyle = '#EFF6FF';
      ctx.fillRect(34, 62, size - 68, 96);
      ctx.strokeStyle = '#7DD3FC';
      ctx.strokeRect(34, 62, size - 68, 96);

      ctx.beginPath();
      ctx.arc(size / 2, 110, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#FDE68A';
      ctx.fill();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#0F2744';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('★ ★ ★', size / 2 - 22, 115);

      ctx.fillStyle = '#64748B';
      for (let y = 178; y < 224; y += 15) {
        ctx.fillRect(34, y, size - 78 - ((y * 7) % 30), 4);
      }
    } else {
      ctx.fillStyle = '#0F2744';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('Unit 4 · Grammar', 34, 48);

      ctx.fillStyle = '#0284C7';
      ctx.fillRect(34, 58, 92, 4);

      for (let line = 0; line < 8; line += 1) {
        const y = 80 + line * 18;
        ctx.fillStyle = line % 3 === 0 ? '#0F2744' : '#64748B';
        ctx.fillRect(34, y, size - 72 - ((line * 29) % 42), 5);
      }
      ctx.fillStyle = '#059669';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('Score: 100%', 136, 224);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createArcadeScreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, '#091534');
    bg.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Stars
    for (let i = 0; i < 36; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#FDE047' : '#7DD3FC';
      ctx.fillRect(seededHash(i * 4.7) * size, seededHash(i * 8.1) * size, 3, 3);
    }

    ctx.fillStyle = '#FACC15';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FLYERS', size / 2, 54);
    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('HI 9850', size / 2, 84);

    // Pixel ship & gem
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.moveTo(size / 2, 118);
    ctx.lineTo(size / 2 - 22, 162);
    ctx.lineTo(size / 2 + 22, 162);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#34D399';
    ctx.fillRect(size / 2 - 6, 134, 12, 14);

    // Scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < size; y += 6) {
      ctx.fillRect(0, y, size, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createStarChartTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1E1B4B';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 108, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(167, 139, 250, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 74, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(size / 2 + Math.cos(a) * 74, size / 2 + Math.sin(a) * 74);
      ctx.lineTo(size / 2 + Math.cos(a) * 108, size / 2 + Math.sin(a) * 108);
      ctx.stroke();
    }
    ctx.fillStyle = '#FEF08A';
    for (let i = 0; i < 20; i += 1) {
      const ang = seededHash(i * 3.1) * Math.PI * 2;
      const rad = seededHash(i * 5.9) * 68;
      ctx.beginPath();
      ctx.arc(size / 2 + Math.cos(ang) * rad, size / 2 + Math.sin(ang) * rad, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

// ============================================================================
// SKY DOME & ATMOSPHERE
// ============================================================================

function createSkyDome(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(36, 48, 28);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: SKY_PALETTES.day.top.clone() },
      uHorizonColor: { value: SKY_PALETTES.day.horizon.clone() },
      uBottomColor: { value: SKY_PALETTES.day.bottom.clone() },
      uSunGlowColor: { value: SKY_PALETTES.day.sunGlow.clone() },
      uSunDir: { value: new THREE.Vector3(8.5, 9.2, -14.5).normalize() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.07;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = dir.y;

        // Rayleigh vertical sky gradient with realistic warm atmospheric horizon scatter
        vec3 zenithCol = uTopColor;
        vec3 horizonCol = uHorizonColor;
        vec3 col = h >= 0.0
          ? mix(horizonCol, zenithCol, pow(clamp(h, 0.0, 1.0), 0.48))
          : mix(horizonCol, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.62));

        // Mie forward scattering aureole & crisp atmospheric solar limb
        float sunDot = max(dot(dir, uSunDir), 0.0);
        col += uSunGlowColor * pow(sunDot, 5.0) * 0.24;
        col += uSunGlowColor * pow(sunDot, 28.0) * 0.28;
        col += vec3(1.0, 0.98, 0.92) * smoothstep(0.994, 0.9992, sunDot) * 0.65;

        // Multi-layer sunlit FBM clouds (soft cumulus layer + high wispy cirrus)
        if (h > 0.015) {
          vec2 cuv = dir.xz / (h + 0.28) * 1.15 + vec2(uTime * 0.008, uTime * 0.003);
          float cShape = fbm(cuv * 1.45);
          float cDetail = fbm(cuv * 3.8 + vec2(2.4, -1.7));
          float density = smoothstep(0.49, 0.78, cShape * 0.72 + cDetail * 0.28);
          float horizonFade = smoothstep(0.015, 0.16, h) * smoothstep(0.92, 0.18, h);
          density *= horizonFade;

          // Silver/warm sun-lit edge vs cool slate-blue cloud base
          float sunEdge = pow(sunDot, 3.0) * 0.35 + (1.0 - cDetail) * 0.45;
          vec3 cloudBright = mix(vec3(0.96, 0.98, 1.0), uSunGlowColor, 0.25 + pow(sunDot, 4.0) * 0.35);
          vec3 cloudShadow = mix(uHorizonColor * 0.84, vec3(0.56, 0.65, 0.76), 0.42);
          vec3 cloudCol = mix(cloudShadow, cloudBright, clamp(sunEdge + 0.35, 0.0, 1.0));
          col = mix(col, cloudCol, density * 0.68);

          // Delicate high-altitude cirrus streaks
          vec2 wuv = dir.xz / (h + 0.42) * 2.1 + vec2(uTime * 0.014, -uTime * 0.004);
          float cirrus = smoothstep(0.58, 0.86, fbm(vec2(wuv.x * 1.8, wuv.y * 0.55)));
          col = mix(col, vec3(0.98, 0.99, 1.0), cirrus * smoothstep(0.1, 0.32, h) * 0.2);
        }

        // Subtle horizon atmospheric aerial perspective band
        float horizonBand = exp(-abs(h) * 11.0);
        col = mix(col, uHorizonColor, horizonBand * 0.35);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

function createSunGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 253, 245, 0.95)');
    grad.addColorStop(0.16, 'rgba(255, 244, 210, 0.62)');
    grad.addColorStop(0.45, 'rgba(255, 232, 180, 0.18)');
    grad.addColorStop(1, 'rgba(255, 224, 165, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadiantSun(): THREE.Group {
  const sunGroup = new THREE.Group();
  sunGroup.position.set(8.5, 9.2, -14.5);

  const glowTex = createSunGlowTexture();
  const spriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xfff8e7,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const glowSprite = new THREE.Sprite(spriteMat);
  glowSprite.scale.set(6.2, 6.2, 1);
  sunGroup.add(glowSprite);

  return sunGroup;
}

// ============================================================================
// REALISTIC BRANCHING TREES, CLOUDS, FLORA & ROCKS
// ============================================================================

function createMeadowTree(
  scale = 1,
  seed = 0,
  barkTex?: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; normalMap?: THREE.CanvasTexture },
  stoneMat?: THREE.Material,
  leafTex?: THREE.CanvasTexture
): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x704d34,
    map: barkTex?.map,
    bumpMap: barkTex?.bumpMap,
    normalMap: barkTex?.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    bumpScale: 0.025,
    roughness: 0.92,
    metalness: 0.01,
  });

  const foliageCoreMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x1e4a22 : 0x1c4529,
    roughness: 0.9,
    metalness: 0.0,
  });
  const leafCardMatA = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: seed % 2 === 0 ? 0xdff2c8 : 0xcde8c4,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0.0,
  });
  const leafCardMatB = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: seed % 2 === 0 ? 0xb5d69c : 0xa5cca0,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0.0,
  });

  // Natural mossy stone curb around tree roots
  const curbMat =
    stoneMat ||
    new THREE.MeshStandardMaterial({
      color: 0xbcb7ad,
      roughness: 0.88,
      metalness: 0.02,
    });
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + seed * 0.4;
    const stone = new THREE.Mesh(
      displaceGeometryNoise(new THREE.DodecahedronGeometry(0.085, 0), 0.16, 0.12, 5, i + seed),
      curbMat
    );
    stone.position.set(Math.cos(a) * 0.25, 0.032, Math.sin(a) * 0.25);
    stone.scale.set(1.25, 0.58, 0.95);
    stone.rotation.y = a;
    stone.castShadow = true;
    stone.receiveShadow = true;
    tree.add(stone);
  }

  // Sculpted flared trunk with root buttresses
  const trunkPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.24, 0.02),
    new THREE.Vector2(0.145, 0.18),
    new THREE.Vector2(0.11, 0.52),
    new THREE.Vector2(0.082, 0.84),
    new THREE.Vector2(0.05, 1.06),
    new THREE.Vector2(0.01, 1.12),
  ];
  const trunk = new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 14), trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Exposed surface root buttresses
  for (let r = 0; r < 4; r += 1) {
    const ra = (r / 4) * Math.PI * 2 + seed * 0.9;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ra) * 0.095, 0.16, Math.sin(ra) * 0.095),
      new THREE.Vector3(Math.cos(ra) * 0.18, 0.055, Math.sin(ra) * 0.18),
      new THREE.Vector3(Math.cos(ra) * 0.28, 0.008, Math.sin(ra) * 0.28),
    ]);
    const rootTube = new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 6, 0.032, 6, false), trunkMat);
    rootTube.castShadow = true;
    tree.add(rootTube);
  }

  // Primary & Secondary curved gnarled branches
  const branchConfigs: Array<{ pts: [number, number, number][]; rad: number }> = [
    {
      pts: [
        [0, 0.68, 0],
        [-0.2, 0.86, 0.08],
        [-0.4, 1.04, 0.14],
      ],
      rad: 0.042,
    },
    {
      pts: [
        [0, 0.74, 0],
        [0.21, 0.9, -0.07],
        [0.41, 1.08, -0.14],
      ],
      rad: 0.04,
    },
    {
      pts: [
        [0, 0.78, 0],
        [0.05, 0.96, 0.22],
        [0.14, 1.14, 0.36],
      ],
      rad: 0.034,
    },
    {
      pts: [
        [0, 0.8, 0],
        [-0.08, 0.98, -0.2],
        [-0.19, 1.16, -0.34],
      ],
      rad: 0.034,
    },
  ];
  for (const cfg of branchConfigs) {
    const curve = new THREE.CatmullRomCurve3(cfg.pts.map((p) => new THREE.Vector3(...p)));
    const bMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, cfg.rad, 7, false), trunkMat);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    tree.add(bMesh);
  }

  // Inner shaded dense crown volumes (gives deep self-shadowing behind leaf cards)
  const corePositions: Array<[number, number, number, number]> = [
    [0, 1.16, 0, 0.28],
    [-0.3, 1.05, 0.12, 0.2],
    [0.32, 1.08, -0.1, 0.21],
    [0.08, 1.24, 0.16, 0.19],
  ];
  corePositions.forEach(([cx, cy, cz, cr], idx) => {
    const core = new THREE.Mesh(
      displaceGeometryNoise(new THREE.IcosahedronGeometry(cr, 1), 0.16, 0.12, 5.5, seed + idx),
      foliageCoreMat
    );
    core.position.set(cx, cy, cz);
    core.castShadow = true;
    core.receiveShadow = true;
    tree.add(core);
  });

  // Layered crossed botanical alpha-cutout foliage cards for crisp leaf silhouettes & dappled light
  const cardGeo = new THREE.PlaneGeometry(0.56, 0.56);
  const cardSpots: Array<[number, number, number, number]> = [
    [0, 1.38, 0.04, 1.15],
    [-0.36, 1.1, 0.18, 1.02],
    [0.38, 1.12, -0.14, 1.05],
    [0.14, 1.22, 0.34, 0.98],
    [-0.22, 1.18, -0.3, 0.98],
    [-0.32, 1.3, 0.02, 0.9],
    [0.24, 1.34, 0.16, 0.92],
    [0.02, 1.48, -0.08, 0.96],
    [-0.12, 1.38, 0.24, 0.88],
    [0.26, 1.0, 0.22, 0.88],
    [-0.44, 0.98, -0.05, 0.85],
    [0.44, 1.02, 0.12, 0.84],
  ];
  cardSpots.forEach(([px, py, pz, cs], idx) => {
    const cardA = new THREE.Mesh(cardGeo, idx % 2 === 0 ? leafCardMatA : leafCardMatB);
    cardA.position.set(px, py, pz);
    cardA.rotation.set(
      (seededHash(seed * 7 + idx) - 0.5) * 0.75,
      idx * 0.95 + seed,
      (seededHash(seed * 3 + idx) - 0.5) * 0.65
    );
    cardA.scale.setScalar(cs);
    cardA.castShadow = true;
    cardA.receiveShadow = true;
    tree.add(cardA);

    const cardB = new THREE.Mesh(cardGeo, idx % 2 === 0 ? leafCardMatB : leafCardMatA);
    cardB.position.set(px, py, pz);
    cardB.rotation.set(
      (seededHash(seed * 5 + idx) - 0.5) * 0.75 + 0.55,
      idx * 0.95 + seed + Math.PI * 0.48,
      (seededHash(seed * 9 + idx) - 0.5) * 0.65
    );
    cardB.scale.setScalar(cs * 0.94);
    cardB.castShadow = true;
    cardB.receiveShadow = true;
    tree.add(cardB);
  });

  tree.scale.setScalar(scale);
  return tree;
}

function createCloudCluster(scale = 1, seed = 0): THREE.Group {
  const cloud = new THREE.Group();
  // Soft atmospheric horizon cumulus with subtle sunlit-top & Fresnel edge transparency
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSunCol: { value: new THREE.Color(0xfffbf4) },
      uShadeCol: { value: new THREE.Color(0xb4c7db) },
      uSunDir: { value: new THREE.Vector3(5.4, 8.6, 5.2).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunCol;
      uniform vec3 uShadeCol;
      uniform vec3 uSunDir;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        float ndl = dot(normalize(vWorldNormal), uSunDir) * 0.5 + 0.5;
        float topLight = clamp(vWorldNormal.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uShadeCol, uSunCol, clamp(ndl * 0.65 + topLight * 0.45, 0.0, 1.0));
        float facing = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.0, 1.0);
        float alpha = smoothstep(0.05, 0.72, facing) * 0.56;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const parts: Array<[number, number, number, number]> = [
    [0, 0.08, 0, 0.5],
    [-0.48, -0.02, 0.06, 0.38],
    [0.48, -0.01, -0.04, 0.4],
    [-0.2, 0.2, 0.08, 0.34],
    [0.24, 0.22, -0.05, 0.36],
    [-0.78, -0.08, -0.02, 0.28],
    [0.8, -0.07, 0.04, 0.29],
  ];
  parts.forEach(([x, y, z, r], idx) => {
    const geo = displaceGeometryNoise(
      new THREE.IcosahedronGeometry(r, 2),
      0.12,
      0.09,
      4.5,
      seed * 5 + idx
    );
    const puff = new THREE.Mesh(geo, cloudMat);
    puff.position.set(x, y, z);
    puff.scale.set(1.38, 0.62, 0.96);
    cloud.add(puff);
  });
  cloud.scale.setScalar(scale);
  return cloud;
}

function createBeveledSteppingStoneShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, -0.12);
  shape.quadraticCurveTo(-0.25, 0.04, -0.14, 0.15);
  shape.quadraticCurveTo(0.02, 0.19, 0.18, 0.13);
  shape.quadraticCurveTo(0.25, -0.02, 0.16, -0.14);
  shape.quadraticCurveTo(-0.02, -0.17, -0.22, -0.12);
  shape.closePath();
  return shape;
}

function createGlassBollardLantern(
  stoneMat: THREE.Material,
  brassMat: THREE.Material,
  ironMat: THREE.Material,
  glowMat: THREE.Material,
  glassMat: THREE.Material
): THREE.Group {
  const bollard = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.12, 0.07, 8), stoneMat);
  plinth.position.y = 0.035;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  bollard.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.17, 8), stoneMat);
  shaft.position.y = 0.155;
  shaft.castShadow = true;
  bollard.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.08, 0.028, 8), brassMat);
  collar.position.y = 0.25;
  bollard.add(collar);

  // Glass chamber + 4 wrought-iron corner mullions + glowing flame filament
  const glassPane = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.12, 6), glassMat);
  glassPane.position.y = 0.32;
  bollard.add(glassPane);

  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), glowMat);
  flame.scale.set(0.85, 1.35, 0.85);
  flame.position.y = 0.315;
  bollard.add(flame);

  const strutGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.13, 6);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const strut = new THREE.Mesh(strutGeo, ironMat);
    strut.position.set(Math.cos(a) * 0.072, 0.32, Math.sin(a) * 0.072);
    bollard.add(strut);
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.085, 6), brassMat);
  roof.position.y = 0.42;
  roof.castShadow = true;
  bollard.add(roof);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), brassMat);
  finial.position.y = 0.47;
  bollard.add(finial);

  return bollard;
}

// ============================================================================
// LIVING WILDLIFE: KOI FISH, POND FROG & SANCTUARY SONGBIRDS
// ============================================================================

function createPondKoiFish(options: {
  primaryHex: number;
  spotHex: number;
  finHex: number;
  scale: number;
  radiusX: number;
  radiusZ: number;
  centerX: number;
  centerZ: number;
  baseY: number;
  speed: number;
  phase: number;
  direction: 1 | -1;
}): SanctuaryFishNode {
  const root = new THREE.Group();
  root.scale.setScalar(options.scale);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: options.primaryHex,
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
  });
  const spotMat = new THREE.MeshPhysicalMaterial({
    color: options.spotHex,
    roughness: 0.2,
    clearcoat: 0.85,
  });
  const finMat = new THREE.MeshPhysicalMaterial({
    color: options.finHex,
    roughness: 0.28,
    clearcoat: 0.6,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    clearcoat: 1.0,
  });

  // Streamlined fish torso + head cap
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), bodyMat);
  torso.scale.set(0.78, 0.82, 1.85);
  bodyGroup.add(torso);

  const saddleSpot = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 8), spotMat);
  saddleSpot.scale.set(0.84, 0.72, 1.05);
  saddleSpot.position.set(0, 0.006, 0.008);
  bodyGroup.add(saddleSpot);

  const headSpot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), spotMat);
  headSpot.scale.set(0.9, 0.65, 0.95);
  headSpot.position.set(0, 0.011, 0.03);
  bodyGroup.add(headSpot);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0046, 8, 8), eyeMat);
    eye.position.set(sx * 0.015, 0.007, 0.036);
    bodyGroup.add(eye);
  }

  // Dorsal crest fin
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.036, 4), finMat);
  dorsal.rotation.x = -Math.PI * 0.56;
  dorsal.scale.set(0.35, 1, 1.25);
  dorsal.position.set(0, 0.022, -0.004);
  bodyGroup.add(dorsal);

  // Articulated pectoral fins
  const finGeo = new THREE.ConeGeometry(0.013, 0.032, 4);
  const leftFinPivot = new THREE.Group();
  leftFinPivot.position.set(-0.019, -0.004, 0.014);
  const leftFin = new THREE.Mesh(finGeo, finMat);
  leftFin.rotation.z = Math.PI * 0.56;
  leftFin.rotation.y = -0.35;
  leftFin.scale.set(0.32, 1, 0.85);
  leftFin.position.set(-0.012, -0.004, -0.004);
  leftFinPivot.add(leftFin);
  bodyGroup.add(leftFinPivot);

  const rightFinPivot = new THREE.Group();
  rightFinPivot.position.set(0.019, -0.004, 0.014);
  const rightFin = new THREE.Mesh(finGeo, finMat);
  rightFin.rotation.z = -Math.PI * 0.56;
  rightFin.rotation.y = 0.35;
  rightFin.scale.set(0.32, 1, 0.85);
  rightFin.position.set(0.012, -0.004, -0.004);
  rightFinPivot.add(rightFin);
  bodyGroup.add(rightFinPivot);

  // Articulated forked tail fin pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.046);
  const tailUpper = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.044, 4), finMat);
  tailUpper.rotation.x = Math.PI * 0.42;
  tailUpper.scale.set(0.28, 1, 1);
  tailUpper.position.set(0, 0.008, -0.018);
  tailPivot.add(tailUpper);

  const tailLower = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.038, 4), finMat);
  tailLower.rotation.x = Math.PI * 0.58;
  tailLower.scale.set(0.28, 1, 1);
  tailLower.position.set(0, -0.008, -0.016);
  tailPivot.add(tailLower);
  bodyGroup.add(tailPivot);

  return {
    root,
    bodyGroup,
    tailPivot,
    leftFinPivot,
    rightFinPivot,
    radiusX: options.radiusX,
    radiusZ: options.radiusZ,
    centerX: options.centerX,
    centerZ: options.centerZ,
    baseY: options.baseY,
    speed: options.speed,
    phase: options.phase,
    direction: options.direction,
  };
}

function createPondFrog(padMesh: THREE.Mesh): SanctuaryFrogNode {
  const root = new THREE.Group();
  const baseY = 0.035;
  root.position.set(0.28, baseY, 0.14);
  root.rotation.y = -0.78;

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0x22c55e,
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
  });
  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcfce7,
    roughness: 0.34,
    clearcoat: 0.4,
  });
  const eyeScleraMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef08a,
    roughness: 0.12,
    clearcoat: 0.9,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
  });

  // Plump frog torso (bottom-center grounded at y = 0)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), skinMat);
  torso.scale.set(1.06, 0.82, 1.18);
  torso.position.set(0, 0.032, -0.004);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Cream chest & inflatable vocal sac
  const throatMesh = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), bellyMat);
  throatMesh.scale.set(1.05, 0.78, 0.95);
  throatMesh.position.set(0, 0.028, 0.034);
  bodyGroup.add(throatMesh);

  // Broad frog head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), skinMat);
  head.scale.set(1.16, 0.72, 0.98);
  head.position.set(0, 0.056, 0.028);
  head.castShadow = true;
  bodyGroup.add(head);

  // Bulbous frog eyes perched high on brow
  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), skinMat);
    brow.position.set(sx * 0.02, 0.075, 0.036);
    bodyGroup.add(brow);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), eyeScleraMat);
    eye.position.set(sx * 0.021, 0.078, 0.043);
    bodyGroup.add(eye);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), pupilMat);
    pupil.scale.set(1.1, 0.72, 0.85);
    pupil.position.set(sx * 0.022, 0.079, 0.051);
    bodyGroup.add(pupil);
  }

  // Folded hind thighs & front prop legs
  for (const sx of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.028, 4, 8), skinMat);
    thigh.rotation.set(0.65, sx * 0.42, sx * 0.35);
    thigh.position.set(sx * 0.042, 0.02, -0.022);
    bodyGroup.add(thigh);

    const hindFoot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), skinMat);
    hindFoot.scale.set(1.05, 0.32, 1.55);
    hindFoot.position.set(sx * 0.048, 0.005, -0.002);
    hindFoot.rotation.y = sx * 0.32;
    bodyGroup.add(hindFoot);

    const foreLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.024, 4, 8), skinMat);
    foreLeg.rotation.set(-0.26, 0, sx * 0.16);
    foreLeg.position.set(sx * 0.026, 0.018, 0.034);
    bodyGroup.add(foreLeg);
  }

  return {
    root,
    bodyGroup,
    throatMesh,
    padMesh,
    baseY,
    padBaseY: padMesh.position.y,
    phase: 0.4,
  };
}

function createSanctuarySongbird(options: {
  plumageHex: number;
  breastHex: number;
  wingTipHex: number;
  scale: number;
  mode: 'perched' | 'flying';
  basePos: THREE.Vector3;
  radiusX?: number;
  radiusZ?: number;
  speed?: number;
  phase?: number;
  flapPhase?: number;
}): SanctuaryBirdNode {
  const root = new THREE.Group();
  root.position.copy(options.basePos);
  root.scale.setScalar(options.scale);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const featherMat = new THREE.MeshStandardMaterial({
    color: options.plumageHex,
    roughness: 0.52,
    metalness: 0.02,
  });
  const breastMat = new THREE.MeshStandardMaterial({
    color: options.breastHex,
    roughness: 0.56,
  });
  const wingTipMat = new THREE.MeshStandardMaterial({
    color: options.wingTipHex,
    roughness: 0.48,
  });
  const beakMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.48,
  });

  // Perched legs so claws sit grounded at y = 0 when perched
  const bodyCenterY = options.mode === 'perched' ? 0.068 : 0;
  if (options.mode === 'perched') {
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.034, 6), clawMat);
      leg.position.set(sx * 0.014, 0.017, 0.002);
      bodyGroup.add(leg);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.005, 0.022), clawMat);
      foot.position.set(sx * 0.014, 0.0025, 0.006);
      bodyGroup.add(foot);
    }
  }

  // Plump songbird torso
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), featherMat);
  torso.scale.set(0.92, 0.88, 1.32);
  torso.position.set(0, bodyCenterY, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), breastMat);
  breast.scale.set(0.86, 0.82, 0.94);
  breast.position.set(0, bodyCenterY - 0.005, 0.02);
  bodyGroup.add(breast);

  // Head + crown tuft + beak + eyes
  const headGroup = new THREE.Group();
  headGroup.position.set(0, bodyCenterY + 0.034, 0.034);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.029, 12, 10), featherMat);
  headGroup.add(head);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.026, 5), wingTipMat);
  crest.position.set(0, 0.028, -0.008);
  crest.rotation.x = -0.45;
  headGroup.add(crest);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.025, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -0.002, 0.033);
  headGroup.add(beak);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), eyeMat);
    eye.position.set(sx * 0.018, 0.006, 0.018);
    headGroup.add(eye);
  }

  // Left & Right Articulated Wing Pivots
  const buildWing = (sx: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.034, bodyCenterY + 0.012, 0.006);

    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), featherMat);
    inner.scale.set(1.38, 0.24, 0.72);
    inner.position.set(sx * 0.028, 0, -0.004);
    inner.castShadow = true;
    pivot.add(inner);

    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.062, 5), wingTipMat);
    outer.rotation.z = sx * (Math.PI / 2);
    outer.scale.set(0.32, 1, 0.78);
    outer.position.set(sx * 0.068, 0, -0.012);
    pivot.add(outer);

    return pivot;
  };

  const leftWingPivot = buildWing(-1);
  const rightWingPivot = buildWing(1);
  if (options.mode === 'perched') {
    leftWingPivot.rotation.z = 1.05;
    rightWingPivot.rotation.z = -1.05;
  }
  bodyGroup.add(leftWingPivot, rightWingPivot);

  // Articulated fan tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, bodyCenterY + 0.004, -0.048);
  const tailMain = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.068, 5), wingTipMat);
  tailMain.rotation.x = Math.PI * 0.42;
  tailMain.scale.set(1.25, 1, 0.28);
  tailMain.position.set(0, 0.006, -0.026);
  tailPivot.add(tailMain);
  bodyGroup.add(tailPivot);

  return {
    root,
    bodyGroup,
    headGroup,
    leftWingPivot,
    rightWingPivot,
    tailPivot,
    mode: options.mode,
    basePos: options.basePos.clone(),
    radiusX: options.radiusX ?? 0,
    radiusZ: options.radiusZ ?? 0,
    speed: options.speed ?? 0,
    phase: options.phase ?? 0,
    flapPhase: options.flapPhase ?? 0,
  };
}

// ============================================================================
// REALISTIC WATERFALL POND + WOODEN BRIDGE
// ============================================================================

function buildSunlitPond(
  maxAnisotropy: number,
  softwareGl: boolean,
  timberMat: THREE.Material,
  stoneMat: THREE.Material,
  rockStrataTex: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture }
): {
  group: THREE.Group;
  waterDisc: THREE.Mesh;
  waterBump: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  waterfallStream: THREE.Mesh;
  pondFoamRing: THREE.Mesh;
  pondFish: SanctuaryFishNode[];
  pondFrog: SanctuaryFrogNode;
  bridgeBird: SanctuaryBirdNode;
} {
  const pond = new THREE.Group();
  pond.position.set(0.92, 0.018, 1.88);

  const pondBedTex = createPondBedTexture(maxAnisotropy);
  const waterBump = createWaterRippleBumpTexture(maxAnisotropy);
  const waterNormal = createWaterWaveNormalTexture(maxAnisotropy);

  const cobbleWetMat = new THREE.MeshStandardMaterial({
    map: rockStrataTex.map,
    normalMap: rockStrataTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0x737673,
    roughness: 0.28,
    metalness: 0.06,
  });
  const cobbleWarmMat = new THREE.MeshStandardMaterial({
    map: rockStrataTex.map,
    normalMap: rockStrataTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0xa69b8a,
    roughness: 0.78,
    metalness: 0.04,
  });
  const mossStoneMat = new THREE.MeshStandardMaterial({
    map: rockStrataTex.map,
    normalMap: rockStrataTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0x677c5a,
    roughness: 0.86,
    metalness: 0.02,
  });

  // Sunken pebbled pond floor beneath translucent water surface
  const bedMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 36),
    new THREE.MeshStandardMaterial({
      map: pondBedTex,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  bedMesh.rotation.x = -Math.PI / 2;
  bedMesh.scale.set(1.22, 0.84, 1);
  bedMesh.position.y = -0.024;
  bedMesh.receiveShadow = true;
  pond.add(bedMesh);

  // Translucent physical water with multi-directional Gerstner normalMap & depth attenuation
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c697a,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    bumpMap: waterBump,
    bumpScale: 0.012,
    roughness: 0.045,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    ior: 1.333,
    reflectivity: 0.96,
    attenuationColor: new THREE.Color(0x0b4c59),
    attenuationDistance: 0.62,
    transparent: true,
    opacity: softwareGl ? 0.82 : 0.92,
    transmission: softwareGl ? 0 : 0.76,
    thickness: 0.42,
  });

  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.018, 40), waterMat);
  waterDisc.scale.set(1.22, 1, 0.84);
  waterDisc.position.y = 0.016;
  waterDisc.receiveShadow = true;
  pond.add(waterDisc);

  // Submerged pebbles visible through translucent water
  for (let i = 0; i < 11; i += 1) {
    const a = seededHash(i * 5.2) * Math.PI * 2;
    const r = 0.14 + seededHash(i * 8.1) * 0.48;
    const subStone = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.05 + (i % 3) * 0.014, 0),
      i % 2 === 0 ? cobbleWarmMat : cobbleWetMat
    );
    subStone.position.set(Math.cos(a) * r, -0.008, Math.sin(a) * r * 0.72);
    subStone.scale.set(1.22, 0.44, 0.9);
    pond.add(subStone);
  }

  // Organic displaced river cobble boulders edging the pond (wet dark lower stones + dry warm stones)
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    const rx = Math.cos(a) * (0.94 + (seededHash(i * 3.1) - 0.5) * 0.07);
    const rz = Math.sin(a) * (0.65 + (seededHash(i * 7.2) - 0.5) * 0.06);
    const cobbleGeo = displaceGeometryNoise(
      new THREE.DodecahedronGeometry(0.095 + (i % 3) * 0.025, 1),
      0.18,
      0.12,
      5,
      i
    );
    const cobble = new THREE.Mesh(
      cobbleGeo,
      i % 4 === 0 ? mossStoneMat : i % 2 === 0 ? cobbleWetMat : cobbleWarmMat
    );
    cobble.position.set(rx, 0.032, rz);
    cobble.scale.set(1.2, 0.56, 0.96);
    cobble.rotation.y = a + i;
    cobble.castShadow = true;
    cobble.receiveShadow = true;
    pond.add(cobble);
  }

  // Stratified Stone Waterfall Cascade Outcrop on rear-right bank
  const rockCluster = new THREE.Group();
  rockCluster.position.set(0.68, 0.06, -0.34);
  const cascadeBase = new THREE.Mesh(
    displaceGeometryNoise(new THREE.DodecahedronGeometry(0.24, 1), 0.18, 0.15, 4, 19),
    cobbleWetMat
  );
  cascadeBase.scale.set(1.25, 0.95, 1.0);
  cascadeBase.castShadow = true;
  cascadeBase.receiveShadow = true;
  rockCluster.add(cascadeBase);

  const cascadeTop = new THREE.Mesh(
    displaceGeometryNoise(new THREE.DodecahedronGeometry(0.16, 1), 0.18, 0.14, 5, 29),
    mossStoneMat
  );
  cascadeTop.position.set(0.05, 0.17, -0.04);
  cascadeTop.castShadow = true;
  rockCluster.add(cascadeTop);
  pond.add(rockCluster);

  // Translucent Waterfall Stream Ribbon + Splash Foam Ring
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.66, 0.24, -0.32),
    new THREE.Vector3(0.56, 0.17, -0.25),
    new THREE.Vector3(0.49, 0.03, -0.19),
  ]);
  const waterfallStream = new THREE.Mesh(
    new THREE.TubeGeometry(streamCurve, 14, 0.044, 8, false),
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeeff,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.08,
      ior: 1.333,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  waterfallStream.scale.set(1.3, 1, 0.65);
  pond.add(waterfallStream);

  const pondFoamRing = new THREE.Mesh(
    new THREE.RingGeometry(0.055, 0.125, 24),
    new THREE.MeshBasicMaterial({
      color: 0xf1f8fe,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  pondFoamRing.rotation.x = -Math.PI / 2;
  pondFoamRing.position.set(0.47, 0.028, -0.18);
  pond.add(pondFoamRing);

  // Cattail Reeds & Water-Lily Pads with Natural Cream/Rose Lotus Blooms
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x456b1b, roughness: 0.76 });
  const cattailHeadMat = new THREE.MeshStandardMaterial({ color: 0x5c2c12, roughness: 0.92 });
  const reedPositions: Array<[number, number, number]> = [
    [-0.82, 0.02, -0.22],
    [-0.76, 0.02, -0.32],
    [0.82, 0.02, 0.18],
  ];
  for (const [rx, ry, rz] of reedPositions) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.36, 6), reedMat);
    stalk.position.set(rx, ry + 0.18, rz);
    stalk.rotation.z = rx * 0.12;
    pond.add(stalk);

    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.072, 4, 8), cattailHeadMat);
    head.position.set(rx - rx * 0.04, ry + 0.3, rz);
    head.rotation.z = rx * 0.12;
    pond.add(head);
  }

  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x2d6b34, roughness: 0.56 });
  const lotusMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6dce3,
    roughness: 0.45,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xffffff),
  });
  const lotusCoreMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.5 });
  const padGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.012, 18, 1, false, 0, Math.PI * 1.82);

  const padA = new THREE.Mesh(padGeo, lilyMat);
  padA.position.set(-0.28, 0.028, -0.14);
  padA.rotation.y = 0.6;
  pond.add(padA);

  const padB = new THREE.Mesh(padGeo, lilyMat);
  padB.scale.setScalar(0.82);
  padB.position.set(0.28, 0.028, 0.14);
  padB.rotation.y = -1.2;
  pond.add(padB);

  const lotusGroup = new THREE.Group();
  lotusGroup.position.set(-0.27, 0.038, -0.14);
  const petalGeo = new THREE.ConeGeometry(0.024, 0.062, 5);
  for (let p = 0; p < 7; p += 1) {
    const pa = (p / 7) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, lotusMat);
    petal.position.set(Math.cos(pa) * 0.026, 0.02, Math.sin(pa) * 0.026);
    petal.rotation.z = -Math.cos(pa) * 0.68;
    petal.rotation.x = Math.sin(pa) * 0.68;
    lotusGroup.add(petal);
  }
  const lotusCore = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), lotusCoreMat);
  lotusCore.position.y = 0.026;
  lotusGroup.add(lotusCore);
  pond.add(lotusGroup);

  // Arched Weathered Oak Footbridge with Hemp Rope Handrails
  const bridge = new THREE.Group();
  bridge.position.set(0.04, 0.068, 0.37);
  bridge.rotation.y = -0.3;
  for (let p = -3; p <= 3; p += 1) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.42), timberMat);
    plank.position.set(p * 0.1, Math.cos(p * 0.34) * 0.048, 0);
    plank.rotation.z = -p * 0.075;
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridge.add(plank);
  }
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb09568, roughness: 0.94 });
  for (const sz of [-0.19, 0.19]) {
    const railPts: THREE.Vector3[] = [];
    for (const sx of [-0.32, 0, 0.32]) {
      const py = sx === 0 ? 0.22 : 0.16;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.2, 8), timberMat);
      post.position.set(sx, py - 0.08, sz);
      post.castShadow = true;
      bridge.add(post);
      railPts.push(new THREE.Vector3(sx, py, sz));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 12, 0.011, 6, false), ropeMat);
    bridge.add(rail);
  }
  pond.add(bridge);

  // 3 Animated Koi Fish swimming gently beneath & along the translucent pond surface
  const pondFish: SanctuaryFishNode[] = [
    createPondKoiFish({
      primaryHex: 0xf97316,
      spotHex: 0xffffff,
      finHex: 0xfdba74,
      scale: 1.05,
      radiusX: 0.38,
      radiusZ: 0.24,
      centerX: -0.06,
      centerZ: -0.02,
      baseY: 0.004,
      speed: 0.58,
      phase: 0.2,
      direction: 1,
    }),
    createPondKoiFish({
      primaryHex: 0xfbbf24,
      spotHex: 0xfef3c7,
      finHex: 0xfde68a,
      scale: 0.9,
      radiusX: 0.28,
      radiusZ: 0.19,
      centerX: -0.14,
      centerZ: 0.04,
      baseY: 0.002,
      speed: 0.72,
      phase: 2.35,
      direction: -1,
    }),
    createPondKoiFish({
      primaryHex: 0xfff7ed,
      spotHex: 0xef4444,
      finHex: 0xfecaca,
      scale: 0.85,
      radiusX: 0.34,
      radiusZ: 0.21,
      centerX: 0.04,
      centerZ: -0.06,
      baseY: 0.005,
      speed: 0.5,
      phase: 4.1,
      direction: 1,
    }),
  ];
  for (const fish of pondFish) {
    pond.add(fish.root);
  }

  // Animated Green Pond Frog perched on lily pad B
  const pondFrog = createPondFrog(padB);
  pond.add(pondFrog.root);

  // Curious Perched Songbird resting on the front-left wooden bridge post
  const bridgeBird = createSanctuarySongbird({
    plumageHex: 0x38bdf8,
    breastHex: 0xfef08a,
    wingTipHex: 0x0284c7,
    scale: 1.05,
    mode: 'perched',
    basePos: new THREE.Vector3(-0.32, 0.18, -0.19),
    phase: 0.7,
  });
  bridge.add(bridgeBird.root);

  return {
    group: pond,
    waterDisc,
    waterBump,
    waterNormal,
    waterfallStream,
    pondFoamRing,
    pondFish,
    pondFrog,
    bridgeBird,
  };
}

// ============================================================================
// MAIN SCULPTED FLOATING ISLAND PLATEAU
// ============================================================================

function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const bladeConfigs = [
    { angleY: 0, lean: 0.055, height: 0.145, width: 0.014, offsetX: -0.01, offsetZ: 0.0 },
    { angleY: 2.15, lean: 0.065, height: 0.125, width: 0.013, offsetX: 0.012, offsetZ: 0.008 },
    { angleY: 4.35, lean: 0.05, height: 0.11, width: 0.012, offsetX: 0.002, offsetZ: -0.012 },
  ];

  let vertexOffset = 0;
  for (const cfg of bladeConfigs) {
    const cosY = Math.cos(cfg.angleY);
    const sinY = Math.sin(cfg.angleY);
    const segs = 3;

    for (let s = 0; s <= segs; s += 1) {
      const t = s / segs;
      const w = cfg.width * (1 - t * 0.88);
      const y = cfg.height * t;
      const bend = cfg.lean * t * t;

      // Left & right edges in blade-local space rotated by angleY
      const lx = -w;
      const rx = w;
      const lz = bend;

      const wxL = cfg.offsetX + lx * cosY - lz * sinY;
      const wzL = cfg.offsetZ + lx * sinY + lz * cosY;
      const wxR = cfg.offsetX + rx * cosY - lz * sinY;
      const wzR = cfg.offsetZ + rx * sinY + lz * cosY;

      // Approximate upward-outward normal for crisp foliage shading
      const nx = -sinY * 0.45;
      const ny = 0.85;
      const nz = cosY * 0.45;

      positions.push(wxL, y, wzL, wxR, y, wzR);
      normals.push(nx, ny, nz, nx, ny, nz);
      uvs.push(0, t, 1, t);
    }

    for (let s = 0; s < segs; s += 1) {
      const b = vertexOffset + s * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
    vertexOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function buildIslandPlateau(
  maxAnisotropy: number,
  softwareGl: boolean,
  contactShadowTex: THREE.CanvasTexture
): {
  group: THREE.Group;
  pondWaterDisc: THREE.Mesh;
  pondWaterBump: THREE.CanvasTexture;
  pondWaterNormal: THREE.CanvasTexture;
  waterfallStream: THREE.Mesh;
  pondFoamRing: THREE.Mesh;
  pondFish: SanctuaryFishNode[];
  pondFrog: SanctuaryFrogNode;
  bridgeBird: SanctuaryBirdNode;
} {
  const island = new THREE.Group();

  const turfTex = createMeadowTurfTextures(maxAnisotropy);
  const stoneTex = createLimestoneTextures(maxAnisotropy);
  const rockStrataTex = createRockStrataTextures(maxAnisotropy);
  const timberTex = createOakTimberTextures(maxAnisotropy);
  const barkTex = createTreeBarkTextures(maxAnisotropy);
  const leafTex = createLeafFoliageTexture(maxAnisotropy);
  const compassTex = createCompassDaisTexture(maxAnisotropy);

  const grassMat = new THREE.MeshStandardMaterial({
    map: turfTex.map,
    normalMap: turfTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: turfTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.0,
  });
  const grassEdgeMat = new THREE.MeshStandardMaterial({
    map: turfTex.map,
    normalMap: turfTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    color: 0x5c8541,
    roughness: 0.92,
    metalness: 0.0,
  });
  const soilUpperMat = new THREE.MeshStandardMaterial({
    map: rockStrataTex.map,
    normalMap: rockStrataTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: rockStrataTex.roughnessMap,
    color: 0x7a6047,
    roughness: 0.95,
    metalness: 0.02,
  });
  const rockMidMat = new THREE.MeshStandardMaterial({
    map: rockStrataTex.map,
    normalMap: rockStrataTex.normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: rockStrataTex.roughnessMap,
    color: 0x91867b,
    roughness: 0.92,
    metalness: 0.04,
  });
  const slateDarkMat = new THREE.MeshStandardMaterial({
    map: rockStrataTex.map,
    normalMap: rockStrataTex.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: rockStrataTex.roughnessMap,
    color: 0x5d564f,
    roughness: 0.94,
    metalness: 0.05,
  });
  const rootBarkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    color: 0x5a402f,
    roughness: 0.92,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: stoneTex.roughnessMap,
    color: 0xf4f1ea,
    roughness: 0.76,
    metalness: 0.03,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: stoneTex.roughnessMap,
    color: 0xddd8ce,
    roughness: 0.68,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9933b,
    roughness: 0.25,
    metalness: 0.88,
    clearcoat: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2a313a,
    roughness: 0.48,
    metalness: 0.78,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const lanternGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf0,
    roughness: 0.08,
    metalness: 0.02,
    ior: 1.5,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: timberTex.map,
    normalMap: timberTex.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: timberTex.roughnessMap,
    roughness: 0.7,
    metalness: 0.04,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x3b662f,
    roughness: 0.86,
  });

  // Main meadow plateau disc
  const meadowTop = new THREE.Mesh(new THREE.CylinderGeometry(4.56, 4.38, 0.34, 48), grassMat);
  meadowTop.position.y = -0.15;
  meadowTop.receiveShadow = true;
  island.add(meadowTop);

  // Sculpted back-right sunlit garden knoll
  const knollGeo = displaceGeometryNoise(
    new THREE.SphereGeometry(2.15, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
    0.04,
    0.04,
    2.5,
    4
  );
  const knoll = new THREE.Mesh(knollGeo, grassMat);
  knoll.scale.set(1.0, 0.16, 0.92);
  knoll.position.set(1.65, -0.02, -2.55);
  knoll.receiveShadow = true;
  island.add(knoll);

  // Soft mossy turf overhang collar
  const meadowRimGeo = displaceGeometryNoise(
    new THREE.TorusGeometry(4.46, 0.16, 12, 56),
    0.045,
    0.035,
    4.5,
    7
  );
  const meadowRim = new THREE.Mesh(meadowRimGeo, grassEdgeMat);
  meadowRim.rotation.x = Math.PI / 2;
  meadowRim.position.y = -0.04;
  meadowRim.receiveShadow = true;
  meadowRim.castShadow = true;
  island.add(meadowRim);

  // Sculpted organic rocky underside strata (displaced rather than plain cones)
  const earthBandGeo = displaceGeometryNoise(
    new THREE.CylinderGeometry(4.32, 3.32, 0.82, 28, 3),
    0.075,
    0.09,
    2.2,
    11
  );
  const earthBand = new THREE.Mesh(earthBandGeo, soilUpperMat);
  earthBand.position.y = -0.7;
  island.add(earthBand);

  const lowerStrataGeo = displaceGeometryNoise(
    new THREE.CylinderGeometry(3.26, 1.82, 0.98, 24, 3),
    0.1,
    0.12,
    2.6,
    23
  );
  const lowerStrata = new THREE.Mesh(lowerStrataGeo, rockMidMat);
  lowerStrata.position.y = -1.52;
  island.add(lowerStrata);

  const bedrockTipGeo = displaceGeometryNoise(
    new THREE.ConeGeometry(1.86, 1.48, 18, 3),
    0.11,
    0.12,
    3.1,
    37
  );
  const bedrockTip = new THREE.Mesh(bedrockTipGeo, slateDarkMat);
  bedrockTip.rotation.x = Math.PI;
  bedrockTip.position.y = -2.68;
  island.add(bedrockTip);

  // Underside craggy cliff buttress boulders, gnarled exposed tree roots & trailing ivy vines
  const vineLeafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.4,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const vineLeafCardGeo = new THREE.PlaneGeometry(0.18, 0.18);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.28;
    const cliffRock = new THREE.Mesh(
      displaceGeometryNoise(new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.16, 1), 0.18, 0.2, 4, i * 3),
      i % 2 === 0 ? rockMidMat : slateDarkMat
    );
    cliffRock.position.set(Math.cos(a) * 3.25, -0.95 - (i % 2) * 0.28, Math.sin(a) * 3.25);
    cliffRock.scale.set(0.95, 1.45, 0.95);
    island.add(cliffRock);

    if (i < 6) {
      const rootCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a + 0.18) * 2.75, -1.08, Math.sin(a + 0.18) * 2.75),
        new THREE.Vector3(Math.cos(a + 0.28) * 2.25, -1.65 - (i % 2) * 0.18, Math.sin(a + 0.28) * 2.25),
        new THREE.Vector3(Math.cos(a + 0.14) * 1.75, -2.28 - (i % 2) * 0.22, Math.sin(a + 0.14) * 1.75),
      ]);
      const rootTendril = new THREE.Mesh(
        new THREE.TubeGeometry(rootCurve, 10, 0.055, 6, false),
        rootBarkMat
      );
      island.add(rootTendril);

      const crag = new THREE.Mesh(
        displaceGeometryNoise(new THREE.DodecahedronGeometry(0.28, 1), 0.2, 0.24, 5, i * 11 + 3),
        slateDarkMat
      );
      crag.scale.set(0.75, 1.65, 0.75);
      crag.position.set(Math.cos(a + 0.2) * 2.38, -1.66 - (i % 2) * 0.22, Math.sin(a + 0.2) * 2.38);
      crag.rotation.set(Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3);
      island.add(crag);
    }

    const vineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 4.3, -0.08, Math.sin(a) * 4.3),
      new THREE.Vector3(Math.cos(a) * 4.4, -0.58, Math.sin(a) * 4.4),
      new THREE.Vector3(Math.cos(a + 0.04) * 4.2, -1.16 - (i % 2) * 0.32, Math.sin(a + 0.04) * 4.2),
    ]);
    const vine = new THREE.Mesh(new THREE.TubeGeometry(vineCurve, 10, 0.022, 6, false), vineMat);
    island.add(vine);

    for (let l = 1; l <= 3; l += 1) {
      const pt = vineCurve.getPoint(l / 3.4);
      const leafCard = new THREE.Mesh(vineLeafCardGeo, vineLeafMat);
      leafCard.position.copy(pt);
      leafCard.rotation.set(0.3, a + l * 0.9, 0.25);
      island.add(leafCard);
    }
  }

  // Curved Rustic Timber & Stone Garden Fence around Rear Cliff Arc
  const fenceSteps = 12;
  const fenceRadius = 4.18;
  const startAng = Math.PI * 1.14;
  const endAng = Math.PI * 1.86;
  const postPositions: THREE.Vector3[] = [];
  for (let f = 0; f <= fenceSteps; f += 1) {
    const a = THREE.MathUtils.lerp(startAng, endAng, f / fenceSteps);
    const px = Math.cos(a) * fenceRadius;
    const pz = Math.sin(a) * fenceRadius;
    const py = groundHeightAt(px, pz);
    postPositions.push(new THREE.Vector3(px, py, pz));

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 0.38, 8), timberMat);
    post.position.set(px, py + 0.17, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    island.add(post);

    const postCap = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.045, 8), brassMat);
    postCap.position.set(px, py + 0.38, pz);
    island.add(postCap);
  }
  for (const railOffsetY of [0.16, 0.29]) {
    const railPts = postPositions.map((p) => new THREE.Vector3(p.x, p.y + railOffsetY, p.z));
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 32, 0.018, 6, false), timberMat);
    rail.castShadow = true;
    island.add(rail);
  }

  // Grounded AO Contact Shadow beneath Central Sanctuary Dais
  const daisAo = new THREE.Mesh(
    new THREE.PlaneGeometry(3.65, 3.65),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  daisAo.rotation.x = -Math.PI / 2;
  daisAo.position.y = 0.008;
  island.add(daisAo);

  // Carved 3-tier Octagonal Central Sanctuary Dais + Engraved Compass Rose + Brass Molding
  const daisStep1 = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.62, 0.09, 16), stoneTrimMat);
  daisStep1.position.y = 0.015;
  daisStep1.castShadow = true;
  daisStep1.receiveShadow = true;
  island.add(daisStep1);

  const daisStep2 = new THREE.Mesh(new THREE.CylinderGeometry(1.26, 1.35, 0.08, 24), stoneMat);
  daisStep2.position.y = 0.065;
  daisStep2.castShadow = true;
  daisStep2.receiveShadow = true;
  island.add(daisStep2);

  // Engraved compass-rose stone top dial
  const compassDial = new THREE.Mesh(
    new THREE.CircleGeometry(1.21, 36),
    new THREE.MeshStandardMaterial({
      map: compassTex,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.52,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  compassDial.rotation.x = -Math.PI / 2;
  compassDial.position.y = 0.107;
  compassDial.receiveShadow = true;
  island.add(compassDial);

  const daisGoldInlay = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.022, 10, 48), brassMat);
  daisGoldInlay.rotation.x = Math.PI / 2;
  daisGoldInlay.position.y = 0.106;
  island.add(daisGoldInlay);

  // 4 Glass-Paneled Brass & Limestone Lantern Bollards framing the central dais
  const bollardAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (const ang of bollardAngles) {
    const bollard = createGlassBollardLantern(
      stoneMat,
      brassMat,
      ironMat,
      warmGlowMat,
      lanternGlassMat
    );
    bollard.position.set(Math.cos(ang) * 1.38, 0.035, Math.sin(ang) * 1.38);
    island.add(bollard);
  }

  // Beveled Limestone Stepping Slabs with Mortar Gaps toward all 4 Portals
  const slabGeo = new THREE.ExtrudeGeometry(createBeveledSteppingStoneShape(), {
    depth: 0.048,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  slabGeo.rotateX(Math.PI / 2);

  for (const portal of SANCTUARY_PORTALS) {
    const dir = new THREE.Vector2(portal.worldPos.x, portal.worldPos.z);
    const len = dir.length();
    dir.normalize();
    const steps = 3;
    for (let s = 1; s <= steps; s += 1) {
      const dist = 1.48 + ((len - 1.85) * s) / (steps + 0.25);
      const px = dir.x * dist;
      const pz = dir.y * dist;
      const paver = new THREE.Mesh(slabGeo, s % 2 === 0 ? stoneMat : stoneTrimMat);
      paver.position.set(px, groundHeightAt(px, pz) + 0.028, pz);
      paver.rotation.y = Math.atan2(dir.x, dir.y) + (s % 2 === 0 ? 0.16 : -0.14);
      paver.scale.setScalar(1.04 - s * 0.05);
      paver.castShadow = true;
      paver.receiveShadow = true;
      island.add(paver);
    }
  }

  // Sunlit Reflective Waterfall Pond & Bridge
  const {
    group: pondGroup,
    waterDisc: pondWaterDisc,
    waterBump: pondWaterBump,
    waterNormal: pondWaterNormal,
    waterfallStream,
    pondFoamRing,
    pondFish,
    pondFrog,
    bridgeBird,
  } = buildSunlitPond(maxAnisotropy, softwareGl, timberMat, stoneMat, rockStrataTex);
  island.add(pondGroup);

  // Branching Multi-Layer Trees with Botanical Alpha-Cutout Leaf Clusters + Root Contact Shadow
  const treePlacements: Array<[number, number, number, number]> = [
    [-3.45, -2.2, 0.98, 0],
    [-0.08, -3.65, 1.14, 1],
    [3.35, -2.25, 0.94, 2],
    [1.82, -3.05, 0.76, 3],
  ];
  const treeShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const treeShadowGeo = new THREE.PlaneGeometry(1.7, 1.7);
  for (const [tx, tz, scale, seed] of treePlacements) {
    const ty = groundHeightAt(tx, tz);
    const tree = createMeadowTree(scale, seed, barkTex, stoneMat, leafTex);
    tree.position.set(tx, ty, tz);
    island.add(tree);

    const tShadow = new THREE.Mesh(treeShadowGeo, treeShadowMat);
    tShadow.rotation.x = -Math.PI / 2;
    tShadow.position.set(tx, ty + 0.01, tz);
    tShadow.scale.setScalar(scale);
    island.add(tShadow);
  }

  // Natural Stratified Outcrop Boulders around Tree Bases & Meadow Edges (1 draw call)
  const rockGeo = displaceGeometryNoise(new THREE.DodecahedronGeometry(0.18, 1), 0.18, 0.16, 4.2, 5);
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMidMat, 14);
  const dummy = new THREE.Object3D();
  const instColor = new THREE.Color();
  const rockTints = [0xd8d3c9, 0xc3bdb2, 0xaab49e, 0xc9c3b8];
  const boulderSpots: Array<[number, number, number]> = [
    [-2.85, -2.65, 1.15],
    [-3.75, -1.65, 0.85],
    [0.55, -3.72, 1.1],
    [-0.7, -3.5, 0.78],
    [2.85, -2.7, 1.05],
    [3.72, -1.7, 0.8],
    [-3.45, 0.3, 0.92],
    [3.5, 0.25, 0.88],
    [-1.4, 3.05, 1.0],
    [2.75, 2.35, 0.95],
    [0.15, 2.75, 0.76],
    [-2.95, 2.15, 0.85],
    [1.45, -1.85, 0.72],
    [-1.9, -1.4, 0.68],
  ];
  boulderSpots.forEach(([bx, bz, bs], idx) => {
    const by = groundHeightAt(bx, bz);
    dummy.position.set(bx, by + 0.04, bz);
    dummy.rotation.set(idx * 0.4, idx * 1.1, idx * 0.3);
    dummy.scale.set(bs * 1.25, bs * 0.65, bs * 0.95);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
    instColor.setHex(rockTints[idx % rockTints.length]);
    rockInst.setColorAt(idx, instColor);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  rockInst.castShadow = !softwareGl;
  rockInst.receiveShadow = !softwareGl;
  island.add(rockInst);

  // Curved 3-Blade Botanical Meadow Grass Tufts (natural olive-meadow greens, 1 draw call)
  const grassTuftGeo = createGrassTuftGeometry();
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const grassCount = 210;
  const grassInst = new THREE.InstancedMesh(grassTuftGeo, grassBladeMat, grassCount);
  const bladePalette = [0x466d2e, 0x567f39, 0x678f46, 0x3b5e27];
  for (let i = 0; i < grassCount; i += 1) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 1.68 + ((i * 37) % 100) / 100 * 2.52;
    const gx = Math.cos(ang) * rad;
    const gz = Math.sin(ang) * rad;
    if (Math.hypot(gx - 0.92, gz - 1.88) < 1.08) {
      dummy.scale.setScalar(0);
    } else {
      const gy = groundHeightAt(gx, gz);
      dummy.position.set(gx, gy - 0.01, gz);
      dummy.rotation.set((i % 3 - 1) * 0.1, ang + (i % 5) * 0.7, ((i + 1) % 3 - 1) * 0.1);
      const s = 0.78 + (i % 5) * 0.14;
      dummy.scale.set(s, s, s);
    }
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    instColor.setHex(bladePalette[i % bladePalette.length]);
    grassInst.setColorAt(i, instColor);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  if (!softwareGl) grassInst.receiveShadow = true;
  island.add(grassInst);

  // Woodland Fern & Shrub Rosettes around Boulders, Trees & Pond Bank (alpha-cutout cards)
  const fernCardGeo = new THREE.PlaneGeometry(0.28, 0.24);
  fernCardGeo.translate(0, 0.09, 0);
  const fernMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.38,
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const fernSpots: Array<[number, number, number]> = [
    [-2.95, -2.25, 1.15],
    [-3.6, -1.9, 1.0],
    [0.25, -3.55, 1.25],
    [3.05, -2.4, 1.05],
    [1.7, -2.75, 0.95],
    [-0.1, 1.85, 0.9],
    [1.82, 1.65, 1.0],
    [1.65, 2.45, 0.92],
    [-3.1, 0.5, 0.88],
    [3.2, 0.45, 0.92],
    [-1.65, -1.75, 0.85],
    [2.5, 2.25, 0.96],
  ];
  const fernInst = new THREE.InstancedMesh(fernCardGeo, fernMat, fernSpots.length * 2);
  let fernIdx = 0;
  for (const [fx, fz, fs] of fernSpots) {
    const fy = groundHeightAt(fx, fz);
    for (let c = 0; c < 2; c += 1) {
      dummy.position.set(fx, fy - 0.01, fz);
      dummy.rotation.set(0.22 * (c === 0 ? 1 : -1), c * (Math.PI / 2) + fx, 0);
      dummy.scale.setScalar(fs);
      dummy.updateMatrix();
      fernInst.setMatrixAt(fernIdx, dummy.matrix);
      instColor.setHex(c === 0 ? 0x8ea97c : 0x779466);
      fernInst.setColorAt(fernIdx, instColor);
      fernIdx += 1;
    }
  }
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  fernInst.computeBoundingSphere();
  if (!softwareGl) {
    fernInst.castShadow = true;
    fernInst.receiveShadow = true;
  }
  island.add(fernInst);

  // Delicate Meadow Wildflower Blossoms seated flush on turf
  const flowerGeo = new THREE.CylinderGeometry(0.05, 0.012, 0.028, 6);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
  });
  const flowerCount = 34;
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const flowerPalette = [0xfefce8, 0xfde68a, 0xf3d5df, 0xdbeafe, 0xfed7aa];
  for (let i = 0; i < flowerCount; i += 1) {
    const ang = (i * 1.93 + 0.4) % (Math.PI * 2);
    const rad = 1.92 + ((i * 53) % 100) / 100 * 2.25;
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    if (Math.hypot(fx - 0.92, fz - 1.88) < 1.1) {
      dummy.scale.setScalar(0);
    } else {
      const fy = groundHeightAt(fx, fz);
      dummy.position.set(fx, fy + 0.045, fz);
      dummy.rotation.set(0.18, ang, 0.12);
      const fs = 0.78 + (i % 4) * 0.14;
      dummy.scale.set(fs, fs, fs);
    }
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    instColor.setHex(flowerPalette[i % flowerPalette.length]);
    flowerInst.setColorAt(i, instColor);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.computeBoundingSphere();
  island.add(flowerInst);

  return {
    group: island,
    pondWaterDisc,
    pondWaterBump,
    pondWaterNormal,
    waterfallStream,
    pondFoamRing,
    pondFish,
    pondFrog,
    bridgeBird,
  };
}

// ============================================================================
// SCHOLAR'S STUDY DESK, CHAIR, GLASS GOOSENECK LANTERN & STORYBOOK
// ============================================================================

function createTurnedDeskLeg(woodMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const leg = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.042, 0.02),
    new THREE.Vector2(0.026, 0.12),
    new THREE.Vector2(0.046, 0.28),
    new THREE.Vector2(0.03, 0.44),
    new THREE.Vector2(0.044, 0.56),
    new THREE.Vector2(0.01, 0.58),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), woodMat);
  shaft.castShadow = true;
  leg.add(shaft);

  const brassFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.045, 14), brassMat);
  brassFoot.position.y = 0.022;
  leg.add(brassFoot);

  return leg;
}

function buildCozyStudyDesk(
  maxAnisotropy: number,
  contactShadowTex: THREE.CanvasTexture
): {
  group: THREE.Group;
  floatingBookGroup: THREE.Group;
  deskArmillary: THREE.Group;
  lanternOrb: THREE.Mesh;
  deskLampLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  group.position.set(-1.28, 0.02, -2.02);
  group.rotation.y = 0.4;

  const timberTex = createOakTimberTextures(maxAnisotropy);
  const leatherTex = createLeatherTextures(maxAnisotropy);
  const leftPageTex = createStorybookPageTexture('left', maxAnisotropy);
  const rightPageTex = createStorybookPageTexture('right', maxAnisotropy);

  const woodMat = new THREE.MeshPhysicalMaterial({
    map: timberTex.map,
    normalMap: timberTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: timberTex.roughnessMap,
    color: 0xc9884a,
    roughness: 0.56,
    metalness: 0.03,
    clearcoat: 0.2,
    clearcoatRoughness: 0.35,
  });
  const woodDarkMat = new THREE.MeshPhysicalMaterial({
    map: timberTex.map,
    normalMap: timberTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: timberTex.roughnessMap,
    color: 0x733c1b,
    roughness: 0.64,
    metalness: 0.03,
    clearcoat: 0.14,
    clearcoatRoughness: 0.42,
  });
  const warmPaperMat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e1,
    roughness: 0.86,
  });
  const blotterMat = new THREE.MeshStandardMaterial({
    map: leatherTex.map,
    normalMap: leatherTex.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0x204e5e,
    roughness: 0.64,
    metalness: 0.04,
  });
  const cushionMat = new THREE.MeshPhysicalMaterial({
    color: 0x245573,
    roughness: 0.84,
    sheen: 0.85,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xcbd5e1),
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9933b,
    roughness: 0.24,
    metalness: 0.9,
    clearcoat: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.46,
    metalness: 0.78,
  });
  const lanternGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf0,
    roughness: 0.07,
    metalness: 0.02,
    ior: 1.5,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  // Soft Grounded Contact AO Pad under Desk & Chair
  const deskAo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.2),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  deskAo.rotation.x = -Math.PI / 2;
  deskAo.position.set(0.04, 0.005, 0.12);
  group.add(deskAo);

  // 4 Turned Oak Desk Legs
  for (const lx of [-0.37, 0.37]) {
    for (const lz of [-0.21, 0.21]) {
      const leg = createTurnedDeskLeg(woodDarkMat, brassMat);
      leg.position.set(lx, 0, lz);
      group.add(leg);
    }
  }

  // Carved Drawer Apron + Framed Drawers + Brass Ring Pulls
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.46), woodDarkMat);
  apron.position.set(0, 0.51, 0);
  apron.castShadow = true;
  group.add(apron);

  for (const dx of [-0.19, 0.19]) {
    const drawerFace = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.015), woodMat);
    drawerFace.position.set(dx, 0.51, 0.232);
    group.add(drawerFace);

    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.005, 6, 14), brassMat);
    pull.position.set(dx, 0.505, 0.245);
    group.add(pull);
  }

  // Beveled Desktop + Stitched Leather Desk Blotter
  const bevelBase = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.025, 0.52), woodDarkMat);
  bevelBase.position.set(0, 0.585, 0);
  group.add(bevelBase);

  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.048, 0.56), woodMat);
  tabletop.position.set(0, 0.615, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  group.add(tabletop);

  const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.01, 0.34), blotterMat);
  blotter.position.set(-0.07, 0.642, 0.03);
  blotter.receiveShadow = true;
  group.add(blotter);

  // Matching Carved Oak Scholar's Chair tucked in front of desk
  const chair = new THREE.Group();
  chair.position.set(-0.06, 0, 0.48);
  chair.rotation.y = 0.26;
  for (const cx of [-0.14, 0.14]) {
    for (const cz of [-0.13, 0.13]) {
      const cLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.34, 8), woodDarkMat);
      cLeg.position.set(cx, 0.17, cz);
      cLeg.castShadow = true;
      chair.add(cLeg);
    }
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, 0.32), woodMat);
  seat.position.set(0, 0.35, 0);
  seat.castShadow = true;
  chair.add(seat);

  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.034, 0.26), cushionMat);
  cushion.position.set(0, 0.382, 0.01);
  chair.add(cushion);

  for (const bx of [-0.14, 0.14]) {
    const stile = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 8), woodDarkMat);
    stile.position.set(bx, 0.54, 0.14);
    stile.rotation.x = 0.08;
    stile.castShadow = true;
    chair.add(stile);
  }
  const crestRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.026), woodMat);
  crestRail.position.set(0, 0.71, 0.155);
  crestRail.rotation.x = 0.08;
  chair.add(crestRail);
  for (const sx of [-0.06, 0, 0.06]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.28, 0.014), woodMat);
    slat.position.set(sx, 0.54, 0.145);
    slat.rotation.x = 0.08;
    chair.add(slat);
  }
  group.add(chair);

  // Stacked Leather-Bound Tomes with Gilded Spine Ribs
  const tomeColors = [0x7c2d26, 0x1c5140, 0x263f6a];
  for (let i = 0; i < 3; i += 1) {
    const tome = new THREE.Group();
    tome.position.set(-0.35, 0.662 + i * 0.044, -0.08);
    tome.rotation.y = (i - 1) * 0.18;
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.24),
      new THREE.MeshStandardMaterial({
        map: leatherTex.map,
        normalMap: leatherTex.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: tomeColors[i],
        roughness: 0.6,
      })
    );
    cover.castShadow = true;
    tome.add(cover);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.22), warmPaperMat);
    pages.position.x = 0.008;
    tome.add(pages);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.18), brassMat);
    rib.position.x = -0.088;
    tome.add(rib);
    group.add(tome);
  }

  // Stoneware Ceramic Pencil Mug + Wooden Pencils
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.03, 0.085, 14),
    new THREE.MeshPhysicalMaterial({ color: 0xe8e3d9, roughness: 0.28, clearcoat: 0.78 })
  );
  mug.position.set(-0.34, 0.682, 0.16);
  mug.castShadow = true;
  group.add(mug);
  const pencilColors = [0xd99b26, 0x25638f, 0xb83e3e];
  for (let p = 0; p < 3; p += 1) {
    const pencil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.12, 6),
      new THREE.MeshStandardMaterial({ color: pencilColors[p], roughness: 0.55 })
    );
    pencil.position.set(-0.34 + (p - 1) * 0.012, 0.735, 0.16 + (p % 2) * 0.008);
    pencil.rotation.z = (p - 1) * 0.16;
    group.add(pencil);
  }

  // Floating Illuminated Open Storybook with Crisp Illustrated Printed Pages
  const floatingBookGroup = new THREE.Group();
  floatingBookGroup.position.set(-0.04, 0.82, 0.03);
  const coverMat = new THREE.MeshPhysicalMaterial({
    map: leatherTex.map,
    normalMap: leatherTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0x1e4c6b,
    roughness: 0.48,
    clearcoat: 0.35,
  });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.026, 0.28), coverMat);
  cover.castShadow = true;
  floatingBookGroup.add(cover);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.28, 12), brassMat);
  spine.rotation.x = Math.PI / 2;
  spine.position.y = 0.005;
  floatingBookGroup.add(spine);

  const leftPageBlock = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.028, 0.245), warmPaperMat);
  leftPageBlock.position.set(-0.092, 0.022, 0);
  leftPageBlock.rotation.z = 0.1;
  floatingBookGroup.add(leftPageBlock);

  const leftPageFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.168, 0.24),
    new THREE.MeshStandardMaterial({ map: leftPageTex, roughness: 0.78 })
  );
  leftPageFace.rotation.x = -Math.PI / 2;
  leftPageFace.rotation.y = 0.1;
  leftPageFace.position.set(-0.093, 0.037, 0);
  floatingBookGroup.add(leftPageFace);

  const rightPageBlock = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.028, 0.245), warmPaperMat);
  rightPageBlock.position.set(0.092, 0.022, 0);
  rightPageBlock.rotation.z = -0.1;
  floatingBookGroup.add(rightPageBlock);

  const rightPageFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.168, 0.24),
    new THREE.MeshStandardMaterial({ map: rightPageTex, roughness: 0.78 })
  );
  rightPageFace.rotation.x = -Math.PI / 2;
  rightPageFace.rotation.y = -0.1;
  rightPageFace.position.set(0.093, 0.037, 0);
  floatingBookGroup.add(rightPageFace);

  const bookmark = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.006, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xa62c44, roughness: 0.72 })
  );
  bookmark.position.set(0.03, 0.036, 0.125);
  bookmark.rotation.x = 0.38;
  floatingBookGroup.add(bookmark);
  group.add(floatingBookGroup);

  // Brass Armillary Globe on right corner of desk
  const deskArmillary = new THREE.Group();
  deskArmillary.position.set(0.32, 0.785, -0.05);
  const standPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.058, 0.1, 14), brassMat);
  standPedestal.position.set(0.32, 0.69, -0.05);
  group.add(standPedestal);

  const globeCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 16, 14),
    new THREE.MeshPhysicalMaterial({ color: 0x1b5e7a, roughness: 0.24, clearcoat: 0.75 })
  );
  deskArmillary.add(globeCore);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.009, 8, 28), brassMat);
  ringA.rotation.x = Math.PI / 3;
  deskArmillary.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.008, 8, 28), brassMat);
  ringB.rotation.y = Math.PI / 4;
  deskArmillary.add(ringB);
  group.add(deskArmillary);

  // Brass Inkwell + Curved Quill
  const inkwell = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 0.052, 12), brassMat);
  inkwell.position.set(0.24, 0.665, 0.16);
  group.add(inkwell);

  const quillCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.68, 0.16),
    new THREE.Vector3(0.27, 0.77, 0.15),
    new THREE.Vector3(0.32, 0.85, 0.12),
  ]);
  const quill = new THREE.Mesh(
    new THREE.TubeGeometry(quillCurve, 8, 0.009, 6, false),
    warmPaperMat
  );
  group.add(quill);

  // Wrought-Iron Gooseneck Lantern with Glass Housing + Warm PointLight
  const lanternFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.105, 0.12, 12), ironMat);
  lanternFoot.position.set(0.58, 0.06, -0.12);
  lanternFoot.castShadow = true;
  group.add(lanternFoot);

  const postCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.58, 0.1, -0.12),
    new THREE.Vector3(0.58, 0.96, -0.12),
    new THREE.Vector3(0.55, 1.16, -0.05),
    new THREE.Vector3(0.45, 1.15, 0.02),
  ]);
  const postTube = new THREE.Mesh(new THREE.TubeGeometry(postCurve, 18, 0.024, 8, false), ironMat);
  postTube.castShadow = true;
  group.add(postTube);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.11, 6), brassMat);
  lanternCap.position.set(0.45, 1.1, 0.02);
  lanternCap.castShadow = true;
  group.add(lanternCap);

  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.078, 0.16, 6),
    lanternGlassMat
  );
  lanternGlass.position.set(0.45, 0.97, 0.02);
  group.add(lanternGlass);

  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.16, 6), ironMat);
    rib.position.set(0.45 + Math.cos(a) * 0.088, 0.97, 0.02 + Math.sin(a) * 0.088);
    group.add(rib);
  }

  const lanternOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.055, 1),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    })
  );
  lanternOrb.position.set(0.45, 0.97, 0.02);
  group.add(lanternOrb);

  // Subtle non-shadowed local warm fill light from desk lantern
  const deskLampLight = new THREE.PointLight(0xffd27d, 1.25, 3.6, 2);
  deskLampLight.position.set(0.45, 0.96, 0.06);
  deskLampLight.castShadow = false;
  group.add(deskLampLight);

  return { group, floatingBookGroup, deskArmillary, lanternOrb, deskLampLight };
}

// ============================================================================
// 4 ARCHITECTURAL PORTAL LANDMARKS (preserving exact worldPos & hitProxies)
// ============================================================================

function createPedimentArchGeometry(radius = 0.34, thickness = 0.09): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius + thickness, 0, Math.PI, false);
  shape.absarc(0, 0, radius, Math.PI, 0, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildPortalLandmark(
  meta: SanctuaryPortalMeta,
  stoneTex: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  },
  timberTex: {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  },
  slateTex: {
    map: THREE.CanvasTexture;
    normalMap: THREE.CanvasTexture;
    roughnessMap: THREE.CanvasTexture;
  },
  contactShadowTex: THREE.CanvasTexture,
  maxAnisotropy: number
): SanctuaryPortalNode {
  const group = new THREE.Group();
  group.position.copy(meta.worldPos);
  group.lookAt(0, meta.worldPos.y, 1.8);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: stoneTex.roughnessMap,
    color: 0xf4f1ea,
    roughness: 0.72,
    metalness: 0.04,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    map: stoneTex.map,
    normalMap: stoneTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: stoneTex.roughnessMap,
    color: 0xdedad2,
    roughness: 0.62,
    metalness: 0.05,
  });
  const woodMat = new THREE.MeshPhysicalMaterial({
    map: timberTex.map,
    normalMap: timberTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: timberTex.roughnessMap,
    color: 0xb6723a,
    roughness: 0.62,
    metalness: 0.03,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
  });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    map: slateTex.map,
    normalMap: slateTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: slateTex.roughnessMap,
    color: 0x3b6e5e,
    roughness: 0.72,
    metalness: 0.06,
  });
  const accentColor = new THREE.Color(meta.accentHex);
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.06,
    roughness: 0.28,
    metalness: 0.16,
    clearcoat: 0.65,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9933b,
    roughness: 0.24,
    metalness: 0.9,
    clearcoat: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.46,
    metalness: 0.78,
  });

  // Grounded contact shadow beneath pedestal plinth
  const portalAo = new THREE.Mesh(
    new THREE.PlaneGeometry(1.58, 1.58),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  portalAo.rotation.x = -Math.PI / 2;
  portalAo.position.y = 0.008;
  group.add(portalAo);

  // 2-stepped architectural plinth
  const plinthOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.6, 0.1, 16), stoneTrimMat);
  plinthOuter.position.y = 0.05;
  plinthOuter.castShadow = true;
  plinthOuter.receiveShadow = true;
  group.add(plinthOuter);

  const plinthInner = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.48, 0.09, 20), stoneMat);
  plinthInner.position.y = 0.135;
  plinthInner.castShadow = true;
  plinthInner.receiveShadow = true;
  group.add(plinthInner);

  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.57, 0.66, 36),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
    })
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.018;
  group.add(ringMesh);

  let floatingPart: THREE.Object3D;
  let baseFloatY = 0.85;

  if (meta.id === 'classroom') {
    // Classical Limestone Pavilion Archway with Fluted Columns, Capitals & Hanging Emblem
    for (const sx of [-0.32, 0.32]) {
      const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.19), stoneTrimMat);
      colBase.position.set(sx, 0.21, 0);
      colBase.castShadow = true;
      group.add(colBase);

      const torusBase = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.016, 8, 16), brassColorMaterial(goldMat));
      torusBase.rotation.x = Math.PI / 2;
      torusBase.position.set(sx, 0.255, 0);
      group.add(torusBase);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.08, 0.84, 16), stoneMat);
      pillar.position.set(sx, 0.68, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);

      for (let f = 0; f < 6; f += 1) {
        const fa = (f / 6) * Math.PI * 2;
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.8, 6), stoneTrimMat);
        flute.position.set(sx + Math.cos(fa) * 0.068, 0.68, Math.sin(fa) * 0.068);
        group.add(flute);
      }

      const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 16), goldMat);
      neckRing.rotation.x = Math.PI / 2;
      neckRing.position.set(sx, 1.07, 0);
      group.add(neckRing);

      const capital = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.2), stoneTrimMat);
      capital.position.set(sx, 1.13, 0);
      capital.castShadow = true;
      group.add(capital);
    }

    const archMesh = new THREE.Mesh(createPedimentArchGeometry(0.27, 0.095), stoneTrimMat);
    archMesh.position.set(0, 1.26, 0);
    archMesh.castShadow = true;
    group.add(archMesh);

    const archInlay = new THREE.Mesh(createPedimentArchGeometry(0.295, 0.045), accentMat);
    archInlay.position.set(0, 1.26, 0.01);
    group.add(archInlay);

    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.17), goldMat);
    keystone.position.set(0, 1.56, 0);
    keystone.castShadow = true;
    group.add(keystone);

    const emblemGroup = new THREE.Group();
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), accentMat);
    crystal.scale.set(0.88, 1.26, 0.62);
    emblemGroup.add(crystal);

    const gyroA = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 32), goldMat);
    gyroA.rotation.x = Math.PI / 3;
    emblemGroup.add(gyroA);

    const gyroB = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.014, 8, 28), stoneTrimMat);
    gyroB.rotation.y = Math.PI / 3;
    emblemGroup.add(gyroB);

    baseFloatY = 0.78;
    emblemGroup.position.y = baseFloatY;
    group.add(emblemGroup);
    floatingPart = emblemGroup;
  } else if (meta.id === 'grammar') {
    // Ashlar Limestone & Timber Library Spire with Slate Shingle Roof
    const towerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 0.64, 12), stoneMat);
    towerBody.position.y = 0.49;
    towerBody.castShadow = true;
    towerBody.receiveShadow = true;
    group.add(towerBody);

    const timberCornice = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.08, 12), woodMat);
    timberCornice.position.y = 0.83;
    timberCornice.castShadow = true;
    group.add(timberCornice);

    const nicheBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.36, 0.06), ironMat);
    nicheBack.position.set(0, 0.48, 0.28);
    group.add(nicheBack);

    const nicheFrame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.04), woodMat);
    nicheFrame.position.set(0, 0.48, 0.27);
    group.add(nicheFrame);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.09), woodMat);
    shelf.position.set(0, 0.38, 0.31);
    group.add(shelf);

    const miniBookColors = [0x1c5140, 0x9c621c, 0x1d4e6b, 0x7c2d26];
    for (let b = 0; b < 4; b += 1) {
      const h = 0.14 + (b % 2) * 0.03;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.044, h, 0.075),
        new THREE.MeshStandardMaterial({ color: miniBookColors[b], roughness: 0.6 })
      );
      book.position.set(-0.076 + b * 0.05, 0.395 + h / 2, 0.315);
      book.rotation.z = b === 3 ? 0.12 : 0;
      group.add(book);
    }

    // Two-tier shingled slate conical spire roof
    const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.41, 0.24, 12), slateRoofMat);
    lowerRoof.position.y = 0.99;
    lowerRoof.castShadow = true;
    lowerRoof.receiveShadow = true;
    group.add(lowerRoof);

    const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.28, 12), slateRoofMat);
    upperRoof.position.y = 1.15;
    upperRoof.castShadow = true;
    upperRoof.receiveShadow = true;
    group.add(upperRoof);

    const roofCollar = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.02, 8, 28), goldMat);
    roofCollar.rotation.x = Math.PI / 2;
    roofCollar.position.y = 0.875;
    group.add(roofCollar);

    const gemGroup = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.145, 0), accentMat);
    gemGroup.add(gem);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.016, 8, 28), goldMat);
    halo.rotation.x = Math.PI / 2.3;
    gemGroup.add(halo);
    baseFloatY = 1.44;
    gemGroup.position.y = baseFloatY;
    group.add(gemGroup);
    floatingPart = gemGroup;
  } else if (meta.id === 'games') {
    // Handcrafted Walnut & Brass Arcade Cabinet with Crisp Pixel-Art CRT Screen
    const arcadeScreenTex = createArcadeScreenTexture(maxAnisotropy);

    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.58, 0.4), woodMat);
    cabinet.position.y = 0.46;
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    group.add(cabinet);

    const sideTrimGeo = new THREE.BoxGeometry(0.036, 0.64, 0.43);
    for (const sx of [-0.26, 0.26]) {
      const trim = new THREE.Mesh(sideTrimGeo, accentMat);
      trim.position.set(sx, 0.49, 0);
      trim.castShadow = true;
      group.add(trim);
    }

    const coinDoor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.025), ironMat);
    coinDoor.position.set(0, 0.27, 0.2);
    group.add(coinDoor);
    const coinSlot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.03), goldMat);
    coinSlot.position.set(-0.04, 0.28, 0.205);
    group.add(coinSlot);

    const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.04), ironMat);
    screenBezel.position.set(0, 0.56, 0.19);
    screenBezel.rotation.x = -0.14;
    group.add(screenBezel);

    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.23),
      new THREE.MeshStandardMaterial({
        map: arcadeScreenTex,
        emissiveMap: arcadeScreenTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.65,
        roughness: 0.14,
      })
    );
    screenFace.position.set(0, 0.562, 0.212);
    screenFace.rotation.x = -0.14;
    group.add(screenFace);

    const controlDeck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.22), stoneTrimMat);
    controlDeck.position.set(0, 0.37, 0.24);
    controlDeck.rotation.x = 0.16;
    controlDeck.castShadow = true;
    group.add(controlDeck);

    const washer = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 12), ironMat);
    washer.position.set(-0.11, 0.404, 0.26);
    group.add(washer);

    const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.095, 8), goldMat);
    stickShaft.position.set(-0.11, 0.44, 0.26);
    group.add(stickShaft);
    const stickBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 12, 12),
      new THREE.MeshPhysicalMaterial({ color: 0xb83045, roughness: 0.18, clearcoat: 0.85 })
    );
    stickBall.position.set(-0.11, 0.49, 0.26);
    group.add(stickBall);

    const btnColors = [0x1c7c58, 0xd4a024, 0xb83e54];
    for (let i = 0; i < 3; i += 1) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.024, 0.024, 12),
        new THREE.MeshPhysicalMaterial({ color: btnColors[i], roughness: 0.28, clearcoat: 0.65 })
      );
      btn.position.set(0.04 + i * 0.065, 0.405, 0.25);
      group.add(btn);
    }

    const marquee = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.115, 0.35), accentMat);
    marquee.position.set(0, 0.78, 0.04);
    marquee.castShadow = true;
    group.add(marquee);

    const trophy = new THREE.Group();
    const starCube = new THREE.Mesh(new THREE.OctahedronGeometry(0.175, 0), goldMat);
    trophy.add(starCube);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 28), accentMat);
    ring.rotation.x = Math.PI / 2.6;
    trophy.add(ring);
    baseFloatY = 1.11;
    trophy.position.y = baseFloatY;
    group.add(trophy);
    floatingPart = trophy;
  } else {
    // Astronomical Observatory Shrine: Limestone Pedestal, Star-Chart Plate & Stepped Brass Refractor Telescope
    const starChartTex = createStarChartTexture(maxAnisotropy);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.29, 0.44, 16), stoneMat);
    pedestal.position.y = 0.39;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    group.add(pedestal);

    const zodiacPlate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.25, 0.032, 24),
      new THREE.MeshStandardMaterial({ map: starChartTex, roughness: 0.45, metalness: 0.22 })
    );
    zodiacPlate.position.y = 0.625;
    group.add(zodiacPlate);

    const zodiacRing = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.018, 8, 28), goldMat);
    zodiacRing.rotation.x = Math.PI / 2;
    zodiacRing.position.y = 0.625;
    group.add(zodiacRing);

    for (let legIdx = 0; legIdx < 3; legIdx += 1) {
      const a = (legIdx / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.34, 8), woodMat);
      leg.position.set(Math.cos(a) * 0.08, 0.75, Math.sin(a) * 0.08);
      leg.rotation.z = Math.cos(a) * 0.32;
      leg.rotation.x = -Math.sin(a) * 0.32;
      leg.castShadow = true;
      group.add(leg);
    }

    const mountHub = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), goldMat);
    mountHub.position.set(0, 0.88, 0);
    group.add(mountHub);

    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0, 0.9, 0);
    scopeGroup.rotation.x = -0.45;
    scopeGroup.rotation.y = 0.3;

    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 0.44, 16), goldMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.castShadow = true;
    scopeGroup.add(scopeTube);

    const focusKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.06, 10), ironMat);
    focusKnob.rotation.z = Math.PI / 2;
    focusKnob.position.set(0, -0.02, -0.15);
    scopeGroup.add(focusKnob);

    const dewShield = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.056, 0.13, 16), accentMat);
    dewShield.rotation.x = Math.PI / 2;
    dewShield.position.z = 0.24;
    scopeGroup.add(dewShield);

    // Anti-reflective coated optical objective lens
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.014, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0x134e4a,
        roughness: 0.04,
        metalness: 0.12,
        ior: 1.52,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
      })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.z = 0.295;
    scopeGroup.add(lens);

    group.add(scopeGroup);

    const beacon = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 1), accentMat);
    beacon.add(orb);
    const haloA = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 28), goldMat);
    haloA.rotation.x = Math.PI / 3;
    beacon.add(haloA);
    const haloB = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.014, 8, 28), stoneTrimMat);
    haloB.rotation.y = Math.PI / 3;
    beacon.add(haloB);
    baseFloatY = 1.25;
    beacon.position.y = baseFloatY;
    group.add(beacon);
    floatingPart = beacon;
  }

  // Simplified collision proxy for fast Raycasting
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.64, 0.64, 1.75, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 0.88;
  hitProxy.userData.portalId = meta.id;
  group.add(hitProxy);

  return {
    id: meta.id,
    group,
    hitProxy,
    floatingPart,
    ringMesh,
    baseFloatY,
    hoverAmount: 0,
  };
}

function brassColorMaterial(mat: THREE.Material): THREE.Material {
  return mat;
}

function buildDistantFloatingIslet(
  scale: number,
  x: number,
  y: number,
  z: number,
  seed: number,
  barkTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; normalMap: THREE.CanvasTexture },
  rockStrataTex: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture },
  leafTex: THREE.CanvasTexture
): THREE.Group {
  const islet = new THREE.Group();
  islet.position.set(x, y, z);

  const turf = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 0.92, 0.18, 20),
    new THREE.MeshStandardMaterial({ color: 0x4c7837, roughness: 0.9 })
  );
  islet.add(turf);

  const rock = new THREE.Mesh(
    displaceGeometryNoise(new THREE.ConeGeometry(0.9, 1.25, 12, 2), 0.12, 0.1, 3, seed * 7 + 3),
    new THREE.MeshStandardMaterial({
      map: rockStrataTex.map,
      normalMap: rockStrataTex.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: rockStrataTex.roughnessMap,
      color: 0x7a6f65,
      roughness: 0.94,
    })
  );
  rock.rotation.x = Math.PI;
  rock.position.y = -0.68;
  islet.add(rock);

  const miniTree = createMeadowTree(0.44, seed, barkTex, undefined, leafTex);
  miniTree.position.set(-0.22, 0.08, -0.08);
  islet.add(miniTree);

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.042, 6, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xded8cc, roughness: 0.78 })
  );
  arch.position.set(0.28, 0.08, 0.1);
  islet.add(arch);

  const falls = new THREE.Mesh(
    new THREE.PlaneGeometry(0.14, 0.95),
    new THREE.MeshBasicMaterial({
      color: 0xdbeeff,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  falls.position.set(0.48, -0.45, 0.45);
  falls.rotation.y = 0.5;
  islet.add(falls);

  islet.scale.setScalar(scale);
  return islet;
}

// ============================================================================
// PUBLIC BUILD & PER-FRAME UPDATE
// ============================================================================

export function buildStudySanctuaryWorld(options: {
  companionType: CompanionType;
  level: number;
  maxAnisotropy: number;
  softwareGl: boolean;
}): StudySanctuaryWorld {
  const worldGroup = new THREE.Group();

  const { mesh: skyMesh, material: skyDomeMat } = createSkyDome();
  worldGroup.add(skyMesh);

  const sunGroup = createRadiantSun();
  worldGroup.add(sunGroup);

  const contactShadowTex = createContactShadowMap();

  // Calibrated Natural Daylight Sky & Sun Lighting Rig
  const hemiLight = new THREE.HemisphereLight(
    SKY_PALETTES.day.hemiSky,
    SKY_PALETTES.day.hemiGround,
    SKY_PALETTES.day.hemiIntensity
  );
  worldGroup.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(
    SKY_PALETTES.day.keyColor,
    SKY_PALETTES.day.keyIntensity
  );
  keyLight.position.set(5.6, 8.4, 5.2);
  if (!options.softwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.015;
    keyLight.shadow.radius = 2.2;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 21;
    keyLight.shadow.camera.left = -4.6;
    keyLight.shadow.camera.right = 4.6;
    keyLight.shadow.camera.top = 4.6;
    keyLight.shadow.camera.bottom = -4.2;
  }
  worldGroup.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xd8e8f8, 0.78);
  rimLight.position.set(-4.8, 4.6, -4.6);
  worldGroup.add(rimLight);

  const bounceLight = new THREE.DirectionalLight(0xeadbb8, 0.42);
  bounceLight.position.set(0, -3.5, 4.0);
  worldGroup.add(bounceLight);

  // Main Sculpted Sky-Island Plateau, Rock Cliffs & Reflective Pond
  const {
    group: island,
    pondWaterDisc,
    pondWaterBump,
    pondWaterNormal,
    waterfallStream,
    pondFoamRing,
    pondFish,
    pondFrog,
    bridgeBird,
  } = buildIslandPlateau(options.maxAnisotropy, options.softwareGl, contactShadowTex);
  worldGroup.add(island);

  // Central sanctuary ring under Bubo
  const sanctuaryRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 0.98, 44),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    })
  );
  sanctuaryRing.rotation.x = -Math.PI / 2;
  sanctuaryRing.position.y = ISLAND_CENTER_Y + 0.032;
  worldGroup.add(sanctuaryRing);

  // Scholar's Study Desk, Chair, Storybook & Glass Lantern
  const {
    group: deskGroup,
    floatingBookGroup,
    deskArmillary,
    lanternOrb,
    deskLampLight,
  } = buildCozyStudyDesk(options.maxAnisotropy, contactShadowTex);
  worldGroup.add(deskGroup);

  // Distant Sky Islets with Waterfalls framing the horizon
  const distantBarkTex = createTreeBarkTextures(options.maxAnisotropy);
  const distantRockTex = createRockStrataTextures(options.maxAnisotropy);
  const distantLeafTex = createLeafFoliageTexture(options.maxAnisotropy);
  const distantIsletsGroup = new THREE.Group();
  distantIsletsGroup.add(
    buildDistantFloatingIslet(0.95, -7.8, 1.35, -8.8, 0, distantBarkTex, distantRockTex, distantLeafTex)
  );
  distantIsletsGroup.add(
    buildDistantFloatingIslet(0.82, 8.3, 1.85, -8.1, 1, distantBarkTex, distantRockTex, distantLeafTex)
  );
  distantIsletsGroup.add(
    buildDistantFloatingIslet(0.64, -10.5, 2.5, -13.5, 2, distantBarkTex, distantRockTex, distantLeafTex)
  );
  worldGroup.add(distantIsletsGroup);

  // Atmospheric Cumulus Clouds in Upper Sky Horizon
  const cloudsGroup = new THREE.Group();
  const cloudPlacements: Array<[number, number, number, number]> = [
    [-7.6, 3.8, -8.2, 1.25],
    [7.2, 4.1, -7.8, 1.15],
    [0.8, 5.1, -10.8, 1.48],
    [-8.8, 3.2, 1.4, 0.98],
    [8.4, 3.5, 1.6, 1.02],
  ];
  cloudPlacements.forEach(([cx, cy, cz, cs], idx) => {
    const cloud = createCloudCluster(cs, idx);
    cloud.position.set(cx, cy, cz);
    cloudsGroup.add(cloud);
  });
  worldGroup.add(cloudsGroup);

  // Subtle Sunlit Meadow Pollen Dust Motes
  const motesGroup = new THREE.Group();
  const moteGeo = new THREE.SphereGeometry(0.016, 6, 6);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfff8dc,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    const radius = 1.68 + (i % 4) * 0.92;
    const mote = new THREE.Mesh(moteGeo, moteMat);
    mote.position.set(
      Math.cos(angle) * radius,
      0.58 + (i % 4) * 0.42,
      Math.sin(angle) * radius
    );
    mote.userData.baseY = mote.position.y;
    mote.userData.phase = i * 0.85;
    motesGroup.add(mote);
  }
  worldGroup.add(motesGroup);

  // 4 Architectural Portal Landmarks
  const portalStoneTex = createLimestoneTextures(options.maxAnisotropy);
  const portalTimberTex = createOakTimberTextures(options.maxAnisotropy);
  const portalSlateTex = createRoofSlateTextures(options.maxAnisotropy);
  const portals = SANCTUARY_PORTALS.map((meta) => {
    const node = buildPortalLandmark(
      meta,
      portalStoneTex,
      portalTimberTex,
      portalSlateTex,
      contactShadowTex,
      options.maxAnisotropy
    );
    worldGroup.add(node.group);
    return node;
  });

  // Companion 3D Character Rig mounted at the center sanctuary dais
  const rig = buildCompanionCharacterRig(options.companionType, options.level, options.maxAnisotropy);
  rig.root.position.set(0, ISLAND_CENTER_Y + 0.03, 0);
  worldGroup.add(rig.root);

  // Cheerful Flying Sanctuary Songbirds gliding above the canopy & meadow
  const flyerA = createSanctuarySongbird({
    plumageHex: 0x0ea5e9,
    breastHex: 0xfef3c7,
    wingTipHex: 0x0369a1,
    scale: 1.0,
    mode: 'flying',
    basePos: new THREE.Vector3(0, 2.38, -0.4),
    radiusX: 3.15,
    radiusZ: 2.35,
    speed: 0.34,
    phase: 0.4,
    flapPhase: 0,
  });
  const flyerB = createSanctuarySongbird({
    plumageHex: 0xfb7185,
    breastHex: 0xfffbeb,
    wingTipHex: 0xe11d48,
    scale: 0.92,
    mode: 'flying',
    basePos: new THREE.Vector3(0, 2.55, -0.6),
    radiusX: 2.65,
    radiusZ: 2.05,
    speed: -0.4,
    phase: 3.5,
    flapPhase: 1.8,
  });
  worldGroup.add(flyerA.root, flyerB.root);
  const sanctuaryBirds: SanctuaryBirdNode[] = [bridgeBird, flyerA, flyerB];

  const hitProxies: THREE.Object3D[] = [rig.hitProxy, ...portals.map((p) => p.hitProxy)];

  return {
    worldGroup,
    skyDomeMat,
    sunGroup,
    hemiLight,
    keyLight,
    rimLight,
    bounceLight,
    deskLampLight,
    rig,
    sanctuaryRing,
    pondWaterDisc,
    pondWaterBump,
    pondWaterNormal,
    waterfallStream,
    pondFoamRing,
    pondFish,
    pondFrog,
    sanctuaryBirds,
    floatingBookGroup,
    deskArmillary,
    lanternOrb,
    cloudsGroup,
    distantIsletsGroup,
    motesGroup,
    portals,
    hitProxies,
  };
}

export function updateStudySanctuaryWorld(
  world: StudySanctuaryWorld,
  scene: THREE.Scene,
  delta: number,
  elapsed: number,
  options: {
    emote: Assistant3DEmote;
    pointerX: number;
    pointerY: number;
    petHovered: boolean;
    hoveredPortalId: SanctuaryPortalId | null;
    facingYaw: number;
    skyMood: SanctuarySkyMood;
    showCompanion: boolean;
  }
): void {
  const dt = Math.min(0.05, Math.max(0.001, delta));
  const lerpAlpha = Math.min(1, dt * 3.5);
  const palette = SKY_PALETTES[options.skyMood];

  // Smooth atmosphere shift for day / celebrate / nap / sulky
  (world.skyDomeMat.uniforms.uTopColor.value as THREE.Color).lerp(palette.top, lerpAlpha);
  (world.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).lerp(palette.horizon, lerpAlpha);
  (world.skyDomeMat.uniforms.uBottomColor.value as THREE.Color).lerp(palette.bottom, lerpAlpha);
  (world.skyDomeMat.uniforms.uSunGlowColor.value as THREE.Color).lerp(palette.sunGlow, lerpAlpha);
  world.skyDomeMat.uniforms.uTime.value = elapsed;

  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.lerp(palette.fog, lerpAlpha);
  }
  world.keyLight.color.lerp(palette.keyColor, lerpAlpha);
  world.keyLight.intensity = THREE.MathUtils.damp(world.keyLight.intensity, palette.keyIntensity, 4, dt);
  world.hemiLight.color.lerp(palette.hemiSky, lerpAlpha);
  world.hemiLight.groundColor.lerp(palette.hemiGround, lerpAlpha);
  world.hemiLight.intensity = THREE.MathUtils.damp(world.hemiLight.intensity, palette.hemiIntensity, 4, dt);

  // Subtle sun halo pulse
  const sunPulse = 1 + Math.sin(elapsed * 1.5) * 0.025;
  world.sunGroup.scale.setScalar(sunPulse);

  // Sanctuary ring pulse
  const ringMat = world.sanctuaryRing.material as THREE.MeshBasicMaterial;
  const targetRingOpacity = !options.showCompanion
    ? 0.48 + Math.sin(elapsed * 4) * 0.15
    : options.petHovered
    ? 0.65
    : 0.28;
  ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, targetRingOpacity, 8, dt);

  // Pond water surface dual-wave normal & ripple scroll + waterfall splash foam pulse (zero GC)
  world.pondWaterNormal.offset.x = elapsed * 0.022;
  world.pondWaterNormal.offset.y = -elapsed * 0.016;
  world.pondWaterBump.offset.x = elapsed * 0.015;
  world.pondWaterBump.offset.y = Math.sin(elapsed * 0.45) * 0.03;
  const foamPulse = 0.88 + ((elapsed * 1.15) % 1) * 0.55;
  world.pondFoamRing.scale.setScalar(foamPulse);
  const foamMat = world.pondFoamRing.material as THREE.MeshBasicMaterial;
  foamMat.opacity = 0.48 * (1 - ((elapsed * 1.15) % 1) * 0.75);

  // Animate 3 Koi Fish gliding along elliptical / figure-8 paths in the pond (zero GC)
  for (let i = 0; i < world.pondFish.length; i += 1) {
    const fish = world.pondFish[i];
    const t = elapsed * fish.speed * fish.direction + fish.phase;
    const x = fish.centerX + Math.cos(t) * fish.radiusX;
    const z = fish.centerZ + Math.sin(t * 2) * fish.radiusZ * 0.55;
    const dx = -Math.sin(t) * fish.radiusX * fish.speed * fish.direction;
    const dz = Math.cos(t * 2) * fish.radiusZ * 1.1 * fish.speed * fish.direction;

    fish.root.position.set(x, fish.baseY + Math.sin(elapsed * 2.2 + fish.phase) * 0.0025, z);
    fish.root.rotation.y = Math.atan2(dx, dz);
    fish.tailPivot.rotation.y = Math.sin(elapsed * 9.5 + fish.phase) * 0.42;
    fish.bodyGroup.rotation.y = Math.sin(elapsed * 9.5 + fish.phase - 0.6) * 0.08;
    fish.leftFinPivot.rotation.y = Math.sin(elapsed * 5.2 + fish.phase) * 0.28;
    fish.rightFinPivot.rotation.y = -Math.sin(elapsed * 5.2 + fish.phase) * 0.28;
  }

  // Animate Pond Frog (breathing throat puff + periodic joyful hops on lily pad B)
  const frogCycle = (elapsed + world.pondFrog.phase) % 5.6;
  let frogHopY = 0;
  let frogPitch = 0;
  if (frogCycle < 0.9) {
    const hopPhase = Math.sin((frogCycle / 0.9) * Math.PI * 2);
    frogHopY = Math.max(0, hopPhase) * 0.048;
    frogPitch = -Math.sin((frogCycle / 0.9) * Math.PI * 2) * 0.16;
  }
  world.pondFrog.root.position.y = world.pondFrog.baseY + frogHopY;
  world.pondFrog.bodyGroup.rotation.x = frogPitch;
  const croakPulse = frogCycle > 1.8 && frogCycle < 3.4 ? Math.abs(Math.sin(elapsed * 7.5)) : 0;
  world.pondFrog.throatMesh.scale.set(
    1.05 + croakPulse * 0.26,
    0.78 + croakPulse * 0.34,
    0.95 + croakPulse * 0.22
  );
  world.pondFrog.padMesh.position.y =
    world.pondFrog.padBaseY - Math.sin(elapsed * 2.4) * 0.002 - (frogHopY > 0.002 ? 0.004 : 0);

  // Animate Sanctuary Songbirds (perched bridge look-around + gliding canopy flyers)
  for (let i = 0; i < world.sanctuaryBirds.length; i += 1) {
    const bird = world.sanctuaryBirds[i];
    if (bird.mode === 'perched') {
      const chirpCycle = (elapsed * 0.65 + bird.phase) % 4.5;
      const hop = chirpCycle < 0.38 ? Math.sin((chirpCycle / 0.38) * Math.PI) * 0.018 : 0;
      bird.root.position.y = bird.basePos.y + hop;
      bird.headGroup.rotation.y = Math.sin(elapsed * 1.45 + bird.phase) * 0.42;
      bird.headGroup.rotation.x = -0.06 + Math.sin(elapsed * 2.9 + bird.phase) * 0.1;
      bird.tailPivot.rotation.x = Math.sin(elapsed * 4.2 + bird.phase) * 0.14;
      const flutter = chirpCycle < 0.5 ? Math.sin(elapsed * 24) * 0.28 : 0;
      bird.leftWingPivot.rotation.z = 1.05 - Math.abs(flutter);
      bird.rightWingPivot.rotation.z = -1.05 + Math.abs(flutter);
    } else {
      const t = elapsed * bird.speed + bird.phase;
      const x = bird.basePos.x + Math.cos(t) * bird.radiusX;
      const z = bird.basePos.z + Math.sin(t * 1.25) * bird.radiusZ;
      const y = bird.basePos.y + Math.sin(elapsed * 1.15 + bird.phase) * 0.16;
      const dx = -Math.sin(t) * bird.radiusX * bird.speed;
      const dz = Math.cos(t * 1.25) * bird.radiusZ * 1.25 * bird.speed;

      bird.root.position.set(x, y, z);
      bird.root.rotation.y = Math.atan2(dx, dz);
      bird.bodyGroup.rotation.z = -Math.sign(bird.speed) * 0.16;

      // Alternate crisp wing beats with brief graceful soaring glides
      const glideCycle = (elapsed * 0.45 + bird.flapPhase) % 1;
      const flapAmp = glideCycle < 0.66 ? Math.sin(elapsed * 14.5 + bird.flapPhase) * 0.68 : 0.08;
      bird.leftWingPivot.rotation.z = flapAmp;
      bird.rightWingPivot.rotation.z = -flapAmp;
      bird.tailPivot.rotation.x = Math.sin(elapsed * 3.1 + bird.flapPhase) * 0.08;
    }
  }

  // Cozy desk book, armillary & warm lantern flicker
  world.floatingBookGroup.position.y = 0.82 + Math.sin(elapsed * 2.1) * 0.028;
  world.floatingBookGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.07;
  world.deskArmillary.rotation.y += dt * 0.6;
  const lanternMat = world.lanternOrb.material as THREE.MeshStandardMaterial;
  const targetLanternGlow =
    options.skyMood === 'nap' ? 1.75 : 1.1 + Math.sin(elapsed * 3.4) * 0.12;
  lanternMat.emissiveIntensity = targetLanternGlow;
  world.deskLampLight.intensity = THREE.MathUtils.damp(
    world.deskLampLight.intensity,
    options.skyMood === 'nap' ? 2.1 : 1.05,
    5,
    dt
  );

  // Drift clouds & distant horizon islets
  world.cloudsGroup.rotation.y = elapsed * 0.01;
  world.cloudsGroup.children.forEach((c, idx) => {
    c.position.y += Math.sin(elapsed * 0.6 + idx * 1.4) * 0.0006;
  });
  world.distantIsletsGroup.children.forEach((isl, idx) => {
    const baseY = idx === 0 ? 1.35 : idx === 1 ? 1.85 : 2.5;
    isl.position.y = baseY + Math.sin(elapsed * 0.8 + idx * 2.1) * 0.1;
  });

  // Drift sunlit pollen dust
  world.motesGroup.children.forEach((m) => {
    const baseY = (m.userData.baseY as number) || 0.8;
    const phase = (m.userData.phase as number) || 0;
    m.position.y = baseY + Math.sin(elapsed * 1.2 + phase) * 0.12;
    m.rotation.y = elapsed * 0.7 + phase;
  });

  // Update 4 interactive portal landmarks
  for (const portal of world.portals) {
    const isHovered = options.hoveredPortalId === portal.id;
    portal.hoverAmount = THREE.MathUtils.damp(portal.hoverAmount, isHovered ? 1 : 0, 12, dt);

    const floatBob = Math.sin(elapsed * 2.3 + portal.group.position.x) * 0.036;
    portal.floatingPart.position.y = portal.baseFloatY + floatBob + portal.hoverAmount * 0.14;
    portal.floatingPart.rotation.y += dt * (0.68 + portal.hoverAmount * 1.3);
    const scale = 1 + portal.hoverAmount * 0.13;
    portal.floatingPart.scale.setScalar(scale);

    const pRingMat = portal.ringMesh.material as THREE.MeshBasicMaterial;
    pRingMat.opacity = 0.28 + portal.hoverAmount * 0.5;
    portal.ringMesh.scale.setScalar(1 + portal.hoverAmount * 0.11);
  }

  // Show/hide Bubo based on single-character ownership (hero vs floating)
  world.rig.root.visible = options.showCompanion;
  if (options.showCompanion) {
    updateCompanionRigAnimation(world.rig, delta, elapsed, {
      emote: options.emote,
      pointerX: options.pointerX,
      pointerY: options.pointerY,
      hovered: options.petHovered,
      facingYaw: options.facingYaw,
    });
  }
}
