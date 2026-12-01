import { AnimatePresence, motion } from 'motion/react';
import { useNurseMate } from '../context/NurseMateContext';
import type { AppView } from '../types/nursemate';

const VIEW_LABELS: Record<AppView, string> = {
  home: 'NurseMate World',
  hub: 'Personal Care Hub',
  nurse: 'Portal 01 · AI Nurse Station',
  therapist: 'Portal 02 · Wellbeing Sanctuary',
  hospitals: 'Portal 03 · Hospital Connect',
  sos: 'Portal 04 · Emergency SOS',
};

export function TransitionCurtain() {
  const { transitionTarget } = useNurseMate();

  return (
    <AnimatePresence>
      {transitionTarget ? (
        <motion.div
          key="portal-transition"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.32, ease: [0.32, 0.72, 0, 1] } }}
          exit={{ opacity: 0, transition: { duration: 0.5, ease: [0.4, 0, 0.2, 1] } }}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-[#060D09] text-[#F6F3EC]"
          aria-live="polite"
        >
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.45, delay: 0.08, ease: [0.32, 0.72, 0, 1] } }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.25 } }}
            className="flex flex-col items-center gap-3 px-6 text-center"
          >
            <span className="text-xs font-medium tracking-wide text-[#9CB3A6]">
              Entering environment
            </span>
            <p className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              {VIEW_LABELS[transitionTarget]}
            </p>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
