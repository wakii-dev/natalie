import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Assistant3DEmote,
  disposeObject3D,
  triggerCompanionJumpAndSpin,
  triggerCompanionScrollBounce,
} from '../three/companionBuilder';
import {
  SANCTUARY_PORTALS,
  SanctuaryCameraPreset,
  SanctuaryPortalId,
  SanctuarySkyMood,
  StudySanctuaryWorld,
  buildStudySanctuaryWorld,
  updateStudySanctuaryWorld,
} from '../three/homeSanctuaryScene';
import type { CompanionType } from '../utils/firestoreSync';
import type { CompanionMood } from '../utils/companion';
import { CompanionMascot } from './CompanionMascot';
import { assetUrl } from '../utils/assetUrl';
import petMeadowArtAsset from '../assets/images/pet_meadow_art_1797078496581.jpg';

const petMeadowArt = assetUrl(petMeadowArtAsset);

interface StudySanctuary3DCanvasProps {
  companionType: CompanionType;
  level: number;
  emote?: Assistant3DEmote;
  skyMood?: SanctuarySkyMood;
  reactionNonce?: number;
  facingYaw?: number;
  cameraPreset?: SanctuaryCameraPreset;
  showCompanion?: boolean;
  hidePortalBadges?: boolean;
  className?: string;
  ariaLabel?: string;
  onCharacterClick?: () => void;
  onCharacterDoubleClick?: () => void;
  onPortalSelect?: (portalId: SanctuaryPortalId) => void;
}

const CAMERA_PRESETS: Record<
  SanctuaryCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0, 2.52, 6.7], target: [0, 0.8, -0.1] },
  companion: { pos: [0, 1.52, 3.85], target: [0, 0.98, 0] },
  desk: { pos: [-1.75, 1.78, 1.9], target: [-0.95, 0.85, -1.7] },
};

let cachedSoftwareGl: boolean | null = null;

function isSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    cachedSoftwareGl = true;
  }
  return cachedSoftwareGl;
}

function mapEmoteToSvgMood(emote: Assistant3DEmote): CompanionMood {
  if (
    emote === 'celebrate' ||
    emote === 'happy' ||
    emote === 'eat' ||
    emote === 'cuddle' ||
    emote === 'dance' ||
    emote === 'sing' ||
    emote === 'spin_flip' ||
    emote === 'cheer'
  ) {
    return 'celebrating';
  }
  if (emote === 'sleepy' || emote === 'nap' || emote === 'sad') return 'sleepy';
  if (emote === 'sulky' || emote === 'shake_head') return 'reminding';
  return 'happy';
}

