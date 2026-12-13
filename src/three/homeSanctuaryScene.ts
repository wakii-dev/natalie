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

export interface StudySanctuaryWorld {
  worldGroup: THREE.Group;
  skyDomeMat: THREE.ShaderMaterial;
  sunGroup: THREE.Group;
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  bounceLight: THREE.DirectionalLight;
  rig: Companion3DRig;
  sanctuaryRing: THREE.Mesh;
  pondWaterDisc: THREE.Mesh;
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
  fog: THREE.Color;
  keyColor: THREE.Color;
  keyIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
}

const SKY_PALETTES: Record<SanctuarySkyMood, SkyPalette> = {
  day: {
    top: new THREE.Color(0x38bdf8),
    horizon: new THREE.Color(0xf0f9ff),
    bottom: new THREE.Color(0xfffbeb),
    fog: new THREE.Color(0xeef8ff),
    keyColor: new THREE.Color(0xfff8e7),
    keyIntensity: 2.55,
    hemiSky: new THREE.Color(0xe0f2fe),
    hemiGround: new THREE.Color(0xd9f99d),
    hemiIntensity: 1.25,
  },
  celebrate: {
    top: new THREE.Color(0x0ea5e9),
    horizon: new THREE.Color(0xfef9c3),
    bottom: new THREE.Color(0xfffbeb),
    fog: new THREE.Color(0xf4fbff),
    keyColor: new THREE.Color(0xfff4cf),
    keyIntensity: 2.75,
    hemiSky: new THREE.Color(0xe0f2fe),
    hemiGround: new THREE.Color(0xecfccb),
    hemiIntensity: 1.32,
  },
  nap: {
    top: new THREE.Color(0x4f46e5),
    horizon: new THREE.Color(0xd8b4fe),
    bottom: new THREE.Color(0xfde68a),
    fog: new THREE.Color(0xddd6fe),
    keyColor: new THREE.Color(0xfef3c7),
    keyIntensity: 1.85,
    hemiSky: new THREE.Color(0xc7d2fe),
    hemiGround: new THREE.Color(0xbbe0c0),
    hemiIntensity: 1.05,
  },
  sulky: {
    top: new THREE.Color(0x60a5fa),
    horizon: new THREE.Color(0xe0f2fe),
    bottom: new THREE.Color(0xf8fafc),
    fog: new THREE.Color(0xe0f2fe),
    keyColor: new THREE.Color(0xf8fafc),
    keyIntensity: 2.05,
    hemiSky: new THREE.Color(0xdbeafe),
    hemiGround: new THREE.Color(0xcbe6c4),
    hemiIntensity: 1.12,
  },
};

function groundHeightAt(x: number, z: number): number {
  const distSq = x * x + z * z;
  if (distSq < 1.35 * 1.35) return ISLAND_CENTER_Y;
  return 0.02;
}

function createMeadowGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#8CE06C');
    grad.addColorStop(0.65, '#72CF62');
    grad.addColorStop(1, '#5BB851');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 950; i += 1) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
      const px = Math.abs(x) * size;
      const py = Math.abs(y) * size;
      ctx.fillStyle =
        i % 3 === 0
          ? 'rgba(190, 242, 100, 0.28)'
          : i % 3 === 1
          ? 'rgba(52, 168, 83, 0.18)'
          : 'rgba(254, 240, 138, 0.16)';
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 5), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createCarvedStoneTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 3;
    for (let r = 0; r <= 4; r += 1) {
      const y = r * 64;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    for (let r = 0; r < 4; r += 1) {
      const offset = r % 2 === 0 ? 0 : 32;
      for (let c = 0; c < 4; c += 1) {
        const x = c * 64 + offset;
        ctx.beginPath();
        ctx.moveTo(x, r * 64);
        ctx.lineTo(x, (r + 1) * 64);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 220; i += 1) {
      const px = (i * 53) % size;
      const py = (i * 97) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(226, 232, 240, 0.35)' : 'rgba(255, 255, 255, 0.5)';
      ctx.fillRect(px, py, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createWarmTimberTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#C97B36';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.25)';
    ctx.lineWidth = 2.5;
    for (let y = 8; y < size; y += 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y + 4, size * 0.65, y - 4, size, y + 1);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.16)';
    ctx.lineWidth = 1.5;
    for (let y = 14; y < size; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createWaterRippleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#67E8F9');
    grad.addColorStop(0.6, '#22D3EE');
    grad.addColorStop(1, '#0EA5E9');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 3;
    for (let r = 24; r <= 112; r += 26) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, r, 0.15 * Math.PI, 1.45 * Math.PI);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
}

function createSkyDome(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.SphereGeometry(32, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: SKY_PALETTES.day.top.clone() },
      uHorizonColor: { value: SKY_PALETTES.day.horizon.clone() },
      uBottomColor: { value: SKY_PALETTES.day.bottom.clone() },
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
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.62))
          : mix(uHorizonColor, uBottomColor, pow(clamp(-h, 0.0, 1.0), 0.72));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

function createRadiantSun(): THREE.Group {
  const sunGroup = new THREE.Group();
  sunGroup.position.set(8.5, 9.2, -14.5);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 24, 18),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false })
  );
  sunGroup.add(core);

  const innerHalo = new THREE.Mesh(
    new THREE.CircleGeometry(2.1, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      fog: false,
    })
  );
  sunGroup.add(innerHalo);

  const outerHalo = new THREE.Mesh(
    new THREE.CircleGeometry(3.4, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      fog: false,
    })
  );
  outerHalo.position.z = -0.05;
  sunGroup.add(outerHalo);

  return sunGroup;
}

