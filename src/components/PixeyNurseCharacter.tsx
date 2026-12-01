import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, RotateCcw, Sparkles, X } from 'lucide-react';
import { useNurseMate } from '../context/NurseMateContext';
import { playChime } from '../utils/audio';

const INTRO_MESSAGES = [
  "Hi! I'm Pixey, your NurseMate AI care companion. Move your cursor anywhere—my eyes follow you across the screen! Walk through the four doors below to open AI Nurse triage, Calm Therapy, Live Hospital Maps, or Emergency SOS.",
  'Click me anytime for quick care tips, or head straight into the AI Nurse station to check your vitals, prescriptions, and daily adherence.',
  'Scroll down to the four stepped doors—hover any door to swing it open in 3D and step inside.',
];

export function PixeyNurseCharacter({
  introActive = true,
  onOpenAiNurse,
  onExploreDoors,
}: {
  introActive?: boolean;
  onOpenAiNurse?: () => void;
  onExploreDoors?: () => void;
}) {
  const { prefersReducedMotion, soundEnabled } = useNurseMate();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const leftEyeballRef = useRef<SVGGElement>(null);
  const rightEyeballRef = useRef<SVGGElement>(null);
  const cardTiltRef = useRef<HTMLButtonElement>(null);
  const headGroupRef = useRef<SVGGElement>(null);
  const ponytailRef = useRef<SVGGElement>(null);

  const [isBlinking, setIsBlinking] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isHopping, setIsHopping] = useState(false);
  const [introOpen, setIntroOpen] = useState(true);
  const [messageIdx, setMessageIdx] = useState(0);
  const [typedText, setTypedText] = useState('');
  const [gazeDirection, setGazeDirection] = useState<'center' | 'left' | 'right'>('center');

  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const targetLeftRef = useRef({ x: 0, y: 0 });
  const targetRightRef = useRef({ x: 0, y: 0 });
  const currentLeftRef = useRef({ x: 0, y: 0 });
  const currentRightRef = useRef({ x: 0, y: 0 });
  const currentTiltRef = useRef({ rx: 0, ry: 0, tx: 0, ty: 0 });
  const targetTiltRef = useRef({ rx: 0, ry: 0, tx: 0, ty: 0 });

  const activeMessage = INTRO_MESSAGES[messageIdx];

  // Typewriter intro text box effect when the website opens or message changes
  useEffect(() => {
    if (!introActive || !introOpen) return;
    if (prefersReducedMotion) {
      setTypedText(activeMessage);
      return;
    }

    setTypedText('');
    let idx = 0;
    const stepMs = 16;
    const timer = window.setInterval(() => {
      idx += 2;
      if (idx >= activeMessage.length) {
        setTypedText(activeMessage);
        window.clearInterval(timer);
      } else {
        setTypedText(activeMessage.slice(0, idx));
      }
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [activeMessage, introActive, introOpen, prefersReducedMotion]);

  // 60fps global cursor eyeball tracking (left, right, up, down anywhere in window)
  useEffect(() => {
    let rafId = 0;

    const computeTargets = (clientX: number, clientY: number) => {
      const svgEl = svgRef.current;
      if (!svgEl) return;
      const rect = svgEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      // Actual screen coordinates of left and right eye sockets inside viewBox(320x340)
      const leftEyeScreenX = rect.left + rect.width * (122 / 320);
      const rightEyeScreenX = rect.left + rect.width * (198 / 320);
      const eyeScreenY = rect.top + rect.height * (142 / 340);

      const maxTravelX = 8.4;
      const maxTravelY = 6.2;
      const sensitivityDist = 135;

      const calcEye = (ex: number, ey: number) => {
        const dx = clientX - ex;
        const dy = clientY - ey;
        const dist = Math.hypot(dx, dy) || 1;
        const strength = Math.min(1, dist / sensitivityDist);
        const angle = Math.atan2(dy, dx);
        return {
          x: Math.cos(angle) * maxTravelX * strength,
          y: Math.sin(angle) * maxTravelY * strength,
        };
      };

      targetLeftRef.current = calcEye(leftEyeScreenX, eyeScreenY);
      targetRightRef.current = calcEye(rightEyeScreenX, eyeScreenY);

      const faceCenterX = rect.left + rect.width * 0.5;
      const faceCenterY = rect.top + rect.height * 0.42;
      const dxCenter = clientX - faceCenterX;
      const dyCenter = clientY - faceCenterY;

      if (dxCenter < -35) {
        setGazeDirection((prev) => (prev === 'left' ? prev : 'left'));
      } else if (dxCenter > 35) {
        setGazeDirection((prev) => (prev === 'right' ? prev : 'right'));
      } else {
        setGazeDirection((prev) => (prev === 'center' ? prev : 'center'));
      }

      if (!prefersReducedMotion) {
        const normX = Math.max(-1, Math.min(1, dxCenter / 380));
        const normY = Math.max(-1, Math.min(1, dyCenter / 380));
        targetTiltRef.current = {
          rx: normY * -6,
          ry: normX * 8.5,
          tx: normX * 7,
          ty: normY * 4.5,
        };
      }
    };

    const handlePointer = (clientX: number, clientY: number) => {
      pointerRef.current = { x: clientX, y: clientY, active: true };
      computeTargets(clientX, clientY);
    };

    const onPointerMove = (e: PointerEvent) => handlePointer(e.clientX, e.clientY);
    const onMouseMove = (e: MouseEvent) => handlePointer(e.clientX, e.clientY);
    const onScrollOrResize = () => {
      if (pointerRef.current.active) {
        computeTargets(pointerRef.current.x, pointerRef.current.y);
      }
    };

    const tick = () => {
      const ease = prefersReducedMotion ? 0.55 : 0.32;

      currentLeftRef.current.x += (targetLeftRef.current.x - currentLeftRef.current.x) * ease;
      currentLeftRef.current.y += (targetLeftRef.current.y - currentLeftRef.current.y) * ease;
      currentRightRef.current.x += (targetRightRef.current.x - currentRightRef.current.x) * ease;
      currentRightRef.current.y += (targetRightRef.current.y - currentRightRef.current.y) * ease;

      const lx = currentLeftRef.current.x.toFixed(2);
      const ly = currentLeftRef.current.y.toFixed(2);
      const rx = currentRightRef.current.x.toFixed(2);
      const ry = currentRightRef.current.y.toFixed(2);

      if (leftEyeballRef.current) {
        leftEyeballRef.current.setAttribute('transform', `translate(${lx}, ${ly})`);
      }
      if (rightEyeballRef.current) {
        rightEyeballRef.current.setAttribute('transform', `translate(${rx}, ${ry})`);
      }

      if (!prefersReducedMotion) {
        currentTiltRef.current.rx += (targetTiltRef.current.rx - currentTiltRef.current.rx) * 0.16;
        currentTiltRef.current.ry += (targetTiltRef.current.ry - currentTiltRef.current.ry) * 0.16;
        currentTiltRef.current.tx += (targetTiltRef.current.tx - currentTiltRef.current.tx) * 0.16;
        currentTiltRef.current.ty += (targetTiltRef.current.ty - currentTiltRef.current.ty) * 0.16;

        if (headGroupRef.current) {
          headGroupRef.current.style.transform = `rotate(${(currentTiltRef.current.ry * 0.45).toFixed(2)}deg)`;
        }
        if (ponytailRef.current) {
          ponytailRef.current.style.transform = `rotate(${(currentTiltRef.current.ry * 0.9 + (isHovered ? 6 : 0)).toFixed(2)}deg)`;
        }
        if (cardTiltRef.current) {
          const hopOffset = isHopping ? -14 : 0;
          const hoverScale = isHovered ? 1.03 : 1;
          cardTiltRef.current.style.transform = `perspective(820px) translate3d(${currentTiltRef.current.tx.toFixed(2)}px, ${(
            currentTiltRef.current.ty + hopOffset
          ).toFixed(2)}px, 0) rotateX(${currentTiltRef.current.rx.toFixed(2)}deg) rotateY(${currentTiltRef.current.ry.toFixed(2)}deg) scale(${hoverScale})`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      window.cancelAnimationFrame(rafId);
    };
  }, [prefersReducedMotion, isHovered, isHopping]);

  // Natural periodic blinking
  useEffect(() => {
    if (prefersReducedMotion) return;
    let blinkTimeout = 0;
    const interval = window.setInterval(() => {
      setIsBlinking(true);
      blinkTimeout = window.setTimeout(() => setIsBlinking(false), 135);
    }, 3900);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(blinkTimeout);
    };
  }, [prefersReducedMotion]);

  const handleInteract = () => {
    playChime(soundEnabled, 587.33, 0.22, 0.035);
    if (!introOpen) {
      setIntroOpen(true);
      setMessageIdx(0);
    } else {
      setMessageIdx((i) => (i + 1) % INTRO_MESSAGES.length);
    }
    if (!prefersReducedMotion) {
      setIsHopping(true);
      window.setTimeout(() => setIsHopping(false), 360);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex flex-col items-center justify-center gap-5 select-none md:flex-row md:items-center md:gap-8"
    >
      {/* Interactive Pixey Nurse Vector Character */}
      <div className="relative flex flex-col items-center">
        <button
          ref={cardTiltRef}
          type="button"
          onClick={handleInteract}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          data-cursor="Pixey Nurse"
          aria-label="Interactive NurseMate companion — click to talk"
          className="group relative cursor-pointer focus:outline-none"
        >
          {/* Subtle emerald ambient glow behind Pixey Nurse */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full blur-2xl transition-opacity duration-300"
            style={{
              background:
                'radial-gradient(circle, rgba(184, 241, 53, 0.28) 0%, rgba(52, 211, 153, 0.14) 50%, transparent 74%)',
              opacity: isHovered ? 1 : 0.8,
            }}
          />

          <svg
            ref={svgRef}
            viewBox="0 0 320 340"
            className="relative h-[240px] w-[225px] sm:h-[285px] sm:w-[268px] lg:h-[315px] lg:w-[296px] drop-shadow-[0_24px_38px_rgba(0,0,0,0.55)]"
            role="img"
            aria-hidden="true"
          >
            <defs>
              <clipPath id="pixey-left-eye-clip">
                <ellipse cx="122" cy="142" rx="18.5" ry="17.5" />
              </clipPath>
              <clipPath id="pixey-right-eye-clip">
                <ellipse cx="198" cy="142" rx="18.5" ry="17.5" />
              </clipPath>
            </defs>

            {/* Floating ambient sparkles */}
            <g fill="#ECFCCB" opacity={isHovered ? 0.95 : 0.65}>
              <circle cx="48" cy="145" r="4" />
              <circle cx="38" cy="176" r="3" />
              <circle cx="56" cy="222" r="3.5" />
              <circle cx="72" cy="230" r="2.5" />
              <circle cx="272" cy="138" r="3.8" />
              <circle cx="268" cy="190" r="4.5" />
              <circle cx="236" cy="264" r="3.5" />
            </g>

            {/* Soft ground shadow */}
            <ellipse cx="160" cy="306" rx="74" ry="12" fill="#030805" opacity="0.55" />

            {/* Coral-peach side ponytail behind right shoulder */}
            <g
              ref={ponytailRef}
              style={{
                transformOrigin: '205px 195px',
              }}
            >
              <path
                d="M196 184 C232 184, 242 204, 224 218 C240 222, 238 238, 212 240 C222 252, 200 260, 180 245 Z"
                fill="#FA7E6D"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              <path
                d="M204 198 C218 200, 222 210, 212 216"
                fill="none"
                stroke="#FFB2A6"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>

            {/* Legs & white nurse shoes */}
            <g>
              <path
                d="M132 254 L132 288 C132 296, 155 296, 155 288 L155 254 Z"
                fill="#F6F3EC"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              <path
                d="M165 254 L165 288 C165 296, 188 296, 188 288 L188 254 Z"
                fill="#F6F3EC"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              <path d="M145 258 L145 291" stroke="#C6D4CB" strokeWidth="6" strokeLinecap="round" opacity="0.45" />
              <path d="M178 258 L178 291" stroke="#C6D4CB" strokeWidth="6" strokeLinecap="round" opacity="0.45" />
            </g>

            {/* Left & Right little arms */}
            <g
              style={{
                transformOrigin: '124px 212px',
                transform: `rotate(${isHovered ? 24 : 0}deg)`,
                transition: 'transform 260ms ease-out',
              }}
            >
              <path
                d="M126 206 C106 218, 102 232, 111 238 C119 242, 128 232, 132 222"
                fill="#FCE8CC"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            <g
              style={{
                transformOrigin: '196px 212px',
                transform: `rotate(${isHovered ? -24 : 0}deg)`,
                transition: 'transform 260ms ease-out',
              }}
            >
              <path
                d="M194 206 C214 218, 218 232, 209 238 C201 242, 192 232, 188 222"
                fill="#FCE8CC"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Nurse Uniform Dress */}
            <path
              d="M134 198 L186 198 L206 254 C180 264, 140 264, 114 254 Z"
              fill="#FFFFFF"
              stroke="#4B211E"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <path
              d="M134 198 L112 216 L124 228 L138 214"
              fill="#FFFFFF"
              stroke="#4B211E"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <path
              d="M186 198 L208 216 L196 228 L182 214"
              fill="#FFFFFF"
              stroke="#4B211E"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />

            {/* Stethoscope */}
            <path
              d="M142 198 C142 218, 178 218, 178 198"
              fill="none"
              stroke="#4B211E"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M160 213 L156 228"
              fill="none"
              stroke="#4B211E"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="155" cy="235" r="7.5" fill="#F6F3EC" stroke="#4B211E" strokeWidth="3.2" />
            <line x1="150" y1="238" x2="160" y2="232" stroke="#4B211E" strokeWidth="2.4" />

            {/* Head Group */}
            <g
              ref={headGroupRef}
              style={{
                transformOrigin: '160px 145px',
              }}
            >
              {/* Left & Right Ears */}
              <circle cx="88" cy="148" r="16" fill="#FCE8CC" stroke="#4B211E" strokeWidth="4.5" />
              <path d="M84 143 C80 148, 82 154, 88 154" fill="none" stroke="#D9A87E" strokeWidth="3" strokeLinecap="round" />

              <circle cx="232" cy="148" r="16" fill="#FCE8CC" stroke="#4B211E" strokeWidth="4.5" />
              <path d="M236 143 C240 148, 238 154, 232 154" fill="none" stroke="#D9A87E" strokeWidth="3" strokeLinecap="round" />

              {/* Face Base */}
              <ellipse cx="160" cy="144" rx="70" ry="58" fill="#FCE8CC" stroke="#4B211E" strokeWidth="4.5" />

              {/* Soft rosy blush cheeks */}
              <ellipse cx="112" cy="164" rx="14" ry="6.2" fill="#FB8A77" opacity="0.85" />
              <ellipse cx="208" cy="164" rx="14" ry="6.2" fill="#FB8A77" opacity="0.85" />

              {/* Subtle eyebrows */}
              <path
                d="M112 117 C118 113, 128 113, 132 117"
                fill="none"
                stroke="#4B211E"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M188 117 C192 113, 202 113, 208 117"
                fill="none"
                stroke="#4B211E"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* LEFT EYE — wide crisp sclera + unmistakable 60fps cursor-tracking iris & pupil */}
              <g>
                {isBlinking ? (
                  <path
                    d="M106 142 Q122 151 138 142"
                    fill="none"
                    stroke="#4B211E"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                ) : (
                  <>
                    <ellipse
                      cx="122"
                      cy="142"
                      rx="18.5"
                      ry="17.5"
                      fill="#FFFFFF"
                      stroke="#4B211E"
                      strokeWidth="2.8"
                    />
                    <g clipPath="url(#pixey-left-eye-clip)">
                      <g ref={leftEyeballRef}>
                        <circle cx="122" cy="142" r="10.4" fill="#4B211E" />
                        <circle cx="122" cy="142" r="5.3" fill="#230D0B" />
                        <circle cx="125.6" cy="137.4" r="3.4" fill="#FFFFFF" />
                        <circle cx="118.4" cy="146.2" r="1.6" fill="#FFFFFF" opacity="0.82" />
                      </g>
                    </g>
                    <path d="M105 134 L98 130" stroke="#4B211E" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M104 141 L97 140" stroke="#4B211E" strokeWidth="2.8" strokeLinecap="round" />
                  </>
                )}
              </g>

              {/* RIGHT EYE — wide crisp sclera + unmistakable 60fps cursor-tracking iris & pupil */}
              <g>
                {isBlinking ? (
                  <path
                    d="M182 142 Q198 151 214 142"
                    fill="none"
                    stroke="#4B211E"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                  />
                ) : (
                  <>
                    <ellipse
                      cx="198"
                      cy="142"
                      rx="18.5"
                      ry="17.5"
                      fill="#FFFFFF"
                      stroke="#4B211E"
                      strokeWidth="2.8"
                    />
                    <g clipPath="url(#pixey-right-eye-clip)">
                      <g ref={rightEyeballRef}>
                        <circle cx="198" cy="142" r="10.4" fill="#4B211E" />
                        <circle cx="198" cy="142" r="5.3" fill="#230D0B" />
                        <circle cx="201.6" cy="137.4" r="3.4" fill="#FFFFFF" />
                        <circle cx="194.4" cy="146.2" r="1.6" fill="#FFFFFF" opacity="0.82" />
                      </g>
                    </g>
                    <path d="M215 134 L222 130" stroke="#4B211E" strokeWidth="2.8" strokeLinecap="round" />
                    <path d="M216 141 L223 140" stroke="#4B211E" strokeWidth="2.8" strokeLinecap="round" />
                  </>
                )}
              </g>

              {/* Cute tiny nose */}
              <path
                d="M159 152 C156 155, 157 159, 161 159"
                fill="none"
                stroke="#4B211E"
                strokeWidth="2.6"
                strokeLinecap="round"
              />

              {/* Happy Open Smile */}
              <path
                d="M148 167 Q160 171 172 167 C171 182, 149 182, 148 167 Z"
                fill="#6B2B2B"
                stroke="#4B211E"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path d="M152 175 Q160 171 168 175 C166 180, 154 180, 152 175 Z" fill="#F29494" />

              {/* Coral-Peach Swept Hair & Bangs (arched high enough so both eyes stay clear and expressive) */}
              <path
                d="M90 126 C92 76, 228 76, 230 126 C224 106, 206 94, 190 80 C178 106, 134 122, 90 126 Z"
                fill="#FA7E6D"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              <path
                d="M190 80 C210 90, 224 110, 228 128 C214 122, 198 108, 190 80 Z"
                fill="#FA7E6D"
                stroke="#4B211E"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              {/* Hair sheen highlights */}
              <path
                d="M116 110 C136 102, 158 92, 172 84"
                fill="none"
                stroke="#FFB2A6"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M198 90 C208 98, 215 106, 218 114"
                fill="none"
                stroke="#FFB2A6"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Nurse Cap */}
              <path
                d="M88 104 C90 40, 230 40, 232 104 C206 70, 114 70, 88 104 Z"
                fill="#FFFFFF"
                stroke="#4B211E"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />

              {/* Framed Red Heart Emblem on Cap */}
              <rect
                x="142"
                y="60"
                width="36"
                height="26"
                rx="4"
                fill="#FFFFFF"
                stroke="#4B211E"
                strokeWidth="3.2"
              />
              <path
                d="M160 81 C160 81, 150 74, 150 68.5 C150 65.5, 152.5 63.5, 155 63.5 C157.2 63.5, 159 65, 160 66.8 C161 65, 162.8 63.5, 165 63.5 C167.5 63.5, 170 65.5, 170 68.5 C170 74, 160 81, 160 81 Z"
                fill="#EF233C"
              />
            </g>
          </svg>
        </button>

        {!introOpen ? (
          <button
            type="button"
            onClick={() => {
              setIntroOpen(true);
              setMessageIdx(0);
              playChime(soundEnabled, 523.25, 0.2, 0.03);
            }}
            className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-[#B8F135]/40 bg-[#0B1912]/90 px-3.5 py-1.5 text-xs font-semibold text-[#B8F135] hover:bg-[#132A22] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Open Pixey Intro
          </button>
        ) : null}
      </div>

      {/* Opening Welcome Intro Text Box */}
      {introOpen ? (
        <div
          role="region"
          aria-label="Pixey Nurse welcome introduction"
          className="relative w-full max-w-[360px] rounded-2xl border border-[#B8F135]/45 bg-[#0B1912]/95 p-5 text-left shadow-[0_24px_48px_rgba(0,0,0,0.6)] backdrop-blur-md"
        >
          {/* Speech arrow pointing toward Pixey Nurse */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute -left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 rotate-45 border-b border-l border-[#B8F135]/45 bg-[#0B1912]"
          />

          <div className="flex items-center justify-between gap-3 border-b border-[#F6F3EC]/10 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-2 w-2 rounded-full bg-[#B8F135]" />
              <span className="font-display text-xs font-semibold tracking-wide text-[#F6F3EC]">
                Pixey · NurseMate Companion
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="font-mono-data text-[10px] text-[#9CB3A6]">
                Gaze: {gazeDirection}
              </span>
              <button
                type="button"
                onClick={() => setIntroOpen(false)}
                aria-label="Minimize intro box"
                className="rounded-lg p-1 text-[#9CB3A6] hover:bg-[#F6F3EC]/10 hover:text-[#F6F3EC] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <p className="mt-3 min-h-[78px] text-xs leading-relaxed text-[#E7EFEA] sm:text-[13px]">
            {typedText}
            {typedText.length < activeMessage.length ? (
              <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-[#B8F135] align-middle" />
            ) : null}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F6F3EC]/10 pt-3">
            <div className="flex items-center gap-2">
              {onOpenAiNurse ? (
                <button
                  type="button"
                  onClick={onOpenAiNurse}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B8F135] px-3 py-1.5 text-[11px] font-semibold text-[#060D09] transition-colors hover:bg-[#c8f952] cursor-pointer"
                >
                  Open AI Nurse
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              ) : null}

              {onExploreDoors ? (
                <button
                  type="button"
                  onClick={onExploreDoors}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F6F3EC]/20 px-3 py-1.5 text-[11px] font-medium text-[#F6F3EC] transition-colors hover:border-[#B8F135] hover:text-[#B8F135] cursor-pointer"
                >
                  4 Doors
                  <ArrowDown className="h-3 w-3" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleInteract}
              title="Next intro note"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9CB3A6] hover:text-[#B8F135] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Next ({messageIdx + 1}/{INTRO_MESSAGES.length})
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
