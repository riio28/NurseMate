import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, Eye, X } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import type { PortalId } from '../types/nursemate';
import { playChime } from '../utils/audio';

export interface BotChoiceContext {
  label: string;
  comment: string;
  portalId?: PortalId;
  accentHex?: string;
}

const SECTION_DEFAULT_MESSAGES: Record<string, BotChoiceContext> = {
  portals: {
    label: 'Exploring 4 Doors',
    comment: 'Hover any door to peek inside—I am watching which world catches your eye.',
    accentHex: '#B8F135',
  },
  story: {
    label: 'Inside Care Tools',
    comment: 'Checking out the clinical modules? Every card below opens a live tool.',
    accentHex: '#5EEAD4',
  },
  footer: {
    label: 'Quick Links',
    comment: 'Need a shortcut back up or straight into Care Hub? Just tap.',
    accentHex: '#F6F3EC',
  },
};

export function FloatingNurseBot({
  visible,
  activeSection,
  activeChoice,
  onEnterPortal,
  onScrollTop,
}: {
  visible: boolean;
  activeSection: 'hero' | 'portals' | 'story' | 'footer';
  activeChoice: BotChoiceContext | null;
  onEnterPortal: (portal: PortalId) => void;
  onScrollTop: () => void;
}) {
  const { prefersReducedMotion, soundEnabled } = useNurseMate();
  const svgRef = useRef<SVGSVGElement>(null);
  const leftEyeballRef = useRef<SVGGElement>(null);
  const rightEyeballRef = useRef<SVGGElement>(null);

  const [minimized, setMinimized] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isNodding, setIsNodding] = useState(false);

  const targetLeftRef = useRef({ x: 0, y: 0 });
  const targetRightRef = useRef({ x: 0, y: 0 });
  const currentLeftRef = useRef({ x: 0, y: 0 });
  const currentRightRef = useRef({ x: 0, y: 0 });
  const pointerRef = useRef({ x: 0, y: 0, active: false });

  const displayChoice =
    activeChoice ?? SECTION_DEFAULT_MESSAGES[activeSection] ?? SECTION_DEFAULT_MESSAGES.portals;

  // Give a cute bot nod whenever the user's hovered choice changes
  useEffect(() => {
    if (!visible || prefersReducedMotion || !activeChoice) return;
    setIsNodding(true);
    const id = window.setTimeout(() => setIsNodding(false), 320);
    return () => window.clearTimeout(id);
  }, [activeChoice?.label, visible, prefersReducedMotion]);

  // Natural periodic blinking
  useEffect(() => {
    if (prefersReducedMotion || !visible) return;
    let blinkTimer = 0;
    const interval = window.setInterval(() => {
      setIsBlinking(true);
      blinkTimer = window.setTimeout(() => setIsBlinking(false), 130);
    }, 3600);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(blinkTimer);
    };
  }, [prefersReducedMotion, visible]);

  // 60fps eyeball tracking from bottom-left bot toward user's cursor anywhere on screen
  useEffect(() => {
    if (!visible || minimized) return;
    let rafId = 0;

    const computeTargets = (clientX: number, clientY: number) => {
      const svgEl = svgRef.current;
      if (!svgEl) return;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const leftEyeX = rect.left + rect.width * (122 / 320);
      const rightEyeX = rect.left + rect.width * (198 / 320);
      const eyeY = rect.top + rect.height * (142 / 340);

      const maxTravelX = 8.4;
      const maxTravelY = 6.2;

      const calc = (ex: number, ey: number) => {
        const dx = clientX - ex;
        const dy = clientY - ey;
        const dist = Math.hypot(dx, dy) || 1;
        const strength = Math.min(1, dist / 140);
        const angle = Math.atan2(dy, dx);
        return {
          x: Math.cos(angle) * maxTravelX * strength,
          y: Math.sin(angle) * maxTravelY * strength,
        };
      };

      targetLeftRef.current = calc(leftEyeX, eyeY);
      targetRightRef.current = calc(rightEyeX, eyeY);
    };

    const onMove = (e: PointerEvent | MouseEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY, active: true };
      computeTargets(e.clientX, e.clientY);
    };

    const onScroll = () => {
      if (pointerRef.current.active) {
        computeTargets(pointerRef.current.x, pointerRef.current.y);
      }
    };

    const tick = () => {
      const ease = prefersReducedMotion ? 0.55 : 0.34;
      currentLeftRef.current.x += (targetLeftRef.current.x - currentLeftRef.current.x) * ease;
      currentLeftRef.current.y += (targetLeftRef.current.y - currentLeftRef.current.y) * ease;
      currentRightRef.current.x += (targetRightRef.current.x - currentRightRef.current.x) * ease;
      currentRightRef.current.y += (targetRightRef.current.y - currentRightRef.current.y) * ease;

      if (leftEyeballRef.current) {
        leftEyeballRef.current.setAttribute(
          'transform',
          `translate(${currentLeftRef.current.x.toFixed(2)}, ${currentLeftRef.current.y.toFixed(2)})`,
        );
      }
      if (rightEyeballRef.current) {
        rightEyeballRef.current.setAttribute(
          'transform',
          `translate(${currentRightRef.current.x.toFixed(2)}, ${currentRightRef.current.y.toFixed(2)})`,
        );
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(rafId);
    };
  }, [visible, minimized, prefersReducedMotion]);

  const isPortalsDock = activeSection === 'portals';
  const dockPositionClass = isPortalsDock
    ? 'top-[74px] right-3 md:top-[80px] md:right-6'
    : 'bottom-16 left-3 md:bottom-5 md:left-5';

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => {
          setMinimized(false);
          playChime(soundEnabled, 523.25, 0.16, 0.025);
        }}
        className={`fixed ${dockPositionClass} z-50 flex items-center gap-2 rounded-full border border-[#B8F135]/45 bg-[#0B1216]/92 px-3 py-1.5 text-[11px] font-semibold text-[#F6F3EC] shadow-2xl backdrop-blur-md transition-all duration-300 hover:scale-105 cursor-pointer ${
          visible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
        aria-label="Show tiny Pixey Nurse companion"
      >
        <span className="h-2 w-2 rounded-full bg-[#B8F135]" />
        Pixey Bot
      </button>
    );
  }

  const accent = displayChoice.accentHex || '#B8F135';

  return (
    <aside
      aria-label="Pixey Nurse scroll companion"
      aria-hidden={!visible}
      className={`fixed ${dockPositionClass} z-50 flex ${
        isPortalsDock ? 'flex-row-reverse items-start' : 'items-end'
      } gap-2.5 transition-all duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-5 pointer-events-none'
      }`}
    >
      {/* Very Tiny Interactive Nurse Avatar */}
      <button
        type="button"
        onClick={() => {
          playChime(soundEnabled, 587.33, 0.16, 0.03);
          if (displayChoice.portalId) {
            onEnterPortal(displayChoice.portalId);
          } else {
            onScrollTop();
          }
        }}
        data-cursor="Pixey Bot"
        title={
          displayChoice.portalId
            ? `Click to open ${displayChoice.label}`
            : 'Click to jump back to top'
        }
        className="group relative shrink-0 cursor-pointer focus:outline-none"
        style={{
          transform: isNodding ? 'translateY(-6px) scale(1.06)' : 'translateY(0) scale(1)',
          transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Subtle pulsing ring beneath tiny nurse */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-full opacity-60 blur-md transition-colors duration-300"
          style={{
            background: `radial-gradient(circle, ${accent}44 0%, transparent 72%)`,
          }}
        />

        <svg
          ref={svgRef}
          viewBox="0 0 320 340"
          className="relative h-[68px] w-[64px] sm:h-[76px] sm:w-[72px] drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-105"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <clipPath id="mini-left-eye-clip">
              <ellipse cx="122" cy="142" rx="18.5" ry="17.5" />
            </clipPath>
            <clipPath id="mini-right-eye-clip">
              <ellipse cx="198" cy="142" rx="18.5" ry="17.5" />
            </clipPath>
          </defs>

          {/* Soft shadow */}
          <ellipse cx="160" cy="306" rx="70" ry="12" fill="#030805" opacity="0.6" />

          {/* Ponytail */}
          <path
            d="M196 184 C232 184, 242 204, 224 218 C240 222, 238 238, 212 240 C222 252, 200 260, 180 245 Z"
            fill="#FA7E6D"
            stroke="#4B211E"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />

          {/* Legs */}
          <path
            d="M132 254 L132 288 C132 296, 155 296, 155 288 L155 254 Z"
            fill="#F6F3EC"
            stroke="#4B211E"
            strokeWidth="5.5"
          />
          <path
            d="M165 254 L165 288 C165 296, 188 296, 188 288 L188 254 Z"
            fill="#F6F3EC"
            stroke="#4B211E"
            strokeWidth="5.5"
          />

          {/* Dress & arms */}
          <path
            d="M126 206 C106 218, 102 232, 111 238 C119 242, 128 232, 132 222"
            fill="#FCE8CC"
            stroke="#4B211E"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M194 206 C214 218, 218 232, 209 238 C201 242, 192 232, 188 222"
            fill="#FCE8CC"
            stroke="#4B211E"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M134 198 L186 198 L206 254 C180 264, 140 264, 114 254 Z"
            fill="#FFFFFF"
            stroke="#4B211E"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />
          <path
            d="M142 198 C142 218, 178 218, 178 198"
            fill="none"
            stroke="#4B211E"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <circle cx="156" cy="234" r="8" fill="#F6F3EC" stroke="#4B211E" strokeWidth="4" />

          {/* Ears & Face */}
          <circle cx="88" cy="148" r="16" fill="#FCE8CC" stroke="#4B211E" strokeWidth="5.5" />
          <circle cx="232" cy="148" r="16" fill="#FCE8CC" stroke="#4B211E" strokeWidth="5.5" />
          <ellipse cx="160" cy="144" rx="70" ry="58" fill="#FCE8CC" stroke="#4B211E" strokeWidth="5.5" />

          {/* Blush */}
          <ellipse cx="112" cy="164" rx="14" ry="6.2" fill="#FB8A77" opacity="0.88" />
          <ellipse cx="208" cy="164" rx="14" ry="6.2" fill="#FB8A77" opacity="0.88" />

          {/* Left Eye */}
          {isBlinking ? (
            <path d="M106 142 Q122 151 138 142" fill="none" stroke="#4B211E" strokeWidth="5" strokeLinecap="round" />
          ) : (
            <>
              <ellipse cx="122" cy="142" rx="18.5" ry="17.5" fill="#FFFFFF" stroke="#4B211E" strokeWidth="3.2" />
              <g clipPath="url(#mini-left-eye-clip)">
                <g ref={leftEyeballRef}>
                  <circle cx="122" cy="142" r="10.6" fill="#4B211E" />
                  <circle cx="122" cy="142" r="5.4" fill="#230D0B" />
                  <circle cx="125.6" cy="137.4" r="3.5" fill="#FFFFFF" />
                </g>
              </g>
            </>
          )}

          {/* Right Eye */}
          {isBlinking ? (
            <path d="M182 142 Q198 151 214 142" fill="none" stroke="#4B211E" strokeWidth="5" strokeLinecap="round" />
          ) : (
            <>
              <ellipse cx="198" cy="142" rx="18.5" ry="17.5" fill="#FFFFFF" stroke="#4B211E" strokeWidth="3.2" />
              <g clipPath="url(#mini-right-eye-clip)">
                <g ref={rightEyeballRef}>
                  <circle cx="198" cy="142" r="10.6" fill="#4B211E" />
                  <circle cx="198" cy="142" r="5.4" fill="#230D0B" />
                  <circle cx="201.6" cy="137.4" r="3.5" fill="#FFFFFF" />
                </g>
              </g>
            </>
          )}

          {/* Smile */}
          <path
            d="M148 167 Q160 171 172 167 C171 182, 149 182, 148 167 Z"
            fill="#6B2B2B"
            stroke="#4B211E"
            strokeWidth="3.5"
          />

          {/* Hair */}
          <path
            d="M90 126 C92 76, 228 76, 230 126 C224 106, 206 94, 190 80 C178 106, 134 122, 90 126 Z"
            fill="#FA7E6D"
            stroke="#4B211E"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />

          {/* Nurse Cap + Heart Badge */}
          <path
            d="M88 104 C90 40, 230 40, 232 104 C206 70, 114 70, 88 104 Z"
            fill="#FFFFFF"
            stroke="#4B211E"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />
          <rect x="142" y="60" width="36" height="26" rx="4" fill="#FFFFFF" stroke="#4B211E" strokeWidth="3.8" />
          <path
            d="M160 81 C160 81, 150 74, 150 68.5 C150 65.5, 152.5 63.5, 155 63.5 C157.2 63.5, 159 65, 160 66.8 C161 65, 162.8 63.5, 165 63.5 C167.5 63.5, 170 65.5, 170 68.5 C170 74, 160 81, 160 81 Z"
            fill="#EF233C"
          />
        </svg>
      </button>

      {/* Compact Live-Choice Bot Speech Bubble */}
      <div
        className="relative max-w-[235px] sm:max-w-[265px] rounded-2xl border bg-[#0D1117]/95 px-3.5 py-2.5 text-left shadow-[0_18px_40px_rgba(0,0,0,0.65)] backdrop-blur-md transition-all duration-300"
        style={{
          borderColor: `${accent}66`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Eye className="h-3 w-3 shrink-0" style={{ color: accent }} />
            <span
              className="truncate font-mono-data text-[10px] font-bold uppercase tracking-wider"
              style={{ color: accent }}
            >
              {displayChoice.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Hide mini nurse bot"
            className="rounded p-0.5 text-[#94A3B8] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>

        <p className="mt-1 text-[11px] leading-snug text-[#F1F5F9]">
          {displayChoice.comment}
        </p>

        <div className="mt-2 flex items-center justify-between gap-2">
          {displayChoice.portalId ? (
            <button
              type="button"
              onClick={() => onEnterPortal(displayChoice.portalId!)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-[#090C0E] transition-transform hover:scale-[1.03] cursor-pointer"
              style={{ backgroundColor: accent }}
            >
              Open {displayChoice.label}
              <ArrowUpRight className="h-2.5 w-2.5" />
            </button>
          ) : (
            <span className="text-[10px] text-[#94A3B8]">Pixey Bot · Active</span>
          )}

          <button
            type="button"
            onClick={onScrollTop}
            className="inline-flex items-center gap-1 text-[10px] font-medium text-[#CBD5E1] hover:text-white cursor-pointer"
          >
            <ArrowUp className="h-2.5 w-2.5" />
            Top
          </button>
        </div>
      </div>
    </aside>
  );
}
