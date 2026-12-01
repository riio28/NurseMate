import { Suspense, lazy, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CustomCursor } from './components/CustomCursor';
import { LandingWorld } from './components/LandingWorld';
import { Navbar } from './components/Navbar';
import { OpeningSequence } from './components/OpeningSequence';
import { TransitionCurtain } from './components/TransitionCurtain';
import { NurseMateProvider, useNurseMate } from './context/NurseMateContext';

const AiNurseModule = lazy(() =>
  import('./components/modules/AiNurseModule').then((m) => ({ default: m.AiNurseModule })),
);
const AiTherapistModule = lazy(() =>
  import('./components/modules/AiTherapistModule').then((m) => ({ default: m.AiTherapistModule })),
);
const HospitalConnectModule = lazy(() =>
  import('./components/modules/HospitalConnectModule').then((m) => ({
    default: m.HospitalConnectModule,
  })),
);
const EmergencySosModule = lazy(() =>
  import('./components/modules/EmergencySosModule').then((m) => ({
    default: m.EmergencySosModule,
  })),
);
const CareHubModule = lazy(() =>
  import('./components/modules/CareHubModule').then((m) => ({ default: m.CareHubModule })),
);

function ModuleLoadingFallback() {
  return (
    <div className="flex min-h-[65vh] items-center justify-center bg-[#111413] px-6 text-sm text-[#9CB3A6]">
      Preparing environment...
    </div>
  );
}

function MobileBottomNav() {
  const { activeView, navigateTo } = useNurseMate();

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-[#F6F3EC]/12 bg-[#111413]/95 text-[#F6F3EC] md:hidden"
    >
      {(
        [
          ['home', 'World'],
          ['nurse', 'Nurse'],
          ['therapist', 'Calm'],
          ['hospitals', 'Map'],
          ['sos', 'SOS'],
        ] as const
      ).map(([view, label]) => {
        const active = activeView === view;
        return (
          <button
            key={view}
            type="button"
            onClick={() => navigateTo(view)}
            className={`flex min-h-[50px] items-center justify-center text-xs font-semibold transition-colors ${
              active
                ? view === 'sos'
                  ? 'bg-[#DC2626] text-white'
                  : 'text-[#B8F135]'
                : view === 'sos'
                  ? 'text-[#FCA5A5]'
                  : 'text-[#F6F3EC]/75'
            }`}
          >
            {label}
          </button>
        );
      })}
    </nav>
  );
}

function NurseMateShell() {
  const { activeView } = useNurseMate();
  const [introDone, setIntroDone] = useState(false);

  return (
    <div className="min-h-screen pb-14 md:pb-0">
      <CustomCursor />
      {!introDone ? <OpeningSequence onComplete={() => setIntroDone(true)} /> : null}
      <TransitionCurtain />
      <Navbar />

      <main>
        {/* key remounts on view change so each page fades in softly behind the curtain */}
        <div key={activeView} className="nm-view-enter">
        {activeView === 'home' ? <LandingWorld introDone={introDone} /> : null}

        {activeView === 'nurse' ? (
          <Suspense fallback={<ModuleLoadingFallback />}>
            <AiNurseModule />
          </Suspense>
        ) : null}

        {activeView === 'therapist' ? (
          <Suspense fallback={<ModuleLoadingFallback />}>
            <AiTherapistModule />
          </Suspense>
        ) : null}

        {activeView === 'hospitals' ? (
          <Suspense fallback={<ModuleLoadingFallback />}>
            <HospitalConnectModule />
          </Suspense>
        ) : null}

        {activeView === 'sos' ? (
          <Suspense fallback={<ModuleLoadingFallback />}>
            <EmergencySosModule />
          </Suspense>
        ) : null}

        {activeView === 'hub' ? (
          <Suspense fallback={<ModuleLoadingFallback />}>
            <CareHubModule />
          </Suspense>
        ) : null}
        </div>
      </main>

      <AuthModal />
      <MobileBottomNav />
    </div>
  );
}

export default function App() {
  return (
    <NurseMateProvider>
      <NurseMateShell />
    </NurseMateProvider>
  );
}