function createMeadowTree(scale = 1, seed = 0, timberTex?: THREE.CanvasTexture): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xb0733a,
    map: timberTex,
    roughness: 0.82,
    metalness: 0.02,
  });
  const foliageDeep = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x22c55e : 0x16a34a,
    roughness: 0.72,
    metalness: 0.0,
  });
  const foliageMid = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0x4ade80 : 0x34d399,
    roughness: 0.68,
    metalness: 0.0,
  });
  const foliageSun = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0xa3e635 : 0x86efac,
    roughness: 0.65,
    metalness: 0.0,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? 0xfda4af : 0xfde047,
    roughness: 0.45,
    metalness: 0.0,
  });
  const borderStoneMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.68,
    metalness: 0.04,
  });

  // Stone planter ring at base
  const planterRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.045, 8, 16),
    borderStoneMat
  );
  planterRing.rotation.x = Math.PI / 2;
  planterRing.position.y = 0.02;
  tree.add(planterRing);

  // Flared Sculpted Trunk via LatheGeometry
  const trunkPts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.22, 0.03),
    new THREE.Vector2(0.14, 0.25),
    new THREE.Vector2(0.11, 0.68),
    new THREE.Vector2(0.08, 0.96),
    new THREE.Vector2(0.01, 1.0),
  ];
  const trunk = new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 14), trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  // Sculpted side boughs
  const limbGeo = new THREE.CylinderGeometry(0.038, 0.065, 0.46, 8);
  const limbA = new THREE.Mesh(limbGeo, trunkMat);
  limbA.position.set(-0.18, 0.72, 0.06);
  limbA.rotation.z = 0.68;
  limbA.castShadow = true;
  tree.add(limbA);

  const limbB = new THREE.Mesh(limbGeo, trunkMat);
  limbB.position.set(0.2, 0.76, -0.06);
  limbB.rotation.z = -0.64;
  limbB.castShadow = true;
  tree.add(limbB);

  // Layered multi-tone sunlit canopy puffs
  const puffs: Array<[number, number, number, number, THREE.MeshStandardMaterial]> = [
    [0, 1.06, 0, 0.42, foliageDeep],
    [-0.3, 0.9, 0.14, 0.3, foliageMid],
    [0.32, 0.92, -0.1, 0.31, foliageMid],
    [-0.14, 1.04, -0.24, 0.27, foliageDeep],
    [0.14, 1.08, 0.22, 0.26, foliageMid],
    [0.02, 1.32, 0.04, 0.28, foliageSun],
    [-0.16, 1.24, 0.12, 0.2, foliageSun],
  ];
  for (const [px, py, pz, pr, mat] of puffs) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, 2), mat);
    crown.position.set(px, py, pz);
    crown.scale.set(1.06, 0.9, 1.04);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tree.add(crown);
  }

  // Cheerful Tree Blossoms
  const blossomGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const blossomOffsets: Array<[number, number, number]> = [
    [-0.32, 0.94, 0.26],
    [0.24, 1.16, 0.26],
    [0.36, 0.88, 0.12],
    [-0.08, 1.34, 0.22],
  ];
  for (const [bx, by, bz] of blossomOffsets) {
    const b = new THREE.Mesh(blossomGeo, blossomMat);
    b.position.set(bx, by, bz);
    tree.add(b);
  }

  tree.scale.setScalar(scale);
  return tree;
}

function createCloudCluster(scale = 1): THREE.Group {
  const cloud = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfffef7,
    emissiveIntensity: 0.12,
    roughness: 0.88,
    metalness: 0.0,
    transparent: true,
    opacity: 0.95,
  });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    roughness: 0.92,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });
  const parts: Array<[number, number, number, number, boolean]> = [
    [0, 0.06, 0, 0.48, true],
    [-0.42, -0.04, 0.05, 0.36, false],
    [0.44, -0.02, -0.03, 0.38, false],
    [-0.18, 0.18, 0.08, 0.32, true],
    [0.22, 0.2, -0.04, 0.34, true],
    [-0.68, -0.1, -0.02, 0.24, false],
    [0.72, -0.08, 0.04, 0.25, false],
  ];
  for (const [x, y, z, r, isTop] of parts) {
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 2),
      isTop ? topMat : baseMat
    );
    puff.position.set(x, y, z);
    puff.scale.set(1.22, 0.78, 0.92);
    cloud.add(puff);
  }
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

function createLanternBollard(
  stoneMat: THREE.Material,
  brassMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const bollard = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.08, 8), stoneMat);
  base.position.y = 0.04;
  bollard.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.18, 8), stoneMat);
  shaft.position.y = 0.17;
  bollard.add(shaft);

  const glassCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), glowMat);
  glassCore.position.y = 0.3;
  bollard.add(glassCore);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.08, 8), brassMat);
  cap.position.y = 0.39;
  bollard.add(cap);

  return bollard;
}

