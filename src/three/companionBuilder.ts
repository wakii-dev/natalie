import * as THREE from 'three';
import type { CompanionType } from '../utils/firestoreSync';

export type Assistant3DEmote =
  | 'idle'
  | 'wave'
  | 'happy'
  | 'eat'
  | 'cuddle'
  | 'celebrate'
  | 'dance'
  | 'sing'
  | 'spin_flip'
  | 'cheer'
  | 'nap'
  | 'sulky'
  | 'sad'
  | 'think'
  | 'talk'
  | 'nod'
  | 'shake_head'
  | 'sleepy'
  | 'walk';

export interface Companion3DRig {
  root: THREE.Group;
  actor: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLimbPivot: THREE.Group;
  rightLimbPivot: THREE.Group;
  tailPivot: THREE.Group | null;
  mouthPivot: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftCheek: THREE.Mesh;
  rightCheek: THREE.Mesh;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  starBurstGroup: THREE.Group;
  sulkyCloudGroup: THREE.Group;
  haloGroup: THREE.Group | null;
  shadowMesh: THREE.Mesh;
  hitProxy: THREE.Mesh;
  companionType: CompanionType;
  level: number;
  baseYaw: number;
  blinkTimer: number;
  blinkProgress: number;
  emoteTime: number;
  walkPhase: number;
  jumpVel: number;
  jumpY: number;
  spinAngle: number;
  scrollImpulseY: number;
  scrollTiltX: number;
  scrollFlap: number;
}

const _tmpColor = new THREE.Color();
const _cheekHappyColor = new THREE.Color(0xf472b6);
const _cheekSulkyColor = new THREE.Color(0xef4444);

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      4,
      size / 2,
      size / 2,
      size / 2 - 4
    );
    grad.addColorStop(0, 'rgba(24, 41, 69, 0.34)');
    grad.addColorStop(0.55, 'rgba(24, 41, 69, 0.13)');
    grad.addColorStop(1, 'rgba(24, 41, 69, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  wrap = true
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d');
  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nCtx = normCanvas.getContext('2d');
  if (hCtx && nCtx) {
    const src = hCtx.getImageData(0, 0, w, h).data;
    const dst = nCtx.createImageData(w, h);
    const out = dst.data;
    const sample = (x: number, y: number): number => {
      const sx = wrap ? ((x % w) + w) % w : Math.max(0, Math.min(w - 1, x));
      const sy = wrap ? ((y % h) + h) % h : Math.max(0, Math.min(h - 1, y));
      return src[(sy * w + sx) * 4] / 255;
    };
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);
        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dz = 1.0;
        const len = Math.hypot(dx, dy, dz) || 1;
        const idx = (y * w + x) * 4;
        out[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        out[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        out[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
        out[idx + 3] = 255;
      }
    }
    nCtx.putImageData(dst, 0, 0);
  }
  const tex = new THREE.CanvasTexture(normCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createBodyPatternTexture(
  type: CompanionType,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');

  if (ctx && hCtx) {
    if (type === 'owl') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#447ea8');
      grad.addColorStop(0.55, '#2f658e');
      grad.addColorStop(1, '#234e70');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#505050';
      hCtx.fillRect(0, 0, size, size);

      // Realistic overlapping overlapping slate-azure plumage feathers with rachis shafts & barbules
      const rows = 14;
      const cols = 12;
      const rowH = size / rows;
      const colW = size / cols;
      for (let r = -1; r <= rows; r += 1) {
        const y = r * rowH;
        const offX = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols + 1; c += 1) {
          const x = c * colW + offX;
          const varSeed = Math.sin(r * 19.3 + c * 37.7) * 0.5 + 0.5;
          const rCol = Math.round(52 + varSeed * 24);
          const gCol = Math.round(108 + varSeed * 26);
          const bCol = Math.round(152 + varSeed * 26);

          // Feather vane gradient
          const fGrad = ctx.createRadialGradient(x, y + rowH * 0.3, 2, x, y + rowH * 0.55, colW * 0.65);
          fGrad.addColorStop(0, `rgb(${rCol + 22},${gCol + 22},${bCol + 20})`);
          fGrad.addColorStop(0.72, `rgb(${rCol},${gCol},${bCol})`);
          fGrad.addColorStop(1, `rgba(${Math.max(0, rCol - 28)},${Math.max(0, gCol - 28)},${Math.max(0, bCol - 25)},0.96)`);

          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.moveTo(x - colW * 0.52, y);
          ctx.quadraticCurveTo(x - colW * 0.45, y + rowH * 0.95, x, y + rowH * 1.18);
          ctx.quadraticCurveTo(x + colW * 0.45, y + rowH * 0.95, x + colW * 0.52, y);
          ctx.closePath();
          ctx.fill();

          // Soft pale feather fringe
          ctx.strokeStyle = 'rgba(218, 234, 248, 0.22)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Central quill shaft (rachis)
          ctx.strokeStyle = 'rgba(226, 240, 252, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, y + 2);
          ctx.lineTo(x, y + rowH * 1.05);
          ctx.stroke();

          // Fine barbule strands
          ctx.strokeStyle = 'rgba(22, 48, 74, 0.2)';
          ctx.lineWidth = 0.8;
          for (let b = 0.2; b <= 0.85; b += 0.22) {
            const by = y + rowH * b;
            ctx.beginPath();
            ctx.moveTo(x, by);
            ctx.lineTo(x - colW * 0.34, by + rowH * 0.16);
            ctx.moveTo(x, by);
            ctx.lineTo(x + colW * 0.34, by + rowH * 0.16);
            ctx.stroke();
          }

          // Height map for convex feather body + overlapping drop shadow
          const fhGrad = hCtx.createRadialGradient(x, y + rowH * 0.38, 2, x, y + rowH * 0.65, colW * 0.65);
          fhGrad.addColorStop(0, '#e8e8e8');
          fhGrad.addColorStop(0.75, '#989898');
          fhGrad.addColorStop(1, '#363636');
          hCtx.fillStyle = fhGrad;
          hCtx.beginPath();
          hCtx.moveTo(x - colW * 0.5, y);
          hCtx.quadraticCurveTo(x - colW * 0.42, y + rowH * 0.92, x, y + rowH * 1.15);
          hCtx.quadraticCurveTo(x + colW * 0.42, y + rowH * 0.92, x + colW * 0.5, y);
          hCtx.closePath();
          hCtx.fill();

          hCtx.strokeStyle = '#ffffff';
          hCtx.lineWidth = 1.3;
          hCtx.beginPath();
          hCtx.moveTo(x, y + 2);
          hCtx.lineTo(x, y + rowH * 1.05);
          hCtx.stroke();
        }
      }
    } else if (type === 'fox') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#d96b27');
      grad.addColorStop(0.6, '#bf5317');
      grad.addColorStop(1, '#9e3e0f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#707070';
      hCtx.fillRect(0, 0, size, size);

      // Guard hairs and plush undercoat strands
      for (let i = 0; i < 1600; i += 1) {
        const x = ((i * 137.5) % size);
        const y = ((i * 73.1) % size);
        const len = 14 + (i % 12);
        const tilt = ((i % 7) - 3) * 0.85;
        const light = i % 5 === 0 ? 'rgba(255, 224, 185, 0.28)' : 'rgba(92, 30, 6, 0.24)';
        ctx.strokeStyle = light;
        ctx.lineWidth = i % 3 === 0 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + tilt, y + len);
        ctx.stroke();

        hCtx.strokeStyle = i % 2 === 0 ? 'rgba(235, 235, 235, 0.45)' : 'rgba(55, 55, 55, 0.42)';
        hCtx.lineWidth = 1.6;
        hCtx.beginPath();
        hCtx.moveTo(x, y);
        hCtx.lineTo(x + tilt, y + len);
        hCtx.stroke();
      }
    } else if (type === 'dragon') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#279169');
      grad.addColorStop(1, '#146044');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#404040';
      hCtx.fillRect(0, 0, size, size);

      // Overlapping beveled emerald reptile scales with central keel ridge
      const rows = 14;
      const cols = 14;
      const rowH = size / rows;
      const colW = size / cols;
      for (let r = -1; r <= rows; r += 1) {
        const y = r * rowH;
        const off = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols + 1; c += 1) {
          const x = c * colW + off;
          const sGrad = ctx.createRadialGradient(x, y + rowH * 0.4, 2, x, y + rowH * 0.6, colW * 0.6);
          sGrad.addColorStop(0, '#44b88a');
          sGrad.addColorStop(0.7, '#1d7d59');
          sGrad.addColorStop(1, '#0e4731');
          ctx.fillStyle = sGrad;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + colW * 0.52, y + rowH * 0.6);
          ctx.lineTo(x, y + rowH * 1.18);
          ctx.lineTo(x - colW * 0.52, y + rowH * 0.6);
          ctx.closePath();
          ctx.fill();

          const shGrad = hCtx.createRadialGradient(x, y + rowH * 0.45, 2, x, y + rowH * 0.6, colW * 0.6);
          shGrad.addColorStop(0, '#f0f0f0');
          shGrad.addColorStop(0.75, '#999999');
          shGrad.addColorStop(1, '#282828');
          hCtx.fillStyle = shGrad;
          hCtx.beginPath();
          hCtx.moveTo(x, y);
          hCtx.lineTo(x + colW * 0.5, y + rowH * 0.6);
          hCtx.lineTo(x, y + rowH * 1.16);
          hCtx.lineTo(x - colW * 0.5, y + rowH * 0.6);
          hCtx.closePath();
          hCtx.fill();
        }
      }
    } else if (type === 'bird') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(0.55, '#0ea5e9');
      grad.addColorStop(1, '#0369a1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#585858';
      hCtx.fillRect(0, 0, size, size);

      const rows = 15;
      const cols = 13;
      const rowH = size / rows;
      const colW = size / cols;
      for (let r = -1; r <= rows; r += 1) {
        const y = r * rowH;
        const offX = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols + 1; c += 1) {
          const x = c * colW + offX;
          const seed = Math.sin(r * 17.3 + c * 29.1) * 0.5 + 0.5;
          const fGrad = ctx.createRadialGradient(x, y + rowH * 0.25, 2, x, y + rowH * 0.55, colW * 0.62);
          fGrad.addColorStop(0, `rgb(${Math.round(78 + seed * 32)},${Math.round(196 + seed * 24)},252)`);
          fGrad.addColorStop(0.75, `rgb(${Math.round(14 + seed * 18)},${Math.round(148 + seed * 24)},226)`);
          fGrad.addColorStop(1, 'rgba(3, 95, 148, 0.94)');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(x, y + rowH * 0.35, colW * 0.52, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(224, 242, 254, 0.3)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          const hGrad = hCtx.createRadialGradient(x, y + rowH * 0.35, 2, x, y + rowH * 0.55, colW * 0.56);
          hGrad.addColorStop(0, '#e6e6e6');
          hGrad.addColorStop(1, '#444444');
          hCtx.fillStyle = hGrad;
          hCtx.beginPath();
          hCtx.arc(x, y + rowH * 0.35, colW * 0.5, 0, Math.PI * 2);
          hCtx.fill();
        }
      }
    } else if (type === 'fish') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#fb923c');
      grad.addColorStop(0.55, '#f97316');
      grad.addColorStop(1, '#c2410c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#505050';
      hCtx.fillRect(0, 0, size, size);

      const rows = 14;
      const cols = 14;
      const rowH = size / rows;
      const colW = size / cols;
      for (let r = -1; r <= rows; r += 1) {
        const y = r * rowH;
        const off = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols + 1; c += 1) {
          const x = c * colW + off;
          const isPearlPatch = ((r * 7 + c * 11) % 9) === 0 || ((r * 5 + c * 3) % 13) === 0;
          const sGrad = ctx.createRadialGradient(x, y + rowH * 0.35, 2, x, y + rowH * 0.55, colW * 0.58);
          if (isPearlPatch) {
            sGrad.addColorStop(0, '#fffaf5');
            sGrad.addColorStop(0.72, '#fde6cf');
            sGrad.addColorStop(1, '#e8bfa0');
          } else {
            sGrad.addColorStop(0, '#fdba74');
            sGrad.addColorStop(0.7, '#f97316');
            sGrad.addColorStop(1, '#9a3412');
          }
          ctx.fillStyle = sGrad;
          ctx.beginPath();
          ctx.arc(x, y + rowH * 0.4, colW * 0.52, 0, Math.PI, false);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 250, 240, 0.35)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          const hGrad = hCtx.createRadialGradient(x, y + rowH * 0.4, 2, x, y + rowH * 0.55, colW * 0.55);
          hGrad.addColorStop(0, '#f2f2f2');
          hGrad.addColorStop(1, '#3a3a3a');
          hCtx.fillStyle = hGrad;
          hCtx.beginPath();
          hCtx.arc(x, y + rowH * 0.4, colW * 0.5, 0, Math.PI * 2);
          hCtx.fill();
        }
      }
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#4ade80');
      grad.addColorStop(0.55, '#22c55e');
      grad.addColorStop(1, '#15803d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#787878';
      hCtx.fillRect(0, 0, size, size);

      for (let i = 0; i < 42; i += 1) {
        const sx = ((i * 119.3) % (size - 40)) + 20;
        const sy = ((i * 83.7) % (size - 40)) + 20;
        const sr = 10 + (i % 5) * 4;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(134, 239, 172, 0.32)' : 'rgba(21, 128, 61, 0.28)';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();

        hCtx.fillStyle = i % 2 === 0 ? 'rgba(215, 215, 215, 0.35)' : 'rgba(95, 95, 95, 0.3)';
        hCtx.beginPath();
        hCtx.arc(sx, sy, sr * 0.85, 0, Math.PI * 2);
        hCtx.fill();
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.2, maxAnisotropy, true);
  return { map, normalMap };
}

