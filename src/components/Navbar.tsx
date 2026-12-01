import { useNurseMate } from '../context/NurseMateContext';
import { MagneticButton } from './MagneticButton';

export function Navbar() {
  const { activeView, navigateTo, isAuthenticated, workspace, setAuthModalOpen } = useNurseMate();

  const scrollToSection = (id: string) => {
    if (activeView !== 'home') {
      navigateTo('home');
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      }, 360);
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const isSageSurface = activeView === 'therapist';

  return (
    <header
      className={`sticky top-0 z-50 border-b transition-colors duration-300 ${
        isSageSurface
          ? 'border-[#132A22]/12 bg-[#F6F3EC]/92 text-[#132A22]'
          : 'border-[#F6F3EC]/10 bg-[#060D09]/92 text-[#F6F3EC]'
      }`}
    >
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-4 md:px-12">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => navigateTo('home')}
          data-cursor="Home"
          className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0 cursor-pointer text-left"
        >
          NurseMate
        </button>

        {/* Zone 2: 4 concise single-line text navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => scrollToSection('hero-world')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-opacity ${
              activeView === 'home' ? 'opacity-100' : 'opacity-70 hover:opacity-100'
            }`}
          >
            World
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('portal-worlds')}
            className="whitespace-nowrap shrink-0 cursor-pointer opacity-70 transition-opacity hover:opacity-100"
          >
            Portals
          </button>
          <button
            type="button"
            onClick={() => navigateTo('hub')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-opacity ${
              activeView === 'hub'
                ? 'opacity-100 underline decoration-[#B8F135] underline-offset-4'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            Care Hub
          </button>
          <button
            type="button"
            onClick={() => navigateTo('sos')}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-opacity ${
              activeView === 'sos' ? 'text-[#EF4444] opacity-100' : 'opacity-70 hover:opacity-100'
            }`}
          >
            Emergency
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          {isAuthenticated && workspace.user ? (
            <MagneticButton
              onClick={() => navigateTo('hub')}
              cursorLabel="Dashboard"
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                isSageSurface
                  ? 'bg-[#132A22] text-[#F6F3EC] hover:bg-[#1B3B2F]'
                  : 'bg-[#B8F135] text-[#060D09] hover:bg-[#c8f952]'
              }`}
            >
              {workspace.user.name.split(' ')[0]} · Hub
            </MagneticButton>
          ) : (
            <MagneticButton
              onClick={() => setAuthModalOpen(true)}
              cursorLabel="Sign In"
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                isSageSurface
                  ? 'bg-[#132A22] text-[#F6F3EC] hover:bg-[#1B3B2F]'
                  : 'bg-[#B8F135] text-[#060D09] hover:bg-[#c8f952]'
              }`}
            >
              Sign In
            </MagneticButton>
          )}
        </div>
      </div>
    </header>
  );
}