function buildSunlitPond(
  waterTex: THREE.CanvasTexture,
  timberMat: THREE.Material
): { group: THREE.Group; waterDisc: THREE.Mesh } {
  const pond = new THREE.Group();
  pond.position.set(0.92, 0.028, 1.88);

  const cobbleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.72,
    metalness: 0.04,
  });
  const cobbleWarmMat = new THREE.MeshStandardMaterial({
    color: 0xf1e9da,
    roughness: 0.75,
    metalness: 0.03,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    map: waterTex,
    color: 0x67e8f9,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.14,
    roughness: 0.08,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const lilyMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    roughness: 0.65,
  });
  const lotusMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    roughness: 0.4,
  });

  // Water basin surface
  const waterDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.025, 28), waterMat);
  waterDisc.scale.set(1.22, 1, 0.84);
  waterDisc.receiveShadow = true;
  pond.add(waterDisc);

  // River cobble stones edging the pond
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const rx = Math.cos(a) * 0.96;
    const rz = Math.sin(a) * 0.66;
    const cobble = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.11 + (i % 3) * 0.022, 1),
      i % 2 === 0 ? cobbleMat : cobbleWarmMat
    );
    cobble.position.set(rx, 0.035, rz);
    cobble.scale.set(1.15, 0.62, 0.95);
    cobble.rotation.y = a;
    cobble.castShadow = true;
    cobble.receiveShadow = true;
    pond.add(cobble);
  }

  // Lily pads & blooming lotus
  const padGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.015, 16, 1, false, 0, Math.PI * 1.78);
  const padA = new THREE.Mesh(padGeo, lilyMat);
  padA.position.set(-0.28, 0.022, -0.14);
  padA.rotation.y = 0.6;
  pond.add(padA);

  const padB = new THREE.Mesh(padGeo, lilyMat);
  padB.scale.setScalar(0.8);
  padB.position.set(0.32, 0.022, 0.12);
  padB.rotation.y = -1.2;
  pond.add(padB);

  const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.08, 7), lotusMat);
  lotus.position.set(-0.27, 0.06, -0.14);
  lotus.rotation.x = Math.PI;
  pond.add(lotus);

  // Miniature wooden footbridge spanning edge of pond
  const bridge = new THREE.Group();
  bridge.position.set(0.05, 0.07, 0.36);
  bridge.rotation.y = -0.3;
  for (let p = -2; p <= 2; p += 1) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.026, 0.38), timberMat);
    plank.position.set(p * 0.125, Math.cos(p * 0.42) * 0.04, 0);
    plank.rotation.z = -p * 0.09;
    plank.castShadow = true;
    bridge.add(plank);
  }
  for (const sx of [-0.26, 0.26]) {
    for (const sz of [-0.17, 0.17]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.18, 8), timberMat);
      post.position.set(sx, 0.08, sz);
      bridge.add(post);
    }
  }
  pond.add(bridge);

  return { group: pond, waterDisc };
}