function createBellyTexture(
  type: CompanionType,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');

  if (ctx && hCtx) {
    if (type === 'owl') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#f8f5ed');
      grad.addColorStop(1, '#ebe4d8');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      hCtx.fillStyle = '#757575';
      hCtx.fillRect(0, 0, size, size);

      // Soft downy breast plumage & muted natural slate-taupe barring
      const rows = 10;
      const cols = 9;
      const rowH = size / rows;
      const colW = size / cols;
      for (let row = 0; row < rows; row += 1) {
        const y = 24 + row * rowH;
        const offsetX = row % 2 === 0 ? 0 : colW * 0.5;
        for (let col = -1; col <= cols; col += 1) {
          const x = col * colW + offsetX;
          ctx.strokeStyle = 'rgba(130, 146, 162, 0.38)';
          ctx.lineWidth = 3.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(x, y, colW * 0.36, 0.2 * Math.PI, 0.8 * Math.PI);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y - colW * 0.25);
          ctx.lineTo(x, y + colW * 0.3);
          ctx.stroke();

          const hGrad = hCtx.createRadialGradient(x, y, 2, x, y + colW * 0.15, colW * 0.45);
          hGrad.addColorStop(0, '#dadada');
          hGrad.addColorStop(1, '#585858');
          hCtx.fillStyle = hGrad;
          hCtx.beginPath();
          hCtx.arc(x, y + colW * 0.1, colW * 0.42, 0, Math.PI * 2);
          hCtx.fill();
        }
      }
    } else if (type === 'fox') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#faf7f0');
      grad.addColorStop(1, '#ede3d1');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      hCtx.fillStyle = '#808080';
      hCtx.fillRect(0, 0, size, size);

      for (let i = 0; i < 900; i += 1) {
        const x = (i * 113.7) % size;
        const y = (i * 59.3) % size;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(218, 200, 175, 0.36)' : 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + ((i % 5) - 2) * 0.9, y + 16);
        ctx.stroke();

        hCtx.strokeStyle = i % 2 === 0 ? 'rgba(220,220,220,0.45)' : 'rgba(70,70,70,0.45)';
        hCtx.lineWidth = 1.6;
        hCtx.beginPath();
        hCtx.moveTo(x, y);
        hCtx.lineTo(x + ((i % 5) - 2) * 0.9, y + 16);
        hCtx.stroke();
      }
    } else if (type === 'dragon') {
      ctx.fillStyle = '#f3e8ce';
      ctx.fillRect(0, 0, size, size);
      hCtx.fillStyle = '#909090';
      hCtx.fillRect(0, 0, size, size);
      for (let y = 32; y < size; y += 36) {
        ctx.strokeStyle = '#c9b385';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.quadraticCurveTo(size / 2, y + 16, size - 20, y);
        ctx.stroke();

        hCtx.strokeStyle = '#383838';
        hCtx.lineWidth = 7;
        hCtx.beginPath();
        hCtx.moveTo(20, y + 3);
        hCtx.quadraticCurveTo(size / 2, y + 19, size - 20, y + 3);
        hCtx.stroke();
      }
    } else if (type === 'bird') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#fffbeb');
      grad.addColorStop(1, '#fde68a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      hCtx.fillStyle = '#7c7c7c';
      hCtx.fillRect(0, 0, size, size);
      for (let row = 0; row < 10; row += 1) {
        const y = 26 + row * (size / 10);
        const off = (row % 2) * 28;
        for (let col = -1; col <= 9; col += 1) {
          const x = col * 56 + off;
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(x, y, 20, 0.25 * Math.PI, 0.75 * Math.PI);
          ctx.stroke();
        }
      }
    } else if (type === 'fish') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, '#ffedd5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      hCtx.fillStyle = '#858585';
      hCtx.fillRect(0, 0, size, size);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#f0fdf4');
      grad.addColorStop(1, '#dcfce7');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      hCtx.fillStyle = '#848484';
      hCtx.fillRect(0, 0, size, size);
      for (let y = 40; y < size; y += 44) {
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.quadraticCurveTo(size / 2, y + 12, size - 30, y);
        ctx.stroke();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.8, maxAnisotropy, false);
  return { map, normalMap };
}

function createFacialDiscTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');

  if (ctx && hCtx) {
    const cx = size / 2;
    const cy = size / 2;
    const base = ctx.createRadialGradient(cx, cy, 10, cx, cy, cx);
    base.addColorStop(0, '#fbf8f1');
    base.addColorStop(0.75, '#efeae0');
    base.addColorStop(1, '#d9d3c7');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    // Radial owl facial-ruff feather filaments
    for (let i = 0; i < 140; i += 1) {
      const ang = (i / 140) * Math.PI * 2;
      const r0 = 26 + (i % 5) * 6;
      const r1 = cx - 4;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(180, 174, 162, 0.3)' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();

      hCtx.strokeStyle = i % 2 === 0 ? 'rgba(215, 215, 215, 0.5)' : 'rgba(65, 65, 65, 0.45)';
      hCtx.lineWidth = 1.6;
      hCtx.beginPath();
      hCtx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      hCtx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      hCtx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.5, maxAnisotropy, false);
  return { map, normalMap };
}

function createIrisTexture(irisHex: number, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const c = new THREE.Color(irisHex);
    const dark = c.clone().multiplyScalar(0.45).getStyle();
    const mid = c.getStyle();
    const bright = c.clone().lerp(new THREE.Color(0xfff4d2), 0.38).getStyle();

    const grad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.49);
    grad.addColorStop(0, bright);
    grad.addColorStop(0.55, mid);
    grad.addColorStop(0.88, dark);
    grad.addColorStop(1, '#111827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fibrous radial iris stroma striations
    for (let i = 0; i < 120; i += 1) {
      const ang = (i / 120) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 250, 225, 0.25)' : 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = i % 4 === 0 ? 1.8 : 1.0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * (size * 0.16), cy + Math.sin(ang) * (size * 0.16));
      ctx.lineTo(cx + Math.cos(ang) * (size * 0.46), cy + Math.sin(ang) * (size * 0.46));
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createCompanionLeatherTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');
  if (ctx && hCtx) {
    ctx.fillStyle = '#7c421b';
    ctx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i += 1) {
      const x = (i * 89) % size;
      const y = (i * 53) % size;
      const r = 2 + (i % 3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(54, 24, 8, 0.2)' : 'rgba(158, 92, 46, 0.16)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      hCtx.fillStyle = i % 2 === 0 ? '#5e5e5e' : '#a8a8a8';
      hCtx.beginPath();
      hCtx.arc(x, y, r, 0, Math.PI * 2);
      hCtx.fill();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.5, maxAnisotropy, true);
  return { map, normalMap };
}

function createWovenWoolNormalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d');
  if (hCtx) {
    hCtx.fillStyle = '#707070';
    hCtx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      for (let x = 0; x < size; x += 8) {
        hCtx.fillStyle = (x + y) % 16 === 0 ? '#bdbdbd' : '#4a4a4a';
        hCtx.fillRect(x, y, 6, 6);
      }
    }
  }
  return heightCanvasToNormalTexture(hCanvas, 1.4, maxAnisotropy, true);
}

function createStarShape(outerR = 0.16, innerR = 0.072, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createFeatherBladeGeometry(width = 0.14, length = 0.36): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(-width * 0.85, -length * 0.45, -width * 0.35, -length * 0.92);
  shape.quadraticCurveTo(0, -length * 1.06, width * 0.35, -length * 0.92);
  shape.quadraticCurveTo(width * 0.85, -length * 0.45, 0, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createWingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.09);
  shape.bezierCurveTo(-0.36, 0.2, -0.48, -0.18, -0.3, -0.54);
  shape.bezierCurveTo(-0.15, -0.5, -0.05, -0.34, 0.02, -0.1);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.028,
    bevelSize: 0.024,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

function createDragonWingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.04);
  shape.lineTo(-0.5, 0.4);
  shape.quadraticCurveTo(-0.58, 0.06, -0.41, -0.22);
  shape.quadraticCurveTo(-0.24, -0.12, -0.15, -0.31);
  shape.lineTo(0.02, -0.12);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createCapeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.36, 0.44);
  shape.lineTo(0.36, 0.44);
  shape.quadraticCurveTo(0.5, -0.18, 0.44, -0.48);
  shape.quadraticCurveTo(0, -0.36, -0.44, -0.48);
  shape.quadraticCurveTo(-0.5, -0.18, -0.36, 0.44);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createTalonFoot(
  footMat: THREE.Material,
  clawMat: THREE.Material,
  toeRadius = 0.038,
  toeLen = 0.1
): THREE.Group {
  const foot = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(toeRadius * 1.45, 12, 10), footMat);
  palm.scale.set(1.25, 0.72, 1.05);
  palm.position.set(0, toeRadius * 0.7, 0);
  palm.castShadow = true;
  foot.add(palm);

  const toeGeo = new THREE.CapsuleGeometry(toeRadius * 0.78, toeLen, 6, 10);
  const clawGeo = new THREE.ConeGeometry(toeRadius * 0.42, 0.055, 8);
  const angles = [-0.36, 0, 0.36];
  for (const ang of angles) {
    const toePivot = new THREE.Group();
    toePivot.rotation.y = ang;
    const toe = new THREE.Mesh(toeGeo, footMat);
    toe.rotation.x = Math.PI / 2;
    toe.position.set(0, toeRadius * 0.62, toeLen * 0.65);
    toe.castShadow = true;
    toePivot.add(toe);

    const claw = new THREE.Mesh(clawGeo, clawMat);
    claw.rotation.x = Math.PI * 0.56;
    claw.position.set(0, toeRadius * 0.52, toeLen * 1.32);
    toePivot.add(claw);

    foot.add(toePivot);
  }
  return foot;
}

function createExplorerSatchel(
  leatherMat: THREE.Material,
  strapMat: THREE.Material,
  brassMat: THREE.Material
): THREE.Group {
  const satchel = new THREE.Group();
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.1), leatherMat);
  bag.castShadow = true;
  satchel.add(bag);

  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.112), strapMat);
  flap.position.set(0, 0.05, 0.005);
  satchel.add(flap);

  const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 12), brassMat);
  clasp.rotation.x = Math.PI / 2;
  clasp.position.set(0, 0.015, 0.065);
  satchel.add(clasp);

  return satchel;
}

function createCrownGroup(goldMat: THREE.Material, gemMat: THREE.Material): THREE.Group {
  const crown = new THREE.Group();
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.215, 0.11, 24, 1, false),
    goldMat
  );
  crown.add(band);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 28), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.05;
  crown.add(rim);

  const velvetDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.72, metalness: 0.05 })
  );
  velvetDome.position.y = 0.01;
  crown.add(velvetDome);

  const spikeGeo = new THREE.ConeGeometry(0.062, 0.18, 12);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeo, goldMat);
    spike.position.set(Math.cos(angle) * 0.19, 0.115, Math.sin(angle) * 0.19);
    crown.add(spike);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), gemMat);
    orb.position.set(Math.cos(angle) * 0.19, 0.215, Math.sin(angle) * 0.19);
    crown.add(orb);
  }
  return crown;
}

