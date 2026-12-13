import { useEffect, useRef, useState } from 'react';
import { BookOpen, Gamepad2, GraduationCap, MessageCircle } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  paused?: boolean;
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
  paused = false,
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
  const pausedRef = useRef<boolean>(paused);
  const resumeLoopRef = useRef<(() => void) | null>(null);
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
  pausedRef.current = paused;
  onCharacterClickRef.current = onCharacterClick;
  onCharacterDoubleClickRef.current = onCharacterDoubleClick;
  onPortalSelectRef.current = onPortalSelect;

  useEffect(() => {
    if (!paused) {
      resumeLoopRef.current?.();
    }
  }, [paused]);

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
    renderer.toneMappingExposure = 1.02;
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
    scene.fog = new THREE.FogExp2(0xdceeff, 0.011);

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

    // Outdoor Daylight Sky + Sun Disc + Earthy Meadow Bounce PMREM Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(10, 32, 16);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(5.4, 8.6, 5.2).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 zenith = vec3(0.11, 0.36, 0.72);
          vec3 horizon = vec3(0.76, 0.88, 0.98);
          vec3 ground = vec3(0.22, 0.31, 0.18);
          vec3 deepGround = vec3(0.12, 0.16, 0.11);
          vec3 col = h >= 0.0
            ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.52))
            : mix(horizon * 0.65, mix(ground, deepGround, clamp(-h * 1.4, 0.0, 1.0)), pow(clamp(-h, 0.0, 1.0), 0.45));

          float sunDot = max(dot(d, uSunDir), 0.0);
          col += vec3(1.0, 0.88, 0.68) * pow(sunDot, 10.0) * 0.65;
          col += vec3(1.0, 0.95, 0.85) * pow(sunDot, 140.0) * 3.8;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const envSphere = new THREE.Mesh(envGeo, envMat);
    envScene.add(envSphere);
    const envTarget = pmremGenerator.fromScene(envScene, 0.025);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.88;
    envGeo.dispose();
    envMat.dispose();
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
      if (pausedRef.current) {
        renderer.render(scene, camera);
      }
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

    let loopActive = false;

    const tick = () => {
      if (disposed || pausedRef.current) {
        loopActive = false;
        return;
      }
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

      if (prefersReducedMotion) {
        loopActive = false;
        return;
      }
      if (softwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startOrResumeLoop = () => {
      if (disposed || pausedRef.current || loopActive || prefersReducedMotion) return;
      clock.getDelta();
      loopActive = true;
      if (softwareGl) {
        tick();
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    resumeLoopRef.current = startOrResumeLoop;

    if (prefersReducedMotion || pausedRef.current) {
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
    } else {
      startOrResumeLoop();
    }

    return () => {
      disposed = true;
      loopActive = false;
      resumeLoopRef.current = null;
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

      {/* Crisp Semantic DOM Portal Pins Anchored to 3D Landmarks (60fps zero-re-render tracking) */}
      {!hidePortalBadges && (
        <div className="pointer-events-none absolute inset-0 z-10 hidden sm:block">
          {SANCTUARY_PORTALS.map((portal, idx) => {
            const isHovered = hoveredPortal === portal.id;
            const PortalIcon =
              portal.id === 'classroom'
                ? BookOpen
                : portal.id === 'grammar'
                ? GraduationCap
                : portal.id === 'games'
                ? Gamepad2
                : MessageCircle;
            const floatClass = idx % 2 === 0 ? 'sanctuary-float' : 'sanctuary-float-alt';
            return (
              <button
                key={portal.id}
                ref={(node) => {
                  portalBadgeRefs.current[portal.id] = node;
                }}
                type="button"
                onClick={() => onPortalSelect?.(portal.id)}
                style={{ opacity: 0 }}
                className="group absolute top-0 left-0 text-left focus:outline-none"
              >
                <span
                  className={`${floatClass} inline-flex items-center gap-2 rounded-full pl-1.5 pr-3 py-1 backdrop-blur-md backdrop-saturate-150 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-active:scale-95 ${
                    isHovered
                      ? 'bg-[#0B1B34]/74 text-white border border-white/35 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_14px_34px_-6px_rgba(8,22,44,0.45)]'
                      : 'bg-white/50 text-[#0B1B34] border border-white/65 ring-1 ring-[#0F2744]/[0.05] shadow-[inset_0_1px_1px_rgba(255,255,255,0.72),0_10px_28px_-6px_rgba(12,35,64,0.2)] group-hover:bg-white/72'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="sanctuary-orb-pulse w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0 shadow-xs transition-transform duration-200 group-hover:rotate-6"
                    style={{ backgroundColor: portal.accentHex }}
                  >
                    <PortalIcon className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0 leading-none">
                    <span className="block text-[11px] font-extrabold tracking-tight whitespace-nowrap">
                      {portal.label}
                    </span>
                    <span
                      className={`block text-[9.5px] font-medium mt-0.5 whitespace-nowrap ${
                        isHovered ? 'text-sky-200/95' : 'text-[#334155]'
                      }`}
                    >
                      {portal.sublabel}
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
