import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowDown, ArrowUpRight, Volume2, VolumeX } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import { HeroParticleBackdrop } from './HeroParticleBackdrop';
import { MagneticButton } from './MagneticButton';
import { PixeyNurseCharacter } from './PixeyNurseCharacter';
import type { PortalId } from '../types/nursemate';
import { playChime } from '../utils/audio';

gsap.registerPlugin(ScrollTrigger);

interface PortalDefinition {
  id: PortalId;
  index: string;
  name: string;
  subtitle: string;
  description: string;
  accentHex: string;
  glowColor: string;
  cursorLabel: string;
  heightRatio: number;
}

const PORTALS: PortalDefinition[] = [
  {
    id: 'nurse',
    index: '01',
    name: 'AI Nurse',
    subtitle: 'Healthcare Station',
    description:
      'Prescriptions, adherence rings, 3D vital telemetry, and daily check-ins paired with Gemini clinical guidance.',
    accentHex: '#B8F135',
    glowColor: 'rgba(184, 241, 53, 0.24)',
    cursorLabel: 'Open Door 01',
    heightRatio: 0.68,
  },
  {
    id: 'therapist',
    index: '02',
    name: 'AI Therapist',
    subtitle: 'Calm Sanctuary',
    description:
      'Paced breathing mandala, mood tracking, private reflections, and empathetic support with human crisis escalation.',
    accentHex: '#5EEAD4',
    glowColor: 'rgba(94, 234, 212, 0.24)',
    cursorLabel: 'Open Door 02',
    heightRatio: 0.78,
  },
  {
    id: 'hospitals',
    index: '03',
    name: 'Hospital Connect',
    subtitle: 'Live Care Map',
    description:
      'Search nearby hospitals, 24/7 emergency departments, clinics, and pharmacies on a live OpenStreetMap explorer.',
    accentHex: '#60A5FA',
    glowColor: 'rgba(96, 165, 250, 0.24)',
    cursorLabel: 'Open Door 03',
    heightRatio: 0.89,
  },
  {
    id: 'sos',
    index: '04',
    name: 'Emergency SOS',
    subtitle: 'Safety Beacon',
    description:
      'Direct 112 and 108 call shortcuts, patient medical card, consent-based GPS sharing, and offline first-aid steps.',
    accentHex: '#F87171',
    glowColor: 'rgba(248, 113, 113, 0.26)',
    cursorLabel: 'Open Door 04',
    heightRatio: 1.0,
  },
];

