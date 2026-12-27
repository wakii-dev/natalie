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
    grad.addColorStop(0, 'rgba(24, 41, 69, 0.36)');
    grad.addColorStop(0.55, 'rgba(24, 41, 69, 0.14)');
    grad.addColorStop(1, 'rgba(24, 41, 69, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBellyTexture(type: CompanionType, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (type === 'owl') {
      ctx.fillStyle = '#FFFDF7';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (let row = 0; row < 5; row += 1) {
        const y = 44 + row * 40;
        const offsetX = row % 2 === 0 ? 0 : 28;
        for (let col = 0; col < 5; col += 1) {
          const x = 24 + col * 54 + offsetX;
          ctx.beginPath();
          ctx.arc(x, y, 16, 0.25 * Math.PI, 0.75 * Math.PI);
          ctx.stroke();
        }
      }
    } else if (type === 'fox') {
      const grad = ctx.createLinearGradient(0, 0, 0, size);
      grad.addColorStop(0, '#FFFDF9');
      grad.addColorStop(1, '#F8EFE0');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.arc(40 + i * 36, 210, 22, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#FEF5DF';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#E6CFA3';
      ctx.lineWidth = 5;
      for (let y = 32; y < size; y += 36) {
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.quadraticCurveTo(size / 2, y + 12, size - 28, y);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  return tex;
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

function createWingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.08);
  shape.bezierCurveTo(-0.34, 0.18, -0.44, -0.18, -0.28, -0.52);
  shape.bezierCurveTo(-0.14, -0.48, -0.04, -0.32, 0.02, -0.1);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

function createDragonWingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.04);
  shape.lineTo(-0.46, 0.36);
  shape.quadraticCurveTo(-0.54, 0.05, -0.38, -0.2);
  shape.quadraticCurveTo(-0.22, -0.1, -0.14, -0.28);
  shape.lineTo(0.02, -0.12);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createCapeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0.42);
  shape.lineTo(0.34, 0.42);
  shape.quadraticCurveTo(0.48, -0.18, 0.42, -0.46);
  shape.quadraticCurveTo(0, -0.36, -0.42, -0.46);
  shape.quadraticCurveTo(-0.48, -0.18, -0.34, 0.42);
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

function createCrownGroup(goldMat: THREE.Material, gemMat: THREE.Material): THREE.Group {
  const crown = new THREE.Group();
  const bandGeo = new THREE.CylinderGeometry(0.24, 0.21, 0.11, 24, 1, false);
  const band = new THREE.Mesh(bandGeo, goldMat);
  crown.add(band);

  const spikeGeo = new THREE.ConeGeometry(0.065, 0.17, 12);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeo, goldMat);
    spike.position.set(Math.cos(angle) * 0.19, 0.11, Math.sin(angle) * 0.19);
    crown.add(spike);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), gemMat);
    orb.position.set(Math.cos(angle) * 0.19, 0.2, Math.sin(angle) * 0.19);
    crown.add(orb);
  }
  return crown;
}

