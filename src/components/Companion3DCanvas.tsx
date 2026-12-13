import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Assistant3DEmote,
  Companion3DRig,
  buildCompanionCharacterRig,
  disposeObject3D,
  triggerCompanionJumpAndSpin,
  triggerCompanionScrollBounce,
  updateCompanionRigAnimation,
} from '../three/companionBuilder';
import type { CompanionType } from '../utils/firestoreSync';
import type { CompanionMood } from '../utils/companion';
import { CompanionMascot } from './CompanionMascot';

interface Companion3DCanvasProps {
  companionType: CompanionType;
  level: number;
  emote?: Assistant3DEmote;
  reactionNonce?: number;
  facingYaw?: number;
  trackGlobalPointer?: boolean;
  reactToScroll?: boolean;
  paused?: boolean;
  className?: string;
  fallbackSize?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
  onCharacterClick?: () => void;
  onCharacterDoubleClick?: () => void;
}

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

export function Companion3DCanvas({
  companionType,
  level,
  emote = 'idle',
  reactionNonce = 0,
  facingYaw = 0,
  trackGlobalPointer = false,
  reactToScroll = true,
  paused = false,
  className = 'w-full h-full',
  fallbackSize = 'lg',
  ariaLabel = 'Nhân vật 3D trợ lý học tập',
  onCharacterClick,
  onCharacterDoubleClick,
}: Companion3DCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const emoteRef = useRef<Assistant3DEmote>(emote);
  const facingYawRef = useRef<number>(facingYaw);
  const reactToScrollRef = useRef<boolean>(reactToScroll);
  const pausedRef = useRef<boolean>(paused);
  const rigRef = useRef<Companion3DRig | null>(null);
  const onClickRef = useRef(onCharacterClick);
  const onDoubleClickRef = useRef(onCharacterDoubleClick);
  const lastReactionNonceRef = useRef<number>(reactionNonce);

  emoteRef.current = emote;
  facingYawRef.current = facingYaw;
  reactToScrollRef.current = reactToScroll;
  pausedRef.current = paused;
  onClickRef.current = onCharacterClick;
  onDoubleClickRef.current = onCharacterDoubleClick;

  useEffect(() => {
    if (reactionNonce !== lastReactionNonceRef.current) {
      lastReactionNonceRef.current = reactionNonce;
      if (rigRef.current) {
        triggerCompanionJumpAndSpin(rigRef.current, 1);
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
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !softwareGl;
    if (!softwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    camera.position.set(0, 1.18, 4.28);
    camera.lookAt(0, 0.92, 0);

    // Calibrated IBL environment via PMREM RoomEnvironment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.75;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Calibrated natural 3-point lighting (Sunlight Key + Sky/Meadow Hemisphere + Soft Rim)
    const hemiLight = new THREE.HemisphereLight(0xcbe6ff, 0x70825a, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 2.2);
    keyLight.position.set(2.8, 4.4, 3.8);
    if (!softwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512);
      keyLight.shadow.bias = -0.0008;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -2;
      keyLight.shadow.camera.right = 2;
      keyLight.shadow.camera.top = 2.4;
      keyLight.shadow.camera.bottom = -1.2;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd8e8f8, 0.85);
    rimLight.position.set(-3.2, 2.8, -3.0);
    scene.add(rimLight);

    let floorReceiver: THREE.Mesh | null = null;
    if (!softwareGl) {
      floorReceiver = new THREE.Mesh(
        new THREE.CircleGeometry(1.35, 24),
        new THREE.ShadowMaterial({ opacity: 0.16 })
      );
      floorReceiver.rotation.x = -Math.PI / 2;
      floorReceiver.position.y = 0.005;
      floorReceiver.receiveShadow = true;
      scene.add(floorReceiver);
    }

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rig = buildCompanionCharacterRig(companionType, level, maxAniso);
    rigRef.current = rig;
    scene.add(rig.root);

    renderer.compile(scene, camera);

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(80, Math.round(rect.width));
      const height = Math.max(80, Math.round(rect.height));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    syncSize();

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(container);

    // Pre-allocated raycasting & pointer tracking objects (zero GC per frame)
    const raycaster = new THREE.Raycaster();
    const rayPointer = new THREE.Vector2();
    const clock = new THREE.Clock();
    let pointerX = 0;
    let pointerY = 0;
    let hovered = false;
    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let pointerDownPos: { x: number; y: number } | null = null;

    const updatePointerFromClient = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
      pointerX = THREE.MathUtils.clamp(nx, -1.2, 1.2);
      pointerY = THREE.MathUtils.clamp(ny, -1.2, 1.2);

      if (nx >= -1 && nx <= 1 && ny >= -1 && ny <= 1) {
        rayPointer.set(nx, ny);
        raycaster.setFromCamera(rayPointer, camera);
        hovered = raycaster.intersectObject(rig.hitProxy, false).length > 0;
      } else {
        hovered = false;
      }
    };

    const handleGlobalMove = (e: PointerEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
    };

    const handleCanvasMove = (e: PointerEvent) => {
      updatePointerFromClient(e.clientX, e.clientY);
    };

    const handleCanvasLeave = () => {
      hovered = false;
      if (!trackGlobalPointer) {
        pointerX = 0;
        pointerY = 0;
      }
    };

    const handleCanvasDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handleCanvasUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist > 7) return;
      onClickRef.current?.();
    };

    const handleCanvasDblClick = () => {
      triggerCompanionJumpAndSpin(rig, 1.05);
      onDoubleClickRef.current?.();
    };

    if (trackGlobalPointer) {
      window.addEventListener('pointermove', handleGlobalMove, { passive: true });
    } else {
      canvas.addEventListener('pointermove', handleCanvasMove);
    }
    canvas.addEventListener('pointerleave', handleCanvasLeave);
    canvas.addEventListener('pointerdown', handleCanvasDown);
    canvas.addEventListener('pointerup', handleCanvasUp);
    canvas.addEventListener('dblclick', handleCanvasDblClick);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      setWebglUnavailable(true);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    let lastScrollBounceTs = 0;

    const triggerBounceFromDelta = (deltaY: number, minIntervalMs: number) => {
      if (prefersReducedMotion || !reactToScrollRef.current || pausedRef.current || disposed) return;
      if (Math.abs(deltaY) < 4) return;
      const now = performance.now();
      if (now - lastScrollBounceTs < minIntervalMs) return;
      lastScrollBounceTs = now;
      const dir: 1 | -1 = deltaY > 0 ? 1 : -1;
      const intensity = THREE.MathUtils.clamp(Math.abs(deltaY) / 90, 0.35, 1.25);
      triggerCompanionScrollBounce(rig, dir, intensity);
    };

    const handleWindowScroll = () => {
      const nextY = window.scrollY;
      const dy = nextY - lastScrollY;
      lastScrollY = nextY;
      triggerBounceFromDelta(dy, 75);
    };

    const handleWindowWheel = (e: WheelEvent) => {
      triggerBounceFromDelta(e.deltaY, 95);
    };

    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    window.addEventListener('wheel', handleWindowWheel, { passive: true });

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
      if (document.hidden || pausedRef.current) {
        if (softwareGl) {
          timeoutId = window.setTimeout(tick, 180);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
        return;
      }

      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;
      updateCompanionRigAnimation(rig, delta, elapsed, {
        emote: emoteRef.current,
        pointerX,
        pointerY,
        hovered,
        facingYaw: facingYawRef.current,
      });
      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (softwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (prefersReducedMotion) {
      updateCompanionRigAnimation(rig, 0.016, 0, {
        emote: emoteRef.current,
        pointerX: 0,
        pointerY: 0,
        hovered: false,
        facingYaw: facingYawRef.current,
      });
      renderer.render(scene, camera);
    } else if (softwareGl) {
      tick();
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      rigRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      resizeObserver.disconnect();
      if (trackGlobalPointer) {
        window.removeEventListener('pointermove', handleGlobalMove);
      } else {
        canvas.removeEventListener('pointermove', handleCanvasMove);
      }
      canvas.removeEventListener('pointerleave', handleCanvasLeave);
      canvas.removeEventListener('pointerdown', handleCanvasDown);
      canvas.removeEventListener('pointerup', handleCanvasUp);
      canvas.removeEventListener('dblclick', handleCanvasDblClick);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('scroll', handleWindowScroll);
      window.removeEventListener('wheel', handleWindowWheel);

      disposeObject3D(rig.root);
      if (floorReceiver) disposeObject3D(floorReceiver);
      envTarget.dispose();
      renderer.dispose();
    };
  }, [companionType, level, trackGlobalPointer, webglUnavailable]);

  if (webglUnavailable) {
    return (
      <div
        className={`${className} flex items-center justify-center cursor-pointer`}
        onClick={onCharacterClick}
        onDoubleClick={onCharacterDoubleClick}
        aria-label={ariaLabel}
      >
        <CompanionMascot
          type={companionType}
          level={level}
          mood={mapEmoteToSvgMood(emote)}
          size={fallbackSize}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className={`${className} select-none`}
    />
  );
}