function createEyeAssembly(
  eyeWhiteMat: THREE.Material,
  irisMat: THREE.Material,
  pupilMat: THREE.Material,
  corneaMat: THREE.Material,
  glintMat: THREE.Material,
  lidMat: THREE.Material,
  radius = 0.13
): { group: THREE.Group; eyelid: THREE.Mesh } {
  const group = new THREE.Group();

  const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius, 22, 18), eyeWhiteMat);
  sclera.scale.set(1, 1.05, 0.72);
  group.add(sclera);

  const iris = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.72, 18, 16), irisMat);
  iris.position.set(0, 0, radius * 0.35);
  iris.scale.set(1, 1.05, 0.66);
  group.add(iris);

  const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.44, 18, 16), pupilMat);
  pupil.position.set(0, 0, radius * 0.56);
  pupil.scale.set(1, 1.05, 0.62);
  group.add(pupil);

  // Glossy curved wet corneal dome catching real sky & sun reflections
  const cornea = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.99, 20, 16), corneaMat);
  cornea.position.set(0, 0, radius * 0.06);
  cornea.scale.set(1, 1.05, 0.76);
  group.add(cornea);

  // Subtle natural catchlight glints
  const glintMain = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.1, 8, 8), glintMat);
  glintMain.position.set(radius * 0.24, radius * 0.24, radius * 0.84);
  group.add(glintMain);

  const glintSub = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.055, 6, 6), glintMat);
  glintSub.position.set(-radius * 0.18, -radius * 0.14, radius * 0.84);
  group.add(glintSub);

  const eyelid = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    lidMat
  );
  eyelid.position.set(0, radius * 0.08, 0.01);
  eyelid.scale.set(1, 0.08, 0.82);
  group.add(eyelid);

  return { group, eyelid };
}

function createSulkyCloudGroup(): THREE.Group {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfef2f2,
    roughness: 0.7,
    metalness: 0.0,
  });
  const veinMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.35,
    metalness: 0.05,
  });

  const offsets: Array<[number, number, number, number]> = [
    [0, 0, 0, 0.12],
    [-0.11, -0.02, 0.02, 0.09],
    [0.11, -0.01, -0.01, 0.095],
  ];
  for (const [x, y, z, r] of offsets) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
    puff.position.set(x, y, z);
    group.add(puff);
  }

  const barGeo = new THREE.CapsuleGeometry(0.016, 0.085, 4, 8);
  const barA = new THREE.Mesh(barGeo, veinMat);
  barA.position.set(0.21, 0.05, 0.04);
  barA.rotation.z = 0.65;
  group.add(barA);

  const barB = new THREE.Mesh(barGeo, veinMat);
  barB.position.set(0.24, -0.02, 0.04);
  barB.rotation.z = -0.75;
  group.add(barB);

  return group;
}

