import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Brain, Cross, MapPin, ShieldAlert } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import type { PortalId } from '../types/nursemate';
import { playChime } from '../utils/audio';
import type { BotChoiceContext } from './FloatingNurseBot';
import { MagneticButton } from './MagneticButton';
import { ScrollReveal } from './ScrollReveal';

export interface DoorPortalConfig {
  /** Destination route/module key passed to enterPortal(portal.id) */
  id: PortalId;
  /** Number plate shown at top of door & in DOOR XX label card */
  index: string;
  /** Primary door title */
  name: string;
  /** Subtitle beneath the title */
  subtitle: string;
  /** Description shown in the lower spotlight bar */
  description: string;
  /** Accent hex for trim lines, status light, floor glow & bloom */
  accentHex: string;
  /** Soft translucent glow derived from accentHex */
  glowColor: string;
  /** Custom cursor hint */
  cursorLabel: string;
  /** Line icon rendered cleanly on the door panel */
  icon: 'nurse' | 'therapist' | 'hospitals' | 'sos';
  /** Human-readable destination used in accessibility labels */
  destinationLabel: string;
}

/**
 * PORTAL DOORS CONFIGURATION
 * - Change accent colors by updating `accentHex` and `glowColor`.
 * - Change door titles, subtitles, or descriptions below.
 * - Change click destination by updating `id` (mapped to NurseMate portals) or the `onSelectPortal` handler.
 */
export const PORTAL_DOORS: DoorPortalConfig[] = [
  {
    id: 'nurse',
    index: '01',
    name: 'AI Nurse',
    subtitle: 'Healthcare Station',
    description:
      'Prescriptions, adherence rings, 3D vital telemetry, and daily check-ins paired with Gemini clinical guidance.',
    accentHex: '#B8F23A',
    glowColor: 'rgba(184, 242, 58, 0.28)',
    cursorLabel: 'Open Door 01',
    icon: 'nurse',
    destinationLabel: 'AI Nurse Healthcare Station',
  },
  {
    id: 'therapist',
    index: '02',
    name: 'AI Therapist',
    subtitle: 'Calm Sanctuary',
    description:
      'Paced breathing mandala, mood tracking, private reflections, and empathetic support with human crisis escalation.',
    accentHex: '#4FE0D0',
    glowColor: 'rgba(79, 224, 208, 0.28)',
    cursorLabel: 'Open Door 02',
    icon: 'therapist',
    destinationLabel: 'AI Therapist Calm Sanctuary',
  },
  {
    id: 'hospitals',
    index: '03',
    name: 'Hospital Connect',
    subtitle: 'Live Care Map',
    description:
      'Search nearby hospitals, 24/7 emergency departments, clinics, and pharmacies on a live OpenStreetMap explorer.',
    accentHex: '#5B9BFF',
    glowColor: 'rgba(91, 155, 255, 0.28)',
    cursorLabel: 'Open Door 03',
    icon: 'hospitals',
    destinationLabel: 'Hospital Connect Live Care Map',
  },
  {
    id: 'sos',
    index: '04',
    name: 'Emergency SOS',
    subtitle: 'Safety Beacon',
    description:
      'Direct 112 and 108 call shortcuts, patient medical card, consent-based GPS sharing, and offline first-aid steps.',
    accentHex: '#FF5B5B',
    glowColor: 'rgba(255, 91, 91, 0.30)',
    cursorLabel: 'Open Door 04',
    icon: 'sos',
    destinationLabel: 'Emergency SOS Safety Beacon',
  },
];

/**
 * DOOR MOTION TOKENS: change these to tune how the doors feel.
 * - EASE_OPEN: soft spring. The door overshoots a touch, then settles (the "cute" part).
 *   For a calmer door use 'cubic-bezier(0.32, 0.72, 0, 1)'.
 * - EASE_CLOSE: gentle, slightly quicker return
 */
const EASE_OPEN = 'cubic-bezier(0.34, 1.45, 0.64, 1)';
const EASE_CLOSE = 'cubic-bezier(0.45, 0, 0.2, 1)';
const SWING_OPEN_MS = 850;
const SWING_CLOSE_MS = 560;
const SWING_ENTER_MS = 650;
const ENTER_DELAY_MS = 680; // time before navigating, so the full swing and bloom can play
const TILT_MAX_DEG = 6; // max mouse-parallax tilt
const TILT_SMOOTHING = 0.1; // 0-1, lower = floatier
const HOVER_LEAVE_DELAY_MS = 90; // hover-intent: stops flicker when crossing door / label edges

export const DOOR_BOT_COMMENTS: Record<PortalId, string> = {
  nurse: 'Checking AI Nurse? I can guide your meds, daily check-ins, and 3D heart vitals.',
  therapist: 'Looking for calm? Calm Sanctuary has 4-7-8 breathing, mood logs, and reflection.',
  hospitals: 'Need nearby care? Live Care Map finds 24/7 hospitals, clinics, and pharmacies.',
  sos: 'Urgent help? Emergency SOS puts 112/108 dialing, GPS, and first-aid one tap away.',
};

function DoorLineIcon({ icon, color }: { icon: DoorPortalConfig['icon']; color: string }) {
  const cls = 'h-4 w-4 shrink-0';
  switch (icon) {
    case 'nurse':
      return <Cross className={cls} style={{ color }} strokeWidth={2.2} />;
    case 'therapist':
      return <Brain className={cls} style={{ color }} strokeWidth={2} />;
    case 'hospitals':
      return <MapPin className={cls} style={{ color }} strokeWidth={2.1} />;
    case 'sos':
      return <ShieldAlert className={cls} style={{ color }} strokeWidth={2.1} />;
  }
}