function buildIslandPlateau(
  maxAnisotropy: number,
  softwareGl: boolean
): { group: THREE.Group; pondWaterDisc: THREE.Mesh } {
  const island = new THREE.Group();

  const grassTex = createMeadowGrassTexture(maxAnisotropy);
  const stoneTex = createCarvedStoneTexture(maxAnisotropy);
  const timberTex = createWarmTimberTexture(maxAnisotropy);
  const waterTex = createWaterRippleTexture(maxAnisotropy);

  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.82,
    metalness: 0.02,
  });
  const grassEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x4cc362,
    roughness: 0.85,
    metalness: 0.02,
  });
  const soilUpperMat = new THREE.MeshStandardMaterial({
    color: 0xb0865c,
    roughness: 0.88,
    metalness: 0.02,
  });
  const rockMidMat = new THREE.MeshStandardMaterial({
    color: 0x947961,
    roughness: 0.9,
    metalness: 0.04,
  });
  const rockCrystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.28,
    roughness: 0.2,
    metalness: 0.1,
    clearcoat: 0.85,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xf8fafc,
    roughness: 0.62,
    metalness: 0.05,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.52,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    roughness: 0.22,
    metalness: 0.85,
    clearcoat: 0.4,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: timberTex,
    roughness: 0.68,
    metalness: 0.04,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    roughness: 0.78,
  });

  // Main meadow plateau disc
  const meadowTop = new THREE.Mesh(new THREE.CylinderGeometry(4.55, 4.38, 0.34, 40), grassMat);
  meadowTop.position.y = -0.15;
  meadowTop.receiveShadow = true;
  island.add(meadowTop);

  // Secondary sunlit garden knoll at back-right
  const knoll = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.2, 24), grassMat);
  knoll.position.set(1.65, 0.06, -2.55);
  knoll.receiveShadow = true;
  island.add(knoll);

  // Lush moss rim collar
  const meadowRim = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.14, 10, 44), grassEdgeMat);
  meadowRim.rotation.x = Math.PI / 2;
  meadowRim.position.y = -0.05;
  meadowRim.receiveShadow = true;
  island.add(meadowRim);

  // Sculpted multi-tier rocky underside + floating bedrock crystals + hanging vines
  const earthBand = new THREE.Mesh(new THREE.CylinderGeometry(4.32, 3.35, 0.76, 20), soilUpperMat);
  earthBand.position.y = -0.68;
  island.add(earthBand);

  const lowerStrata = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 1.9, 0.9, 14), rockMidMat);
  lowerStrata.position.y = -1.46;
  island.add(lowerStrata);

  const bedrockTip = new THREE.Mesh(new THREE.ConeGeometry(1.88, 1.35, 10), rockMidMat);
  bedrockTip.rotation.x = Math.PI;
  bedrockTip.position.y = -2.56;
  island.add(bedrockTip);

  // Underside energy crystals & hanging vines around outer rim
  const crystalGeo = new THREE.OctahedronGeometry(0.24, 0);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const spire = new THREE.Mesh(crystalGeo, rockCrystalMat);
    spire.scale.set(0.65, 1.85, 0.65);
    spire.position.set(Math.cos(a) * 2.5, -1.55 - (i % 2) * 0.25, Math.sin(a) * 2.5);
    spire.rotation.set(Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3);
    island.add(spire);

    const vineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 4.28, -0.08, Math.sin(a) * 4.28),
      new THREE.Vector3(Math.cos(a) * 4.35, -0.55, Math.sin(a) * 4.35),
      new THREE.Vector3(Math.cos(a) * 4.18, -1.08 - (i % 2) * 0.28, Math.sin(a) * 4.18),
    ]);
    const vine = new THREE.Mesh(new THREE.TubeGeometry(vineCurve, 10, 0.032, 6, false), vineMat);
    island.add(vine);
  }

  // Carved 3-tier Octagonal Central Sanctuary Dais + Brushed Gold Compass Ring
  const daisStep1 = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.54, 0.1, 8), stoneTrimMat);
  daisStep1.position.y = 0.01;
  daisStep1.receiveShadow = true;
  island.add(daisStep1);

  const daisStep2 = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.3, 0.08, 16), stoneMat);
  daisStep2.position.y = 0.06;
  daisStep2.receiveShadow = true;
  island.add(daisStep2);

  const daisGoldInlay = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.022, 8, 36), brassMat);
  daisGoldInlay.rotation.x = Math.PI / 2;
  daisGoldInlay.position.y = 0.105;
  island.add(daisGoldInlay);

  // 4 Miniature Stone & Brass Lantern Bollards framing the central dais
  const bollardAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (const ang of bollardAngles) {
    const bollard = createLanternBollard(stoneMat, brassMat, warmGlowMat);
    bollard.position.set(Math.cos(ang) * 1.32, 0.04, Math.sin(ang) * 1.32);
    island.add(bollard);
  }

  // Beveled Flagstone Stepping Slabs (ExtrudeGeometry) to the 4 portals
  const slabGeo = new THREE.ExtrudeGeometry(createBeveledSteppingStoneShape(), {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  slabGeo.rotateX(Math.PI / 2);

  for (const portal of SANCTUARY_PORTALS) {
    const dir = new THREE.Vector2(portal.worldPos.x, portal.worldPos.z);
    const len = dir.length();
    dir.normalize();
    const steps = 3;
    for (let s = 1; s <= steps; s += 1) {
      const dist = 1.38 + ((len - 1.72) * s) / (steps + 0.3);
      const paver = new THREE.Mesh(slabGeo, stoneMat);
      paver.position.set(dir.x * dist, 0.045, dir.y * dist);
      paver.rotation.y = Math.atan2(dir.x, dir.y) + (s % 2 === 0 ? 0.16 : -0.14);
      paver.scale.setScalar(1.02 - s * 0.06);
      paver.receiveShadow = true;
      island.add(paver);
    }
  }

  // Sunlit Turquoise Reflecting Pond + Footbridge
  const { group: pondGroup, waterDisc: pondWaterDisc } = buildSunlitPond(waterTex, timberMat);
  island.add(pondGroup);

  // Sculpted Multi-Branch Stylized Trees framing the meadow
  const treePlacements: Array<[number, number, number, number]> = [
    [-3.45, -2.2, 0.96, 0],
    [-0.1, -3.65, 1.12, 1],
    [3.35, -2.25, 0.92, 2],
    [1.82, -3.05, 0.72, 3],
  ];
  for (const [tx, tz, scale, seed] of treePlacements) {
    const tree = createMeadowTree(scale, seed, timberTex);
    tree.position.set(tx, groundHeightAt(tx, tz) + (tx > 1.2 && tz < -2.1 ? 0.12 : 0), tz);
    island.add(tree);
  }

  // Instanced Grass Tufts across the meadow (1 draw call, per-instance sunlit tint)
  const grassBladeGeo = new THREE.ConeGeometry(0.04, 0.18, 5);
  grassBladeGeo.translate(0, 0.09, 0);
  const grassBladeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.0,
  });
  const grassCount = 84;
  const grassInst = new THREE.InstancedMesh(grassBladeGeo, grassBladeMat, grassCount);
  const dummy = new THREE.Object3D();
  const bladeColor = new THREE.Color();
  const bladePalette = [0x4ade80, 0x84cc16, 0x22c55e, 0xa3e635];
  for (let i = 0; i < grassCount; i += 1) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const rad = 1.65 + ((i * 37) % 100) / 100 * 2.55;
    const gx = Math.cos(ang) * rad;
    const gz = Math.sin(ang) * rad;
    dummy.position.set(gx, 0.015, gz);
    dummy.rotation.set((i % 3 - 1) * 0.12, ang, ((i + 1) % 3 - 1) * 0.12);
    const s = 0.85 + (i % 5) * 0.12;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    bladeColor.setHex(bladePalette[i % bladePalette.length]);
    grassInst.setColorAt(i, bladeColor);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  if (!softwareGl) grassInst.receiveShadow = true;
  island.add(grassInst);

  // Instanced Wildflower Blossoms around meadow perimeter & trees (1 draw call)
  const flowerGeo = new THREE.DodecahedronGeometry(0.068, 0);
  const flowerMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfffbeb,
    emissiveIntensity: 0.08,
    roughness: 0.42,
  });
  const flowerCount = 26;
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const flowerPalette = [0xfde047, 0xf472b6, 0x38bdf8, 0xfb923c, 0xc084fc];
  for (let i = 0; i < flowerCount; i += 1) {
    const ang = (i * 1.93 + 0.4) % (Math.PI * 2);
    const rad = 2.0 + ((i * 53) % 100) / 100 * 2.15;
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    dummy.position.set(fx, 0.11, fz);
    dummy.rotation.set(0.2, ang, 0.1);
    const fs = 0.85 + (i % 4) * 0.14;
    dummy.scale.set(fs, fs * 0.72, fs);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(i, dummy.matrix);
    bladeColor.setHex(flowerPalette[i % flowerPalette.length]);
    flowerInst.setColorAt(i, bladeColor);
  }
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.computeBoundingSphere();
  island.add(flowerInst);

  return { group: island, pondWaterDisc };
}

function createTurnedDeskLeg(woodMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const leg = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.045, 0.02),
    new THREE.Vector2(0.028, 0.12),
    new THREE.Vector2(0.048, 0.28),
    new THREE.Vector2(0.032, 0.44),
    new THREE.Vector2(0.045, 0.56),
    new THREE.Vector2(0.01, 0.58),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), woodMat);
  shaft.castShadow = true;
  leg.add(shaft);

  const brassFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.04, 12), brassMat);
  brassFoot.position.y = 0.02;
  leg.add(brassFoot);

  return leg;
}

