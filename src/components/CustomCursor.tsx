import { useEffect, useRef, useState } from 'react';
import { useNurseMate } from '../context/NurseMateContext';

export function CustomCursor() {
  const { prefersReducedMotion } = useNurseMate();
  const ringRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const auraRef = useRef<HTMLDivElement>(null);
  const [label, setLabel] = useState<string>('');
  const [isInteractive, setIsInteractive] = useState(false);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return;

    setEnabled(true);
    document.documentElement.classList.add('nm-custom-cursor-active');

    let targetX = -200;
    let targetY = -200;
    let currentX = -200;
    let currentY = -200;
    let auraX = -200;
    let auraY = -200;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetX}px, ${targetY}px, 0) translate(-50%, -50%)`;
      }

      const target = e.target as HTMLElement | null;
      const cursorHost = target?.closest('[data-cursor]') as HTMLElement | null;
      const interactiveEl = target?.closest('a, button, [role="button"], input, textarea, select');

      if (cursorHost) {
        setLabel(cursorHost.getAttribute('data-cursor') || '');
        setIsInteractive(true);
      } else if (interactiveEl) {
        setLabel('');
        setIsInteractive(true);
      } else {
        setLabel('');
        setIsInteractive(false);
      }
    };

    const tick = () => {
      currentX += (targetX - currentX) * 0.22;
      currentY += (targetY - currentY) * 0.22;
      auraX += (targetX - auraX) * 0.09;
      auraY += (targetY - auraY) * 0.09;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      }
      if (auraRef.current) {
        auraRef.current.style.transform = `translate3d(${auraX}px, ${auraY}px, 0) translate(-50%, -50%)`;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      document.documentElement.classList.remove('nm-custom-cursor-active');
      window.removeEventListener('pointermove', onMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [prefersReducedMotion]);

  if (!enabled) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90]">
      {/* Soft spatial cursor illumination aura */}
      <div
        ref={auraRef}
        className="fixed left-0 top-0 h-56 w-56 rounded-full opacity-30"
        style={{
          background: 'radial-gradient(circle, rgba(184,241,53,0.18) 0%, rgba(184,241,53,0) 70%)',
          willChange: 'transform',
        }}
      />

      {/* Precision magnetic follower reticle */}
      <div
        ref={ringRef}
        className={`fixed left-0 top-0 flex items-center justify-center rounded-full border transition-[width,height,background-color,border-color] duration-200 ease-out ${
          label
            ? 'h-16 w-16 border-[#B8F135] bg-[#0B1912]/90 text-[#F6F3EC] shadow-[0_0_24px_rgba(184,241,53,0.28)]'
            : isInteractive
              ? 'h-10 w-10 border-[#B8F135] bg-[#B8F135]/15'
              : 'h-7 w-7 border-[#9CB3A6]/60 bg-transparent'
        }`}
        style={{ willChange: 'transform' }}
      >
        {label ? (
          <span className="px-1.5 text-center text-[10px] font-semibold leading-tight tracking-wide text-[#B8F135]">
            {label}
          </span>
        ) : null}
      </div>

      {/* Zero-latency pointer core */}
      <div
        ref={dotRef}
        className={`fixed left-0 top-0 h-1.5 w-1.5 rounded-full bg-[#B8F135] transition-opacity duration-150 ${
          label ? 'opacity-0' : 'opacity-100'
        }`}
        style={{ willChange: 'transform' }}
      />
    </div>
  );
}