function SteppedArchitecturalDoor({
  portal,
  isFocused,
  onFocus,
  onEnter,
}: {
  portal: PortalDefinition;
  isFocused: boolean;
  onFocus: () => void;
  onEnter: () => void;
}) {
  const { prefersReducedMotion, soundEnabled } = useNurseMate();
  const [isOpen, setIsOpen] = useState(false);

  const openDoor = () => {
    setIsOpen(true);
    onFocus();
  };

  return (
    <div
      className="relative flex flex-col items-center justify-end"
      onMouseEnter={() => {
        openDoor();
        playChime(soundEnabled, 340 + Number(portal.index) * 42, 0.14, 0.018);
      }}
      onMouseLeave={() => setIsOpen(false)}
    >
      {/* Architectural dark gallery bay framing each stepped doorway (no green background) */}
      <div className="relative flex h-[340px] w-full items-end justify-center px-3 sm:h-[400px] md:h-[440px]">
        {/* Subtle vertical architectural wall niche behind the door */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-0 bottom-0 rounded-t-2xl border-x border-t transition-all duration-300"
          style={{
            borderColor: isOpen || isFocused ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)',
            background: isOpen
              ? `linear-gradient(180deg, rgba(255,255,255,0.05) 0%, ${portal.glowColor} 100%)`
              : 'linear-gradient(180deg, rgba(255,255,255,0.02) 0%, rgba(255,255,255,0.005) 100%)',
          }}
        />

        {/* Floor light spill directly beneath open door */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-2 h-5 w-[76%] rounded-full blur-md transition-opacity duration-500"
          style={{
            background: portal.glowColor,
            opacity: isOpen ? 0.95 : 0.18,
          }}
        />

        {/* Stepped Door Jamb & Swinging Door Leaf (ZERO images) */}
        <button
          type="button"
          onFocus={openDoor}
          onBlur={() => setIsOpen(false)}
          onClick={onEnter}
          data-cursor={portal.cursorLabel}
          style={{
            height: `${Math.round(portal.heightRatio * 100)}%`,
          }}
          className="group relative z-10 flex w-[84%] max-w-[240px] flex-col overflow-hidden rounded-t-[4px] border-t-[5px] border-x-[5px] border-[#EAE6DE] bg-[#0B0F14] text-left shadow-[0_24px_48px_rgba(0,0,0,0.65)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8F135]"
        >
          {/* Luminous Interior Chamber revealed when door swings open */}
          <div
            className="relative flex h-full w-full flex-col justify-between overflow-hidden py-4 pr-4 pl-8 sm:py-5 sm:pr-5 sm:pl-9 transition-all duration-500"
            style={{
              background: `radial-gradient(circle at 70% 42%, ${portal.glowColor} 0%, #111820 62%, #07090C 100%)`,
            }}
          >
            {/* Architectural light beam inside doorway */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-1.5 opacity-90"
              style={{ backgroundColor: portal.accentHex }}
            />

            <div className="flex items-center justify-between gap-2">
              <span
                className="font-mono-data text-xs font-bold tracking-wider tabular-nums"
                style={{ color: portal.accentHex }}
              >
                {portal.index}
              </span>
              <ArrowUpRight className="h-4 w-4 text-[#FFFFFF]" />
            </div>

            <div>
              <p className="font-display text-lg font-bold leading-tight text-[#FFFFFF] sm:text-xl">
                {portal.name}
              </p>
              <p className="mt-1 text-xs font-medium text-[#E2E8F0]">{portal.subtitle}</p>
              <span
                className="mt-3 inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold text-[#090C0E] shadow-sm"
                style={{ backgroundColor: portal.accentHex }}
              >
                Enter World →
              </span>
            </div>
          </div>

          {/* Solid Architectural Satin-Ivory Door Leaf that swings open in 3D */}
          <div
            aria-hidden="true"
            className="absolute inset-0 z-20 flex flex-col justify-between border-r-2 border-[#C7C1B5] bg-gradient-to-b from-[#FFFFFF] via-[#F4F1EA] to-[#E6E1D6] p-4 text-[#0D1210] shadow-[inset_-3px_0_10px_rgba(0,0,0,0.12),4px_0_18px_rgba(0,0,0,0.35)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
            style={{
              transformOrigin: 'left center',
              transform: prefersReducedMotion
                ? isOpen
                  ? 'translateX(-86%)'
                  : 'translateX(0)'
                : isOpen
                  ? 'perspective(1100px) rotateY(-82deg)'
                  : 'perspective(1100px) rotateY(0deg)',
              backfaceVisibility: 'hidden',
            }}
          >
            {/* Top header & high-contrast number badge */}
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded bg-[#111614] px-1.5 font-mono-data text-[11px] font-bold text-[#FFFFFF] tabular-nums">
                {portal.index}
              </span>
              <span
                className="h-2.5 w-2.5 rounded-full ring-2 ring-[#111614]/20"
                style={{ backgroundColor: portal.accentHex }}
              />
            </div>

            {/* Recessed architectural upper door panel with crisp readable title */}
            <div className="my-2 flex flex-1 flex-col justify-between rounded-[2px] border border-[#111614]/15 bg-[#FAF8F4]/75 p-3 shadow-[inset_0_1px_4px_rgba(0,0,0,0.06)]">
              <div>
                <p className="font-display text-base font-bold leading-snug text-[#0D1210] sm:text-lg">
                  {portal.name}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#2A3530]">
                  {portal.subtitle}
                </p>
              </div>

              {/* Brushed hardware lever handle */}
              <div className="my-auto flex items-center justify-end py-2">
                <div className="flex items-center rounded-full bg-[#1C2220]/10 px-1 py-1">
                  <span className="h-1.5 w-5 rounded-full bg-[#222826] shadow-sm" />
                  <span className="-ml-1.5 h-3 w-3 rounded-full border-2 border-[#222826] bg-[#C8CCC9]" />
                </div>
              </div>

              <p className="text-[11px] font-bold text-[#0D1210]">
                Hover to open →
              </p>
            </div>

            {/* Lower architectural kick-panel groove */}
            <div className="h-4 rounded-[2px] border border-[#111614]/12 bg-[#ECE8DF]/75 sm:h-6" />
          </div>
        </button>
      </div>

      {/* High-contrast architectural floor plinth plaque directly below each door */}
      <button
        type="button"
        onMouseEnter={openDoor}
        onMouseLeave={() => setIsOpen(false)}
        onClick={onEnter}
        className="mt-4 flex w-full max-w-[240px] flex-col items-start rounded-xl border px-4 py-3 text-left transition-all cursor-pointer"
        style={{
          borderColor: isOpen || isFocused ? portal.accentHex : 'rgba(255,255,255,0.12)',
          backgroundColor: isOpen || isFocused ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)',
        }}
      >
        <div className="flex w-full items-center justify-between">
          <span
            className="font-mono-data text-xs font-bold tabular-nums"
            style={{ color: portal.accentHex }}
          >
            DOOR {portal.index}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 text-[#FFFFFF]" />
        </div>
        <span className="mt-1 font-display text-base font-semibold text-[#FFFFFF]">
          {portal.name}
        </span>
        <span className="text-xs text-[#CBD5E1]">{portal.subtitle}</span>
      </button>
    </div>
  );
}

export function LandingWorld({ introDone = true }: { introDone?: boolean }) {
  const {
    enterPortal,
    navigateTo,
    soundEnabled,
    setSoundEnabled,
    prefersReducedMotion,
    isAuthenticated,
    workspace,
  } = useNurseMate();

  const rootRef = useRef<HTMLDivElement>(null);
  const [focusedPortal, setFocusedPortal] = useState<PortalId>('nurse');
  const [heroPointer, setHeroPointer] = useState({ x: 0, y: 0 });
  const [corridorPointer, setCorridorPointer] = useState({ x: 0, y: 0 });
  const [localTime, setLocalTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  );
  const [scrollProgress, setScrollProgress] = useState(0);

  const latestVital = workspace.vitals[workspace.vitals.length - 1];
  const adherencePct = useMemo(() => {
    if (workspace.medications.length === 0) return 100;
    const taken = workspace.medications.filter((m) => m.takenToday).length;
    return Math.round((taken / workspace.medications.length) * 100);
  }, [workspace.medications]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLocalTime(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const isDesktop = window.innerWidth >= 1024;
    let lenis: Lenis | null = null;
    let rafId = 0;

    if (isDesktop) {
      lenis = new Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

      const raf = (time: number) => {
        lenis?.raf(time);
        ScrollTrigger.update();
        rafId = window.requestAnimationFrame(raf);
      };
      rafId = window.requestAnimationFrame(raf);
    }

    const onScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.round((window.scrollY / docHeight) * 100)));
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    const ctx = gsap.context(() => {
      gsap.from('.story-reveal', {
        y: 24,
        opacity: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '#story-chapter',
          start: 'top 80%',
          once: true,
        },
      });
    }, rootRef);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(rafId);
      lenis?.destroy();
      ctx.revert();
    };
  }, [prefersReducedMotion]);

  const handleHeroPointer = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    setHeroPointer({ x: nx, y: ny });
  };

  const handleCorridorPointer = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    setCorridorPointer({ x: nx, y: ny });
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const activePortal = PORTALS.find((p) => p.id === focusedPortal) ?? PORTALS[0];
  const dialAngle = -70 + (adherencePct / 100) * 140 + heroPointer.x * 6;

  return (
    <div ref={rootRef} className="relative bg-[#060D09] text-[#F6F3EC]">
      {/* Scroll progress hairline */}
      <div
        aria-hidden="true"
        className="fixed left-0 right-0 top-0 z-[60] h-[2px] bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-[#B8F135] transition-transform duration-75"
          style={{
            transform: `scaleX(${scrollProgress / 100})`,
            transformOrigin: 'left center',
          }}
        />
      </div>

      {/* SECTION 01: INTERACTIVE PIXEY NURSE HERO WITH CURSOR EYE-TRACKING & OBSIDIAN-EMERALD GRADING */}
      <section
        id="hero-world"
        onPointerMove={handleHeroPointer}
        onPointerLeave={() => setHeroPointer({ x: 0, y: 0 })}
        className="relative min-h-[calc(100vh-65px)] overflow-hidden bg-[#060D09] px-6 pb-10 pt-8 md:px-12 md:pb-12"
      >
        {/* Dynamic radial spotlight tracking cursor */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle at ${50 + heroPointer.x * 16}% ${
              48 + heroPointer.y * 14
            }%, rgba(27, 77, 46, 0.44) 0%, rgba(11, 25, 18, 0.25) 38%, rgba(6, 13, 9, 1) 75%)`,
          }}
        />

        {/* Cursor-reactive ambient particles */}
        <HeroParticleBackdrop />

        <div className="relative z-20 mx-auto flex min-h-[calc(100vh-140px)] max-w-[1440px] flex-col justify-between">
          {/* Top-right floating spatial anchor callout */}
          <div className="hidden justify-end pt-2 lg:flex pointer-events-none">
            <div
              className="flex items-center gap-3 text-xs text-[#C6D4CB]"
              style={{
                transform: prefersReducedMotion
                  ? undefined
                  : `translate3d(${heroPointer.x * -16}px, ${heroPointer.y * -12}px, 0)`,
                transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div className="flex flex-col items-center">
                <span className="h-3 w-3 rounded-full border border-[#F6F3EC]/70" />
                <span className="h-6 w-[1px] bg-[#F6F3EC]/40" />
                <span className="h-2 w-2 rounded-full bg-[#B8F135]" />
              </div>
              <div>
                <p className="font-medium text-[#F6F3EC]">Personal Care Companion</p>
                <p className="font-mono-data text-[11px] text-[#9CB3A6] tabular-nums">
                  {latestVital ? `SpO2 ${latestVital.spo2}% · ${latestVital.temperatureC}°C` : 'Calibrated'}
                </p>
              </div>
            </div>
          </div>

          {/* Center Focal Stage: Interactive Eye-Tracking Pixey Nurse & Intro Text Box */}
          <div className="my-auto flex items-center justify-center py-4">
            <PixeyNurseCharacter
              introActive={introDone}
              onOpenAiNurse={() => enterPortal('nurse')}
              onExploreDoors={() => scrollTo('portal-worlds')}
            />
          </div>

          {/* Bottom Spatial Layer: Left Editorial Statement + Right Sculptural Dial & Readout */}
          <div className="grid grid-cols-1 items-end gap-8 pt-2 lg:grid-cols-12">
            {/* Bottom-left Editorial Focal Column */}
            <div
              className="lg:col-span-6"
              style={{
                transform: prefersReducedMotion
                  ? undefined
                  : `translate3d(${heroPointer.x * 10}px, ${heroPointer.y * 8}px, 0)`,
                transition: 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <p className="text-xs font-medium tracking-wide text-[#9CB3A6]">
                NurseMate · Personal Care Environment
              </p>

              <h1
                className="mt-2 font-display font-semibold tracking-tight text-[#F6F3EC]"
                style={{
                  fontSize: 'clamp(2.5rem, 4.8vw, 4.35rem)',
                  lineHeight: 1.02,
                  textWrap: 'balance',
                }}
              >
                Care, <span className="italic font-normal text-[#ECFCCB]">reimagined.</span>
              </h1>

              <p className="mt-3 max-w-md text-sm leading-relaxed text-[#C6D4CB] md:text-base">
                An intelligent companion for your health, your wellbeing and the people who care
                about you.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3.5">
                <MagneticButton
                  onClick={() => scrollTo('portal-worlds')}
                  cursorLabel="Doors"
                  className="rounded-xl bg-[#B8F135] px-6 py-3 text-xs font-semibold text-[#060D09] transition-colors hover:bg-[#c8f952]"
                >
                  Enter NurseMate
                </MagneticButton>

                <button
                  type="button"
                  onClick={() => scrollTo('story-chapter')}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#F6F3EC]/20 bg-[#0B1912]/80 px-5 py-3 text-xs font-semibold text-[#F6F3EC] transition-colors hover:border-[#B8F135] hover:text-[#B8F135] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore the experience
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Bottom-right Sculptural Real-Time Dial + Glass Metric Readout */}
            <div
              className="flex flex-col items-start gap-3 sm:flex-row sm:items-end lg:col-span-6 lg:justify-end"
              style={{
                transform: prefersReducedMotion
                  ? undefined
                  : `perspective(900px) translate3d(${heroPointer.x * -14}px, ${
                      heroPointer.y * -10
                    }px, 0) rotateY(${heroPointer.x * 5}deg) rotateX(${heroPointer.y * -4}deg)`,
                transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => enterPortal('nurse')}
                  data-cursor="Vitals"
                  className="flex w-52 flex-col items-center rounded-2xl bg-[#F6F3EC] px-5 py-3.5 text-[#060D09] shadow-2xl cursor-pointer transition-transform hover:scale-[1.02]"
                >
                  <svg viewBox="0 0 120 56" className="h-12 w-32" aria-hidden="true">
                    {Array.from({ length: 11 }, (_, idx) => {
                      const a = ((-80 + idx * 16) * Math.PI) / 180;
                      const x1 = 60 + Math.sin(a) * 40;
                      const y1 = 50 - Math.cos(a) * 40;
                      const x2 = 60 + Math.sin(a) * 48;
                      const y2 = 50 - Math.cos(a) * 48;
                      return (
                        <line
                          key={idx}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={idx >= 7 ? '#65A30D' : '#111413'}
                          strokeOpacity={idx >= 7 ? 0.95 : 0.25}
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      );
                    })}
                    <g transform={`translate(60, 50) rotate(${dialAngle})`}>
                      <line
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="-36"
                        stroke="#060D09"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                      />
                      <circle cx="0" cy="0" r="3.5" fill="#060D09" />
                    </g>
                  </svg>
                  <span className="mt-1 text-[11px] font-semibold tracking-tight text-[#132A22]">
                    Real-time Adherence
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => enterPortal('nurse')}
                  data-cursor="AI Nurse"
                  className="relative flex w-52 items-end justify-between overflow-hidden rounded-2xl border border-[#F6F3EC]/18 bg-gradient-to-br from-[#1B3B2F]/90 via-[#10261D]/90 to-[#08140E]/95 p-4 text-left shadow-2xl cursor-pointer"
                >
                  <div>
                    <span className="font-mono-data text-3xl font-semibold text-[#F6F3EC] tabular-nums">
                      {adherencePct}%
                    </span>
                    <p className="mt-0.5 text-[11px] text-[#C6D4CB]">
                      HR {latestVital ? `${latestVital.heartRate} bpm` : '70 bpm'}
                    </p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-[#B8F135]" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Utility Bar */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#F6F3EC]/10 pt-4 text-xs text-[#9CB3A6]">
            <button
              type="button"
              onClick={() => scrollTo('portal-worlds')}
              className="inline-flex items-center gap-2 font-medium text-[#F6F3EC] hover:text-[#B8F135] cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" />
              Scroll to open the four portals
            </button>

            <div className="flex flex-wrap items-center gap-5">
              <span className="font-mono-data tabular-nums">Local time {localTime}</span>
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  if (next) playChime(true, 440, 0.25, 0.03);
                }}
                aria-pressed={soundEnabled}
                className="inline-flex items-center gap-1.5 font-medium text-[#F6F3EC] hover:text-[#B8F135] cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                Sound: {soundEnabled ? 'On' : 'Off'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 02: THE FOUR PORTALS — ARCHITECTURAL SWINGING DOORS (NO GREEN WALLS, HIGH-CONTRAST TEXT) */}
      <section
        id="portal-worlds"
        onPointerMove={handleCorridorPointer}
        onPointerLeave={() => setCorridorPointer({ x: 0, y: 0 })}
        className="relative overflow-hidden border-t border-[#F6F3EC]/10 bg-[#0A0C0F] px-6 py-20 md:px-12 md:py-28"
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="flex flex-col justify-between gap-6 pb-10 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-medium text-[#CBD5E1]">02 — The Four Portals</p>
              <h2
                className="mt-2 font-display font-semibold tracking-tight text-[#FFFFFF]"
                style={{ fontSize: 'clamp(2rem, 3.8vw, 3.25rem)', textWrap: 'balance' }}
              >
                Four interactive doors instead of feature cards.
              </h2>
            </div>

            <p className="max-w-sm text-sm text-[#CBD5E1]">
              Hover any door to swing it open in 3D. Click through the doorway to enter that
              healthcare world.
            </p>
          </div>

          {/* Dark Architectural Gallery Corridor (Zero green background) */}
          <div
            className="relative overflow-hidden rounded-3xl border border-white/12 bg-gradient-to-b from-[#15191F] via-[#101318] to-[#080A0D] px-4 pt-12 pb-8 shadow-[0_32px_80px_rgba(0,0,0,0.7)] sm:px-8"
            style={{
              transform: prefersReducedMotion
                ? undefined
                : `perspective(1400px) rotateY(${corridorPointer.x * 2.2}deg) rotateX(${
                    corridorPointer.y * -1.2
                  }deg)`,
              transition: 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Subtle overhead gallery light */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/[0.04] to-transparent"
            />

            <div className="relative z-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
              {PORTALS.map((portal) => (
                <SteppedArchitecturalDoor
                  key={portal.id}
                  portal={portal}
                  isFocused={focusedPortal === portal.id}
                  onFocus={() => setFocusedPortal(portal.id)}
                  onEnter={() => enterPortal(portal.id)}
                />
              ))}
            </div>
          </div>

          {/* Active Door Caption Bar */}
          <div className="mt-8 flex flex-col justify-between gap-6 rounded-2xl border border-white/12 bg-[#11151B] p-6 md:flex-row md:items-center">
            <div>
              <p
                className="font-mono-data text-xs font-semibold"
                style={{ color: activePortal.accentHex }}
              >
                Door {activePortal.index} · {activePortal.subtitle}
              </p>
              <h3 className="mt-1 font-display text-2xl font-semibold text-[#FFFFFF]">
                {activePortal.name}
              </h3>
              <p className="mt-1 max-w-2xl text-sm text-[#CBD5E1]">{activePortal.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <MagneticButton
                onClick={() => enterPortal(activePortal.id)}
                cursorLabel="Enter"
                className="inline-flex items-center gap-2 rounded-xl bg-[#B8F135] px-5 py-3 text-xs font-semibold text-[#060D09] hover:bg-[#c8f952]"
              >
                Walk Through {activePortal.name}
                <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 03: INSIDE THE HEALTHCARE EXPERIENCE */}
      <section
        id="story-chapter"
        className="border-t border-[#F6F3EC]/10 bg-[#060D09] px-6 py-20 md:px-12 md:py-28"
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="story-reveal lg:col-span-5">
              <p className="text-xs font-medium text-[#9CB3A6]">03 — Inside the Healthcare Experience</p>
              <h2
                className="mt-3 font-display font-semibold tracking-tight text-[#F6F3EC]"
                style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
              >
                Actual usable healthcare tools built inside an interactive world.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#C6D4CB]">
                Every door opens into a real functional space: Gemini-powered clinical and wellbeing
                conversations, live OpenStreetMap hospital search, and verified 112/108 emergency
                access.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo('hub')}
                  className="rounded-xl border border-[#F6F3EC]/25 px-5 py-2.5 text-xs font-semibold text-[#F6F3EC] transition-colors hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer"
                >
                  {isAuthenticated ? 'Open Personal Care Hub' : 'Open Patient & Caregiver Hub'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:col-span-7">
              <button
                type="button"
                onClick={() => enterPortal('nurse')}
                className="story-reveal flex flex-col justify-between rounded-2xl border border-[#F6F3EC]/12 bg-[#0B1912] p-6 text-left transition-colors hover:border-[#B8F135]/60 cursor-pointer"
              >
                <div>
                  <span className="font-mono-data text-xs text-[#B8F135]">01</span>
                  <h3 className="mt-3 font-display text-lg font-semibold">3D Vital Telemetry</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C6D4CB]">
                    Interactive cardiac core synced to your logged BPM alongside medication
                    adherence and trends.
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#B8F135]">
                  Open AI Nurse <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => enterPortal('therapist')}
                className="story-reveal flex flex-col justify-between rounded-2xl border border-[#F6F3EC]/12 bg-[#0B1912] p-6 text-left transition-colors hover:border-[#B8F135]/60 cursor-pointer"
              >
                <div>
                  <span className="font-mono-data text-xs text-[#9CB3A6]">02</span>
                  <h3 className="mt-3 font-display text-lg font-semibold">Calm Sanctuary</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C6D4CB]">
                    Guided 4-7-8 breathing, mood logs, private journaling, and crisis support
                    escalation.
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#B8F135]">
                  Open AI Therapist <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => enterPortal('hospitals')}
                className="story-reveal flex flex-col justify-between rounded-2xl border border-[#F6F3EC]/12 bg-[#0B1912] p-6 text-left transition-colors hover:border-[#B8F135]/60 cursor-pointer"
              >
                <div>
                  <span className="font-mono-data text-xs text-[#F6F3EC]">03</span>
                  <h3 className="mt-3 font-display text-lg font-semibold">Live Care Map</h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#C6D4CB]">
                    Real-time OpenStreetMap & Overpass discovery for hospitals, ERs, and pharmacies.
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#B8F135]">
                  Open Hospital Map <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer className="border-t border-[#F6F3EC]/10 bg-[#050A07] px-6 py-12 text-[#F6F3EC] md:px-12">
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <span className="font-display text-lg font-semibold tracking-tight">NurseMate</span>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#9CB3A6]">
              NurseMate is not a substitute for professional medical advice. In an emergency, call
              112 or 108.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-[#C6D4CB]">
            <button
              type="button"
              onClick={() => enterPortal('nurse')}
              className="hover:text-[#B8F135] cursor-pointer"
            >
              AI Nurse
            </button>
            <button
              type="button"
              onClick={() => enterPortal('therapist')}
              className="hover:text-[#B8F135] cursor-pointer"
            >
              AI Therapist
            </button>
            <button
              type="button"
              onClick={() => enterPortal('hospitals')}
              className="hover:text-[#B8F135] cursor-pointer"
            >
              Hospital Connect
            </button>
            <button
              type="button"
              onClick={() => enterPortal('sos')}
              className="hover:text-[#EF4444] cursor-pointer"
            >
              Emergency SOS
            </button>
            <button
              type="button"
              onClick={() => navigateTo('hub')}
              className="hover:text-[#B8F135] cursor-pointer"
            >
              Care Hub
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