function createEyeAssembly(
  eyeWhiteMat: THREE.Material,
  pupilMat: THREE.Material,
  glintMat: THREE.Material,
  lidMat: THREE.Material,
  radius = 0.13
): { group: THREE.Group; eyelid: THREE.Mesh } {
  const group = new THREE.Group();

  const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 18), eyeWhiteMat);
  sclera.scale.set(1, 1.05, 0.72);
  group.add(sclera);

  const pupil = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.62, 18, 16), pupilMat);
  pupil.position.set(0, 0, radius * 0.45);
  pupil.scale.set(1, 1.05, 0.7);
  group.add(pupil);

  const glintMain = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.22, 10, 10), glintMat);
  glintMain.position.set(radius * 0.22, radius * 0.24, radius * 0.82);
  group.add(glintMain);

  const glintSub = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.1, 8, 8), glintMat);
  glintSub.position.set(-radius * 0.16, -radius * 0.14, radius * 0.84);
  group.add(glintSub);

  const eyelid = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.07, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    lidMat
  );
  eyelid.position.set(0, radius * 0.08, 0.01);
  eyelid.scale.set(1, 0.08, 0.78);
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

  // Cute comic grumpy "pop" mark beside the cloud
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

  // Materials calibrated with >=0.25 roughness contrast between matte plush & glossy accents
  const bodyHex = type === 'owl' ? 0x2b84cc : type === 'fox' ? 0xe68a1e : 0x20a474;
  const trimHex = type === 'owl' ? 0x175e99 : type === 'fox' ? 0xc26912 : 0x137a54;
  const scarfHex = type === 'fox' ? 0x1769aa : 0xf59e0b;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness: 0.62,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.52,
    metalness: 0.08,
  });
  const browMat = new THREE.MeshStandardMaterial({
    color: 0x182945,
    roughness: 0.45,
    metalness: 0.05,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    roughness: 0.72,
    metalness: 0.0,
    transparent: true,
    opacity: 0.45,
  });
  const bellyTex = createBellyTexture(type, maxAnisotropy);
  const bellyMat = new THREE.MeshStandardMaterial({
    map: bellyTex,
    roughness: 0.76,
    metalness: 0.0,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfffcf5,
    roughness: 0.72,
    metalness: 0.0,
  });
  const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 0.8,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: 0x142138,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const beakGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.15,
  });
  const brushedGoldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    roughness: 0.18,
    metalness: 0.9,
    clearcoat: 0.5,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: scarfHex,
    roughness: 0.84,
    metalness: 0.02,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: type === 'owl' ? 0x12558b : type === 'fox' ? 0xb45309 : 0x0f7652,
    roughness: 0.82,
    metalness: 0.04,
  });
  const gemMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  // Ground contact shadow (sits flush at y = 0.01)
  const shadowTex = createContactShadowTexture();
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.75),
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

    // Sculpted Owl Body via LatheGeometry (plump rounded silhouette with compact neck taper)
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
    const torsoGeo = new THREE.LatheGeometry(lathePts, 32);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Compact wide feathered neck collar so head pivots smoothly without looking elongated
    const owlNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.34, 0.22, 24),
      bodyMat
    );
    owlNeck.position.set(0, 0.97, 0.02);
    owlNeck.castShadow = true;
    owlNeck.receiveShadow = true;
    bodyGroup.add(owlNeck);

    // Belly feather shield (kept below collar)
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 20), bellyMat);
    belly.scale.set(0.92, 0.88, 0.48);
    belly.position.set(0, 0.49, 0.34);
    belly.receiveShadow = true;
    bodyGroup.add(belly);

    // Webbed feet flush at y = 0.04..0.08
    const footGeo = new THREE.CapsuleGeometry(0.06, 0.11, 6, 12);
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(footGeo, beakGoldMat);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(sx * 0.22, 0.065, 0.18);
      foot.castShadow = true;
      bodyGroup.add(foot);
    }

    // Articulated Head Group sitting snugly on the short collar with pitch/tilt clearance
    headGroup.position.set(0, 1.26, 0.02);
    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.45, 28, 24), bodyMat);
    headSphere.scale.set(1.08, 0.88, 0.94);
    headSphere.castShadow = true;
    headGroup.add(headSphere);

    // Ear tufts
    const tuftGeo = new THREE.ConeGeometry(0.125, 0.31, 14);
    for (const sx of [-1, 1]) {
      const tuft = new THREE.Mesh(tuftGeo, trimMat);
      tuft.position.set(sx * 0.35, 0.37, 0.03);
      tuft.rotation.z = sx * -0.45;
      tuft.castShadow = true;
      headGroup.add(tuft);
    }

    // Owl Feather Eye Discs + Glossy Eyes
    const eyeDiscGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.055, 24);
    eyeDiscGeo.rotateX(Math.PI / 2);
    for (const sx of [-1, 1]) {
      const disc = new THREE.Mesh(eyeDiscGeo, creamMat);
      disc.position.set(sx * 0.205, 0.04, 0.38);
      headGroup.add(disc);
    }
    const leftEye = createEyeAssembly(eyeWhiteMat, pupilMat, glintMat, bodyMat, 0.115);
    leftEye.group.position.set(-0.205, 0.04, 0.405);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(eyeWhiteMat, pupilMat, glintMat, bodyMat, 0.115);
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

    // Articulated Beveled Wings
    const wingGeo = createWingGeometry();
    leftLimbPivot.position.set(-0.55, 0.77, 0.02);
    const leftWing = new THREE.Mesh(wingGeo, trimMat);
    leftWing.position.set(-0.13, -0.2, 0.02);
    leftWing.rotation.z = 0.2;
    leftWing.castShadow = true;
    leftLimbPivot.add(leftWing);

    rightLimbPivot.position.set(0.55, 0.77, 0.02);
    const rightWing = new THREE.Mesh(wingGeo, trimMat);
    rightWing.scale.x = -1;
    rightWing.position.set(0.13, -0.2, 0.02);
    rightWing.rotation.z = -0.2;
    rightWing.castShadow = true;
    rightLimbPivot.add(rightWing);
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

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 18), bellyMat);
    chest.scale.set(0.9, 1.05, 0.55);
    chest.position.set(0, 0.5, 0.26);
    bodyGroup.add(chest);

    // Paws flush at y = 0.07
    const pawGeo = new THREE.CapsuleGeometry(0.075, 0.12, 6, 12);
    for (const sx of [-1, 1]) {
      const paw = new THREE.Mesh(pawGeo, pupilMat);
      paw.rotation.x = Math.PI / 2;
      paw.position.set(sx * 0.21, 0.075, 0.16);
      paw.castShadow = true;
      bodyGroup.add(paw);
    }

    // Fluffy Tail Pivot
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.25, -0.36);
    const tailMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.52, 8, 16), bodyMat);
    tailMain.rotation.x = -Math.PI / 3.4;
    tailMain.rotation.z = -0.28;
    tailMain.position.set(0.14, 0.22, -0.22);
    tailMain.castShadow = true;
    tailPivot.add(tailMain);

    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 14), creamMat);
    tailTip.position.set(0.28, 0.44, -0.42);
    tailPivot.add(tailTip);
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

    // White Cheek Fur + Muzzle
    const cheekGeo = new THREE.SphereGeometry(0.26, 18, 16);
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(cheekGeo, creamMat);
      cheek.scale.set(1.05, 0.72, 0.72);
      cheek.position.set(sx * 0.23, -0.1, 0.24);
      headGroup.add(cheek);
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

    // Fox Ears
    const outerEarGeo = new THREE.ConeGeometry(0.17, 0.4, 14);
    const innerEarGeo = new THREE.ConeGeometry(0.1, 0.26, 12);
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
    }

    const leftEye = createEyeAssembly(eyeWhiteMat, pupilMat, glintMat, bodyMat, 0.105);
    leftEye.group.position.set(-0.2, 0.05, 0.39);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(eyeWhiteMat, pupilMat, glintMat, bodyMat, 0.105);
    rightEye.group.position.set(0.2, 0.05, 0.39);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Articulated Front Arms
    const armGeo = new THREE.CapsuleGeometry(0.09, 0.32, 8, 14);
    leftLimbPivot.position.set(-0.43, 0.78, 0.08);
    const leftArm = new THREE.Mesh(armGeo, trimMat);
    leftArm.position.set(-0.06, -0.18, 0.04);
    leftArm.rotation.z = 0.26;
    leftArm.castShadow = true;
    leftLimbPivot.add(leftArm);

    rightLimbPivot.position.set(0.43, 0.78, 0.08);
    const rightArm = new THREE.Mesh(armGeo, trimMat);
    rightArm.position.set(0.06, -0.18, 0.04);
    rightArm.rotation.z = -0.26;
    rightArm.castShadow = true;
    rightLimbPivot.add(rightArm);
  } else {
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

    // Feet
    const footGeo = new THREE.CapsuleGeometry(0.085, 0.13, 6, 12);
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(footGeo, trimMat);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(sx * 0.23, 0.08, 0.16);
      foot.castShadow = true;
      bodyGroup.add(foot);
    }

    // Dragon Tail with golden dorsal spikes
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.24, -0.38);
    const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.66, 16), bodyMat);
    tailCone.rotation.x = -Math.PI * 0.6;
    tailCone.position.set(0, 0.12, -0.26);
    tailCone.castShadow = true;
    tailPivot.add(tailCone);
    for (let s = 0; s < 3; s += 1) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 8), beakGoldMat);
      spike.position.set(0, 0.18 + s * 0.04, -0.14 - s * 0.14);
      spike.rotation.x = -0.3;
      tailPivot.add(spike);
    }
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

    // Snout
    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.22, 8, 16), trimMat);
    snout.rotation.z = Math.PI / 2;
    snout.scale.set(0.82, 1, 0.85);
    snout.position.set(0, -0.09, 0.4);
    headGroup.add(snout);

    mouthPivot.position.set(0, -0.18, 0.39);
    const dragonJaw = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 6, 10), beakGoldMat);
    dragonJaw.rotation.z = Math.PI / 2;
    dragonJaw.position.set(0, -0.015, 0.03);
    mouthPivot.add(dragonJaw);
    headGroup.add(mouthPivot);

    // Golden Horns
    const hornGeo = new THREE.ConeGeometry(0.08, 0.3, 12);
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, brushedGoldMat);
      horn.position.set(sx * 0.24, 0.42, -0.05);
      horn.rotation.z = sx * -0.34;
      horn.rotation.x = -0.2;
      horn.castShadow = true;
      headGroup.add(horn);
    }

    const leftEye = createEyeAssembly(eyeWhiteMat, pupilMat, glintMat, bodyMat, 0.115);
    leftEye.group.position.set(-0.21, 0.07, 0.39);
    headGroup.add(leftEye.group);
    leftEyelid = leftEye.eyelid;

    const rightEye = createEyeAssembly(eyeWhiteMat, pupilMat, glintMat, bodyMat, 0.115);
    rightEye.group.position.set(0.21, 0.07, 0.39);
    headGroup.add(rightEye.group);
    rightEyelid = rightEye.eyelid;

    // Dragon Wings (golden beveled ExtrudeGeometry)
    const dWingGeo = createDragonWingGeometry();
    leftLimbPivot.position.set(-0.46, 0.88, -0.08);
    const leftWing = new THREE.Mesh(dWingGeo, beakGoldMat);
    leftWing.position.set(-0.2, 0.06, -0.08);
    leftWing.rotation.y = 0.28;
    leftWing.castShadow = true;
    leftLimbPivot.add(leftWing);

    rightLimbPivot.position.set(0.46, 0.88, -0.08);
    const rightWing = new THREE.Mesh(dWingGeo, beakGoldMat);
    rightWing.scale.x = -1;
    rightWing.position.set(0.2, 0.06, -0.08);
    rightWing.rotation.y = -0.28;
    rightWing.castShadow = true;
    rightLimbPivot.add(rightWing);
  }

  // Expressive Eyebrows (enable happy lift, sulky furrow, sad droop)
  const browGeo = new THREE.CapsuleGeometry(0.028, 0.14, 6, 10);
  browGeo.rotateZ(Math.PI / 2);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-browX, browY, browZ);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(browX, browY, browZ);
  headGroup.add(rightBrow);

  // Expressive Cheek Blush (glows pink when happy, flushes warm red when sulky)
  const blushGeo = new THREE.SphereGeometry(0.085, 14, 12);
  const leftCheek = new THREE.Mesh(blushGeo, cheekMat);
  leftCheek.scale.set(1.25, 0.72, 0.42);
  leftCheek.position.set(-cheekX, cheekY, cheekZ);
  headGroup.add(leftCheek);

  const rightCheek = new THREE.Mesh(blushGeo, cheekMat);
  rightCheek.scale.set(1.25, 0.72, 0.42);
  rightCheek.position.set(cheekX, cheekY, cheekZ);
  headGroup.add(rightCheek);

  // Level 2+ Explorer Scarf
  if (level >= 2) {
    const scarfRadius = type === 'owl' ? 0.32 : 0.35;
    const scarfY = type === 'owl' ? 0.9 : 0.92;
    const scarfRing = new THREE.Mesh(
      new THREE.TorusGeometry(scarfRadius, type === 'owl' ? 0.06 : 0.07, 14, 28),
      scarfMat
    );
    scarfRing.rotation.x = Math.PI / 2 + 0.1;
    scarfRing.position.set(0, scarfY, 0.02);
    scarfRing.castShadow = true;
    bodyGroup.add(scarfRing);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.25, 0.055), scarfMat);
    scarfTail.position.set(type === 'owl' ? 0.18 : 0.18, scarfY - 0.16, type === 'owl' ? 0.35 : 0.36);
    scarfTail.rotation.z = 0.22;
    scarfTail.rotation.x = -0.2;
    bodyGroup.add(scarfTail);
  }

  // Level 3+ Brushed Gold Star Crest
  if (level >= 3) {
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.12, 0.055, 5), {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    starGeo.center();
    const crest = new THREE.Mesh(starGeo, brushedGoldMat);
    crest.position.set(0, type === 'owl' ? 0.72 : 0.78, type === 'owl' ? 0.51 : 0.47);
    bodyGroup.add(crest);
  }

  // Level 4+ Scholar Cape
  if (level >= 4) {
    const cape = new THREE.Mesh(createCapeGeometry(), capeMat);
    cape.position.set(0, type === 'owl' ? 0.54 : 0.56, type === 'owl' ? -0.46 : -0.43);
    cape.rotation.x = 0.16;
    cape.castShadow = true;
    bodyGroup.add(cape);
  }

  // Level 5 Golden Cambridge Crown & Orbiting Star Halo
  if (level >= 5) {
    const crown = createCrownGroup(brushedGoldMat, gemMat);
    crown.position.set(0, type === 'owl' ? 0.41 : 0.45, 0.01);
    headGroup.add(crown);

    haloGroup = new THREE.Group();
    haloGroup.position.set(0, type === 'owl' ? 1.92 : 1.9, 0);
    const orbitStarGeo = new THREE.ExtrudeGeometry(createStarShape(0.08, 0.036, 5), {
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
      star.position.set(Math.cos(a) * 0.56, 0, Math.sin(a) * 0.56);
      haloGroup.add(star);
    }
    bodyGroup.add(haloGroup);
  }

  // Celebration Star Burst Ring
  const starBurstGroup = new THREE.Group();
  starBurstGroup.position.set(0, type === 'owl' ? 1.4 : 1.38, 0);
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
  sulkyCloudGroup.position.set(0.46, type === 'owl' ? 1.82 : 1.8, 0.1);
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
  // Hop upward cleanly on scroll up or down; scrolling down leans playfully forward, scrolling up leans up/back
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

  // Natural blinking & grumpy/happy eyelid expression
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

  // Spring jump & celebratory spin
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

  // Smoothly face roaming/resting yaw (when sulky, character turns partially away in a pout)
  const effectiveFacingYaw = emote === 'sulky' ? facingYaw - 0.56 : facingYaw;
  rig.baseYaw = THREE.MathUtils.damp(rig.baseYaw, effectiveFacingYaw, 6, dt);
  if (rig.spinAngle <= 0.01) {
    rig.actor.rotation.y = THREE.MathUtils.damp(rig.actor.rotation.y, rig.baseYaw, 7, dt);
  }

  // Default pose targets (negative leftWingRotZ & positive rightWingRotZ raise limbs OUT and UP)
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
    // Nibbling & chewing forward bob: lean forward slightly, rapid happy munching, rosy cheeks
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
    // Affectionate head rub / purr: cozy tilted head sway, happy squinting eyes, warm blush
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
    // Grumpy pout: huffing breath, arms folded inward in front, furrowed V-brows, head angled away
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
    // Realistic nodding-off ('ngủ gật'): slow forward head droop followed by a gentle startle micro-bob up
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

  // Scroll-reactive squash/stretch, tilt & happy wing/arm flap decay
  rig.scrollImpulseY = THREE.MathUtils.damp(rig.scrollImpulseY, 0, 7.5, dt);
  rig.scrollTiltX = THREE.MathUtils.damp(rig.scrollTiltX, 0, 8, dt);
  rig.scrollFlap = THREE.MathUtils.damp(rig.scrollFlap, 0, 8.5, dt);

  if (hovered && emote === 'idle') {
    bobY += 0.04;
    rightWingRotZ = 0.65 + Math.sin(elapsed * 7.5) * 0.24;
    headTiltZ += 0.08;
    cheekOpacity = 0.62;
  }

  // Apply scroll bounce flap & squash-stretch on body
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

  // Subtle shadow scale feedback as character jumps/bobs
  const shadowScale = THREE.MathUtils.clamp(1 - totalY * 0.55, 0.55, 1.05);
  rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);

  // Head cursor tracking + emotion head offset
  const pointerScale =
    emote === 'nap' || emote === 'sleepy' ? 0.04 : emote === 'sulky' ? 0.15 : 1;
  const targetHeadYaw =
    THREE.MathUtils.clamp(pointerX * 0.42 * pointerScale, -0.45, 0.45) + extraHeadYaw;
  const targetHeadPitch =
    THREE.MathUtils.clamp(-pointerY * 0.24 * pointerScale, -0.25, 0.24) + extraHeadPitch;
  rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, targetHeadYaw, 9, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, targetHeadPitch, 9, dt);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, headTiltZ, 9, dt);

  // Eyebrows & cheeks
  const baseBrowY = rig.companionType === 'owl' ? 0.195 : rig.companionType === 'fox' ? 0.21 : 0.22;
  rig.leftBrow.rotation.z = THREE.MathUtils.damp(rig.leftBrow.rotation.z, leftBrowRotZ, 12, dt);
  rig.rightBrow.rotation.z = THREE.MathUtils.damp(rig.rightBrow.rotation.z, rightBrowRotZ, 12, dt);
  rig.leftBrow.position.y = THREE.MathUtils.damp(rig.leftBrow.position.y, baseBrowY + browLiftY, 12, dt);
  rig.rightBrow.position.y = THREE.MathUtils.damp(rig.rightBrow.position.y, baseBrowY + browLiftY, 12, dt);

  const cheekMat = rig.leftCheek.material as THREE.MeshStandardMaterial;
  cheekMat.opacity = THREE.MathUtils.damp(cheekMat.opacity, cheekOpacity, 10, dt);
  cheekMat.color.lerp(sulkyCheeks ? _cheekSulkyColor : _cheekHappyColor, Math.min(1, dt * 8));

  // Mouth / beak articulation
  rig.mouthPivot.rotation.x = THREE.MathUtils.damp(rig.mouthPivot.rotation.x, mouthOpen, 18, dt);

  // Limbs
  rig.leftLimbPivot.rotation.z = THREE.MathUtils.damp(rig.leftLimbPivot.rotation.z, leftWingRotZ, 11, dt);
  rig.rightLimbPivot.rotation.z = THREE.MathUtils.damp(rig.rightLimbPivot.rotation.z, rightWingRotZ, 11, dt);
  rig.leftLimbPivot.rotation.x = THREE.MathUtils.damp(rig.leftLimbPivot.rotation.x, leftWingRotX, 11, dt);
  rig.rightLimbPivot.rotation.x = THREE.MathUtils.damp(rig.rightLimbPivot.rotation.x, rightWingRotX, 11, dt);

  // Tail wag
  if (rig.tailPivot) {
    rig.tailPivot.rotation.y = Math.sin(elapsed * tailSpeed) * 0.34;
  }

  // Level 5 halo ring
  if (rig.haloGroup) {
    const baseHaloY = rig.companionType === 'owl' ? 1.92 : 1.9;
    rig.haloGroup.rotation.y += dt * 1.1;
    rig.haloGroup.position.y = baseHaloY + Math.sin(elapsed * 3) * 0.03;
  }

  // Starburst celebration halo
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

  // Grumpy puff cloud when sulky
  rig.sulkyCloudGroup.visible = emote === 'sulky';
  if (emote === 'sulky') {
    const baseSulkyY = rig.companionType === 'owl' ? 1.82 : 1.8;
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
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
}
