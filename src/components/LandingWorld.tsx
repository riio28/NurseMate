import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowDown, ArrowUpRight, Volume2, VolumeX } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import { FloatingNurseBot, type BotChoiceContext } from './FloatingNurseBot';
import { SCROLL_TO_EVENT } from './Navbar';
import { HeroParticleBackdrop } from './HeroParticleBackdrop';
import { MagneticButton } from './MagneticButton';
import { PixeyNurseCharacter } from './PixeyNurseCharacter';
import { DOOR_BOT_COMMENTS, PortalDoorsSection } from './PortalDoorsSection';
import { ScrollReveal } from './ScrollReveal';
import type { PortalId } from '../types/nursemate';
import { playChime } from '../utils/audio';

gsap.registerPlugin(ScrollTrigger);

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
  const lenisRef = useRef<Lenis | null>(null);
  const [focusedPortal, setFocusedPortal] = useState<PortalId>('nurse');
  const [heroPointer, setHeroPointer] = useState({ x: 0, y: 0 });
  const [localTime, setLocalTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  );
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showMiniNurse, setShowMiniNurse] = useState(false);
  const [activeSection, setActiveSection] = useState<'hero' | 'portals' | 'story' | 'footer'>('hero');
  const [activeChoice, setActiveChoice] = useState<BotChoiceContext | null>(null);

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
    const updateScrollTracking = () => {
      const y = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setScrollProgress(Math.min(100, Math.round((y / docHeight) * 100)));
      }
      setShowMiniNurse(y > 240);

      const portalsEl = document.getElementById('portal-worlds');
      const storyEl = document.getElementById('story-chapter');
      const footerEl = document.getElementById('landing-footer');
      const midViewport = window.innerHeight * 0.45;

      if (footerEl && footerEl.getBoundingClientRect().top <= midViewport + 140) {
        setActiveSection('footer');
      } else if (storyEl && storyEl.getBoundingClientRect().top <= midViewport) {
        setActiveSection('story');
      } else if (portalsEl && portalsEl.getBoundingClientRect().top <= midViewport) {
        setActiveSection('portals');
      } else {
        setActiveSection('hero');
      }
    };

    window.addEventListener('scroll', updateScrollTracking, { passive: true });
    updateScrollTracking();

    if (prefersReducedMotion) {
      return () => window.removeEventListener('scroll', updateScrollTracking);
    }

    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.95,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', () => {
      ScrollTrigger.update();
      updateScrollTracking();
    });

    const tickLenis = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickLenis);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      gsap.to('.hero-flow-stage', {
        y: -42,
        opacity: 0.35,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero-world',
          start: 'top top',
          end: 'bottom top',
          scrub: 0.75,
        },
      });
    }, rootRef);

    return () => {
      window.removeEventListener('scroll', updateScrollTracking);
      gsap.ticker.remove(tickLenis);
      lenis.destroy();
      lenisRef.current = null;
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

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current && !prefersReducedMotion) {
      lenisRef.current.scrollTo(el, { duration: 1.25 });
    } else {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  // Navbar links route through Lenis so every scroll on the page uses the same easing.
  // scrollTo is read through a ref so the listener never goes stale.
  const scrollToRef = useRef(scrollTo);
  scrollToRef.current = scrollTo;
  useEffect(() => {
    const onNavScroll = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (typeof id !== 'string' || !document.getElementById(id)) return;
      e.preventDefault(); // tells the navbar we handled it
      scrollToRef.current(id);
    };
    window.addEventListener(SCROLL_TO_EVENT, onNavScroll);
    return () => window.removeEventListener(SCROLL_TO_EVENT, onNavScroll);
  }, []);

  const scrollToTop = () => {
    if (lenisRef.current && !prefersReducedMotion) {
      lenisRef.current.scrollTo(0, { duration: 1.2 });
    } else {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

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

        <div className="hero-flow-stage relative z-20 mx-auto flex min-h-[calc(100vh-140px)] max-w-[1440px] flex-col justify-between">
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
              <ScrollReveal variant="heading" as="p" active={introDone} delay={0}>
                <span className="text-xs font-medium tracking-wide text-[#9CB3A6]">
                  NurseMate · Personal Care Environment
                </span>
              </ScrollReveal>

              <ScrollReveal
                variant="heading"
                as="h1"
                wordByWord
                active={introDone}
                delay={0.05}
                wordStagger={0.08}
                segments={[
                  { text: 'Care,' },
                  { text: 'reimagined.', className: 'italic font-normal text-[#ECFCCB]' },
                ]}
                className="mt-2 font-display font-semibold tracking-tight text-[#F6F3EC]"
                style={{
                  fontSize: 'clamp(2.5rem, 4.8vw, 4.35rem)',
                  lineHeight: 1.02,
                  textWrap: 'balance',
                }}
              />

              <ScrollReveal variant="paragraph" active={introDone} delay={0.22}>
                <span className="mt-3 block max-w-md text-sm leading-relaxed text-[#C6D4CB] md:text-base">
                  An intelligent companion for your health, your wellbeing and the people who care
                  about you.
                </span>
              </ScrollReveal>

              <ScrollReveal variant="block" active={introDone} delay={0.3}>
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
              </ScrollReveal>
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

      {/* SECTION 02: THE FOUR PORTALS — REALISTIC 3D INTERACTIVE DOORS */}
      <PortalDoorsSection
        focusedPortal={focusedPortal}
        onFocusPortal={setFocusedPortal}
        onSelectPortal={(portal) => enterPortal(portal)}
        onActiveChoiceChange={setActiveChoice}
      />

      {/* SECTION 03: INSIDE THE HEALTHCARE EXPERIENCE */}
      <section
        id="story-chapter"
        className="border-t border-[#F6F3EC]/10 bg-[#060D09] px-6 py-20 md:px-12 md:py-28"
      >
        <div className="mx-auto max-w-[1440px]">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <ScrollReveal variant="heading" as="p" delay={0}>
                <span className="text-xs font-medium text-[#9CB3A6]">
                  03 — Inside the Healthcare Experience
                </span>
              </ScrollReveal>

              <ScrollReveal
                variant="heading"
                as="h2"
                wordByWord
                delay={0.05}
                wordStagger={0.045}
                className="mt-3 font-display font-semibold tracking-tight text-[#F6F3EC]"
                style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
              >
                Actual usable healthcare tools built inside an interactive world.
              </ScrollReveal>

              <ScrollReveal variant="paragraph" delay={0.28}>
                <span className="mt-4 block text-sm leading-relaxed text-[#C6D4CB]">
                  Every door opens into a real functional space: Gemini-powered clinical and wellbeing
                  conversations, live OpenStreetMap hospital search, and verified 112/108 emergency
                  access.
                </span>
              </ScrollReveal>

              <ScrollReveal variant="block" delay={0.36}>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onMouseEnter={() =>
                      setActiveChoice({
                        label: 'Care Hub',
                        comment: 'Sync patient vitals, meds, and caregiver alerts in one dashboard.',
                        accentHex: '#B8F135',
                      })
                    }
                    onMouseLeave={() => setActiveChoice(null)}
                    onClick={() => navigateTo('hub')}
                    className="rounded-xl border border-[#F6F3EC]/25 px-5 py-2.5 text-xs font-semibold text-[#F6F3EC] transition-colors hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer"
                  >
                    {isAuthenticated ? 'Open Personal Care Hub' : 'Open Patient & Caregiver Hub'}
                  </button>
                </div>
              </ScrollReveal>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3 lg:col-span-7">
              <ScrollReveal variant="block" delay={0.08} className="flex">
                <button
                  type="button"
                  onMouseEnter={() =>
                    setActiveChoice({
                      label: '3D Vital Telemetry',
                      comment: 'Opens AI Nurse with a live 3D cardiac core synced to your heart rate.',
                      portalId: 'nurse',
                      accentHex: '#B8F135',
                    })
                  }
                  onMouseLeave={() => setActiveChoice(null)}
                  onClick={() => enterPortal('nurse')}
                  className="flex w-full flex-col justify-between rounded-2xl border border-[#F6F3EC]/12 bg-[#0B1912] p-6 text-left transition-all hover:-translate-y-1 hover:border-[#B8F135]/60 cursor-pointer"
                >
                  <div>
                    <span className="font-mono-data text-xs text-[#B8F135]">01</span>
                    <ScrollReveal variant="heading" as="h3" delay={0.12} className="mt-3 font-display text-lg font-semibold">
                      3D Vital Telemetry
                    </ScrollReveal>
                    <ScrollReveal variant="paragraph" delay={0.22}>
                      <span className="mt-2 block text-xs leading-relaxed text-[#C6D4CB]">
                        Interactive cardiac core synced to your logged BPM alongside medication
                        adherence and trends.
                      </span>
                    </ScrollReveal>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#B8F135]">
                    Open AI Nurse <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </ScrollReveal>

              <ScrollReveal variant="block" delay={0.18} className="flex">
                <button
                  type="button"
                  onMouseEnter={() =>
                    setActiveChoice({
                      label: 'Calm Sanctuary',
                      comment: 'Guides you through 4-7-8 breathing, journaling, and AI Therapist chat.',
                      portalId: 'therapist',
                      accentHex: '#5EEAD4',
                    })
                  }
                  onMouseLeave={() => setActiveChoice(null)}
                  onClick={() => enterPortal('therapist')}
                  className="flex w-full flex-col justify-between rounded-2xl border border-[#F6F3EC]/12 bg-[#0B1912] p-6 text-left transition-all hover:-translate-y-1 hover:border-[#5EEAD4]/60 cursor-pointer"
                >
                  <div>
                    <span className="font-mono-data text-xs text-[#5EEAD4]">02</span>
                    <ScrollReveal variant="heading" as="h3" delay={0.22} className="mt-3 font-display text-lg font-semibold">
                      Calm Sanctuary
                    </ScrollReveal>
                    <ScrollReveal variant="paragraph" delay={0.32}>
                      <span className="mt-2 block text-xs leading-relaxed text-[#C6D4CB]">
                        Guided 4-7-8 breathing, mood logs, private journaling, and crisis support
                        escalation.
                      </span>
                    </ScrollReveal>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#5EEAD4]">
                    Open AI Therapist <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </ScrollReveal>

              <ScrollReveal variant="block" delay={0.28} className="flex">
                <button
                  type="button"
                  onMouseEnter={() =>
                    setActiveChoice({
                      label: 'Live Care Map',
                      comment: 'Searches real nearby hospitals, ERs, and pharmacies via OpenStreetMap.',
                      portalId: 'hospitals',
                      accentHex: '#60A5FA',
                    })
                  }
                  onMouseLeave={() => setActiveChoice(null)}
                  onClick={() => enterPortal('hospitals')}
                  className="flex w-full flex-col justify-between rounded-2xl border border-[#F6F3EC]/12 bg-[#0B1912] p-6 text-left transition-all hover:-translate-y-1 hover:border-[#60A5FA]/60 cursor-pointer"
                >
                  <div>
                    <span className="font-mono-data text-xs text-[#60A5FA]">03</span>
                    <ScrollReveal variant="heading" as="h3" delay={0.32} className="mt-3 font-display text-lg font-semibold">
                      Live Care Map
                    </ScrollReveal>
                    <ScrollReveal variant="paragraph" delay={0.42}>
                      <span className="mt-2 block text-xs leading-relaxed text-[#C6D4CB]">
                        Real-time OpenStreetMap & Overpass discovery for hospitals, ERs, and pharmacies.
                      </span>
                    </ScrollReveal>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#60A5FA]">
                    Open Hospital Map <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </ScrollReveal>
            </div>
          </div>
        </div>
      </section>

      {/* QUIET FOOTER */}
      <footer
        id="landing-footer"
        className="border-t border-[#F6F3EC]/10 bg-[#050A07] px-6 py-12 text-[#F6F3EC] md:px-12"
      >
        <div className="mx-auto flex max-w-[1440px] flex-col justify-between gap-8 md:flex-row md:items-center">
          <div>
            <ScrollReveal variant="heading" as="span" delay={0} className="block font-display text-lg font-semibold tracking-tight">
              NurseMate
            </ScrollReveal>
            <ScrollReveal variant="paragraph" delay={0.18}>
              <span className="mt-2 block max-w-xl text-xs leading-relaxed text-[#9CB3A6]">
                NurseMate is not a substitute for professional medical advice. In an emergency, call
                112 or 108.
              </span>
            </ScrollReveal>
          </div>

          <ScrollReveal variant="block" delay={0.22}>
            <div className="flex flex-wrap items-center gap-6 text-xs text-[#C6D4CB]">
              <button
                type="button"
                onMouseEnter={() =>
                  setActiveChoice({
                    label: 'AI Nurse',
                    comment: DOOR_BOT_COMMENTS.nurse,
                    portalId: 'nurse',
                    accentHex: '#B8F135',
                  })
                }
                onMouseLeave={() => setActiveChoice(null)}
                onClick={() => enterPortal('nurse')}
                className="hover:text-[#B8F135] cursor-pointer"
              >
                AI Nurse
              </button>
              <button
                type="button"
                onMouseEnter={() =>
                  setActiveChoice({
                    label: 'AI Therapist',
                    comment: DOOR_BOT_COMMENTS.therapist,
                    portalId: 'therapist',
                    accentHex: '#5EEAD4',
                  })
                }
                onMouseLeave={() => setActiveChoice(null)}
                onClick={() => enterPortal('therapist')}
                className="hover:text-[#B8F135] cursor-pointer"
              >
                AI Therapist
              </button>
              <button
                type="button"
                onMouseEnter={() =>
                  setActiveChoice({
                    label: 'Hospital Connect',
                    comment: DOOR_BOT_COMMENTS.hospitals,
                    portalId: 'hospitals',
                    accentHex: '#60A5FA',
                  })
                }
                onMouseLeave={() => setActiveChoice(null)}
                onClick={() => enterPortal('hospitals')}
                className="hover:text-[#B8F135] cursor-pointer"
              >
                Hospital Connect
              </button>
              <button
                type="button"
                onMouseEnter={() =>
                  setActiveChoice({
                    label: 'Emergency SOS',
                    comment: DOOR_BOT_COMMENTS.sos,
                    portalId: 'sos',
                    accentHex: '#F87171',
                  })
                }
                onMouseLeave={() => setActiveChoice(null)}
                onClick={() => enterPortal('sos')}
                className="hover:text-[#EF4444] cursor-pointer"
              >
                Emergency SOS
              </button>
              <button
                type="button"
                onMouseEnter={() =>
                  setActiveChoice({
                    label: 'Care Hub',
                    comment: 'View synced medications, vitals, and caregiver connections.',
                    accentHex: '#B8F135',
                  })
                }
                onMouseLeave={() => setActiveChoice(null)}
                onClick={() => navigateTo('hub')}
                className="hover:text-[#B8F135] cursor-pointer"
              >
                Care Hub
              </button>
            </div>
          </ScrollReveal>
        </div>
      </footer>

      {/* Tiny Bottom-Left Pixey Nurse Bot following user down the page & watching choices */}
      <FloatingNurseBot
        visible={showMiniNurse}
        activeSection={activeSection}
        activeChoice={activeChoice}
        onEnterPortal={(portal) => enterPortal(portal)}
        onScrollTop={scrollToTop}
      />
    </div>
  );
}