export function buildCompanionCharacterRig(
  type: CompanionType,
  level: number,
  maxAnisotropy = 4
): Companion3DRig {
  const root = new THREE.Group();
  const actor = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const leftLimbPivot = new THREE.Group();
  const rightLimbPivot = new THREE.Group();
  const mouthPivot = new THREE.Group();
  let tailPivot: THREE.Group | null = null;
  let haloGroup: THREE.Group | null = null;

  root.add(actor);
  actor.add(bodyGroup);
  bodyGroup.add(headGroup);
  bodyGroup.add(leftLimbPivot);
  bodyGroup.add(rightLimbPivot);

  const bodyTextures = createBodyPatternTexture(type, maxAnisotropy);
  const bellyTextures = createBellyTexture(type, maxAnisotropy);
  const facialDiscTextures = createFacialDiscTexture(maxAnisotropy);
  const leatherTextures = createCompanionLeatherTextures(maxAnisotropy);
  const woolNormalMap = createWovenWoolNormalTexture(maxAnisotropy);

  const trimHex =
    type === 'owl'
      ? 0x1e4c70
      : type === 'fox'
      ? 0xa34612
      : type === 'dragon'
      ? 0x126145
      : type === 'bird'
      ? 0x0369a1
      : type === 'fish'
      ? 0xc2410c
      : 0x15803d;
  const accentLightHex =
    type === 'owl'
      ? 0x6ea0c4
      : type === 'fox'
      ? 0xeb9c60
      : type === 'dragon'
      ? 0x4ca882
      : type === 'bird'
      ? 0xfbbf24
      : type === 'fish'
      ? 0xfdba74
      : 0x86efac;
  const scarfHex =
    type === 'fox' || type === 'bird' || type === 'fish' ? 0x0284c7 : 0xea580c;
  const irisHex =
    type === 'owl'
      ? 0xd98a1c
      : type === 'fox'
      ? 0x148c60
      : type === 'dragon'
      ? 0x2583b8
      : type === 'bird'
      ? 0x0f172a
      : type === 'fish'
      ? 0x0284c7
      : 0xd97706;
  const irisTex = createIrisTexture(irisHex, maxAnisotropy);

  const isGlossySpecies = type === 'dragon' || type === 'fish' || type === 'frog';
  const bodyMat = isGlossySpecies
    ? new THREE.MeshPhysicalMaterial({
        map: bodyTextures.map,
        normalMap: bodyTextures.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: type === 'fish' ? 0.24 : type === 'frog' ? 0.36 : 0.48,
        metalness: type === 'fish' ? 0.08 : 0.04,
        clearcoat: type === 'fish' ? 0.82 : type === 'frog' ? 0.58 : 0.28,
        clearcoatRoughness: type === 'fish' ? 0.14 : 0.32,
      })
    : new THREE.MeshPhysicalMaterial({
        map: bodyTextures.map,
        normalMap: bodyTextures.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.82,
        metalness: 0.01,
        sheen: 0.72,
        sheenRoughness: 0.62,
        sheenColor: new THREE.Color(
          type === 'owl' ? 0xcbdff2 : type === 'bird' ? 0xe0f2fe : 0xf7dac3
        ),
      });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: trimHex,
    normalMap: bodyTextures.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: isGlossySpecies ? 0.42 : 0.78,
    metalness: 0.04,
    clearcoat: type === 'fish' ? 0.6 : type === 'frog' ? 0.35 : 0,
    sheen: isGlossySpecies ? 0 : 0.45,
    sheenRoughness: 0.7,
  });
  const accentLightMat = new THREE.MeshPhysicalMaterial({
    color: accentLightHex,
    normalMap: bodyTextures.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.74,
    metalness: 0.02,
    sheen: 0.5,
  });
  const browMat = new THREE.MeshStandardMaterial({
    color: 0x1e2c3f,
    roughness: 0.62,
    metalness: 0.02,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xe6849c,
    roughness: 0.8,
    metalness: 0.0,
    transparent: true,
    opacity: 0.34,
  });
  const bellyMat = new THREE.MeshPhysicalMaterial({
    map: bellyTextures.map,
    normalMap: bellyTextures.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.86,
    metalness: 0.0,
    sheen: 0.68,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xf8f5ee),
  });
  const creamMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4efe4,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.55,
    sheenColor: new THREE.Color(0xffffff),
  });
  const facialDiscMat = new THREE.MeshPhysicalMaterial({
    map: facialDiscTextures.map,
    normalMap: facialDiscTextures.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xfaf8f2),
  });
  const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f5f0,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 0.85,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    map: irisTex,
    roughness: 0.24,
    metalness: 0.04,
    clearcoat: 0.65,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0f17,
    roughness: 0.06,
    metalness: 0.04,
    clearcoat: 1.0,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.02,
    metalness: 0.0,
    ior: 1.4,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const specLensMat = new THREE.MeshPhysicalMaterial({
    color: 0xeef8ff,
    roughness: 0.03,
    metalness: 0.0,
    ior: 1.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xfffef5 });
  const beakGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd69028,
    roughness: 0.36,
    metalness: 0.06,
    clearcoat: 0.28,
    clearcoatRoughness: 0.42,
  });
  const brushedGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xc9933b,
    roughness: 0.24,
    metalness: 0.9,
    clearcoat: 0.35,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    map: leatherTextures.map,
    normalMap: leatherTextures.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    color: 0x9b643b,
    roughness: 0.64,
    metalness: 0.04,
  });
  const leatherLightMat = new THREE.MeshStandardMaterial({
    map: leatherTextures.map,
    normalMap: leatherTextures.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    color: 0xb87c4b,
    roughness: 0.58,
    metalness: 0.05,
  });
  const clawMat = new THREE.MeshPhysicalMaterial({
    color: 0xe8ddc2,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.28,
  });
  const scarfMat = new THREE.MeshPhysicalMaterial({
    color: scarfHex,
    normalMap: woolNormalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.88,
    metalness: 0.0,
    sheen: 0.85,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xf4e8d2),
  });
  const capeMat = new THREE.MeshPhysicalMaterial({
    color:
      type === 'owl'
        ? 0x1b4c73
        : type === 'fox'
        ? 0x8f4318
        : type === 'dragon'
        ? 0x146144
        : type === 'bird'
        ? 0x0369a1
        : type === 'fish'
        ? 0x0e7490
        : 0x15803d,
    normalMap: woolNormalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.86,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.68,
  });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0x2687b5,
    roughness: 0.08,
    metalness: 0.1,
    ior: 1.54,
    clearcoat: 1.0,
  });

  // Ground contact shadow (sits flush at y = 0.01)
  const shadowTex = createContactShadowTexture();
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.82, 1.82),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.01;
  root.add(shadowMesh);

  let leftEyelid: THREE.Mesh;
  let rightEyelid: THREE.Mesh;
  let browY = 0.21;
  let browX = 0.22;
  let browZ = 0.45;
  let cheekY = -0.07;
  let cheekX = 0.32;
  let cheekZ = 0.36;

  if (type === 'owl') {
    browY = 0.195;
    browX = 0.205;
    browZ = 0.415;
    cheekY = -0.075;
    cheekX = 0.295;
    cheekZ = 0.345;

    // Sculpted Owl Body via LatheGeometry
    const lathePts = [
      new THREE.Vector2(0.01, 0.06),
      new THREE.Vector2(0.36, 0.1),
      new THREE.Vector2(0.56, 0.34),
      new THREE.Vector2(0.56, 0.58),
      new THREE.Vector2(0.47, 0.78),
      new THREE.Vector2(0.33, 0.9),
      new THREE.Vector2(0.24, 0.97),
      new THREE.Vector2(0.01, 1.0),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 32), bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Compact wide feathered neck collar + scalloped plumage ruff
    const owlNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.34, 0.22, 24),
      bodyMat
    );
    owlNeck.position.set(0, 0.97, 0.02);
    owlNeck.castShadow = true;
    owlNeck.receiveShadow = true;
    bodyGroup.add(owlNeck);

    // Belly feather shield + layered collar plumage scallops
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), bellyMat);
    belly.scale.set(0.92, 0.88, 0.48);
    belly.position.set(0, 0.49, 0.34);
    belly.receiveShadow = true;
    bodyGroup.add(belly);

    const scallopGeo = createFeatherBladeGeometry(0.115, 0.13);
    for (let i = -2; i <= 2; i += 1) {
      const scallop = new THREE.Mesh(scallopGeo, i % 2 === 0 ? bellyMat : accentLightMat);
      const ang = i * 0.24;
      scallop.position.set(Math.sin(ang) * 0.365, 0.845, Math.cos(ang) * 0.365 + 0.02);
      scallop.rotation.y = ang;
      scallop.rotation.x = -0.18;
      bodyGroup.add(scallop);
    }

    // Scholarly Explorer Belt & Side Satchel (adds crisp material + detail contrast)
    const beltStrap = new THREE.Mesh(
      new THREE.TorusGeometry(0.515, 0.022, 10, 32),
      leatherMat
    );
    beltStrap.rotation.x = Math.PI / 2 + 0.16;
    beltStrap.rotation.y = 0.32;
    beltStrap.position.set(0, 0.44, 0.01);
    bodyGroup.add(beltStrap);

    const satchel = createExplorerSatchel(leatherMat, leatherLightMat, brushedGoldMat);
    satchel.position.set(-0.46, 0.36, 0.16);
    satchel.rotation.y = -0.68;
    satchel.rotation.z = 0.12;
    bodyGroup.add(satchel);

    // Multi-toe sculpted owl talons flush at ground
    for (const sx of [-1, 1]) {
      const talon = createTalonFoot(beakGoldMat, clawMat, 0.04, 0.1);
      talon.position.set(sx * 0.22, 0.02, 0.16);
      talon.rotation.y = sx * 0.12;
      bodyGroup.add(talon);
    }

    // Fanned Owl Tail Feathers behind body (with subtle wag!)
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.22, -0.44);
    const tailFeatherGeo = createFeatherBladeGeometry(0.12, 0.34);
    for (let t = -1; t <= 1; t += 1) {
      const tf = new THREE.Mesh(tailFeatherGeo, t === 0 ? accentLightMat : trimMat);
      tf.position.set(t * 0.11, -0.02, -0.14);
      tf.rotation.x = Math.PI * 0.36;
      tf.rotation.z = -t * 0.26;
      tf.castShadow = true;
      tailPivot.add(tf);
    }
    bodyGroup.add(tailPivot);

    // Articulated Head Group
    headGroup.position.set(0, 1.26, 0.02);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.45, 28, 24), bodyMat);
    headSphere.scale.set(1.08, 0.88, 0.94);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    // Sculpted layered ear tufts + inner feather highlight
    const tuftGeo = new THREE.ConeGeometry(0.12, 0.32, 14);
    const innerTuftGeo = new THREE.ConeGeometry(0.065, 0.22, 10);
    for (const sx of [-1, 1]) {
      const tuft = new THREE.Mesh(tuftGeo, trimMat);
      tuft.position.set(sx * 0.35, 0.37, 0.03);
      tuft.rotation.z = sx * -0.45;
      tuft.castShadow = true;
      headGroup.add(tuft);

      const innerTuft = new THREE.Mesh(innerTuftGeo, accentLightMat);
      innerTuft.position.set(sx * 0.33, 0.35, 0.085);
      innerTuft.rotation.z = sx * -0.42;
      headGroup.add(innerTuft);
    }

    // Owl Feather Eye Discs + Antique Brass Scholar Spectacles with Optical Glass Lenses
    const eyeDiscGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.055, 24);
    eyeDiscGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.TorusGeometry(0.165, 0.017, 10, 28);
    const specLensGeo = new THREE.CircleGeometry(0.155, 24);
    for (const sx of [-1, 1]) {
      const disc = new THREE.Mesh(eyeDiscGeo, facialDiscMat);
      disc.position.set(sx * 0.205, 0.04, 0.38);
      headGroup.add(disc);

      const specRim = new THREE.Mesh(rimGeo, brushedGoldMat);
      specRim.position.set(sx * 0.205, 0.04, 0.435);
      headGroup.add(specRim);

      const specLens = new THREE.Mesh(specLensGeo, specLensMat);
      specLens.position.set(sx * 0.205, 0.04, 0.433);
      headGroup.add(specLens);
    }
    const specBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8), brushedGoldMat);
    specBridge.rotation.z = Math.PI / 2;
    specBridge.position.set(0, 0.06, 0.442);
    headGroup.add(specBridge);

    const leftEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.115
    );
    leftEye.group.position.set(-0.205, 0.04, 0.405);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.115
    );
    rightEye.group.position.set(0.205, 0.04, 0.405);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Articulated Beak / Mouth Pivot
    mouthPivot.position.set(0, -0.05, 0.415);
    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.098, 0.16, 16), beakGoldMat);
    upperBeak.rotation.x = Math.PI * 0.56;
    upperBeak.position.set(0, 0.01, 0.055);
    upperBeak.castShadow = true;
    headGroup.add(upperBeak);

    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.125, 14), trimMat);
    lowerBeak.rotation.x = Math.PI * 0.66;
    lowerBeak.position.set(0, -0.03, 0.045);
    mouthPivot.add(lowerBeak);
    headGroup.add(mouthPivot);

    // Multi-layer Articulated Beveled Wings with Feathered Tips
    const wingGeo = createWingGeometry();
    const wingTipGeo = createFeatherBladeGeometry(0.095, 0.24);
    leftLimbPivot.position.set(-0.55, 0.77, 0.02);
    const leftWing = new THREE.Mesh(wingGeo, trimMat);
    leftWing.position.set(-0.13, -0.2, 0.02);
    leftWing.rotation.z = 0.2;
    leftWing.castShadow = true;
    leftLimbPivot.add(leftWing);
    for (let f = 0; f < 3; f += 1) {
      const tip = new THREE.Mesh(wingTipGeo, f === 1 ? accentLightMat : bodyMat);
      tip.position.set(-0.22 + f * 0.05, -0.4 + f * 0.03, -0.01);
      tip.rotation.z = 0.35 - f * 0.14;
      leftLimbPivot.add(tip);
    }

    rightLimbPivot.position.set(0.55, 0.77, 0.02);
    const rightWing = new THREE.Mesh(wingGeo, trimMat);
    rightWing.scale.x = -1;
    rightWing.position.set(0.13, -0.2, 0.02);
    rightWing.rotation.z = -0.2;
    rightWing.castShadow = true;
    rightLimbPivot.add(rightWing);
    for (let f = 0; f < 3; f += 1) {
      const tip = new THREE.Mesh(wingTipGeo, f === 1 ? accentLightMat : bodyMat);
      tip.position.set(0.22 - f * 0.05, -0.4 + f * 0.03, -0.01);
      tip.rotation.z = -0.35 + f * 0.14;
      rightLimbPivot.add(tip);
    }
  } else if (type === 'fox') {
    browY = 0.21;
    browX = 0.2;
    browZ = 0.41;
    cheekY = -0.06;
    cheekX = 0.3;
    cheekZ = 0.34;

    // Fox Body
    const torsoPts = [
      new THREE.Vector2(0.01, 0.06),
      new THREE.Vector2(0.32, 0.1),
      new THREE.Vector2(0.48, 0.34),
      new THREE.Vector2(0.46, 0.68),
      new THREE.Vector2(0.34, 0.92),
      new THREE.Vector2(0.01, 0.96),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 28), bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 18), bellyMat);
    chest.scale.set(0.92, 1.08, 0.56);
    chest.position.set(0, 0.5, 0.26);
    bodyGroup.add(chest);

    // Fluffy chest ruff tufts
    const ruffGeo = new THREE.ConeGeometry(0.1, 0.18, 10);
    for (let i = -1; i <= 1; i += 1) {
      const ruff = new THREE.Mesh(ruffGeo, creamMat);
      ruff.position.set(i * 0.14, 0.78, 0.35);
      ruff.rotation.x = Math.PI * 0.78;
      ruff.rotation.z = -i * 0.2;
      bodyGroup.add(ruff);
    }

    // Explorer Satchel across Fox hip
    const satchel = createExplorerSatchel(leatherMat, leatherLightMat, brushedGoldMat);
    satchel.position.set(0.4, 0.4, 0.1);
    satchel.rotation.y = 0.85;
    satchel.rotation.z = -0.1;
    bodyGroup.add(satchel);

    // Sculpted 3-toe Fox Paws
    for (const sx of [-1, 1]) {
      const paw = createTalonFoot(pupilMat, creamMat, 0.044, 0.11);
      paw.position.set(sx * 0.21, 0.02, 0.15);
      bodyGroup.add(paw);
    }

    // Multi-layered Fluffy Tail Pivot
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.25, -0.36);
    const tailMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.52, 8, 16), bodyMat);
    tailMain.rotation.x = -Math.PI / 3.4;
    tailMain.rotation.z = -0.28;
    tailMain.position.set(0.14, 0.22, -0.22);
    tailMain.castShadow = true;
    tailPivot.add(tailMain);

    const tailFlame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 14), creamMat);
    tailFlame.position.set(0.32, 0.5, -0.47);
    tailFlame.rotation.x = -Math.PI * 0.22;
    tailFlame.rotation.z = -0.35;
    tailPivot.add(tailFlame);
    bodyGroup.add(tailPivot);

    // Head Group + smooth neck bridge
    const foxNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.23, 0.26, 20),
      bodyMat
    );
    foxNeck.position.set(0, 0.96, 0.02);
    foxNeck.castShadow = true;
    bodyGroup.add(foxNeck);

    headGroup.position.set(0, 1.24, 0.03);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 22), bodyMat);
    headMesh.scale.set(1.16, 0.92, 0.96);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // White Cheek Fur + Muzzle + Whisker Tufts
    const cheekGeo = new THREE.SphereGeometry(0.26, 18, 16);
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, creamMat);
      cheek.scale.set(1.05, 0.72, 0.72);
      cheek.position.set(sx * 0.23, -0.1, 0.24);
      headGroup.add(cheek);

      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 8), creamMat);
      tuft.position.set(sx * 0.49, -0.09, 0.12);
      tuft.rotation.z = sx * -1.15;
      headGroup.add(tuft);
    }

    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 18), creamMat);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.09, 0.45);
    headGroup.add(muzzle);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 14), pupilMat);
    nose.position.set(0, -0.06, 0.62);
    headGroup.add(nose);

    mouthPivot.position.set(0, -0.17, 0.44);
    const foxJaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.09, 6, 10), trimMat);
    foxJaw.rotation.z = Math.PI / 2;
    foxJaw.position.set(0, -0.015, 0.03);
    mouthPivot.add(foxJaw);
    headGroup.add(mouthPivot);

    // Fox Ears with Dark Tips
    const outerEarGeo = new THREE.ConeGeometry(0.17, 0.42, 14);
    const innerEarGeo = new THREE.ConeGeometry(0.1, 0.26, 12);
    const earTipGeo = new THREE.ConeGeometry(0.068, 0.15, 12);
    for (const sx of [-1, 1]) {
      const outer = new THREE.Mesh(outerEarGeo, trimMat);
      outer.position.set(sx * 0.32, 0.44, 0);
      outer.rotation.z = sx * -0.34;
      outer.castShadow = true;
      headGroup.add(outer);

      const inner = new THREE.Mesh(innerEarGeo, creamMat);
      inner.position.set(sx * 0.32, 0.42, 0.055);
      inner.rotation.z = sx * -0.34;
      headGroup.add(inner);

      const earTip = new THREE.Mesh(earTipGeo, pupilMat);
      earTip.position.set(sx * 0.375, 0.59, 0);
      earTip.rotation.z = sx * -0.34;
      headGroup.add(earTip);
    }

    const leftEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.105
    );
    leftEye.group.position.set(-0.2, 0.05, 0.39);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.105
    );
    rightEye.group.position.set(0.2, 0.05, 0.39);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Articulated Front Arms with White Cuffs
    const armGeo = new THREE.CapsuleGeometry(0.09, 0.32, 8, 14);
    const cuffGeo = new THREE.CylinderGeometry(0.088, 0.078, 0.09, 14);
    leftLimbPivot.position.set(-0.43, 0.78, 0.08);
    const leftArm = new THREE.Mesh(armGeo, trimMat);
    leftArm.position.set(-0.06, -0.18, 0.04);
    leftArm.rotation.z = 0.26;
    leftArm.castShadow = true;
    leftLimbPivot.add(leftArm);
    const leftMitten = new THREE.Mesh(cuffGeo, pupilMat);
    leftMitten.position.set(-0.1, -0.34, 0.05);
    leftMitten.rotation.z = 0.26;
    leftLimbPivot.add(leftMitten);

    rightLimbPivot.position.set(0.43, 0.78, 0.08);
    const rightArm = new THREE.Mesh(armGeo, trimMat);
    rightArm.position.set(0.06, -0.18, 0.04);
    rightArm.rotation.z = -0.26;
    rightArm.castShadow = true;
    rightLimbPivot.add(rightArm);
    const rightMitten = new THREE.Mesh(cuffGeo, pupilMat);
    rightMitten.position.set(0.1, -0.34, 0.05);
    rightMitten.rotation.z = -0.26;
    rightLimbPivot.add(rightMitten);
  } else if (type === 'dragon') {
    browY = 0.22;
    browX = 0.21;
    browZ = 0.41;
    cheekY = -0.05;
    cheekX = 0.3;
    cheekZ = 0.34;

    // Draco Dragon
    const torsoPts = [
      new THREE.Vector2(0.01, 0.06),
      new THREE.Vector2(0.36, 0.1),
      new THREE.Vector2(0.54, 0.36),
      new THREE.Vector2(0.52, 0.74),
      new THREE.Vector2(0.38, 1.0),
      new THREE.Vector2(0.01, 1.05),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 28), bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.4, 22, 18), bellyMat);
    belly.scale.set(0.92, 1.08, 0.52);
    belly.position.set(0, 0.54, 0.31);
    bodyGroup.add(belly);

    // Dorsal golden back crest plates
    const backSpineGeo = new THREE.ConeGeometry(0.06, 0.15, 8);
    for (let s = 0; s < 3; s += 1) {
      const spine = new THREE.Mesh(backSpineGeo, brushedGoldMat);
      spine.position.set(0, 0.44 + s * 0.22, -0.47 + s * 0.05);
      spine.rotation.x = -Math.PI * 0.45;
      bodyGroup.add(spine);
    }

    // Sculpted 3-clawed dragon feet
    for (const sx of [-1, 1]) {
      const foot = createTalonFoot(trimMat, clawMat, 0.048, 0.11);
      foot.position.set(sx * 0.23, 0.02, 0.15);
      bodyGroup.add(foot);
    }

    // Dragon Tail with golden dorsal spikes + spade tip
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.24, -0.38);
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.68, 16), bodyMat);
    tailCone.rotation.x = -Math.PI * 0.6;
    tailCone.position.set(0, 0.12, -0.26);
    tailCone.castShadow = true;
    tailPivot.add(tailCone);
    for (let s = 0; s < 3; s += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 8), beakGoldMat);
      spike.position.set(0, 0.18 + s * 0.04, -0.14 - s * 0.14);
      spike.rotation.x = -0.3;
      tailPivot.add(spike);
    }
    const tailSpade = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), brushedGoldMat);
    tailSpade.scale.set(0.85, 0.45, 1.35);
    tailSpade.position.set(0, 0.02, -0.62);
    tailPivot.add(tailSpade);
    bodyGroup.add(tailPivot);

    // Dragon Head + smooth neck bridge
    const dragonNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.26, 0.28, 20),
      bodyMat
    );
    dragonNeck.position.set(0, 1.02, 0.02);
    dragonNeck.castShadow = true;
    bodyGroup.add(dragonNeck);

    headGroup.position.set(0, 1.28, 0.02);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.45, 26, 22), bodyMat);
    headSphere.scale.set(1.06, 0.96, 1.0);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    // Sculpted Snout + nostrils
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 8, 16), trimMat);
    snout.rotation.z = Math.PI / 2;
    snout.scale.set(0.82, 1, 0.85);
    snout.position.set(0, -0.09, 0.4);
    headGroup.add(snout);

    for (const sx of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), pupilMat);
      nostril.position.set(sx * 0.08, -0.03, 0.54);
      headGroup.add(nostril);
    }

    mouthPivot.position.set(0, -0.18, 0.39);
    const dragonJaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 6, 10), beakGoldMat);
    dragonJaw.rotation.z = Math.PI / 2;
    dragonJaw.position.set(0, -0.015, 0.03);
    mouthPivot.add(dragonJaw);
    headGroup.add(mouthPivot);

    // Curved Multi-Segment Golden Horns + Ear Fins
    const hornBaseGeo = new THREE.ConeGeometry(0.085, 0.22, 12);
    const hornTipGeo = new THREE.ConeGeometry(0.052, 0.16, 10);
    const finGeo = createFeatherBladeGeometry(0.08, 0.22);
    for (const sx of [-1, 1]) {
      const hornBase = new THREE.Mesh(hornBaseGeo, brushedGoldMat);
      hornBase.position.set(sx * 0.23, 0.39, -0.04);
      hornBase.rotation.z = sx * -0.34;
      hornBase.rotation.x = -0.18;
      hornBase.castShadow = true;
      headGroup.add(hornBase);

      const hornTip = new THREE.Mesh(hornTipGeo, clawMat);
      hornTip.position.set(sx * 0.295, 0.52, -0.08);
      hornTip.rotation.z = sx * -0.16;
      hornTip.rotation.x = -0.3;
      headGroup.add(hornTip);

      const earFin = new THREE.Mesh(finGeo, beakGoldMat);
      earFin.position.set(sx * 0.47, 0.09, -0.02);
      earFin.rotation.z = sx * 1.15;
      earFin.rotation.y = sx * 0.3;
      headGroup.add(earFin);
    }

    const leftEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.115
    );
    leftEye.group.position.set(-0.21, 0.07, 0.39);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.115
    );
    rightEye.group.position.set(0.21, 0.07, 0.39);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Dragon Wings with Wing Bone Spars
    const dWingGeo = createDragonWingGeometry();
    const sparGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.58, 8);
    leftLimbPivot.position.set(-0.46, 0.88, -0.08);
    const leftWing = new THREE.Mesh(dWingGeo, beakGoldMat);
    leftWing.position.set(-0.22, 0.06, -0.08);
    leftWing.rotation.y = 0.28;
    leftWing.castShadow = true;
    leftLimbPivot.add(leftWing);
    const leftSpar = new THREE.Mesh(sparGeo, trimMat);
    leftSpar.position.set(-0.23, 0.2, -0.05);
    leftSpar.rotation.z = 0.92;
    leftSpar.rotation.y = 0.25;
    leftLimbPivot.add(leftSpar);

    rightLimbPivot.position.set(0.46, 0.88, -0.08);
    const rightWing = new THREE.Mesh(dWingGeo, beakGoldMat);
    rightWing.scale.x = -1;
    rightWing.position.set(0.22, 0.06, -0.08);
    rightWing.rotation.y = -0.28;
    rightWing.castShadow = true;
    rightLimbPivot.add(rightWing);
    const rightSpar = new THREE.Mesh(sparGeo, trimMat);
    rightSpar.position.set(0.23, 0.2, -0.05);
    rightSpar.rotation.z = -0.92;
    rightSpar.rotation.y = -0.25;
    rightLimbPivot.add(rightSpar);
  } else if (type === 'bird') {
    browY = 0.19;
    browX = 0.19;
    browZ = 0.36;
    cheekY = -0.05;
    cheekX = 0.28;
    cheekZ = 0.31;

    // Cheerful Skylark Songbird Body
    const birdPts = [
      new THREE.Vector2(0.01, 0.08),
      new THREE.Vector2(0.3, 0.14),
      new THREE.Vector2(0.46, 0.38),
      new THREE.Vector2(0.45, 0.64),
      new THREE.Vector2(0.33, 0.84),
      new THREE.Vector2(0.21, 0.94),
      new THREE.Vector2(0.01, 0.98),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(birdPts, 28), bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.35, 22, 18), bellyMat);
    breast.scale.set(0.92, 0.92, 0.54);
    breast.position.set(0, 0.48, 0.28);
    bodyGroup.add(breast);

    // Songbird slender golden legs & talons
    for (const sx of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.16, 10), beakGoldMat);
      leg.position.set(sx * 0.17, 0.08, 0.04);
      bodyGroup.add(leg);
      const talon = createTalonFoot(beakGoldMat, clawMat, 0.032, 0.085);
      talon.position.set(sx * 0.17, 0.02, 0.11);
      bodyGroup.add(talon);
    }

    // Fanned songbird tail feathers
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.24, -0.4);
    const birdTailGeo = createFeatherBladeGeometry(0.11, 0.42);
    for (let t = -1; t <= 1; t += 1) {
      const feather = new THREE.Mesh(birdTailGeo, t === 0 ? accentLightMat : trimMat);
      feather.position.set(t * 0.095, 0.03, -0.18);
      feather.rotation.x = Math.PI * 0.32;
      feather.rotation.z = -t * 0.24;
      feather.castShadow = true;
      tailPivot.add(feather);
    }
    bodyGroup.add(tailPivot);

    // Smooth neck bridge
    const birdNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.2, 20), bodyMat);
    birdNeck.position.set(0, 0.93, 0.02);
    bodyGroup.add(birdNeck);

    // Round bird head with golden crown crest plume
    headGroup.position.set(0, 1.18, 0.03);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.39, 26, 22), bodyMat);
    headSphere.scale.set(1.06, 0.94, 0.96);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    const plumeGeo = createFeatherBladeGeometry(0.065, 0.22);
    for (let p = -1; p <= 1; p += 1) {
      const plume = new THREE.Mesh(plumeGeo, p === 0 ? accentLightMat : trimMat);
      plume.position.set(p * 0.06, 0.36, -0.04 - Math.abs(p) * 0.04);
      plume.rotation.x = -0.35 - Math.abs(p) * 0.15;
      plume.rotation.z = -p * 0.26;
      headGroup.add(plume);
    }

    // Bright songbird eyes
    const leftEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.105
    );
    leftEye.group.position.set(-0.19, 0.05, 0.33);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.105
    );
    rightEye.group.position.set(0.19, 0.05, 0.33);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Cheerful pointed golden beak
    mouthPivot.position.set(0, -0.04, 0.355);
    const upperBeak = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.2, 16), beakGoldMat);
    upperBeak.rotation.x = Math.PI * 0.52;
    upperBeak.position.set(0, 0.016, 0.08);
    upperBeak.castShadow = true;
    headGroup.add(upperBeak);

    const lowerBeak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 14), accentLightMat);
    lowerBeak.rotation.x = Math.PI * 0.62;
    lowerBeak.position.set(0, -0.02, 0.06);
    mouthPivot.add(lowerBeak);
    headGroup.add(mouthPivot);

    // Feathered songbird wings with sunlit yellow primary tips
    const wingGeo = createWingGeometry();
    const wingTipGeo = createFeatherBladeGeometry(0.085, 0.24);
    leftLimbPivot.position.set(-0.46, 0.72, 0.02);
    const leftWing = new THREE.Mesh(wingGeo, trimMat);
    leftWing.position.set(-0.11, -0.18, 0.01);
    leftWing.rotation.z = 0.22;
    leftWing.castShadow = true;
    leftLimbPivot.add(leftWing);
    for (let f = 0; f < 3; f += 1) {
      const tip = new THREE.Mesh(wingTipGeo, f === 0 ? accentLightMat : bodyMat);
      tip.position.set(-0.2 + f * 0.045, -0.36 + f * 0.03, -0.01);
      tip.rotation.z = 0.34 - f * 0.12;
      leftLimbPivot.add(tip);
    }

    rightLimbPivot.position.set(0.46, 0.72, 0.02);
    const rightWing = new THREE.Mesh(wingGeo, trimMat);
    rightWing.scale.x = -1;
    rightWing.position.set(0.11, -0.18, 0.01);
    rightWing.rotation.z = -0.22;
    rightWing.castShadow = true;
    rightLimbPivot.add(rightWing);
    for (let f = 0; f < 3; f += 1) {
      const tip = new THREE.Mesh(wingTipGeo, f === 0 ? accentLightMat : bodyMat);
      tip.position.set(0.2 - f * 0.045, -0.36 + f * 0.03, -0.01);
      tip.rotation.z = -0.34 + f * 0.12;
      rightLimbPivot.add(tip);
    }
  } else if (type === 'fish') {
    browY = 0.19;
    browX = 0.2;
    browZ = 0.39;
    cheekY = -0.06;
    cheekX = 0.29;
    cheekZ = 0.33;

    // Translucent rippling water base supporting the mascot koi
    const waterSwirlMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const splashRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 10, 28), waterSwirlMat);
    splashRing.rotation.x = Math.PI / 2;
    splashRing.position.set(0, 0.08, 0);
    bodyGroup.add(splashRing);

    // Sleek upright mascot Koi torso tapering cleanly down into tail base
    const fishPts = [
      new THREE.Vector2(0.02, 0.14),
      new THREE.Vector2(0.22, 0.22),
      new THREE.Vector2(0.44, 0.44),
      new THREE.Vector2(0.46, 0.68),
      new THREE.Vector2(0.35, 0.88),
      new THREE.Vector2(0.24, 0.96),
      new THREE.Vector2(0.01, 1.0),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(fishPts, 28), bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.34, 22, 18), bellyMat);
    belly.scale.set(0.9, 1.02, 0.5);
    belly.position.set(0, 0.55, 0.28);
    bodyGroup.add(belly);

    // Finny dorsal ribbon fin down the back
    const dorsalFinGeo = createFeatherBladeGeometry(0.09, 0.38);
    for (let d = 0; d < 2; d += 1) {
      const dorsal = new THREE.Mesh(dorsalFinGeo, accentLightMat);
      dorsal.position.set(0, 0.64 - d * 0.22, -0.44);
      dorsal.rotation.x = -Math.PI * 0.42;
      bodyGroup.add(dorsal);
    }

    // Ruffled fan caudal tail fin (swishes gracefully behind!)
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.22, -0.32);
    const koiTailGeo = createFeatherBladeGeometry(0.16, 0.48);
    for (const st of [-1, 1]) {
      const lobe = new THREE.Mesh(koiTailGeo, st === -1 ? accentLightMat : creamMat);
      lobe.position.set(st * 0.12, 0.02, -0.2);
      lobe.rotation.x = Math.PI * 0.38;
      lobe.rotation.z = -st * 0.34;
      lobe.castShadow = true;
      tailPivot.add(lobe);
    }
    bodyGroup.add(tailPivot);

    // Smooth neck & cheerful round Koi Head
    const fishNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.16, 20), bodyMat);
    fishNeck.position.set(0, 0.96, 0.02);
    bodyGroup.add(fishNeck);

    headGroup.position.set(0, 1.2, 0.02);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 26, 22), bodyMat);
    headSphere.scale.set(1.06, 0.92, 0.98);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    // Flowing golden koi barbels + cute round mouth
    for (const sx of [-1, 1]) {
      const barbelCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.12, -0.09, 0.38),
        new THREE.Vector3(sx * 0.24, -0.14, 0.34),
        new THREE.Vector3(sx * 0.31, -0.24, 0.25),
      ]);
      const barbel = new THREE.Mesh(new THREE.TubeGeometry(barbelCurve, 8, 0.018, 6, false), beakGoldMat);
      headGroup.add(barbel);
    }

    const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.028, 10, 18, Math.PI), accentLightMat);
    upperLip.position.set(0, -0.07, 0.39);
    headGroup.add(upperLip);

    mouthPivot.position.set(0, -0.11, 0.38);
    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.08, 6, 10), creamMat);
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.position.set(0, -0.01, 0.02);
    mouthPivot.add(lowerLip);
    headGroup.add(mouthPivot);

    const leftEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.11
    );
    leftEye.group.position.set(-0.2, 0.05, 0.36);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.11
    );
    rightEye.group.position.set(0.2, 0.05, 0.36);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Silky pectoral fins
    const finGeo = createFeatherBladeGeometry(0.14, 0.38);
    leftLimbPivot.position.set(-0.44, 0.72, 0.05);
    const leftFin = new THREE.Mesh(finGeo, accentLightMat);
    leftFin.position.set(-0.14, -0.14, 0.02);
    leftFin.rotation.z = 0.65;
    leftFin.castShadow = true;
    leftLimbPivot.add(leftFin);

    rightLimbPivot.position.set(0.44, 0.72, 0.05);
    const rightFin = new THREE.Mesh(finGeo, accentLightMat);
    rightFin.position.set(0.14, -0.14, 0.02);
    rightFin.rotation.z = -0.65;
    rightFin.castShadow = true;
    rightLimbPivot.add(rightFin);
  } else {
    // Ếch Cốm Kero (Cheerful Tree Frog)
    browY = 0.4;
    browX = 0.24;
    browZ = 0.25;
    cheekY = -0.05;
    cheekX = 0.34;
    cheekZ = 0.34;

    // Chubby rounded frog body sitting on sturdy bent legs
    const frogPts = [
      new THREE.Vector2(0.01, 0.07),
      new THREE.Vector2(0.4, 0.14),
      new THREE.Vector2(0.54, 0.38),
      new THREE.Vector2(0.5, 0.62),
      new THREE.Vector2(0.36, 0.8),
      new THREE.Vector2(0.01, 0.85),
    ];
    const torso = new THREE.Mesh(new THREE.LatheGeometry(frogPts, 28), bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 22, 18), bellyMat);
    belly.scale.set(0.95, 0.88, 0.5);
    belly.position.set(0, 0.42, 0.31);
    bodyGroup.add(belly);

    // Bent frog hind thighs & webbed green feet grounded cleanly
    for (const sx of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), trimMat);
      thigh.scale.set(0.82, 1.15, 1.1);
      thigh.position.set(sx * 0.38, 0.2, 0.02);
      thigh.rotation.z = sx * -0.25;
      thigh.castShadow = true;
      bodyGroup.add(thigh);

      const foot = createTalonFoot(trimMat, accentLightMat, 0.044, 0.11);
      foot.position.set(sx * 0.36, 0.02, 0.16);
      foot.rotation.y = sx * 0.25;
      bodyGroup.add(foot);
    }

    // Little lotus-leaf charm on frog's back (used for cute subtle wiggle on tailPivot)
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.3, -0.44);
    const leafCharm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 14), trimMat);
    leafCharm.rotation.x = Math.PI * 0.36;
    tailPivot.add(leafCharm);
    bodyGroup.add(tailPivot);

    // Wide cheerful frog head with iconic top eye-domes
    const frogNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.16, 20), bodyMat);
    frogNeck.position.set(0, 0.84, 0.03);
    bodyGroup.add(frogNeck);

    headGroup.position.set(0, 1.06, 0.04);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.46, 26, 22), bodyMat);
    headSphere.scale.set(1.22, 0.72, 0.96);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    // Bulbous eye domes perched above the head
    const domeGeo = new THREE.SphereGeometry(0.175, 18, 16);
    for (const sx of [-1, 1]) {
      const dome = new THREE.Mesh(domeGeo, bodyMat);
      dome.position.set(sx * 0.24, 0.23, 0.16);
      dome.castShadow = true;
      headGroup.add(dome);
    }

    const leftEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.118
    );
    leftEye.group.position.set(-0.24, 0.24, 0.25);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(
      eyeWhiteMat,
      irisMat,
      pupilMat,
      corneaMat,
      glintMat,
      bodyMat,
      0.118
    );
    rightEye.group.position.set(0.24, 0.24, 0.25);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Wide happy frog smile & inflatable vocal pouch jaw
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.02, 8, 24, Math.PI * 0.72),
      trimMat
    );
    smile.rotation.z = Math.PI * 1.14;
    smile.position.set(0, 0.01, 0.41);
    headGroup.add(smile);

    mouthPivot.position.set(0, -0.11, 0.34);
    const vocalPouch = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), bellyMat);
    vocalPouch.scale.set(1.25, 0.68, 0.75);
    vocalPouch.position.set(0, -0.02, 0.06);
    mouthPivot.add(vocalPouch);
    headGroup.add(mouthPivot);

    // Chubby front frog arms
    const armGeo = new THREE.CapsuleGeometry(0.075, 0.24, 8, 12);
    const handGeo = new THREE.SphereGeometry(0.082, 12, 10);
    leftLimbPivot.position.set(-0.46, 0.66, 0.08);
    const leftArm = new THREE.Mesh(armGeo, bodyMat);
    leftArm.position.set(-0.07, -0.14, 0.04);
    leftArm.rotation.z = 0.28;
    leftArm.castShadow = true;
    leftLimbPivot.add(leftArm);
    const leftHand = new THREE.Mesh(handGeo, accentLightMat);
    leftHand.position.set(-0.11, -0.28, 0.06);
    leftLimbPivot.add(leftHand);

    rightLimbPivot.position.set(0.46, 0.66, 0.08);
    const rightArm = new THREE.Mesh(armGeo, bodyMat);
    rightArm.position.set(0.07, -0.14, 0.04);
    rightArm.rotation.z = -0.28;
    rightArm.castShadow = true;
    rightLimbPivot.add(rightArm);
    const rightHand = new THREE.Mesh(handGeo, accentLightMat);
    rightHand.position.set(0.11, -0.28, 0.06);
    rightLimbPivot.add(rightHand);
  }

  // Expressive Eyebrows
  const browGeo = new THREE.CapsuleGeometry(0.028, 0.14, 6, 10);
  browGeo.rotateZ(Math.PI / 2);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-browX, browY, browZ);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(browX, browY, browZ);
  headGroup.add(rightBrow);

  // Expressive Cheek Blush
  const blushGeo = new THREE.SphereGeometry(0.085, 14, 12);
  const leftCheek = new THREE.Mesh(blushGeo, cheekMat);
  leftCheek.scale.set(1.25, 0.72, 0.42);
  leftCheek.position.set(-cheekX, cheekY, cheekZ);
  headGroup.add(leftCheek);

  const rightCheek = new THREE.Mesh(blushGeo, cheekMat);
  rightCheek.scale.set(1.25, 0.72, 0.42);
  rightCheek.position.set(cheekX, cheekY, cheekZ);
  headGroup.add(rightCheek);

  // Level 2+ Explorer Scarf with Knot Medallion
  if (level >= 2) {
    const scarfRadius =
      type === 'owl' || type === 'fish' ? 0.31 : type === 'bird' ? 0.27 : type === 'frog' ? 0.35 : 0.35;
    const scarfY =
      type === 'owl' ? 0.9 : type === 'bird' ? 0.85 : type === 'fish' ? 0.9 : type === 'frog' ? 0.79 : 0.92;
    const scarfRing = new THREE.Mesh(
      new THREE.TorusGeometry(scarfRadius, type === 'owl' || type === 'bird' ? 0.055 : 0.065, 14, 28),
      scarfMat
    );
    scarfRing.rotation.x = Math.PI / 2 + 0.1;
    scarfRing.position.set(0, scarfY, 0.02);
    scarfRing.castShadow = true;
    bodyGroup.add(scarfRing);

    const scarfKnot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), scarfMat);
    scarfKnot.position.set(0.13, scarfY - 0.04, scarfRadius + 0.01);
    bodyGroup.add(scarfKnot);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.23, 0.05), scarfMat);
    scarfTail.position.set(0.17, scarfY - 0.15, scarfRadius + 0.04);
    scarfTail.rotation.z = 0.22;
    scarfTail.rotation.x = -0.2;
    bodyGroup.add(scarfTail);
  }

  // Level 3+ Brushed Gold Star Crest with Sapphire Core
  if (level >= 3) {
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.125, 0.056, 5), {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    starGeo.center();
    const crestY =
      type === 'owl' ? 0.72 : type === 'bird' ? 0.66 : type === 'frog' ? 0.58 : type === 'fish' ? 0.72 : 0.78;
    const crestZ =
      type === 'owl' ? 0.51 : type === 'bird' ? 0.45 : type === 'frog' ? 0.5 : type === 'fish' ? 0.45 : 0.47;
    const crest = new THREE.Mesh(starGeo, brushedGoldMat);
    crest.position.set(0, crestY, crestZ);
    bodyGroup.add(crest);

    const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), gemMat);
    crestGem.position.set(0, crestY, crestZ + 0.035);
    bodyGroup.add(crestGem);
  }

  // Level 4+ Scholar Cape with Twin Gold Shoulder Clasps
  if (level >= 4) {
    const capeY =
      type === 'owl' ? 0.54 : type === 'bird' ? 0.5 : type === 'frog' ? 0.45 : 0.56;
    const capeZ = type === 'owl' ? -0.46 : -0.43;
    const cape = new THREE.Mesh(createCapeGeometry(), capeMat);
    cape.position.set(0, capeY, capeZ);
    cape.rotation.x = 0.16;
    cape.castShadow = true;
    bodyGroup.add(cape);

    for (const sx of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), brushedGoldMat);
      clasp.position.set(sx * 0.28, capeY + 0.34, -0.22);
      bodyGroup.add(clasp);
    }
  }

  // Level 5 Golden Cambridge Crown & Orbiting Star Halo
  if (level >= 5) {
    const crown = createCrownGroup(brushedGoldMat, gemMat);
    const crownY =
      type === 'owl' ? 0.41 : type === 'bird' ? 0.39 : type === 'frog' ? 0.35 : type === 'fish' ? 0.41 : 0.45;
    crown.position.set(0, crownY, 0.01);
    headGroup.add(crown);

    haloGroup = new THREE.Group();
    const haloY =
      type === 'owl' ? 1.94 : type === 'bird' ? 1.85 : type === 'frog' ? 1.78 : type === 'fish' ? 1.86 : 1.92;
    haloGroup.position.set(0, haloY, 0);
    const orbitStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.085, 0.038, 5), {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });
    orbitStarGeo.center();
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      const star = new THREE.Mesh(orbitStarGeo, brushedGoldMat);
      star.position.set(Math.cos(a) * 0.58, 0, Math.sin(a) * 0.58);
      haloGroup.add(star);
    }
    bodyGroup.add(haloGroup);
  }

  // Celebration Star Burst Ring
  const starBurstGroup = new THREE.Group();
  starBurstGroup.position.set(0, type === 'owl' ? 1.4 : type === 'frog' ? 1.24 : 1.38, 0);
  starBurstGroup.visible = false;
  const burstStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.11, 0.048, 5), {
    depth: 0.025,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  burstStarGeo.center();
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const starMesh = new THREE.Mesh(burstStarGeo, brushedGoldMat.clone());
    _tmpColor.setHSL(0.11 + i * 0.02, 0.92, 0.56);
    (starMesh.material as THREE.MeshPhysicalMaterial).color.copy(_tmpColor);
    starMesh.position.set(Math.cos(angle) * 0.82, Math.sin(angle * 2) * 0.14, Math.sin(angle) * 0.82);
    starBurstGroup.add(starMesh);
  }
  actor.add(starBurstGroup);

  // Grumpy / Sulky Cloud Indicator above head
  const sulkyCloudGroup = createSulkyCloudGroup();
  const sulkyY = type === 'owl' ? 1.82 : type === 'frog' ? 1.68 : 1.8;
  sulkyCloudGroup.position.set(0.46, sulkyY, 0.1);
  sulkyCloudGroup.visible = false;
  actor.add(sulkyCloudGroup);

  // Invisible simplified collision proxy for fast Raycasting
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 2.15, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.set(0, 1.08, 0);
  actor.add(hitProxy);

  return {
    root,
    actor,
    bodyGroup,
    headGroup,
    leftLimbPivot,
    rightLimbPivot,
    tailPivot,
    mouthPivot,
    leftBrow,
    rightBrow,
    leftCheek,
    rightCheek,
    leftEyelid,
    rightEyelid,
    starBurstGroup,
    sulkyCloudGroup,
    haloGroup,
    shadowMesh,
    hitProxy,
    companionType: type,
    level,
    baseYaw: 0,
    blinkTimer: 1.4,
    blinkProgress: 0,
    emoteTime: 0,
    walkPhase: 0,
    jumpVel: 0,
    jumpY: 0,
    spinAngle: 0,
    scrollImpulseY: 0,
    scrollTiltX: 0,
    scrollFlap: 0,
  };
}