function buildCozyStudyDesk(maxAnisotropy: number): {
  group: THREE.Group;
  floatingBookGroup: THREE.Group;
  deskArmillary: THREE.Group;
  lanternOrb: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.set(-1.28, 0.02, -2.02);
  group.rotation.y = 0.4;

  const timberTex = createWarmTimberTexture(maxAnisotropy);
  const woodMat = new THREE.MeshStandardMaterial({
    map: timberTex,
    color: 0xd98a42,
    roughness: 0.62,
    metalness: 0.04,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.68,
    metalness: 0.04,
  });
  const warmClothMat = new THREE.MeshStandardMaterial({
    color: 0xfffbeb,
    roughness: 0.78,
  });
  const blotterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.72,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    roughness: 0.2,
    metalness: 0.88,
    clearcoat: 0.45,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.72,
  });

  // 4 Turned Oak Desk Legs
  for (const lx of [-0.36, 0.36]) {
    for (const lz of [-0.2, 0.2]) {
      const leg = createTurnedDeskLeg(woodDarkMat, brassMat);
      leg.position.set(lx, 0, lz);
      group.add(leg);
    }
  }

  // Drawer Apron + Brass Pulls
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.13, 0.44), woodDarkMat);
  apron.position.set(0, 0.51, 0);
  apron.castShadow = true;
  group.add(apron);

  for (const dx of [-0.19, 0.19]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), brassMat);
    knob.position.set(dx, 0.51, 0.23);
    group.add(knob);
  }

  // Beveled Desktop + Sky-Blue Desk Blotter
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.54), woodMat);
  tabletop.position.set(0, 0.6, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  group.add(tabletop);

  const blotter = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.012, 0.34), blotterMat);
  blotter.position.set(-0.08, 0.635, 0.02);
  blotter.receiveShadow = true;
  group.add(blotter);

  // Stacked Leather-Bound Tomes on left side
  const tomeColors = [0xdc2626, 0x059669, 0x7c3aed];
  for (let i = 0; i < 3; i += 1) {
    const tome = new THREE.Group();
    tome.position.set(-0.33, 0.655 + i * 0.046, -0.06);
    tome.rotation.y = (i - 1) * 0.18;
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.042, 0.24),
      new THREE.MeshStandardMaterial({ color: tomeColors[i], roughness: 0.54 })
    );
    cover.castShadow = true;
    tome.add(cover);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.032, 0.22), warmClothMat);
    pages.position.x = 0.008;
    tome.add(pages);
    group.add(tome);
  }

  // Floating Illuminated Open Storybook above Desk
  const floatingBookGroup = new THREE.Group();
  floatingBookGroup.position.set(-0.04, 0.8, 0.02);
  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.42,
    clearcoat: 0.4,
  });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.28), coverMat);
  cover.castShadow = true;
  floatingBookGroup.add(cover);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.28, 10), brassMat);
  spine.rotation.x = Math.PI / 2;
  spine.position.y = 0.005;
  floatingBookGroup.add(spine);

  const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.035, 0.24), warmClothMat);
  leftPage.position.set(-0.088, 0.024, 0);
  leftPage.rotation.z = 0.1;
  floatingBookGroup.add(leftPage);

  const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.035, 0.24), warmClothMat);
  rightPage.position.set(0.088, 0.024, 0);
  rightPage.rotation.z = -0.1;
  floatingBookGroup.add(rightPage);

  const bookmark = new THREE.Mesh(
    new THREE.BoxGeometry(0.022, 0.008, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 })
  );
  bookmark.position.set(0.03, 0.038, 0.12);
  bookmark.rotation.x = 0.35;
  floatingBookGroup.add(bookmark);
  group.add(floatingBookGroup);

  // Mini Rotating Brass Armillary Globe on right corner of desk
  const deskArmillary = new THREE.Group();
  deskArmillary.position.set(0.32, 0.77, -0.04);
  const standPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.058, 0.1, 12), brassMat);
  standPedestal.position.set(0.32, 0.68, -0.04);
  group.add(standPedestal);

  const globeCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 14, 12),
    new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.2, clearcoat: 0.9 })
  );
  deskArmillary.add(globeCore);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.01, 8, 22), brassMat);
  ringA.rotation.x = Math.PI / 3;
  deskArmillary.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.009, 8, 22), brassMat);
  ringB.rotation.y = Math.PI / 4;
  deskArmillary.add(ringB);
  group.add(deskArmillary);

  // Brass Inkwell + Curved Feather Quill
  const inkwell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.055, 10), brassMat);
  inkwell.position.set(0.24, 0.655, 0.16);
  group.add(inkwell);

  const quillCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.67, 0.16),
    new THREE.Vector3(0.27, 0.76, 0.15),
    new THREE.Vector3(0.32, 0.84, 0.12),
  ]);
  const quill = new THREE.Mesh(
    new THREE.TubeGeometry(quillCurve, 8, 0.01, 6, false),
    warmClothMat
  );
  group.add(quill);

  // Sculpted Gooseneck Study Post Lantern beside desk
  const lanternFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.12, 10), ironMat);
  lanternFoot.position.set(0.58, 0.06, -0.12);
  lanternFoot.castShadow = true;
  group.add(lanternFoot);

  const postCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.58, 0.1, -0.12),
    new THREE.Vector3(0.58, 0.92, -0.12),
    new THREE.Vector3(0.56, 1.12, -0.05),
    new THREE.Vector3(0.47, 1.12, 0.02),
  ]);
  const postTube = new THREE.Mesh(new THREE.TubeGeometry(postCurve, 16, 0.026, 8, false), ironMat);
  postTube.castShadow = true;
  group.add(postTube);

  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.11, 6), brassMat);
  lanternCap.position.set(0.47, 1.07, 0.02);
  group.add(lanternCap);

  const lanternOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095, 1),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.05,
      roughness: 0.15,
    })
  );
  lanternOrb.position.set(0.47, 0.96, 0.02);
  group.add(lanternOrb);

  return { group, floatingBookGroup, deskArmillary, lanternOrb };
}

