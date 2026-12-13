'use client';

import { useEffect, useRef, useState } from 'react';
import { Sparkles, Trophy, X } from 'lucide-react';
import {
  DECK_COMPLETE_CELEBRATION_EVENT,
  DeckCelebrationDetail,
} from '../utils/petBridge';

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  secondaryColor: string;
  style: 'chrysanthemum' | 'ring' | 'starburst' | 'peony' | 'willow';
  trail: Array<{ x: number; y: number }>;
}

interface FireworkSpark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  decay: number;
  size: number;
  gravity: number;
  drag: number;
  twinkle: boolean;
}

interface BurstFlash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  alpha: number;
}

interface ConfettiSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  width: number;
  height: number;
  color: string;
  alpha: number;
}

const FIREWORK_PALETTES: Array<[string, string]> = [
  ['#FACC15', '#FEF08A'], // Golden sun
  ['#38BDF8', '#BAE6FD'], // Sky azure
  ['#F43F5E', '#FDA4AF'], // Coral rose
  ['#34D399', '#A7F3D0'], // Emerald mint
  ['#A78BFA', '#DDD6FE'], // Lavender violet
  ['#FB923C', '#FED7AA'], // Tangerine glow
  ['#EC4899', '#FBCFE8'], // Blossom pink
];

const CELEBRATION_DURATION_MS = 5000;

