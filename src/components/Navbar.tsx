import { useEffect, useState } from 'react';
import { useNurseMate } from '../context/NurseMateContext';
import { MagneticButton } from './MagneticButton';

/** Event the landing page listens to so nav clicks use its Lenis smooth scroller. */
export const SCROLL_TO_EVENT = 'nm:scroll-to';

export function Navbar() {
  const { activeView, navigateTo, isAuthenticated, workspace, setAuthModalOpen } = useNurseMate();
  const [scrolled, setScrolled] = useState(false);
  const [homeSection, setHomeSection] = useState<'hero' | 'portals'>('hero');

  // Navbar gains blur + shadow after scrolling, and tracks which home section is in view.
  useEffect(() => {
    const update = () => {
      setScrolled(window.scrollY > 8);
      if (activeView !== 'home') return;
      const portalsTop = document.getElementById('portal-worlds')?.getBoundingClientRect().top;
      setHomeSection(
        portalsTop !== undefined && portalsTop <= window.innerHeight * 0.45 ? 'portals' : 'hero',
      );
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [activeView]);

  const scrollToSection = (id: string) => {
    const go = () => {
      // The landing page cancels the event when it handled the scroll (Lenis). Otherwise fall back.
      const handled = !window.dispatchEvent(
        new CustomEvent(SCROLL_TO_EVENT, { detail: id, cancelable: true }),
      );
      if (!handled) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    };
    if (activeView !== 'home') {
      navigateTo('home');
      // Wait for the curtain + view swap (~340ms) and the fade-in before scrolling.
      window.setTimeout(go, 760);
      return;
    }
    go();
  };

  const isSageSurface = activeView === 'therapist';
  const onHome = activeView === 'home';
  const navLinkBase =
    'relative whitespace-nowrap shrink-0 cursor-pointer transition-opacity duration-300 after:absolute after:-bottom-1 after:left-0 after:h-[2px] after:w-full after:origin-left after:rounded-full after:bg-[#B8F135] after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.32,0.72,0,1)]';
  const navLinkState = (active: boolean) =>
    active
      ? 'opacity-100 after:scale-x-100'
      : 'opacity-70 hover:opacity-100 after:scale-x-0 hover:after:scale-x-100';

  return (
    <header
      className={`sticky top-0 z-50 border-b backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-300 ${
        isSageSurface
          ? 'border-[#132A22]/12 bg-[#F6F3EC]/92 text-[#132A22]'
          : 'border-[#F6F3EC]/10 bg-[#060D09]/92 text-[#F6F3EC]'
      } ${scrolled ? 'shadow-[0_10px_30px_-18px_rgba(0,0,0,0.7)]' : ''}`}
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
            className={`${navLinkBase} ${navLinkState(onHome && homeSection === 'hero')}`}
          >
            World
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('portal-worlds')}
            className={`${navLinkBase} ${navLinkState(onHome && homeSection === 'portals')}`}
          >
            Portals
          </button>
          <button
            type="button"
            onClick={() => navigateTo('hub')}
            className={`${navLinkBase} ${navLinkState(activeView === 'hub')}`}
          >
            Care Hub
          </button>
          <button
            type="button"
            onClick={() => navigateTo('sos')}
            className={`${navLinkBase} after:bg-[#EF4444] ${navLinkState(activeView === 'sos')} ${
              activeView === 'sos' ? 'text-[#EF4444]' : ''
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
