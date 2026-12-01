import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNurseMate } from '../context/NurseMateContext';

export function OpeningSequence({ onComplete }: { onComplete: () => void }) {
  const { prefersReducedMotion } = useNurseMate();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(!prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) {
      setVisible(false);
      onComplete();
      return;
    }

    const start = performance.now();
    const duration = 1150;
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        window.setTimeout(() => {
          setVisible(false);
          onComplete();
        }, 180);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [onComplete, prefersReducedMotion]);

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="opening-curtain"
          initial={{ y: 0, opacity: 1 }}
          exit={{ y: '-100%', opacity: 0.98 }}
          transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[80] flex flex-col justify-between bg-[#060D09] px-6 py-8 text-[#F6F3EC] md:px-12 md:py-10"
          role="dialog"
          aria-label="NurseMate loading sequence"
        >
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-semibold tracking-tight text-[#F6F3EC]">
              NurseMate
            </span>
            <button
              type="button"
              onClick={() => {
                setVisible(false);
                onComplete();
              }}
              className="rounded-lg border border-[#F6F3EC]/20 px-3 py-1.5 text-xs font-medium text-[#F6F3EC]/80 transition-colors hover:border-[#B8F135] hover:text-[#B8F135]"
            >
              Skip intro
            </button>
          </div>

          <div className="mx-auto flex w-full max-w-2xl flex-col items-start gap-6">
            <p className="text-sm font-medium text-[#9CB3A6]">
              Personal Care · Interactive Environment
            </p>
            <h2 className="font-display text-4xl font-semibold tracking-tight text-[#F6F3EC] sm:text-5xl md:text-6xl">
              A new dimension of personal care.
            </h2>
            <div className="h-[2px] w-full overflow-hidden rounded-full bg-[#F6F3EC]/15">
              <div
                className="h-full bg-[#B8F135] transition-transform duration-75"
                style={{
                  transform: `scaleX(${progress / 100})`,
                  transformOrigin: 'left center',
                }}
              />
            </div>
          </div>

          <div className="flex items-end justify-between text-xs text-[#9CB3A6]">
            <span>Preparing spatial care environment</span>
            <span className="font-mono-data text-xl font-medium text-[#F6F3EC] tabular-nums">
              {String(progress).padStart(3, '0')}%
            </span>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