function createPedimentArchGeometry(radius = 0.34, thickness = 0.09): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius + thickness, 0, Math.PI, false);
  shape.absarc(0, 0, radius, Math.PI, 0, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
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
  stoneTex: THREE.CanvasTexture,
  timberTex: THREE.CanvasTexture
): SanctuaryPortalNode {
  const group = new THREE.Group();
  group.position.copy(meta.worldPos);
  group.lookAt(0, meta.worldPos.y, 1.8);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    color: 0xf8fafc,
    roughness: 0.56,
    metalness: 0.06,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.48,
    metalness: 0.08,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: timberTex,
    color: 0xc97b36,
    roughness: 0.62,
    metalness: 0.04,
  });
  const accentColor = new THREE.Color(meta.accentHex);
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.88,
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    roughness: 0.2,
    metalness: 0.86,
    clearcoat: 0.45,
  });

  // 2-stepped architectural plinth
  const plinthOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.1, 8), stoneTrimMat);
  plinthOuter.position.y = 0.05;
  plinthOuter.castShadow = true;
  plinthOuter.receiveShadow = true;
  group.add(plinthOuter);

  const plinthInner = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.09, 16), stoneMat);
  plinthInner.position.y = 0.13;
  plinthInner.castShadow = true;
  plinthInner.receiveShadow = true;
  group.add(plinthInner);

  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.64, 32),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    })
  );
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.018;
  group.add(ringMesh);

  let floatingPart: THREE.Object3D;
  let baseFloatY = 0.85;

  if (meta.id === 'classroom') {
    // Classical Study Pavilion Archway: fluted pillars, capitals, beveled pediment, twin gyro prism
    for (const sx of [-0.31, 0.31]) {
      const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.17), stoneTrimMat);
      colBase.position.set(sx, 0.21, 0);
      group.add(colBase);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.84, 10), stoneMat);
      pillar.position.set(sx, 0.66, 0);
      pillar.castShadow = true;
      group.add(pillar);

      const capital = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.068, 0.08, 8), goldMat);
      capital.position.set(sx, 1.1, 0);
      group.add(capital);
    }

    const archMesh = new THREE.Mesh(createPedimentArchGeometry(0.26, 0.09), accentMat);
    archMesh.position.set(0, 1.24, 0);
    archMesh.castShadow = true;
    group.add(archMesh);

    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), goldMat);
    keystone.position.set(0, 1.46, 0.06);
    group.add(keystone);

    const emblemGroup = new THREE.Group();
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), accentMat);
    crystal.scale.set(0.88, 1.28, 0.58);
    emblemGroup.add(crystal);

    const gyroA = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 28), goldMat);
    gyroA.rotation.x = Math.PI / 3;
    emblemGroup.add(gyroA);

    const gyroB = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.014, 8, 24), stoneTrimMat);
    gyroB.rotation.y = Math.PI / 3;
    emblemGroup.add(gyroB);

    baseFloatY = 0.78;
    emblemGroup.position.y = baseFloatY;
    group.add(emblemGroup);
    floatingPart = emblemGroup;
  } else if (meta.id === 'grammar') {
    // Emerald Library Spire: octagonal stone tower, arched book nook, peaked shingled roof + astrolabe crystal
    const towerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.34, 0.62, 8), stoneMat);
    towerBody.position.y = 0.48;
    towerBody.castShadow = true;
    group.add(towerBody);

    const timberCornice = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.31, 0.08, 8), woodMat);
    timberCornice.position.y = 0.81;
    group.add(timberCornice);

    // Recessed book niche + mini colorful tomes
    const nicheFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.08), woodMat);
    nicheFrame.position.set(0, 0.46, 0.28);
    group.add(nicheFrame);

    const miniBookColors = [0x059669, 0xf59e0b, 0x0284c7, 0xe11d48];
    for (let b = 0; b < 4; b += 1) {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, 0.16, 0.07),
        new THREE.MeshStandardMaterial({ color: miniBookColors[b], roughness: 0.45 })
      );
      book.position.set(-0.078 + b * 0.052, 0.44, 0.31);
      group.add(book);
    }

    // Peaked Emerald Spire Roof
    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.42, 8), accentMat);
    spireRoof.position.y = 1.05;
    spireRoof.castShadow = true;
    group.add(spireRoof);

    const roofCollar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 8, 24), goldMat);
    roofCollar.rotation.x = Math.PI / 2;
    roofCollar.position.y = 0.86;
    group.add(roofCollar);

    const gemGroup = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), accentMat);
    gemGroup.add(gem);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 24), goldMat);
    halo.rotation.x = Math.PI / 2.3;
    gemGroup.add(halo);
    baseFloatY = 1.42;
    gemGroup.position.y = baseFloatY;
    group.add(gemGroup);
    floatingPart = gemGroup;
  } else if (meta.id === 'games') {
    // Detailed Arcade Cabinet & Trophy Kiosk: beveled cabinet, glowing CRT screen, joystick, buttons, crown trophy
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.4), woodMat);
    cabinet.position.y = 0.45;
    cabinet.castShadow = true;
    group.add(cabinet);

    const sideTrimGeo = new THREE.BoxGeometry(0.04, 0.62, 0.44);
    for (const sx of [-0.26, 0.26]) {
      const trim = new THREE.Mesh(sideTrimGeo, accentMat);
      trim.position.set(sx, 0.48, 0);
      group.add(trim);
    }

    // Glowing Arcade Screen + Bezel
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.25, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.95,
        roughness: 0.15,
      })
    );
    screen.position.set(0, 0.54, 0.19);
    screen.rotation.x = -0.14;
    group.add(screen);

    // Control deck + Joystick + Arcade Buttons
    const controlDeck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.22), stoneTrimMat);
    controlDeck.position.set(0, 0.36, 0.24);
    controlDeck.rotation.x = 0.15;
    group.add(controlDeck);

    const stickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), goldMat);
    stickShaft.position.set(-0.11, 0.43, 0.26);
    group.add(stickShaft);
    const stickBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25 })
    );
    stickBall.position.set(-0.11, 0.48, 0.26);
    group.add(stickBall);

    const btnColors = [0x10b981, 0xfacc15, 0xf43f5e];
    for (let i = 0; i < 3; i += 1) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.025, 10),
        new THREE.MeshStandardMaterial({ color: btnColors[i], roughness: 0.3 })
      );
      btn.position.set(0.04 + i * 0.065, 0.4, 0.25);
      group.add(btn);
    }

    const marquee = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.34), accentMat);
    marquee.position.set(0, 0.77, 0.04);
    marquee.castShadow = true;
    group.add(marquee);

    const trophy = new THREE.Group();
    const starCube = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldMat);
    trophy.add(starCube);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 8, 24), accentMat);
    ring.rotation.x = Math.PI / 2.6;
    trophy.add(ring);
    baseFloatY = 1.1;
    trophy.position.y = baseFloatY;
    group.add(trophy);
    floatingPart = trophy;
  } else {
    // Astral Observatory & Brass Telescope Shrine
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.44, 12), stoneMat);
    pedestal.position.y = 0.39;
    pedestal.castShadow = true;
    group.add(pedestal);

    const zodiacRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 8, 24), goldMat);
    zodiacRing.rotation.x = Math.PI / 2;
    zodiacRing.position.y = 0.61;
    group.add(zodiacRing);

    // Mahogany Tripod + Brass Refractor Telescope
    for (let legIdx = 0; legIdx < 3; legIdx += 1) {
      const a = (legIdx / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.34, 8), woodMat);
      leg.position.set(Math.cos(a) * 0.08, 0.73, Math.sin(a) * 0.08);
      leg.rotation.z = Math.cos(a) * 0.32;
      leg.rotation.x = -Math.sin(a) * 0.32;
      group.add(leg);
    }

    const scopeGroup = new THREE.Group();
    scopeGroup.position.set(0, 0.87, 0);
    scopeGroup.rotation.x = -0.45;
    scopeGroup.rotation.y = 0.3;
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.038, 0.46, 14), goldMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.castShadow = true;
    scopeGroup.add(scopeTube);

    const dewShield = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.058, 0.12, 14), accentMat);
    dewShield.rotation.x = Math.PI / 2;
    dewShield.position.z = 0.24;
    scopeGroup.add(dewShield);
    group.add(scopeGroup);

    const beacon = new THREE.Group();
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), accentMat);
    beacon.add(orb);
    const haloA = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.016, 8, 24), goldMat);
    haloA.rotation.x = Math.PI / 3;
    beacon.add(haloA);
    const haloB = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.014, 8, 24), stoneTrimMat);
    haloB.rotation.y = Math.PI / 3;
    beacon.add(haloB);
    baseFloatY = 1.24;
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