export function FireworksCelebration() {
  const [celebration, setCelebration] = useState<DeckCelebrationDetail | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onCelebrate = (raw: Event) => {
      const detail = (raw as CustomEvent<DeckCelebrationDetail>).detail;
      if (!detail) return;
      setCelebration(detail);
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
      hideTimerRef.current = window.setTimeout(() => {
        setCelebration(null);
      }, CELEBRATION_DURATION_MS);
    };

    window.addEventListener(DECK_COMPLETE_CELEBRATION_EVENT, onCelebrate);
    return () => {
      window.removeEventListener(DECK_COMPLETE_CELEBRATION_EVENT, onCelebrate);
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!celebration) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const rockets: FireworkRocket[] = [];
    const sparks: FireworkSpark[] = [];
    const flashes: BurstFlash[] = [];
    const confetti: ConfettiSpark[] = [];

    const spawnBurstConfetti = (rx: number, ry: number, primary: string, secondary: string) => {
      if (prefersReducedMotion) return;
      const palette = [primary, secondary, '#FACC15', '#38BDF8', '#FFFFFF'];
      for (let c = 0; c < 12; c++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.6 + Math.random() * 3.4;
        confetti.push({
          x: rx,
          y: ry,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.24,
          width: 5 + Math.random() * 4,
          height: 3 + Math.random() * 3,
          color: palette[c % palette.length],
          alpha: 0.95,
        });
      }
    };

    const explodeRocket = (
      rx: number,
      ry: number,
      primary: string,
      secondary: string,
      style: FireworkRocket['style']
    ) => {
      flashes.push({
        x: rx,
        y: ry,
        radius: 8,
        maxRadius: style === 'willow' || style === 'peony' ? 92 : 76,
        color: primary,
        alpha: 0.65,
      });

      const count =
        style === 'ring'
          ? 64
          : style === 'starburst'
          ? 74
          : style === 'peony'
          ? 84
          : style === 'willow'
          ? 70
          : 68;

      for (let i = 0; i < count; i++) {
        const isPeonyInner = style === 'peony' && i >= count / 2;
        const angle =
          style === 'ring'
            ? (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.07
            : isPeonyInner
            ? (Math.PI * 2 * (i - count / 2)) / (count / 2) + (Math.random() - 0.5) * 0.1
            : Math.random() * Math.PI * 2;

        const baseSpeed =
          style === 'ring'
            ? 4.9 + Math.random() * 1.15
            : style === 'peony'
            ? isPeonyInner
              ? 2.8 + Math.random() * 0.9
              : 5.4 + Math.random() * 1.3
            : style === 'willow'
            ? 2.5 + Math.random() * 3.9
            : style === 'starburst'
            ? i % 5 === 0
              ? 6.9
              : 2.9 + Math.random() * 2.8
            : 2.4 + Math.random() * 5.1;

        const color = isPeonyInner
          ? secondary
          : style === 'willow'
          ? i % 4 === 0
            ? '#FFFFFF'
            : '#FDE047'
          : i % 3 === 0
          ? secondary
          : i % 7 === 0
          ? '#FFFFFF'
          : primary;

        sparks.push({
          x: rx,
          y: ry,
          prevX: rx,
          prevY: ry,
          vx: Math.cos(angle) * baseSpeed,
          vy: Math.sin(angle) * baseSpeed,
          color,
          alpha: 1,
          decay:
            style === 'willow'
              ? 0.0085 + Math.random() * 0.0065
              : 0.011 + Math.random() * 0.01,
          size:
            style === 'starburst' && i % 5 === 0
              ? 3.4
              : style === 'willow'
              ? 2.2 + Math.random() * 1.4
              : 1.9 + Math.random() * 1.9,
          gravity: style === 'ring' ? 0.055 : style === 'willow' ? 0.105 : 0.082,
          drag: style === 'willow' ? 0.955 : 0.968,
          twinkle: style === 'willow' ? Math.random() < 0.72 : Math.random() < 0.5,
        });
      }

      // Bright inner flash core
      for (let k = 0; k < 16; k++) {
        const angle = (Math.PI * 2 * k) / 16;
        const spd = 1.2 + Math.random() * 1.7;
        sparks.push({
          x: rx,
          y: ry,
          prevX: rx,
          prevY: ry,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          color: '#FFFFFF',
          alpha: 1,
          decay: 0.026,
          size: 2.6,
          gravity: 0.03,
          drag: 0.965,
          twinkle: false,
        });
      }

      spawnBurstConfetti(rx, ry, primary, secondary);
    };

    const launchRocket = (xRatio: number, targetYRatio: number, paletteIdx: number) => {
      const [primary, secondary] = FIREWORK_PALETTES[paletteIdx % FIREWORK_PALETTES.length];
      const styles: FireworkRocket['style'][] = [
        'chrysanthemum',
        'ring',
        'starburst',
        'peony',
        'willow',
      ];
      const style = styles[paletteIdx % styles.length];
      const startX = width * xRatio;
      const startY = height * 0.96;
      const targetY = height * targetYRatio;
      const travelFrames = 26 + Math.random() * 8;
      const vy = -(startY - targetY) / travelFrames - 0.12 * travelFrames * 0.5;
      rockets.push({
        x: startX,
        y: startY,
        vx: (Math.random() - 0.5) * 1.7,
        vy,
        targetY,
        color: primary,
        secondaryColor: secondary,
        style,
        trail: [],
      });
    };

    if (prefersReducedMotion) {
      explodeRocket(width * 0.25, height * 0.28, '#FACC15', '#FEF08A', 'starburst');
      explodeRocket(width * 0.5, height * 0.22, '#38BDF8', '#BAE6FD', 'peony');
      explodeRocket(width * 0.75, height * 0.28, '#F43F5E', '#FDA4AF', 'chrysanthemum');
    }

    const waveTimers: number[] = [];
    if (!prefersReducedMotion) {
      const launchPlan: Array<{ delay: number; xRatio: number; yRatio: number; idx: number }> = [
        { delay: 0, xRatio: 0.2, yRatio: 0.28, idx: 0 },
        { delay: 110, xRatio: 0.8, yRatio: 0.26, idx: 1 },
        { delay: 260, xRatio: 0.5, yRatio: 0.19, idx: 2 },
        { delay: 560, xRatio: 0.32, yRatio: 0.31, idx: 3 },
        { delay: 720, xRatio: 0.68, yRatio: 0.29, idx: 4 },
        { delay: 1020, xRatio: 0.15, yRatio: 0.24, idx: 5 },
        { delay: 1180, xRatio: 0.85, yRatio: 0.24, idx: 6 },
        { delay: 1460, xRatio: 0.44, yRatio: 0.22, idx: 0 },
        { delay: 1620, xRatio: 0.58, yRatio: 0.24, idx: 1 },
        { delay: 1960, xRatio: 0.28, yRatio: 0.26, idx: 2 },
        { delay: 2140, xRatio: 0.72, yRatio: 0.25, idx: 4 },
        { delay: 2480, xRatio: 0.5, yRatio: 0.2, idx: 3 },
        { delay: 2660, xRatio: 0.36, yRatio: 0.28, idx: 6 },
        { delay: 2820, xRatio: 0.64, yRatio: 0.28, idx: 0 },
      ];
      for (const item of launchPlan) {
        waveTimers.push(
          window.setTimeout(() => {
            launchRocket(item.xRatio, item.yRatio, item.idx);
          }, item.delay)
        );
      }
    }

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Luminous expanding burst rings & glow flash
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.radius += (f.maxRadius - f.radius) * 0.18 + 1.5;
        f.alpha *= 0.88;
        if (f.alpha <= 0.02) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, `rgba(255,255,255,${f.alpha * 0.55})`);
        grad.addColorStop(0.45, f.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = f.alpha * 0.45;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = f.alpha * 0.7;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 9) r.trail.shift();

        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.12;

        // Draw rocket trail
        for (let t = 0; t < r.trail.length; t++) {
          const pt = r.trail[t];
          const progress = (t + 1) / r.trail.length;
          ctx.globalAlpha = progress * 0.72;
          ctx.fillStyle = r.secondaryColor;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.6 + progress * 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 3.2, 0, Math.PI * 2);
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.6) {
          explodeRocket(r.x, r.y, r.color, r.secondaryColor, r.style);
          rockets.splice(i, 1);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.prevX = s.x;
        s.prevY = s.y;
        s.vx *= s.drag;
        s.vy *= s.drag;
        s.vy += s.gravity;
        s.x += s.vx;
        s.y += s.vy;
        s.alpha -= prefersReducedMotion ? 0.008 : s.decay;

        if (s.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const flicker = s.twinkle && Math.random() < 0.25 ? 0.42 : 1;
        ctx.globalAlpha = Math.max(0, Math.min(1, s.alpha * flicker));
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.prevX, s.prevY);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();

        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.vx *= 0.985;
        c.vy = Math.min(2.6, c.vy + 0.045);
        c.x += c.vx + Math.sin(c.rotation) * 0.4;
        c.y += c.vy;
        c.rotation += c.vRot;
        c.alpha -= 0.006;

        if (c.alpha <= 0.02 || c.y > height + 20) {
          confetti.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rotation);
        ctx.globalAlpha = Math.max(0, Math.min(1, c.alpha));
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.width * 0.5, -c.height * 0.5, c.width, c.height);
        ctx.restore();
      }

      ctx.globalAlpha = 1;

      if (rockets.length > 0 || sparks.length > 0 || flashes.length > 0 || confetti.length > 0) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      for (const id of waveTimers) window.clearTimeout(id);
    };
  }, [celebration]);

  if (!celebration) return null;

  const isPerfect =
    typeof celebration.isPerfect === 'boolean'
      ? celebration.isPerfect
      : typeof celebration.score === 'number' &&
        typeof celebration.total === 'number' &&
        celebration.total > 0
      ? celebration.score >= celebration.total
      : false;

  const headline =
    celebration.headline ||
    (isPerfect ? 'Hoàn thành xuất sắc 100%!' : 'Hoàn thành bộ từ vựng!');

  const fallbackSubtitle =
    typeof celebration.score === 'number' && typeof celebration.total === 'number'
      ? isPerfect
        ? `Đạt tuyệt đối ${celebration.score}/${celebration.total} từ vựng!`
        : `Chúc mừng! Đạt ${celebration.score}/${celebration.total} từ vựng!`
      : 'Chúc mừng bạn đã hoàn thành trọn vẹn bộ từ vựng!';

  return (
    <div
      className="fixed inset-0 z-[90] pointer-events-none overflow-hidden"
      aria-live="polite"
      role="status"
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      <div className="relative z-10 flex justify-center px-4 pt-5 sm:pt-7">
        <div
          className={`pointer-events-auto atelier-card-enter flex items-center gap-3.5 max-w-md w-full sm:w-auto rounded-2xl bg-[#FFFDF7]/95 backdrop-blur-md border-2 px-4 py-3 ${
            isPerfect
              ? 'border-[#FACC15] shadow-[0_18px_48px_-10px_rgba(245,158,11,0.45)]'
              : 'border-[#38BDF8] shadow-[0_18px_48px_-10px_rgba(14,165,233,0.38)]'
          }`}
        >
          <div
            className={`w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0 shadow-sm ${
              isPerfect
                ? 'bg-gradient-to-br from-[#FACC15] to-[#F59E0B]'
                : 'bg-gradient-to-br from-[#0EA5E9] to-[#2563EB]'
            }`}
          >
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div
              className={`flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide ${
                isPerfect ? 'text-[#B45309]' : 'text-[#0369A1]'
              }`}
            >
              <Sparkles
                className={`w-3.5 h-3.5 ${isPerfect ? 'text-[#F59E0B]' : 'text-[#0EA5E9]'}`}
              />
              <span>{headline}</span>
            </div>
            {celebration.deckTitle && (
              <p className="mt-0.5 text-sm font-display font-extrabold text-[#0F2744] truncate">
                {celebration.deckTitle}
              </p>
            )}
            <p className="text-xs font-medium text-[#5A6577] truncate">
              {celebration.subtitle || fallbackSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            aria-label="Đóng thông báo chúc mừng"
            className={`p-1.5 rounded-lg text-[#5A6577] hover:text-[#0F2744] transition-colors shrink-0 ${
              isPerfect ? 'hover:bg-[#FEF3C7]/70' : 'hover:bg-[#E0F2FE]/70'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