export function StudySanctuary3DCanvas({
  companionType,
  level,
  emote = 'idle',
  skyMood = 'day',
  reactionNonce = 0,
  facingYaw = 0,
  cameraPreset = 'overview',
  showCompanion = true,
  hidePortalBadges = false,
  className = 'w-full h-full',
  ariaLabel = 'Thế giới 3D cùng trợ lý Bubo',
  onCharacterClick,
  onCharacterDoubleClick,
  onPortalSelect,
}: StudySanctuary3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [hoveredPortal, setHoveredPortal] = useState<SanctuaryPortalId | null>(null);

  const portalBadgeRefs = useRef<Record<SanctuaryPortalId, HTMLButtonElement | null>>({
    classroom: null,
    grammar: null,
    games: null,
    assistant: null,
  });

  const emoteRef = useRef<Assistant3DEmote>(emote);
  const skyMoodRef = useRef<SanctuarySkyMood>(skyMood);
  const facingYawRef = useRef<number>(facingYaw);
  const showCompanionRef = useRef<boolean>(showCompanion);
  const worldRef = useRef<StudySanctuaryWorld | null>(null);
  const onCharacterClickRef = useRef(onCharacterClick);
  const onCharacterDoubleClickRef = useRef(onCharacterDoubleClick);
  const onPortalSelectRef = useRef(onPortalSelect);
  const lastReactionNonceRef = useRef<number>(reactionNonce);

  const presetGoalPosRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[cameraPreset].pos));
  const presetGoalTargetRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[cameraPreset].target));
  const transitioningCameraRef = useRef(false);

  emoteRef.current = emote;
  skyMoodRef.current = skyMood;
  facingYawRef.current = facingYaw;
  showCompanionRef.current = showCompanion;
  onCharacterClickRef.current = onCharacterClick;
  onCharacterDoubleClickRef.current = onCharacterDoubleClick;
  onPortalSelectRef.current = onPortalSelect;

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    presetGoalPosRef.current.set(...preset.pos);
    presetGoalTargetRef.current.set(...preset.target);
    transitioningCameraRef.current = true;
  }, [cameraPreset]);

  useEffect(() => {
    if (reactionNonce !== lastReactionNonceRef.current) {
      lastReactionNonceRef.current = reactionNonce;
      if (worldRef.current) {
        triggerCompanionJumpAndSpin(worldRef.current.rig, 1);
      }
    }
  }, [reactionNonce]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglUnavailable) return;

    const softwareGl = isSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !softwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !softwareGl;
    if (!softwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'pan-y';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xeef8ff, 0.014);

    const initialPreset = CAMERA_PRESETS[cameraPreset];
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
    camera.position.set(...initialPreset.pos);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 3.2;
    controls.maxDistance = 9.2;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minAzimuthAngle = -Math.PI * 0.42;
    controls.maxAzimuthAngle = Math.PI * 0.42;
    controls.target.set(...initialPreset.target);
    controls.update();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.enabled = !prefersReducedMotion;

    const stopAutoCameraOnDrag = () => {
      transitioningCameraRef.current = false;
    };
    controls.addEventListener('start', stopAutoCameraOnDrag);

    // Studio IBL environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const world = buildStudySanctuaryWorld({
      companionType,
      level,
      maxAnisotropy: maxAniso,
      softwareGl,
    });
    worldRef.current = world;
    scene.add(world.worldGroup);

    renderer.compile(scene, camera);

    let viewportWidth = 800;
    let viewportHeight = 600;
    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      viewportWidth = Math.max(120, Math.round(rect.width));
      viewportHeight = Math.max(120, Math.round(rect.height));
      renderer.setSize(viewportWidth, viewportHeight, false);
      camera.aspect = viewportWidth / viewportHeight;
      camera.updateProjectionMatrix();
    };
    syncSize();

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(container);

    // Pre-allocated raycasting & screen-projection scratch objects (zero GC per frame)
    const raycaster = new THREE.Raycaster();
    const rayPointer = new THREE.Vector2();
    const projVec = new THREE.Vector3();
    const clock = new THREE.Clock();

    let pointerX = 0;
    let pointerY = 0;
    let petHovered = false;
    let hoveredPortalId: SanctuaryPortalId | null = null;
    let lastReactHover: SanctuaryPortalId | null = null;
    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let pointerDownPos: { x: number; y: number } | null = null;

    const updateHitTargets = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
      pointerX = THREE.MathUtils.clamp(nx, -1.2, 1.2);
      pointerY = THREE.MathUtils.clamp(ny, -1.2, 1.2);

      if (nx < -1 || nx > 1 || ny < -1 || ny > 1) {
        petHovered = false;
        hoveredPortalId = null;
        if (lastReactHover !== null) {
          lastReactHover = null;
          setHoveredPortal(null);
        }
        canvas.style.cursor = 'grab';
        return;
      }

      rayPointer.set(nx, ny);
      raycaster.setFromCamera(rayPointer, camera);
      const hits = raycaster.intersectObjects(world.hitProxies, false);

      let nextPetHovered = false;
      let nextPortal: SanctuaryPortalId | null = null;

      if (hits.length > 0) {
        const hitObj = hits[0].object;
        if (hitObj === world.rig.hitProxy && showCompanionRef.current) {
          nextPetHovered = true;
        } else if (hitObj.userData.portalId) {
          nextPortal = hitObj.userData.portalId as SanctuaryPortalId;
        }
      }

      petHovered = nextPetHovered;
      hoveredPortalId = nextPortal;
      canvas.style.cursor = nextPetHovered || nextPortal ? 'pointer' : 'grab';
      if (lastReactHover !== nextPortal) {
        lastReactHover = nextPortal;
        setHoveredPortal(nextPortal);
      }
    };

    const handleGlobalMove = (e: PointerEvent) => {
      updateHitTargets(e.clientX, e.clientY);
    };

    const handleCanvasDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (!hoveredPortalId && !petHovered) {
        canvas.style.cursor = 'grabbing';
      }
    };

    const handleCanvasUp = (e: PointerEvent) => {
      canvas.style.cursor = hoveredPortalId || petHovered ? 'pointer' : 'grab';
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 8) return;

      updateHitTargets(e.clientX, e.clientY);
      if (hoveredPortalId) {
        onPortalSelectRef.current?.(hoveredPortalId);
      } else if (petHovered) {
        onCharacterClickRef.current?.();
      }
    };

    const handleCanvasDblClick = () => {
      if (showCompanionRef.current && petHovered) {
        triggerCompanionJumpAndSpin(world.rig, 1.05);
        onCharacterDoubleClickRef.current?.();
      }
    };

    const handleCanvasLeave = () => {
      petHovered = false;
      hoveredPortalId = null;
      if (lastReactHover !== null) {
        lastReactHover = null;
        setHoveredPortal(null);
      }
    };

    window.addEventListener('pointermove', handleGlobalMove, { passive: true });
    canvas.addEventListener('pointerdown', handleCanvasDown);
    canvas.addEventListener('pointerup', handleCanvasUp);
    canvas.addEventListener('dblclick', handleCanvasDblClick);
    canvas.addEventListener('pointerleave', handleCanvasLeave);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      setWebglUnavailable(true);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    let lastScrollBounceTs = 0;
    const handleWindowWheel = (e: WheelEvent) => {
      if (prefersReducedMotion || disposed || !showCompanionRef.current) return;
      if (Math.abs(e.deltaY) < 6) return;
      const now = performance.now();
      if (now - lastScrollBounceTs < 120) return;
      lastScrollBounceTs = now;
      const dir: 1 | -1 = e.deltaY > 0 ? 1 : -1;
      triggerCompanionScrollBounce(world.rig, dir, 0.5);
    };
    window.addEventListener('wheel', handleWindowWheel, { passive: true });

    const syncPortalBadges = () => {
      for (const meta of SANCTUARY_PORTALS) {
        const el = portalBadgeRefs.current[meta.id];
        if (!el) continue;
        projVec.set(meta.worldPos.x, meta.worldPos.y + meta.labelOffsetY, meta.worldPos.z);
        projVec.project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        const sx = ((projVec.x + 1) / 2) * viewportWidth;
        const sy = ((-projVec.y + 1) / 2) * viewportHeight;
        if (sx < 40 || sx > viewportWidth - 40 || sy < 70 || sy > viewportHeight - 90) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
      }
    };

    const afterDraw = (cb: () => void) => {
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          if (!sync) {
            timeoutId = window.setTimeout(cb, 80);
            return;
          }
          const status = gl2.clientWaitSync(sync, 0, 0);
          if (status === gl2.TIMEOUT_EXPIRED) {
            timeoutId = window.setTimeout(poll, 16);
          } else {
            gl2.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 16);
      } else {
        timeoutId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        if (softwareGl) {
          timeoutId = window.setTimeout(tick, 180);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
        return;
      }

      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;
      const dt = Math.min(0.05, Math.max(0.001, delta));

      if (transitioningCameraRef.current) {
        const camAlpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(presetGoalPosRef.current, camAlpha);
        controls.target.lerp(presetGoalTargetRef.current, camAlpha);
        if (
          camera.position.distanceTo(presetGoalPosRef.current) < 0.02 &&
          controls.target.distanceTo(presetGoalTargetRef.current) < 0.02
        ) {
          transitioningCameraRef.current = false;
        }
      }

      controls.update();

      updateStudySanctuaryWorld(world, scene, delta, elapsed, {
        emote: emoteRef.current,
        pointerX,
        pointerY,
        petHovered,
        hoveredPortalId,
        facingYaw: facingYawRef.current,
        skyMood: skyMoodRef.current,
        showCompanion: showCompanionRef.current,
      });

      renderer.render(scene, camera);
      syncPortalBadges();

      if (prefersReducedMotion) return;
      if (softwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (prefersReducedMotion) {
      updateStudySanctuaryWorld(world, scene, 0.016, 0, {
        emote: emoteRef.current,
        pointerX: 0,
        pointerY: 0,
        petHovered: false,
        hoveredPortalId: null,
        facingYaw: facingYawRef.current,
        skyMood: skyMoodRef.current,
        showCompanion: showCompanionRef.current,
      });
      renderer.render(scene, camera);
      syncPortalBadges();
    } else if (softwareGl) {
      tick();
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      worldRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', stopAutoCameraOnDrag);
      controls.dispose();
      window.removeEventListener('pointermove', handleGlobalMove);
      canvas.removeEventListener('pointerdown', handleCanvasDown);
      canvas.removeEventListener('pointerup', handleCanvasUp);
      canvas.removeEventListener('dblclick', handleCanvasDblClick);
      canvas.removeEventListener('pointerleave', handleCanvasLeave);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('wheel', handleWindowWheel);

      disposeObject3D(world.worldGroup);
      envTarget.dispose();
      renderer.dispose();
    };
  }, [companionType, level, webglUnavailable]);

  if (webglUnavailable) {
    return (
      <div
        className={`${className} relative overflow-hidden flex items-center justify-center bg-[#BAE6FD]`}
        aria-label={ariaLabel}
      >
        <img
          src={petMeadowArt}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          onClick={onCharacterClick}
          onDoubleClick={onCharacterDoubleClick}
          className="relative z-10 cursor-pointer"
        >
          <CompanionMascot
            type={companionType}
            level={level}
            mood={mapEmoteToSvgMood(emote)}
            size="lg"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`${className} relative overflow-hidden select-none`}>
      <div ref={containerRef} role="img" aria-label={ariaLabel} className="w-full h-full" />

      {/* Crisp Semantic DOM Portal Tags Anchored to 3D Landmarks (60fps zero-re-render tracking) */}
      {!hidePortalBadges && (
        <div className="pointer-events-none absolute inset-0 z-10 hidden sm:block">
          {SANCTUARY_PORTALS.map((portal) => {
            const isHovered = hoveredPortal === portal.id;
            return (
              <button
                key={portal.id}
                ref={(node) => {
                  portalBadgeRefs.current[portal.id] = node;
                }}
                type="button"
                onClick={() => onPortalSelect?.(portal.id)}
                style={{ opacity: 0 }}
                className={`absolute top-0 left-0 px-3 py-1.5 rounded-2xl border shadow-md transition-shadow duration-150 text-left ${
                  isHovered
                    ? 'bg-[#0F2744] border-white text-white shadow-lg'
                    : 'bg-white/94 border-[#BAE6FD] text-[#0F2744] hover:border-[#0284C7]'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-extrabold whitespace-nowrap leading-none">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: portal.accentHex }}
                  />
                  <span>{portal.label}</span>
                </span>
                <span
                  className={`block text-[10px] font-semibold mt-0.5 whitespace-nowrap leading-none ${
                    isHovered ? 'text-sky-200' : 'text-[#475569]'
                  }`}
                >
                  {portal.sublabel}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
