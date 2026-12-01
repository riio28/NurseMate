import { useEffect, useRef } from 'react';
import { useNurseMate } from '../context/NurseMateContext';

interface Particle {
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  hue: string;
}

export function HeroParticleBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { prefersReducedMotion } = useNurseMate();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || prefersReducedMotion) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = canvas.clientWidth || 900;
    let height = canvas.clientHeight || 620;

    const resize = () => {
      if (!canvas) return;
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || 620;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = window.innerWidth < 768 ? 70 : 145;
    const particles: Particle[] = Array.from({ length: count }, (_, i) => {
      const angle = Math.random() * Math.PI * 2;
      const rad = 110 + Math.random() * Math.min(width, height) * 0.42;
      const bx = width * 0.5 + Math.cos(angle) * rad;
      const by = height * 0.48 + Math.sin(angle) * rad * 0.78;
      return {
        baseX: bx,
        baseY: by,
        x: bx,
        y: by,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.35,
        size: 1.2 + (i % 4) * 0.65,
        alpha: 0.22 + Math.random() * 0.55,
        hue: i % 3 === 0 ? '184, 241, 53' : i % 3 === 1 ? '156, 179, 166' : '236, 252, 203',
      };
    });

    const pointer = { x: width * 0.5, y: height * 0.48, active: false };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', resize);

    let rafId = 0;
    let t = 0;

    const tick = () => {
      t += 0.012;
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        // Gentle orbital drift around home anchor
        const targetX = p.baseX + Math.cos(t + p.baseY * 0.01) * 14;
        const targetY = p.baseY + Math.sin(t + p.baseX * 0.01) * 14;

        p.vx += (targetX - p.x) * 0.015;
        p.vy += (targetY - p.y) * 0.015;

        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 160 && dist > 1) {
            const force = ((160 - dist) / 160) * 0.85;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        p.vx *= 0.91;
        p.vy *= 0.91;
        p.x += p.vx;
        p.y += p.vy;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${p.hue}, ${p.alpha})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