export function triggerCompanionJumpAndSpin(rig: Companion3DRig, strength = 1): void {
  rig.jumpVel = 3.2 * strength;
  rig.spinAngle = Math.PI * 2 * strength;
  rig.emoteTime = 0;
}

export function triggerCompanionScrollBounce(
  rig: Companion3DRig,
  direction: 1 | -1,
  intensity = 0.55
): void {
  const clamped = THREE.MathUtils.clamp(intensity, 0.2, 1.35);
  rig.jumpVel = Math.max(rig.jumpVel, 1.55 + clamped * 1.95);
  rig.scrollImpulseY = direction * clamped;
  rig.scrollTiltX = direction * clamped * 0.24;
  rig.scrollFlap = Math.min(1.2, rig.scrollFlap + 0.55 * clamped);
}

export function updateCompanionRigAnimation(
  rig: Companion3DRig,
  delta: number,
  elapsed: number,
  options: {
    emote: Assistant3DEmote;
    pointerX: number;
    pointerY: number;
    hovered: boolean;
    facingYaw?: number;
  }
): void {
  const dt = Math.min(0.05, Math.max(0.001, delta));
  const { emote, pointerX, pointerY, hovered, facingYaw = 0 } = options;
  rig.emoteTime += dt;

  rig.blinkTimer -= dt;
  if (rig.blinkTimer <= 0) {
    rig.blinkTimer = 2.6 + (Math.sin(elapsed * 13.37) + 1) * 1.1;
    rig.blinkProgress = 1;
  }
  let targetLidScale = 0.08;
  if (emote === 'nap') targetLidScale = 0.94;
  else if (emote === 'cuddle') targetLidScale = 0.78;
  else if (emote === 'sleepy' || emote === 'sad') targetLidScale = 0.72;
  else if (emote === 'sulky') targetLidScale = 0.36;

  if (rig.blinkProgress > 0) {
    rig.blinkProgress = Math.max(0, rig.blinkProgress - dt * 7.5);
    const blinkCurve = Math.sin(rig.blinkProgress * Math.PI);
    targetLidScale = Math.max(targetLidScale, 0.08 + blinkCurve * 0.92);
  }
  rig.leftEyelid.scale.y = THREE.MathUtils.damp(rig.leftEyelid.scale.y, targetLidScale, 20, dt);
  rig.rightEyelid.scale.y = THREE.MathUtils.damp(rig.rightEyelid.scale.y, targetLidScale, 20, dt);

  if (rig.jumpY > 0 || rig.jumpVel !== 0) {
    rig.jumpVel -= 14.5 * dt;
    rig.jumpY += rig.jumpVel * dt;
    if (rig.jumpY <= 0) {
      rig.jumpY = 0;
      rig.jumpVel = 0;
    }
  }
  if (rig.spinAngle > 0.01) {
    const prev = rig.spinAngle;
    rig.spinAngle = THREE.MathUtils.damp(rig.spinAngle, 0, 7.5, dt);
    rig.actor.rotation.y += prev - rig.spinAngle;
  }

  const effectiveFacingYaw = emote === 'sulky' ? facingYaw - 0.56 : facingYaw;
  rig.baseYaw = THREE.MathUtils.damp(rig.baseYaw, effectiveFacingYaw, 6, dt);
  if (rig.spinAngle <= 0.01) {
    rig.actor.rotation.y = THREE.MathUtils.damp(rig.actor.rotation.y, rig.baseYaw, 7, dt);
  }

  let bobY = Math.sin(elapsed * 2.4) * 0.032;
  let breathScale = 1 + Math.sin(elapsed * 2.4) * 0.018;
  let bodyTiltX = 0;
  let bodyTiltZ = 0;
  let headTiltZ = 0;
  let extraHeadYaw = 0;
  let extraHeadPitch = 0;
  let leftWingRotZ = -0.08 - Math.sin(elapsed * 2.1) * 0.05;
  let rightWingRotZ = 0.08 + Math.sin(elapsed * 2.1) * 0.05;
  let leftWingRotX = 0;
  let rightWingRotX = 0;
  let tailSpeed = 2.8;
  let mouthOpen = 0;
  let leftBrowRotZ = 0.06;
  let rightBrowRotZ = -0.06;
  let browLiftY = 0;
  let cheekOpacity = 0.34;
  let sulkyCheeks = false;

  if (emote === 'walk') {
    rig.walkPhase += dt * 10;
    bobY = Math.abs(Math.sin(rig.walkPhase)) * 0.14;
    bodyTiltX = 0.09;
    headTiltZ = Math.sin(rig.walkPhase) * 0.08;
    leftWingRotZ = -0.42 - Math.sin(rig.walkPhase) * 0.35;
    rightWingRotZ = 0.42 + Math.sin(rig.walkPhase) * 0.35;
    tailSpeed = 7.5;
    leftBrowRotZ = 0.14;
    rightBrowRotZ = -0.14;
    browLiftY = 0.015;
  } else if (emote === 'wave') {
    bobY = Math.sin(elapsed * 4.5) * 0.04;
    headTiltZ = 0.14;
    rightWingRotZ = 1.85 + Math.sin(elapsed * 10.5) * 0.36;
    leftWingRotZ = -0.18;
    tailSpeed = 5.5;
    leftBrowRotZ = 0.16;
    rightBrowRotZ = -0.16;
    browLiftY = 0.02;
    cheekOpacity = 0.56;
  } else if (emote === 'happy') {
    bobY = Math.abs(Math.sin(elapsed * 4.2)) * 0.09;
    breathScale = 1 + Math.sin(elapsed * 4.2) * 0.022;
    headTiltZ = Math.sin(elapsed * 3.1) * 0.1;
    leftWingRotZ = -0.48 - Math.sin(elapsed * 6.2) * 0.28;
    rightWingRotZ = 0.48 + Math.sin(elapsed * 6.2) * 0.28;
    tailSpeed = 6.5;
    leftBrowRotZ = 0.18;
    rightBrowRotZ = -0.18;
    browLiftY = 0.03;
    cheekOpacity = 0.72;
    mouthOpen = 0.18;
  } else if (emote === 'eat') {
    const chew = Math.sin(elapsed * 13.5);
    bobY = Math.abs(Math.sin(elapsed * 6.5)) * 0.045;
    breathScale = 1.02 + Math.sin(elapsed * 9) * 0.02;
    bodyTiltX = 0.1;
    extraHeadPitch = 0.14 + chew * 0.11;
    headTiltZ = Math.sin(elapsed * 5.2) * 0.06;
    leftWingRotZ = 0.22;
    rightWingRotZ = -0.22;
    leftWingRotX = -0.46;
    rightWingRotX = -0.46;
    mouthOpen = 0.08 + Math.abs(chew) * 0.44;
    tailSpeed = 7.2;
    leftBrowRotZ = 0.16;
    rightBrowRotZ = -0.16;
    browLiftY = 0.022;
    cheekOpacity = 0.8;
  } else if (emote === 'cuddle') {
    const sway = Math.sin(elapsed * 3.6);
    bobY = Math.sin(elapsed * 2.8) * 0.025;
    breathScale = 1 + Math.sin(elapsed * 3.2) * 0.024;
    bodyTiltZ = sway * 0.07;
    headTiltZ = sway * 0.24;
    extraHeadPitch = -0.1;
    leftWingRotZ = -0.32 - Math.abs(sway) * 0.12;
    rightWingRotZ = 0.32 + Math.abs(sway) * 0.12;
    tailSpeed = 5.4;
    leftBrowRotZ = 0.24;
    rightBrowRotZ = -0.24;
    browLiftY = 0.035;
    cheekOpacity = 0.92;
    mouthOpen = 0.12;
  } else if (emote === 'celebrate') {
    bobY = Math.abs(Math.sin(elapsed * 6.8)) * 0.16;
    breathScale = 1.03;
    leftWingRotZ = -1.1 - Math.sin(elapsed * 12) * 0.45;
    rightWingRotZ = 1.1 + Math.sin(elapsed * 12) * 0.45;
    headTiltZ = Math.sin(elapsed * 5) * 0.12;
    tailSpeed = 8;
    leftBrowRotZ = 0.2;
    rightBrowRotZ = -0.2;
    browLiftY = 0.035;
    cheekOpacity = 0.8;
    mouthOpen = 0.28;
  } else if (emote === 'dance') {
    const beat = elapsed * 7.2;
    bobY = Math.abs(Math.sin(beat)) * 0.13;
    bodyTiltZ = Math.sin(beat * 0.5) * 0.14;
    headTiltZ = -Math.sin(beat * 0.5) * 0.2;
    leftWingRotZ = -0.7 - Math.sin(beat) * 0.58;
    rightWingRotZ = 0.7 - Math.sin(beat) * 0.58;
    tailSpeed = 9;
    leftBrowRotZ = 0.18;
    rightBrowRotZ = -0.18;
    browLiftY = 0.025;
    cheekOpacity = 0.74;
    mouthOpen = 0.2 + Math.abs(Math.sin(beat * 0.5)) * 0.15;
  } else if (emote === 'sulky') {
    const huff = Math.sin(elapsed * 5.2);
    bobY = Math.abs(huff) * 0.022;
    breathScale = 1.055 + huff * 0.015;
    bodyTiltX = -0.05;
    headTiltZ = -0.12;
    extraHeadYaw = 0.26;
    extraHeadPitch = 0.06;
    leftWingRotZ = 0.36;
    rightWingRotZ = -0.36;
    leftWingRotX = -0.62;
    rightWingRotX = -0.62;
    tailSpeed = 0.7;
    leftBrowRotZ = -0.44;
    rightBrowRotZ = 0.44;
    browLiftY = -0.025;
    cheekOpacity = 0.76;
    sulkyCheeks = true;
  } else if (emote === 'sad') {
    bobY = Math.sin(elapsed * 1.4) * 0.015;
    bodyTiltX = 0.11;
    headTiltZ = 0.08;
    extraHeadPitch = 0.22;
    leftWingRotZ = 0.04;
    rightWingRotZ = -0.04;
    tailSpeed = 0.8;
    leftBrowRotZ = 0.34;
    rightBrowRotZ = -0.34;
    browLiftY = 0.01;
    cheekOpacity = 0.15;
  } else if (emote === 'think') {
    bobY = Math.sin(elapsed * 1.6) * 0.02;
    headTiltZ = -0.22;
    leftWingRotZ = -1.15 - Math.sin(elapsed * 2.5) * 0.08;
    rightWingRotZ = 0.06;
    tailSpeed = 1.6;
    leftBrowRotZ = 0.24;
    rightBrowRotZ = 0.12;
    browLiftY = 0.015;
  } else if (emote === 'talk') {
    bobY = Math.sin(elapsed * 4.2) * 0.03;
    headTiltZ = Math.sin(elapsed * 3.8) * 0.09;
    extraHeadPitch = Math.sin(elapsed * 6.5) * 0.05;
    leftWingRotZ = -0.38 - Math.sin(elapsed * 7.5) * 0.24;
    rightWingRotZ = 0.38 + Math.cos(elapsed * 7.5) * 0.24;
    mouthOpen = 0.16 + Math.abs(Math.sin(elapsed * 14)) * 0.34;
    tailSpeed = 4.2;
    leftBrowRotZ = 0.15;
    rightBrowRotZ = -0.15;
    browLiftY = 0.02;
    cheekOpacity = 0.56;
  } else if (emote === 'nod') {
    bobY = Math.abs(Math.sin(elapsed * 6.5)) * 0.03;
    extraHeadPitch = Math.sin(elapsed * 9.5) * 0.22;
    leftWingRotZ = -0.22;
    rightWingRotZ = 0.22;
    leftBrowRotZ = 0.16;
    rightBrowRotZ = -0.16;
    browLiftY = 0.02;
    cheekOpacity = 0.55;
  } else if (emote === 'shake_head') {
    extraHeadYaw = Math.sin(elapsed * 12) * 0.34;
    leftWingRotZ = -0.28;
    rightWingRotZ = 0.28;
    leftBrowRotZ = -0.22;
    rightBrowRotZ = 0.22;
    cheekOpacity = 0.32;
  } else if (emote === 'sing') {
    const rhythm = elapsed * 5.6;
    bobY = Math.abs(Math.sin(rhythm)) * 0.08;
    bodyTiltZ = Math.sin(rhythm * 0.5) * 0.1;
    headTiltZ = Math.sin(rhythm * 0.5) * 0.18;
    extraHeadPitch = -0.08 + Math.sin(rhythm) * 0.06;
    leftWingRotZ = -0.58 - Math.sin(rhythm) * 0.34;
    rightWingRotZ = 0.58 - Math.cos(rhythm) * 0.34;
    mouthOpen = 0.18 + Math.abs(Math.sin(elapsed * 9.5)) * 0.42;
    tailSpeed = 6.2;
    leftBrowRotZ = 0.2;
    rightBrowRotZ = -0.2;
    browLiftY = 0.03;
    cheekOpacity = 0.78;
  } else if (emote === 'spin_flip') {
    const spinT = elapsed * 10.5;
    bobY = 0.1 + Math.abs(Math.sin(spinT)) * 0.16;
    bodyTiltX = Math.sin(spinT * 0.5) * 0.14;
    leftWingRotZ = -1.35;
    rightWingRotZ = 1.35;
    tailSpeed = 11;
    leftBrowRotZ = 0.22;
    rightBrowRotZ = -0.22;
    browLiftY = 0.035;
    cheekOpacity = 0.82;
    mouthOpen = 0.26;
  } else if (emote === 'cheer') {
    bobY = Math.abs(Math.sin(elapsed * 7.8)) * 0.14;
    headTiltZ = Math.sin(elapsed * 5.2) * 0.12;
    leftWingRotZ = -1.55 - Math.sin(elapsed * 11) * 0.3;
    rightWingRotZ = 1.55 + Math.sin(elapsed * 11) * 0.3;
    tailSpeed = 9.5;
    leftBrowRotZ = 0.22;
    rightBrowRotZ = -0.22;
    browLiftY = 0.04;
    cheekOpacity = 0.85;
    mouthOpen = 0.32;
  } else if (emote === 'nap') {
    const napCycle = (elapsed * 0.38) % 1;
    const droop =
      napCycle < 0.76
        ? 0.16 + (napCycle / 0.76) * 0.3
        : 0.46 - ((napCycle - 0.76) / 0.24) * 0.34;
    bobY = Math.sin(elapsed * 1.1) * 0.012;
    breathScale = 1 + Math.sin(elapsed * 1.35) * 0.036;
    bodyTiltX = 0.09;
    headTiltZ = 0.2 + Math.sin(elapsed * 0.75) * 0.04;
    extraHeadPitch = droop;
    leftWingRotZ = 0.06;
    rightWingRotZ = -0.06;
    tailSpeed = 0.45;
    cheekOpacity = 0.46;
  } else if (emote === 'sleepy') {
    const sleepyCycle = (elapsed * 0.32) % 1;
    const drowsyNod =
      sleepyCycle < 0.8
        ? 0.1 + (sleepyCycle / 0.8) * 0.22
        : 0.32 - ((sleepyCycle - 0.8) / 0.2) * 0.22;
    bobY = Math.sin(elapsed * 1.05) * 0.012;
    bodyTiltX = 0.08;
    headTiltZ = 0.1 + Math.sin(elapsed * 0.85) * 0.05;
    extraHeadPitch = drowsyNod;
    leftWingRotZ = 0.03;
    rightWingRotZ = -0.03;
    tailSpeed = 0.7;
    cheekOpacity = 0.24;
  }

  rig.scrollImpulseY = THREE.MathUtils.damp(rig.scrollImpulseY, 0, 7.5, dt);
  rig.scrollTiltX = THREE.MathUtils.damp(rig.scrollTiltX, 0, 8, dt);
  rig.scrollFlap = THREE.MathUtils.damp(rig.scrollFlap, 0, 8.5, dt);

  if (hovered && emote === 'idle') {
    bobY += 0.04;
    rightWingRotZ = 0.65 + Math.sin(elapsed * 7.5) * 0.24;
    headTiltZ += 0.08;
    cheekOpacity = 0.62;
  }

  if (rig.scrollFlap > 0.02 || rig.jumpY > 0.01) {
    const airStretch = THREE.MathUtils.clamp(rig.jumpY * 0.16, 0, 0.14);
    breathScale *= 1 - airStretch * 0.45;
    leftWingRotZ -= rig.scrollFlap * 0.68;
    rightWingRotZ += rig.scrollFlap * 0.68;
    bodyTiltX += rig.scrollTiltX;
    extraHeadPitch += rig.scrollTiltX * 0.45;
    cheekOpacity = Math.max(cheekOpacity, 0.58);
  }

  const totalY = Math.max(0, bobY + rig.jumpY);
  rig.actor.position.y = THREE.MathUtils.damp(rig.actor.position.y, totalY, 16, dt);
  rig.bodyGroup.scale.set(
    THREE.MathUtils.damp(rig.bodyGroup.scale.x, breathScale, 10, dt),
    THREE.MathUtils.damp(rig.bodyGroup.scale.y, 1 / Math.sqrt(breathScale), 10, dt),
    THREE.MathUtils.damp(rig.bodyGroup.scale.z, breathScale, 10, dt)
  );
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, bodyTiltX, 9, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, bodyTiltZ, 9, dt);

  const shadowScale = THREE.MathUtils.clamp(1 - totalY * 0.55, 0.55, 1.05);
  rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);

  const pointerScale =
    emote === 'nap' || emote === 'sleepy' ? 0.04 : emote === 'sulky' ? 0.15 : 1;
  const targetHeadYaw =
    THREE.MathUtils.clamp(pointerX * 0.42 * pointerScale, -0.45, 0.45) + extraHeadYaw;
  const targetHeadPitch =
    THREE.MathUtils.clamp(-pointerY * 0.24 * pointerScale, -0.25, 0.24) + extraHeadPitch;
  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadYaw, 9, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadPitch, 9, dt);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, headTiltZ, 9, dt);

  const baseBrowY =
    rig.companionType === 'owl'
      ? 0.195
      : rig.companionType === 'frog'
      ? 0.4
      : rig.companionType === 'bird' || rig.companionType === 'fish'
      ? 0.19
      : rig.companionType === 'fox'
      ? 0.21
      : 0.22;
  rig.leftBrow.rotation.z = THREE.MathUtils.damp(rig.leftBrow.rotation.z, leftBrowRotZ, 12, dt);
  rig.rightBrow.rotation.z = THREE.MathUtils.damp(rig.rightBrow.rotation.z, rightBrowRotZ, 12, dt);
  rig.leftBrow.position.y = THREE.MathUtils.damp(rig.leftBrow.position.y, baseBrowY + browLiftY, 12, dt);
  rig.rightBrow.position.y = THREE.MathUtils.damp(rig.rightBrow.position.y, baseBrowY + browLiftY, 12, dt);

  const cheekMat = rig.leftCheek.material as THREE.MeshStandardMaterial;
  cheekMat.opacity = THREE.MathUtils.damp(cheekMat.opacity, cheekOpacity, 10, dt);
  cheekMat.color.lerp(sulkyCheeks ? _cheekSulkyColor : _cheekHappyColor, Math.min(1, dt * 8));

  rig.mouthPivot.rotation.x = THREE.MathUtils.damp(rig.mouthPivot.rotation.x, mouthOpen, 18, dt);

  // Species personality accents on limb/swim wave
  if (rig.companionType === 'fish' && emote === 'idle') {
    bodyTiltZ += Math.sin(elapsed * 2.2) * 0.045;
    leftWingRotZ -= Math.sin(elapsed * 3.4) * 0.14;
    rightWingRotZ += Math.sin(elapsed * 3.4) * 0.14;
  } else if (rig.companionType === 'bird' && (emote === 'happy' || emote === 'sing')) {
    leftWingRotZ -= Math.sin(elapsed * 12) * 0.16;
    rightWingRotZ += Math.sin(elapsed * 12) * 0.16;
  }

  rig.leftLimbPivot.rotation.z = THREE.MathUtils.damp(rig.leftLimbPivot.rotation.z, leftWingRotZ, 11, dt);
  rig.rightLimbPivot.rotation.z = THREE.MathUtils.damp(rig.rightLimbPivot.rotation.z, rightWingRotZ, 11, dt);
  rig.leftLimbPivot.rotation.x = THREE.MathUtils.damp(rig.leftLimbPivot.rotation.x, leftWingRotX, 11, dt);
  rig.rightLimbPivot.rotation.x = THREE.MathUtils.damp(rig.rightLimbPivot.rotation.x, rightWingRotX, 11, dt);

  if (rig.tailPivot) {
    const tailAmp = rig.companionType === 'fish' ? 0.42 : 0.3;
    rig.tailPivot.rotation.y = Math.sin(elapsed * tailSpeed) * tailAmp;
  }

  if (rig.haloGroup) {
    const baseHaloY =
      rig.companionType === 'owl'
        ? 1.94
        : rig.companionType === 'bird'
        ? 1.85
        : rig.companionType === 'frog'
        ? 1.78
        : rig.companionType === 'fish'
        ? 1.86
        : 1.92;
    rig.haloGroup.rotation.y += dt * 1.1;
    rig.haloGroup.position.y = baseHaloY + Math.sin(elapsed * 3) * 0.03;
  }

  const showStars =
    emote === 'celebrate' ||
    emote === 'dance' ||
    emote === 'cheer' ||
    emote === 'spin_flip' ||
    rig.jumpY > 0.08;
  rig.starBurstGroup.visible = showStars;
  if (showStars) {
    rig.starBurstGroup.rotation.y += dt * 2.8;
    const s = 0.85 + Math.sin(elapsed * 8) * 0.15;
    rig.starBurstGroup.scale.setScalar(s);
  }

  rig.sulkyCloudGroup.visible = emote === 'sulky';
  if (emote === 'sulky') {
    const baseSulkyY =
      rig.companionType === 'owl' ? 1.82 : rig.companionType === 'frog' ? 1.68 : 1.8;
    rig.sulkyCloudGroup.position.y = baseSulkyY + Math.sin(elapsed * 5.2) * 0.04;
    const pulse = 0.96 + Math.sin(elapsed * 6.5) * 0.07;
    rig.sulkyCloudGroup.scale.setScalar(pulse);
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) textures.add(std.map);
        if (std.roughnessMap) textures.add(std.roughnessMap);
        if (std.metalnessMap) textures.add(std.metalnessMap);
        if (std.normalMap) textures.add(std.normalMap);
        if (std.bumpMap) textures.add(std.bumpMap);
        if (std.emissiveMap) textures.add(std.emissiveMap);
        if (std.alphaMap) textures.add(std.alphaMap);
        if (std.aoMap) textures.add(std.aoMap);
        if (std.displacementMap) textures.add(std.displacementMap);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}