function buildDistantFloatingIslet(
  scale: number,
  x: number,
  y: number,
  z: number,
  seed: number
): THREE.Group {
  const islet = new THREE.Group();
  islet.position.set(x, y, z);

  const turf = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.85, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.85 })
  );
  islet.add(turf);

  const rock = new THREE.Mesh(
    new THREE.ConeGeometry(0.84, 1.05, 8),
    new THREE.MeshStandardMaterial({ color: 0xa1887f, roughness: 0.9 })
  );
  rock.rotation.x = Math.PI;
  rock.position.y = -0.58;
  islet.add(rock);

  const miniTree = createMeadowTree(0.45, seed);
  miniTree.position.set(-0.18, 0.08, -0.08);
  islet.add(miniTree);

  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.04, 6, 14, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
  );
  arch.position.set(0.28, 0.08, 0.1);
  islet.add(arch);

  islet.scale.setScalar(scale);
  return islet;
}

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

  // Calibrated Bright Daylight 4-point Studio & Sky Rig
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
  keyLight.position.set(5.2, 8.2, 5.4);
  if (!options.softwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -4.5;
  }
  worldGroup.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xe0f2fe, 1.15);
  rimLight.position.set(-4.5, 4.4, -4.5);
  worldGroup.add(rimLight);

  const bounceLight = new THREE.DirectionalLight(0xfef9c3, 0.55);
  bounceLight.position.set(0, -3.5, 4.0);
  worldGroup.add(bounceLight);

  // Main Sculpted Sky-Island Plateau & Pond
  const { group: island, pondWaterDisc } = buildIslandPlateau(
    options.maxAnisotropy,
    options.softwareGl
  );
  worldGroup.add(island);

  // Central sanctuary rune ring under Bubo
  const sanctuaryRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 0.98, 36),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    })
  );
  sanctuaryRing.rotation.x = -Math.PI / 2;
  sanctuaryRing.position.y = ISLAND_CENTER_Y + 0.032;
  worldGroup.add(sanctuaryRing);

  // Intricate Scholar's Desk & Armillary Prop behind Bubo
  const {
    group: deskGroup,
    floatingBookGroup,
    deskArmillary,
    lanternOrb,
  } = buildCozyStudyDesk(options.maxAnisotropy);
  worldGroup.add(deskGroup);

  // Distant Sky Islets framing the horizon for rich spatial depth
  const distantIsletsGroup = new THREE.Group();
  distantIsletsGroup.add(buildDistantFloatingIslet(0.95, -7.8, 1.4, -8.5, 0));
  distantIsletsGroup.add(buildDistantFloatingIslet(0.82, 8.2, 1.85, -7.8, 1));
  worldGroup.add(distantIsletsGroup);

  // Sunlit Cumulus Clouds in upper sky ring
  const cloudsGroup = new THREE.Group();
  const cloudPlacements: Array<[number, number, number, number]> = [
    [-6.2, 3.3, -5.6, 1.15],
    [5.8, 3.7, -5.2, 1.02],
    [0.5, 4.5, -7.8, 1.35],
    [-7.1, 2.7, 1.8, 0.92],
    [6.9, 2.9, 1.7, 0.95],
  ];
  for (const [cx, cy, cz, cs] of cloudPlacements) {
    const cloud = createCloudCluster(cs);
    cloud.position.set(cx, cy, cz);
    cloudsGroup.add(cloud);
  }
  worldGroup.add(cloudsGroup);

  // Gentle ambient sun-sparkle motes
  const motesGroup = new THREE.Group();
  const moteGeo = new THREE.OctahedronGeometry(0.048, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.85,
  });
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    const radius = 1.65 + (i % 4) * 0.92;
    const mote = new THREE.Mesh(moteGeo, moteMat);
    mote.position.set(
      Math.cos(angle) * radius,
      0.55 + (i % 4) * 0.42,
      Math.sin(angle) * radius
    );
    mote.userData.baseY = mote.position.y;
    mote.userData.phase = i * 0.85;
    motesGroup.add(mote);
  }
  worldGroup.add(motesGroup);

  // 4 Intricate Interactive Portal Landmarks
  const portalStoneTex = createCarvedStoneTexture(options.maxAnisotropy);
  const portalTimberTex = createWarmTimberTexture(options.maxAnisotropy);
  const portals = SANCTUARY_PORTALS.map((meta) => {
    const node = buildPortalLandmark(meta, portalStoneTex, portalTimberTex);
    worldGroup.add(node.group);
    return node;
  });

  // Companion 3D Character Rig mounted at the center sanctuary dais
  const rig = buildCompanionCharacterRig(options.companionType, options.level, options.maxAnisotropy);
  rig.root.position.set(0, ISLAND_CENTER_Y + 0.03, 0);
  worldGroup.add(rig.root);

  const hitProxies: THREE.Object3D[] = [rig.hitProxy, ...portals.map((p) => p.hitProxy)];

  return {
    worldGroup,
    skyDomeMat,
    sunGroup,
    hemiLight,
    keyLight,
    rimLight,
    bounceLight,
    rig,
    sanctuaryRing,
    pondWaterDisc,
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
  if (scene.fog instanceof THREE.FogExp2) {
    scene.fog.color.lerp(palette.fog, lerpAlpha);
  }
  world.keyLight.color.lerp(palette.keyColor, lerpAlpha);
  world.keyLight.intensity = THREE.MathUtils.damp(world.keyLight.intensity, palette.keyIntensity, 4, dt);
  world.hemiLight.color.lerp(palette.hemiSky, lerpAlpha);
  world.hemiLight.groundColor.lerp(palette.hemiGround, lerpAlpha);
  world.hemiLight.intensity = THREE.MathUtils.damp(world.hemiLight.intensity, palette.hemiIntensity, 4, dt);

  // Subtle sun halo pulse
  const sunPulse = 1 + Math.sin(elapsed * 1.6) * 0.035;
  world.sunGroup.scale.setScalar(sunPulse);

  // Sanctuary ring pulse
  const ringMat = world.sanctuaryRing.material as THREE.MeshBasicMaterial;
  const targetRingOpacity = !options.showCompanion
    ? 0.58 + Math.sin(elapsed * 4) * 0.2
    : options.petHovered
    ? 0.76
    : 0.38;
  ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, targetRingOpacity, 8, dt);

  // Pond water shimmer
  world.pondWaterDisc.rotation.y = elapsed * 0.12;

  // Cozy desk book, armillary & lantern subtle motion
  world.floatingBookGroup.position.y = 0.8 + Math.sin(elapsed * 2.1) * 0.035;
  world.floatingBookGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.1;
  world.deskArmillary.rotation.y += dt * 0.65;
  const lanternMat = world.lanternOrb.material as THREE.MeshStandardMaterial;
  lanternMat.emissiveIntensity =
    options.skyMood === 'nap' ? 1.55 : 0.9 + Math.sin(elapsed * 3) * 0.16;

  // Drift clouds & distant horizon islets
  world.cloudsGroup.rotation.y = elapsed * 0.015;
  world.cloudsGroup.children.forEach((c, idx) => {
    c.position.y += Math.sin(elapsed * 0.65 + idx * 1.4) * 0.0008;
  });
  world.distantIsletsGroup.children.forEach((isl, idx) => {
    isl.position.y = (idx === 0 ? 1.4 : 1.85) + Math.sin(elapsed * 0.9 + idx * 2.1) * 0.12;
  });

  // Drift sun-motes
  world.motesGroup.children.forEach((m) => {
    const baseY = (m.userData.baseY as number) || 0.8;
    const phase = (m.userData.phase as number) || 0;
    m.position.y = baseY + Math.sin(elapsed * 1.4 + phase) * 0.14;
    m.rotation.y = elapsed * 0.9 + phase;
  });

  // Update 4 interactive portal landmarks
  for (const portal of world.portals) {
    const isHovered = options.hoveredPortalId === portal.id;
    portal.hoverAmount = THREE.MathUtils.damp(portal.hoverAmount, isHovered ? 1 : 0, 12, dt);

    const floatBob = Math.sin(elapsed * 2.3 + portal.group.position.x) * 0.045;
    portal.floatingPart.position.y = portal.baseFloatY + floatBob + portal.hoverAmount * 0.16;
    portal.floatingPart.rotation.y += dt * (0.75 + portal.hoverAmount * 1.4);
    const scale = 1 + portal.hoverAmount * 0.16;
    portal.floatingPart.scale.setScalar(scale);

    const pRingMat = portal.ringMesh.material as THREE.MeshBasicMaterial;
    pRingMat.opacity = 0.38 + portal.hoverAmount * 0.52;
    portal.ringMesh.scale.setScalar(1 + portal.hoverAmount * 0.14);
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