/**
 * Miniature world silhouettes illuminated inside each doorway gap on hover / tap preview.
 */
function DoorInteriorPreview({
  portal,
  visible,
}: {
  portal: DoorPortalConfig;
  visible: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative z-10 flex h-full w-full flex-col items-end justify-center pr-3 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{
        opacity: visible ? 1 : 0.15,
        transform: visible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(8px, 0, 0) scale(0.95)',
      }}
    >
      {portal.id === 'nurse' ? (
        <div className="flex w-[124px] flex-col gap-2 text-left">
          <div className="rounded-lg border border-[#B8F23A]/35 bg-[#101812]/90 px-2.5 py-2 shadow-lg">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#B8F23A] animate-pulse" />
              <span className="font-mono-data text-[9px] font-semibold text-[#B8F23A]">
                AI NURSE
              </span>
            </div>
            <p className="mt-1 text-[10px] leading-tight text-[#ECFCCB]">
              Morning vitals stable · 99% SpO2
            </p>
          </div>
          <div className="ml-auto rounded-lg border border-white/15 bg-[#19231B]/90 px-2.5 py-1.5">
            <p className="text-[9px] font-medium text-[#E2E8F0]">Check dose schedule →</p>
          </div>
          {/* Mini ECG waveform trace */}
          <svg viewBox="0 0 110 22" className="h-5 w-full opacity-90">
            <path
              d="M2 12 L26 12 L34 5 L42 18 L50 3 L58 16 L66 12 L108 12"
              fill="none"
              stroke="#B8F23A"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ) : null}

      {portal.id === 'therapist' ? (
        <div className="relative flex h-32 w-32 items-center justify-center">
          <span className="absolute h-28 w-28 rounded-full border border-[#4FE0D0]/25 animate-ping" />
          <span className="absolute h-20 w-20 rounded-full border border-[#4FE0D0]/45 bg-[#4FE0D0]/10 animate-pulse" />
          <span className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#4FE0D0]/80 bg-[#4FE0D0]/20 shadow-[0_0_24px_rgba(79,224,208,0.45)]">
            <span className="font-mono-data text-[9px] font-bold tracking-wider text-[#CCFBF1]">
              CALM
            </span>
          </span>
        </div>
      ) : null}

      {portal.id === 'hospitals' ? (
        <div className="relative h-32 w-[124px] overflow-hidden rounded-xl border border-[#5B9BFF]/30 bg-[#0B1424]/90 p-2">
          {/* Stylized mini street grid */}
          <div
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, #5B9BFF 1px, transparent 1px), linear-gradient(to bottom, #5B9BFF 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />
          {/* Pulsing hospital pins */}
          <span className="absolute left-5 top-7 flex h-4 w-4 items-center justify-center">
            <span className="absolute h-5 w-5 rounded-full bg-[#5B9BFF]/45 animate-ping" />
            <span className="h-2.5 w-2.5 rounded-full border border-white bg-[#5B9BFF]" />
          </span>
          <span className="absolute right-6 top-14 flex h-4 w-4 items-center justify-center">
            <span className="absolute h-4 w-4 rounded-full bg-[#5B9BFF]/35 animate-pulse" />
            <span className="h-2 w-2 rounded-full border border-white bg-[#93C5FD]" />
          </span>
          <span className="absolute left-11 bottom-5 h-2 w-2 rounded-full border border-white bg-[#5B9BFF]" />
          <span className="relative mt-auto inline-block rounded bg-[#5B9BFF]/20 px-1.5 py-0.5 font-mono-data text-[9px] font-semibold text-[#DBEAFE]">
            24/7 CARE MAP
          </span>
        </div>
      ) : null}

      {portal.id === 'sos' ? (
        <div className="relative flex h-32 w-32 items-center justify-center">
          <span className="absolute h-28 w-28 rounded-full border border-[#FF5B5B]/35 animate-ping" />
          <span className="absolute h-20 w-20 rounded-full border border-[#FF5B5B]/55 bg-[#FF5B5B]/15 animate-pulse" />
          <div className="relative flex h-14 w-14 flex-col items-center justify-center rounded-full border border-[#FF5B5B] bg-[#FF5B5B]/25 shadow-[0_0_26px_rgba(255,91,91,0.55)]">
            <span className="font-mono-data text-[11px] font-bold text-[#FFFFFF]">SOS</span>
            <span className="font-mono-data text-[8px] font-semibold text-[#FECACA]">112 · 108</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Tiny twinkling stars that float up from the doorway when a door opens (pure decoration). */
function DoorSparkles({ color }: { color: string }) {
  const stars = [
    { left: '6%', top: '14%', size: 15, delay: 0 },
    { left: '90%', top: '6%', size: 12, delay: 130 },
    { left: '97%', top: '40%', size: 9, delay: 260 },
    { left: '0%', top: '38%', size: 10, delay: 190 },
  ];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-0 z-30 h-[340px] w-full max-w-[264px] -translate-x-1/2 sm:h-[368px]"
    >
      {stars.map((s, i) => (
        <span
          key={i}
          className="absolute block"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            animation: `nmd-sparkle 1500ms ease-out ${s.delay}ms both`,
            filter: `drop-shadow(0 0 4px ${color})`,
          }}
        >
          <svg viewBox="0 0 24 24" width={s.size} height={s.size}>
            <path
              d="M12 0C13 8 16 11 24 12C16 13 13 16 12 24C11 16 8 13 0 12C8 11 11 8 12 0Z"
              fill={color}
            />
          </svg>
        </span>
      ))}
    </div>
  );
}

