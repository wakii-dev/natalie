'use client';

import { useEffect, useRef } from 'react';

interface StreakConfettiBurstProps {
  burstKey: number;
  origin: { x: number; y: number } | null;
}

interface BurstParticle {
  kind: 'star5' | 'sparkle4' | 'glowOrb';
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  glowColor: string;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  twinklePhase: number;
}

const CONFETTI_COLORS: Array<{ color: string; glow: string }> = [
  { color: '#F59E0B', glow: 'rgba(245, 158, 11, 0.75)' },  // Golden amber
  { color: '#0EA5E9', glow: 'rgba(14, 165, 233, 0.75)' },  // Sky azure
  { color: '#F43F5E', glow: 'rgba(244, 63, 94, 0.75)' },   // Coral rose
  { color: '#10B981', glow: 'rgba(16, 185, 129, 0.75)' },  // Emerald mint
  { color: '#8B5CF6', glow: 'rgba(139, 92, 246, 0.75)' },  // Royal violet
  { color: '#FB923C', glow: 'rgba(251, 146, 60, 0.75)' },  // Tangerine
  { color: '#EC4899', glow: 'rgba(236, 72, 153, 0.75)' },  // Blossom pink
];

function traceStarPolygon(
  ctx: CanvasRenderingContext2D,
  points: number,
  outerRadius: number,
  innerRadius: number
) {
  const step = Math.PI / points;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = i * step - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function StreakConfettiBurst({ burstKey, origin }: StreakConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const originRef = useRef(origin);
  originRef.current = origin;

  useEffect(() => {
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
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const start = originRef.current ?? { x: width * 0.82, y: 28 };
    const particles: BurstParticle[] = [];

    if (!prefersReducedMotion) {
      // Multi-colored 5-point stars and 4-point sparkle stars
      const starCount = 18;
      for (let i = 0; i < starCount; i++) {
        const palette = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
        const angle = (Math.PI * 2 * i) / starCount + (Math.random() - 0.5) * 0.28;
        const speed = 2.6 + Math.random() * 4.2;
        const rawVy = Math.sin(angle) * speed;
        const vy = rawVy < 0 ? rawVy * 0.55 - 0.4 : rawVy * 0.95 + 0.6;
        particles.push({
          kind: i % 3 === 0 ? 'sparkle4' : 'star5',
          x: start.x,
          y: start.y,
          prevX: start.x,
          prevY: start.y,
          vx: Math.cos(angle) * speed,
          vy,
          size: i % 3 === 0 ? 5.5 + Math.random() * 3.5 : 4.8 + Math.random() * 3.4,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.2,
          color: palette.color,
          glowColor: palette.glow,
          alpha: 1,
          decay: 0.013 + Math.random() * 0.007,
          gravity: 0.125,
          drag: 0.968,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }

      // Custom glowing orb sparks with comet trails
      const orbCount = 26;
      for (let i = 0; i < orbCount; i++) {
        const palette = CONFETTI_COLORS[(i + 2) % CONFETTI_COLORS.length];
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.8 + Math.random() * 5.2;
        const rawVy = Math.sin(angle) * speed;
        const vy = rawVy < 0 ? rawVy * 0.5 : rawVy + 0.45;
        particles.push({
          kind: 'glowOrb',
          x: start.x,
          y: start.y,
          prevX: start.x,
          prevY: start.y,
          vx: Math.cos(angle) * speed,
          vy,
          size: 2.8 + Math.random() * 2.8,
          rotation: 0,
          vRot: 0,
          color: palette.color,
          glowColor: palette.glow,
          alpha: 1,
          decay: 0.015 + Math.random() * 0.01,
          gravity: 0.095,
          drag: 0.962,
          twinklePhase: Math.random() * Math.PI * 2,
        });
      }
    }

    let ringRadius = 10;
    let ringAlpha = prefersReducedMotion ? 0 : 0.72;
    let frame = 0;
    let rafId = 0;

    const render = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      // Expanding warm radial shockwave ring from the badge coordinates
      if (ringAlpha > 0.02) {
        ringRadius += (62 - ringRadius) * 0.2 + 1.2;
        ringAlpha *= 0.87;
        ctx.save();
        ctx.globalAlpha = ringAlpha;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = 'rgba(245, 158, 11, 0.7)';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(start.x, start.y, ringRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.prevX = p.x;
        p.prevY = p.y;
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.alpha -= p.decay;

        if (p.alpha <= 0.02 || p.y > height + 30) {
          particles.splice(i, 1);
          continue;
        }

        const twinkle = 0.78 + 0.22 * Math.sin(frame * 0.35 + p.twinklePhase);
        const alpha = Math.max(0, Math.min(1, p.alpha * twinkle));

        if (p.kind === 'glowOrb') {
          // Luminous trail + radial glowing particle
          ctx.save();
          ctx.globalAlpha = alpha * 0.7;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.85;
          ctx.lineCap = 'round';
          ctx.shadowColor = p.glowColor;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(p.prevX, p.prevY);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();

          const haloRadius = p.size * 2.5;
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloRadius);
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.35, p.color);
          grad.addColorStop(0.7, p.glowColor);
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.globalAlpha = alpha;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, haloRadius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          continue;
        }

        // Multi-colored star & 4-point sparkle shapes with glow
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.shadowColor = p.glowColor;
        ctx.shadowBlur = 11;
        ctx.fillStyle = p.color;

        if (p.kind === 'star5') {
          traceStarPolygon(ctx, 5, p.size, p.size * 0.46);
        } else {
          traceStarPolygon(ctx, 4, p.size * 1.1, p.size * 0.34);
        }
        ctx.fill();

        // Crisp specular highlight in star center
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (particles.length > 0 || ringAlpha > 0.02) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [burstKey]);

  return (
    <div
      aria-hidden="true"
      data-testid="header-streak-confetti"
      className="fixed inset-0 z-[60] pointer-events-none overflow-hidden"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}