function Interactive3DDoorCard({
  portal,
  doorIndex,
  hoverZone,
  anyHovered,
  isKeyboardFocused,
  isSpotlighted,
  isEntering,
  interactionLocked,
  knockTriggered,
  prefersReducedMotion,
  isTouchOpened,
  onHoverZoneChange,
  onFocusDoor,
  onBlurDoor,
  onActivateDoor,
  onSelectPlinth,
}: {
  portal: DoorPortalConfig;
  doorIndex: number;
  hoverZone: 'none' | 'card' | 'door';
  anyHovered: boolean;
  isKeyboardFocused: boolean;
  isSpotlighted: boolean;
  isEntering: boolean;
  interactionLocked: boolean;
  knockTriggered: boolean;
  prefersReducedMotion: boolean;
  isTouchOpened: boolean;
  onHoverZoneChange: (zone: 'none' | 'card' | 'door') => void;
  onFocusDoor: (e: React.FocusEvent<HTMLButtonElement>) => void;
  onBlurDoor: () => void;
  onActivateDoor: (viaTouchTap: boolean) => void;
  onSelectPlinth: () => void;
}) {
  const { soundEnabled } = useNurseMate();
  const [handleHovered, setHandleHovered] = useState(false);
  const [peekDone, setPeekDone] = useState(false);
  const lastTouchRef = useRef(false);

  // Mouse parallax runs outside React state: pointer moves set a target, and a requestAnimationFrame
  // loop eases the current values toward it and writes CSS variables (--rx --ry --sx --sy) directly.
  const tiltRef = useRef<HTMLDivElement | null>(null);
  const tiltTarget = useRef({ rx: 0, ry: 0, sx: 0, sy: 0 });
  const tiltCurrent = useRef({ rx: 0, ry: 0, sx: 0, sy: 0 });
  const tiltRaf = useRef<number | null>(null);

  const tiltTick = useCallback(() => {
    const el = tiltRef.current;
    if (!el) {
      tiltRaf.current = null;
      return;
    }
    const t = tiltTarget.current;
    const c = tiltCurrent.current;
    let moving = false;
    (Object.keys(c) as Array<keyof typeof c>).forEach((k) => {
      const d = t[k] - c[k];
      if (Math.abs(d) > 0.005) {
        c[k] += d * TILT_SMOOTHING;
        moving = true;
      } else {
        c[k] = t[k];
      }
    });
    el.style.setProperty('--rx', `${c.rx.toFixed(3)}deg`);
    el.style.setProperty('--ry', `${c.ry.toFixed(3)}deg`);
    el.style.setProperty('--sx', c.sx.toFixed(3));
    el.style.setProperty('--sy', c.sy.toFixed(3));
    tiltRaf.current = moving ? requestAnimationFrame(tiltTick) : null;
  }, []);

  const kickTilt = useCallback(() => {
    if (tiltRaf.current === null) tiltRaf.current = requestAnimationFrame(tiltTick);
  }, [tiltTick]);

  useEffect(
    () => () => {
      if (tiltRaf.current !== null) cancelAnimationFrame(tiltRaf.current);
    },
    [],
  );

  // Door stays shut (0deg) until cursor points on it (30deg), hovers label card softly (15deg),
  // receives keyboard :focus-visible (30deg), touch preview (30deg), or is clicked to enter (100deg).
  const isDirectHover = hoverZone === 'door';
  const isSoftCardHover = hoverZone === 'card';
  const isFullOpen = isDirectHover || isKeyboardFocused || isTouchOpened || isEntering;
  const isOpen = isFullOpen || isSoftCardHover;
  const swingDeg = isEntering ? 100 : isFullOpen ? 30 : isSoftCardHover ? 15 : 0;

  // Sibling focus/dim hierarchy only engages during actual door interaction
  const siblingDimmed = anyHovered && hoverZone === 'none' && !isEntering;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse' || isEntering) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    tiltTarget.current = {
      rx: -ny * TILT_MAX_DEG,
      ry: nx * TILT_MAX_DEG,
      sx: nx * 8,
      sy: ny * 6,
    };
    kickTilt();
  };

  const resetParallax = () => {
    tiltTarget.current = { rx: 0, ry: 0, sx: 0, sy: 0 };
    kickTilt(); // eases back to rest instead of snapping
    setHandleHovered(false);
  };

  const handleClick = () => {
    const usedTouch = lastTouchRef.current;
    lastTouchRef.current = false;
    onActivateDoor(usedTouch);
  };

  const accent = portal.accentHex;
  const showPeek = knockTriggered && !peekDone && !isOpen && !prefersReducedMotion;

  return (
    <div
      className="relative flex w-full flex-col items-center"
      style={{
        opacity: siblingDimmed ? 0.6 : 1,
        transform: prefersReducedMotion
          ? undefined
          : isEntering
            ? 'scale(1.16) translateY(-10px)'
            : isDirectHover
              ? 'scale(1.04) translateY(-8px)'
              : isSoftCardHover
                ? 'scale(1.02) translateY(-4px)'
                : siblingDimmed
                  ? 'scale(0.97)'
                  : 'scale(1)',
        zIndex: isEntering ? 40 : isOpen ? 25 : 10,
        transition: isEntering
          ? `transform ${SWING_ENTER_MS}ms ${EASE_OPEN}, opacity 360ms ease`
          : `transform ${isOpen ? SWING_OPEN_MS : SWING_CLOSE_MS}ms ${isOpen ? EASE_OPEN : EASE_CLOSE}, opacity 420ms ease`,
      }}
    >
      {isOpen && !isEntering && !prefersReducedMotion ? <DoorSparkles color={accent} /> : null}

      {/* SOFT ARCHED DOORWAY NICHE + FRAME */}
      <div
        className="relative flex w-full max-w-[264px] flex-col items-center"
        style={{
          perspective: '1200px',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Glassy arched wall niche backing behind the doorframe */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-3 -top-3 bottom-0 rounded-t-[96px] border border-white/[0.08] bg-gradient-to-b from-white/[0.05] via-white/[0.015] to-transparent"
          style={{
            boxShadow: isOpen
              ? `inset 0 1px 0 rgba(255,255,255,0.12), 0 0 44px -8px ${portal.glowColor}`
              : 'inset 0 1px 0 rgba(255,255,255,0.06)',
            transition: `box-shadow ${isOpen ? SWING_OPEN_MS : SWING_CLOSE_MS}ms ease`,
          }}
        />

        {/* Whole doorway assembly tilting subtly toward the mouse cursor */}
        <div
          ref={tiltRef}
          className="relative w-full"
          style={{
            transform: prefersReducedMotion
              ? undefined
              : 'rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))',
            transformStyle: 'preserve-3d',
            willChange: prefersReducedMotion ? undefined : 'transform',
          }}
        >
          {/* Arched doorframe: hover trigger lives on the frame and door panel */}
          <div
            onPointerMove={handlePointerMove}
            onMouseEnter={() => {
              if (interactionLocked) return;
              onHoverZoneChange('door');
              playChime(soundEnabled, 340 + Number(portal.index) * 42, 0.14, 0.018);
            }}
            onMouseLeave={() => {
              resetParallax();
              onHoverZoneChange('none');
            }}
            className="relative rounded-t-[80px] border border-white/15 bg-gradient-to-b from-[#262A35] via-[#1A1D25] to-[#12151B] p-[7px] pb-0 shadow-[0_26px_55px_rgba(0,0,0,0.7)]"
          >
            {/* Small accent keystone at the top of the arch */}
            <div
              aria-hidden="true"
              className="mx-auto mb-[5px] h-[3px] w-10 rounded-full"
              style={{
                backgroundColor: accent,
                opacity: isOpen ? 0.95 : 0.4,
                transition: 'opacity 400ms ease',
              }}
            />

            <button
              type="button"
              onPointerDown={(e) => {
                lastTouchRef.current = e.pointerType === 'touch';
              }}
              onFocus={onFocusDoor}
              onBlur={onBlurDoor}
              onClick={handleClick}
              disabled={interactionLocked && !isEntering}
              data-cursor={portal.cursorLabel}
              aria-label={`Door ${portal.index}: ${portal.name} — ${portal.subtitle}. ${
                isTouchOpened
                  ? 'Door is ajar. Tap again to enter.'
                  : `Activate to open and enter ${portal.destinationLabel}.`
              }`}
              className="group relative block h-[340px] w-full overflow-hidden rounded-t-[72px] border border-white/10 bg-[#07090D] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8F23A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0C10] sm:h-[368px]"
            >
              {/* Inner CSS 3D stage (preserve-3d lives here so overflow-hidden never flattens it) */}
              <div
                className="relative h-full w-full"
                style={{
                  perspective: '1200px',
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* BACK CHAMBER recessed so the swing stays cleanly in front */}
                <div
                  className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3"
                  style={{
                    transform: isEntering
                      ? 'translateZ(-235px) scale(1.24)'
                      : 'translateZ(-235px) scale(1.196)',
                    background: `radial-gradient(circle at 75% 48%, ${portal.glowColor} 0%, #0E131B 58%, #06080B 100%)`,
                    transition: `transform ${SWING_OPEN_MS}ms ${EASE_CLOSE}`,
                  }}
                >
                  {/* Warm accent light shining into the doorway gap */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-24 opacity-0 transition-opacity duration-500"
                    style={{
                      background: `linear-gradient(270deg, ${portal.glowColor} 0%, transparent 100%)`,
                      opacity: isOpen ? 0.95 : 0,
                    }}
                  />

                  {/* Shadow curtain across interior */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/75 via-black/35 to-transparent transition-opacity duration-500"
                    style={{ opacity: isEntering ? 0.1 : isOpen ? 0.42 : 0.92 }}
                  />

                  {/* World preview revealed inside the gap */}
                  <DoorInteriorPreview portal={portal} visible={isOpen} />
                </div>

                {/* 3 SOFT HINGES ON LEFT EDGE (top one sits below the arch curve) */}
                {(['top-[22%]', 'top-1/2 -translate-y-1/2', 'bottom-[13%]'] as const).map(
                  (posClass, hIdx) => (
                    <span
                      key={hIdx}
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-0 ${posClass} z-30 h-5 w-[6px] -translate-x-[1px] rounded-r-full border border-[#22252A] bg-gradient-to-b from-[#E2E4E9] via-[#9EA4B0] to-[#6B7280] shadow-sm`}
                    />
                  ),
                )}

                {/* ARCHED DOOR LEAF, hinged on the left edge */}
                <div
                  aria-hidden="true"
                  onAnimationEnd={(e) => {
                    if (e.target === e.currentTarget && e.animationName === 'nmd-peek') {
                      setPeekDone(true);
                    }
                  }}
                  className={`absolute inset-0 z-20 flex flex-col justify-between rounded-t-[72px] border-r border-[#E6DCC8] p-3.5 text-[#11151C] ${
                    showPeek ? 'nmd-peek' : ''
                  }`}
                  style={{
                    transformOrigin: 'left center',
                    transformStyle: 'preserve-3d',
                    animationDelay: showPeek ? `${doorIndex * 180}ms` : undefined,
                    transform: prefersReducedMotion
                      ? isOpen
                        ? 'translate3d(-84%, 0, 0)'
                        : 'translate3d(0, 0, 0)'
                      : `rotateY(${swingDeg}deg)`,
                    // Opens with a soft springy settle, closes a little quicker and calmer
                    transition: isEntering
                      ? `transform ${SWING_ENTER_MS}ms ${EASE_OPEN}, box-shadow ${SWING_ENTER_MS}ms ease`
                      : isOpen
                        ? `transform ${SWING_OPEN_MS}ms ${EASE_OPEN}, box-shadow ${SWING_OPEN_MS}ms ease`
                        : `transform ${SWING_CLOSE_MS}ms ${EASE_CLOSE}, box-shadow ${SWING_CLOSE_MS}ms ease`,
                    willChange: prefersReducedMotion ? undefined : 'transform',
                    backgroundImage: `linear-gradient(165deg, #FFFEFB 0%, #FCF7EE 52%, ${accent}33 135%)`,
                    boxShadow: isEntering
                      ? '14px 0 34px rgba(0,0,0,0.6), inset -12px 0 26px rgba(0,0,0,0.2)'
                      : isOpen
                        ? '10px 0 24px rgba(0,0,0,0.45), inset -8px 0 18px rgba(0,0,0,0.14)'
                        : '0 0 14px rgba(0,0,0,0.22), inset -2px 0 6px rgba(0,0,0,0.06)',
                  }}
                >
                  {/* Lighting shift across the angled leaf as it opens */}
                  <div
                    className="pointer-events-none absolute inset-0 rounded-t-[72px] bg-gradient-to-r from-black/20 via-black/5 to-transparent transition-opacity duration-500"
                    style={{ opacity: isEntering ? 1 : isOpen ? 0.45 : 0 }}
                  />

                  {/* TOP: centered number pill + pulsing status light (sits clear of the arch curve) */}
                  <div className="relative z-10 flex items-center justify-center gap-2 pt-1">
                    <span
                      className="inline-flex h-6 min-w-[34px] items-center justify-center rounded-full border px-2 font-mono-data text-[11px] font-bold text-[#FFFFFF] tabular-nums shadow-sm"
                      style={{
                        backgroundColor: '#12161E',
                        borderColor: `${accent}66`,
                        boxShadow: `0 0 12px -2px ${portal.glowColor}`,
                      }}
                    >
                      {portal.index}
                    </span>

                    <span className="relative flex h-3 w-3 items-center justify-center">
                      <span
                        className="absolute h-3.5 w-3.5 rounded-full opacity-60 animate-ping"
                        style={{ backgroundColor: accent }}
                      />
                      <span
                        className="relative h-2.5 w-2.5 rounded-full border border-black/25"
                        style={{
                          backgroundColor: accent,
                          boxShadow: `0 0 8px ${accent}`,
                        }}
                      />
                    </span>
                  </div>

                  {/* ARCHED INSET PANEL: icon, title, subtitle, knob, cue (all centered) */}
                  <div
                    className="relative z-10 mb-2.5 mt-2 flex flex-1 flex-col items-center justify-between rounded-t-[56px] rounded-b-[18px] border bg-gradient-to-b from-[#FFFFFF] to-[#F7F1E4] px-3 pb-3 pt-5 text-center"
                    style={{
                      borderColor: `${accent}55`,
                      boxShadow:
                        'inset 0 2px 6px rgba(17,21,28,0.06), inset 0 -1px 0 rgba(255,255,255,0.9), 0 1px 0 rgba(255,255,255,0.8)',
                    }}
                  >
                    <div
                      className="pointer-events-none absolute inset-[5px] rounded-t-[51px] rounded-b-[13px] border opacity-50"
                      style={{ borderColor: accent }}
                    />

                    <div className="relative z-10 flex flex-col items-center">
                      <div className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#12161E] shadow-sm">
                        <DoorLineIcon icon={portal.icon} color={accent} />
                      </div>
                      <p className="mt-2 font-display text-[17px] font-bold leading-snug text-[#11151C]">
                        {portal.name}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#3C4654]">
                        {portal.subtitle}
                      </p>
                    </div>

                    {/* ROUND BRASS KNOB: bounces and tilts when you reach for it */}
                    <div className="relative z-10 my-auto flex w-full items-center justify-end py-2">
                      <div
                        onMouseEnter={() => setHandleHovered(true)}
                        onMouseLeave={() => setHandleHovered(false)}
                        className="pointer-events-auto relative flex items-center justify-center pr-0.5"
                        style={{
                          transform:
                            'translate3d(calc(var(--sx, 0) * 0.25px), calc(var(--sy, 0) * 0.2px), 8px)',
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute h-9 w-9 rounded-full border border-[#C8A145]/30 bg-[#C8A145]/10"
                        />
                        <span
                          className="relative block h-6 w-6 rounded-full border border-[#7C6223]/40"
                          style={{
                            background:
                              'radial-gradient(circle at 32% 28%, #FFF6D6 0%, #F0CF74 38%, #C8A145 72%, #8D6E26 100%)',
                            boxShadow:
                              '0 3px 6px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.7)',
                            transform: isEntering
                              ? 'scale(1.22) rotate(-24deg)'
                              : handleHovered
                                ? 'scale(1.18) rotate(-14deg)'
                                : isOpen
                                  ? 'scale(1.08) rotate(-6deg)'
                                  : 'scale(1)',
                            transition: `transform 420ms ${EASE_OPEN}`,
                          }}
                        >
                          <span className="absolute left-[5px] top-[4px] h-[5px] w-[7px] -rotate-[30deg] rounded-full bg-white/70" />
                        </span>
                      </div>
                    </div>

                    {/* "Open door" cue nudges forward when the knob is hovered */}
                    <p
                      className="relative z-10 text-[11px] font-bold text-[#11151C]"
                      style={{
                        transform: isEntering
                          ? 'translate3d(0, -2px, 0)'
                          : handleHovered
                            ? 'translate3d(0, -2px, 0)'
                            : 'translate3d(0, 0, 0)',
                        transition: `transform 360ms ${EASE_OPEN}`,
                      }}
                    >
                      {isEntering ? 'Entering…' : isTouchOpened ? 'Tap again →' : 'Open door →'}
                    </p>
                  </div>

                  {/* LOWER ROUNDED KICK PANEL */}
                  <div
                    className="relative z-10 h-11 rounded-[14px] border border-[#E6DCC8] bg-gradient-to-b from-[#F7F1E4] to-[#EFE7D6]"
                    style={{
                      boxShadow:
                        'inset 0 2px 5px rgba(17,21,28,0.06), inset 0 -1px 0 rgba(255,255,255,0.85), 0 1px 0 rgba(255,255,255,0.7)',
                    }}
                  >
                    <div
                      className="pointer-events-none absolute inset-[4px] rounded-[10px] border opacity-35"
                      style={{ borderColor: accent }}
                    />
                  </div>
                </div>
              </div>
            </button>

            {/* Threshold sill */}
            <div className="relative h-[8px] w-full rounded-b-[2px] border-t border-white/15 bg-gradient-to-r from-[#1A1E26] via-[#2B313D] to-[#1A1E26]" />
          </div>

          {/* REFLECTIVE FLOOR + ACCENT LIGHT SPILL */}
          <div className="relative h-8 w-full overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-6 w-[88%] -translate-x-1/2 rounded-full blur-md transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                background: `radial-gradient(ellipse at center, ${accent} 0%, transparent 72%)`,
                opacity: isEntering ? 0.95 : isOpen ? 0.65 : 0.22,
                transform: isOpen ? 'scale(1.12, 1.1)' : 'scale(0.95, 0.9)',
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none mx-auto h-6 w-[92%] opacity-25 transition-opacity duration-500"
              style={{
                background: `linear-gradient(180deg, rgba(242,239,231,0.32) 0%, ${portal.glowColor} 45%, transparent 100%)`,
                maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.85), transparent)',
                opacity: isOpen ? 0.42 : 0.2,
              }}
            />
          </div>
        </div>
      </div>

      {/* LABEL CARD UNDERNEATH (softly opens the door ajar on hover) */}
      <button
        type="button"
        onMouseEnter={() => {
          if (!interactionLocked) onHoverZoneChange('card');
        }}
        onMouseLeave={() => onHoverZoneChange('none')}
        onClick={onSelectPlinth}
        disabled={interactionLocked && !isEntering}
        aria-label={`Select ${portal.name} — ${portal.subtitle}`}
        className="mt-1 flex w-full max-w-[264px] cursor-pointer flex-col items-start rounded-2xl border px-4 py-3 text-left transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8F23A]"
        style={{
          borderColor: isOpen
            ? accent
            : isSpotlighted
              ? `${accent}55`
              : 'rgba(255,255,255,0.12)',
          backgroundColor: isOpen
            ? 'rgba(255,255,255,0.075)'
            : isSpotlighted
              ? 'rgba(255,255,255,0.045)'
              : 'rgba(255,255,255,0.03)',
          boxShadow: isOpen ? `0 10px 26px -10px ${portal.glowColor}` : undefined,
        }}
      >
        <div className="flex w-full items-center justify-between">
          <span
            className="font-mono-data text-xs font-bold tracking-wider tabular-nums"
            style={{ color: accent }}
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

export function PortalDoorsSection({
  focusedPortal,
  onFocusPortal,
  onSelectPortal,
  onActiveChoiceChange,
}: {
  focusedPortal: PortalId;
  onFocusPortal: (id: PortalId) => void;
  onSelectPortal: (id: PortalId) => void;
  onActiveChoiceChange: (choice: BotChoiceContext | null) => void;
}) {
  const { prefersReducedMotion, soundEnabled } = useNurseMate();
  const sectionRef = useRef<HTMLElement | null>(null);
  const corridorRef = useRef<HTMLDivElement | null>(null);
  const entryTimerRef = useRef<number | null>(null);
  const lockRef = useRef(false);
  const leaveTimerRef = useRef<number | null>(null);

  const clearLeaveTimer = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  };

  const [hoveredDoor, setHoveredDoor] = useState<{
    id: PortalId;
    zone: 'card' | 'door';
  } | null>(null);
  const [keyboardFocusedDoor, setKeyboardFocusedDoor] = useState<PortalId | null>(null);
  const [touchOpenedDoor, setTouchOpenedDoor] = useState<PortalId | null>(null);
  const [enteringDoor, setEnteringDoor] = useState<PortalId | null>(null);
  const [knockTriggered, setKnockTriggered] = useState(false);
  const [doorsIn, setDoorsIn] = useState<boolean>(prefersReducedMotion);

  // SCROLL FLOW: heading words rise first (ScrollReveal), then the corridor panel fades up,
  // then each door pops in one after another. Starts when the panel scrolls into view.
  useEffect(() => {
    if (prefersReducedMotion) {
      setDoorsIn(true);
      return;
    }
    const el = corridorRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setDoorsIn(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setDoorsIn(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  // Once the doors have popped in, each peeks open a crack once (a friendly "hello")
  useEffect(() => {
    if (!doorsIn || prefersReducedMotion) return;
    const t = window.setTimeout(() => setKnockTriggered(true), 1700);
    return () => window.clearTimeout(t);
  }, [doorsIn, prefersReducedMotion]);

  useEffect(() => {
    return () => {
      if (entryTimerRef.current !== null) {
        window.clearTimeout(entryTimerRef.current);
      }
      if (leaveTimerRef.current !== null) {
        window.clearTimeout(leaveTimerRef.current);
      }
      lockRef.current = false;
    };
  }, []);

  const triggerDoorEntry = (portalId: PortalId) => {
    if (lockRef.current) return;
    lockRef.current = true;
    clearLeaveTimer();
    setHoveredDoor({ id: portalId, zone: 'door' });
    onFocusPortal(portalId);
    setEnteringDoor(portalId);

    const doorIdx = PORTAL_DOORS.findIndex((p) => p.id === portalId);
    playChime(soundEnabled, 440 + Math.max(0, doorIdx) * 55, 0.22, 0.025);

    if (prefersReducedMotion) {
      onSelectPortal(portalId);
      return;
    }

    // Full swing + doorway zoom + accent light bloom before entering the module
    entryTimerRef.current = window.setTimeout(() => {
      onSelectPortal(portalId);
    }, ENTER_DELAY_MS);
  };

  const handleActivateDoor = (portalId: PortalId, viaTouchTap: boolean) => {
    if (lockRef.current) return;

    // Two-tap interaction on touch devices: 1st tap opens door & shows preview, 2nd tap enters
    if (viaTouchTap && touchOpenedDoor !== portalId) {
      setTouchOpenedDoor(portalId);
      setHoveredDoor({ id: portalId, zone: 'door' });
      onFocusPortal(portalId);
      const portal = PORTAL_DOORS.find((p) => p.id === portalId);
      if (portal) {
        onActiveChoiceChange({
          label: portal.name,
          comment: DOOR_BOT_COMMENTS[portal.id],
          portalId: portal.id,
          accentHex: portal.accentHex,
        });
      }
      return;
    }

    triggerDoorEntry(portalId);
  };

  const activePortal =
    PORTAL_DOORS.find((p) => p.id === (hoveredDoor?.id ?? focusedPortal)) ?? PORTAL_DOORS[0];
  const enteringConfig = PORTAL_DOORS.find((p) => p.id === enteringDoor) ?? null;

  return (
    <section
      ref={sectionRef}
      id="portal-worlds"
      className="relative overflow-hidden border-t border-[#F6F3EC]/10 bg-[#0A0C10] px-6 pt-20 pb-24 md:px-12 md:pt-28 md:pb-28"
    >
      {/* Keyframes for the doors live here so this file is self-contained */}
      <style>{`
        @keyframes nmd-peek {
          0%, 100% { transform: rotateY(0deg); }
          30% { transform: rotateY(9deg); }
          48% { transform: rotateY(3deg); }
          66% { transform: rotateY(6deg); }
          84% { transform: rotateY(0deg); }
        }
        .nmd-peek { animation: nmd-peek 900ms cubic-bezier(0.34, 1.45, 0.64, 1) 1; }
        @keyframes nmd-sparkle {
          0% { opacity: 0; transform: translateY(6px) scale(0) rotate(0deg); }
          35% { opacity: 1; transform: translateY(-4px) scale(1) rotate(25deg); }
          100% { opacity: 0; transform: translateY(-22px) scale(0.4) rotate(70deg); }
        }
        @keyframes nmd-bloom-in {
          from { opacity: 0; transform: scale(0.82); }
          to { opacity: 0.96; transform: scale(1); }
        }
        .nmd-bloom-in { animation: nmd-bloom-in 560ms cubic-bezier(0.32, 0.72, 0, 1) 120ms both; }
        @media (prefers-reduced-motion: reduce) {
          .nmd-peek, .nmd-bloom-in { animation: none !important; }
        }
      `}</style>

      {/* Subtle architectural vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.03) 0%, rgba(10,12,16,0.55) 60%, #06080B 100%)',
        }}
      />

      {/* Fullscreen light bloom when zooming through a clicked doorway */}
      {enteringConfig ? (
        <div
          aria-hidden="true"
          className="nmd-bloom-in pointer-events-none fixed inset-0 z-[72]"
          style={{
            background: `radial-gradient(circle at center, #FFFFFF 0%, ${enteringConfig.accentHex} 28%, #060D09 78%)`,
          }}
        />
      ) : null}

      <div className="relative z-10 mx-auto max-w-[1440px]">
        {/* Section heading: label, then words rising one by one, then the paragraph */}
        <div className="flex flex-col justify-between gap-6 pb-10 md:flex-row md:items-end">
          <div>
            <ScrollReveal variant="heading" as="p" delay={0} once>
              <span className="text-xs font-medium text-[#CBD5E1]">02 — The Four Portals</span>
            </ScrollReveal>

            <ScrollReveal
              variant="heading"
              as="h2"
              wordByWord
              once
              delay={0.08}
              wordStagger={0.07}
              className="mt-2 font-display font-semibold tracking-tight text-[#FFFFFF]"
              style={{ fontSize: 'clamp(2rem, 3.8vw, 3.25rem)', textWrap: 'balance' }}
            >
              Our four doors of help
            </ScrollReveal>
          </div>

          <ScrollReveal variant="paragraph" delay={0.4} once>
            <span className="block max-w-sm text-sm text-[#CBD5E1]">
              Hover any door to swing it open and peek inside. Click through the threshold to enter.
            </span>
          </ScrollReveal>
        </div>

        {/* GLASSY DARK CORRIDOR PANEL (fades up, then the doors pop in one by one) */}
        <div
          id="portal-corridor"
          ref={corridorRef}
          className="relative rounded-3xl border border-white/[0.1] bg-gradient-to-b from-[#131720]/90 via-[#0E1117]/95 to-[#080A0E] px-4 pt-10 pb-8 shadow-[0_32px_90px_rgba(0,0,0,0.78)] backdrop-blur-sm sm:px-8"
          style={{
            opacity: doorsIn ? 1 : 0,
            transform: doorsIn ? 'none' : 'translate3d(0, 32px, 0) scale(0.985)',
            transition: prefersReducedMotion
              ? 'none'
              : 'opacity 800ms ease 250ms, transform 1000ms cubic-bezier(0.32, 0.72, 0, 1) 250ms',
          }}
        >
          {/* Subtle top gallery glass sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 rounded-t-3xl bg-gradient-to-b from-white/[0.045] to-transparent"
          />

          {/* Mobile horizontal swipe hint */}
          <p className="relative z-10 mb-4 flex items-center justify-between text-[11px] text-[#94A3B8] sm:hidden">
            <span>Swipe doors &amp; tap twice to enter</span>
            <span className="font-mono-data">01 — 04</span>
          </p>

          {/* Desktop 4-col · Tablet 2x2 · Mobile horizontal snap carousel */}
          <div className="relative z-10 -mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-8 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 lg:gap-6">
            {PORTAL_DOORS.map((portal, idx) => (
              <div
                key={portal.id}
                className="min-w-[78vw] snap-center sm:min-w-0"
                style={{
                  opacity: doorsIn ? 1 : 0,
                  transform: doorsIn ? 'none' : 'translate3d(0, 56px, 0) scale(0.9)',
                  transition: prefersReducedMotion
                    ? 'none'
                    : `opacity 700ms ease ${550 + idx * 140}ms, transform 1000ms cubic-bezier(0.34, 1.45, 0.64, 1) ${550 + idx * 140}ms`,
                }}
              >
                <Interactive3DDoorCard
                  portal={portal}
                  doorIndex={idx}
                  hoverZone={hoveredDoor?.id === portal.id ? hoveredDoor.zone : 'none'}
                  anyHovered={hoveredDoor !== null}
                  isKeyboardFocused={keyboardFocusedDoor === portal.id}
                  isSpotlighted={focusedPortal === portal.id}
                  isEntering={enteringDoor === portal.id}
                  interactionLocked={enteringDoor !== null}
                  knockTriggered={knockTriggered}
                  prefersReducedMotion={prefersReducedMotion}
                  isTouchOpened={touchOpenedDoor === portal.id}
                  onHoverZoneChange={(zone) => {
                    if (zone === 'card' || zone === 'door') {
                      // Hover-intent: entering a door or its label cancels any pending close
                      clearLeaveTimer();
                      setHoveredDoor({ id: portal.id, zone });
                      onFocusPortal(portal.id);
                      onActiveChoiceChange({
                        label: portal.name,
                        comment: DOOR_BOT_COMMENTS[portal.id],
                        portalId: portal.id,
                        accentHex: portal.accentHex,
                      });
                    } else {
                      // Short grace period so crossing the gap between door and label doesn't flicker
                      clearLeaveTimer();
                      leaveTimerRef.current = window.setTimeout(() => {
                        leaveTimerRef.current = null;
                        if (lockRef.current) return;
                        setHoveredDoor((prev) => (prev?.id === portal.id ? null : prev));
                        onActiveChoiceChange(null);
                      }, HOVER_LEAVE_DELAY_MS);
                    }
                  }}
                  onFocusDoor={(e) => {
                    if (e.currentTarget.matches(':focus-visible')) {
                      setKeyboardFocusedDoor(portal.id);
                    }
                    onFocusPortal(portal.id);
                    onActiveChoiceChange({
                      label: portal.name,
                      comment: DOOR_BOT_COMMENTS[portal.id],
                      portalId: portal.id,
                      accentHex: portal.accentHex,
                    });
                  }}
                  onBlurDoor={() => {
                    setKeyboardFocusedDoor((prev) => (prev === portal.id ? null : prev));
                    onActiveChoiceChange(null);
                  }}
                  onActivateDoor={(viaTouchTap) => handleActivateDoor(portal.id, viaTouchTap)}
                  onSelectPlinth={() => triggerDoorEntry(portal.id)}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Active Door Details Caption Bar */}
        <ScrollReveal variant="block" delay={0.14} once className="mt-8">
          <div
            onMouseEnter={() =>
              onActiveChoiceChange({
                label: activePortal.name,
                comment: DOOR_BOT_COMMENTS[activePortal.id],
                portalId: activePortal.id,
                accentHex: activePortal.accentHex,
              })
            }
            onMouseLeave={() => onActiveChoiceChange(null)}
            className="flex flex-col justify-between gap-6 rounded-2xl border border-white/12 bg-[#11151C] p-6 md:flex-row md:items-center"
          >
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
                onClick={() => triggerDoorEntry(activePortal.id)}
                cursorLabel="Enter"
                className="inline-flex items-center gap-2 rounded-xl bg-[#B8F23A] px-5 py-3 text-xs font-semibold text-[#060D09] hover:bg-[#c8f952]"
              >
                Walk Through {activePortal.name}
                <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
