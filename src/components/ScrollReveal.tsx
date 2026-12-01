import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface ScrollRevealSegment {
  text: string;
  className?: string;
}

export interface ScrollRevealProps {
  children?: React.ReactNode;
  segments?: ScrollRevealSegment[];
  variant?: 'heading' | 'paragraph' | 'block';
  as?: 'div' | 'h1' | 'h2' | 'h3' | 'p' | 'span';
  /**
   * When true and variant="heading", splits text content into individual words
   * clipped in overflow-hidden wrappers with a gentle stagger.
   * Never splits paragraphs.
   */
  wordByWord?: boolean;
  /** Seconds of delay before starting reveal (e.g. slightly after heading for paragraphs). */
  delay?: number;
  /** Stagger in seconds between words when wordByWord is true. */
  wordStagger?: number;
  /** Animates only on first entry (default). Pass once={false} to replay every time the user scrolls away & returns. */
  once?: boolean;
  /** Gate activation (e.g. Hero elements wait until OpeningSequence finishes). */
  active?: boolean;
  threshold?: number;
  rootMargin?: string;
  className?: string;
  style?: React.CSSProperties;
}

function getInitialReducedMotionOrNoIO(): boolean {
  if (typeof window === 'undefined') return true;
  if (typeof IntersectionObserver === 'undefined') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Reusable editorial ScrollReveal component:
 * - Headings: clipped inside overflow-hidden wrappers, translating 110% -> 0% bottom-to-top.
 * - Paragraphs: start opacity 0 + translateY(25px), animating cleanly to opacity 1 + translateY(0).
 * - Replays on scroll-away / return (once: false) via IntersectionObserver, with zero arbitrary timeouts.
 * - Respects prefers-reduced-motion and avoids permanent hidden state if JS/IO is unavailable.
 */
export function ScrollReveal({
  children,
  segments,
  variant = 'block',
  as,
  wordByWord = false,
  delay = 0,
  wordStagger = 0.048,
  once = true,
  active = true,
  threshold = 0.16,
  rootMargin = '0px 0px -10% 0px',
  className = '',
  style,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean>(getInitialReducedMotionOrNoIO);
  const [inView, setInView] = useState<boolean>(getInitialReducedMotionOrNoIO);
  const hasTriggeredOnceRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const reduced = mq.matches || typeof IntersectionObserver === 'undefined';
      setReducedMotion(reduced);
      if (reduced) setInView(true);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setInView(true);
      return;
    }

    if (!active) {
      setInView(false);
      return;
    }

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            hasTriggeredOnceRef.current = true;
            setInView(true);
            if (once) {
              observer.disconnect();
            }
          } else if (!once) {
            setInView(false);
          }
        }
      },
      { threshold, rootMargin },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [active, once, reducedMotion, rootMargin, threshold]);

  const setRef = (node: HTMLElement | null) => {
    containerRef.current = node;
  };

  const wordTokens = useMemo<Array<{ word: string; className?: string }> | null>(() => {
    if (!wordByWord || variant !== 'heading') return null;
    if (segments && segments.length > 0) {
      const list: Array<{ word: string; className?: string }> = [];
      for (const seg of segments) {
        for (const w of seg.text.trim().split(/\s+/)) {
          if (w) list.push({ word: w, className: seg.className });
        }
      }
      return list;
    }
    if (typeof children === 'string') {
      return children
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => ({ word }));
    }
    return null;
  }, [children, segments, variant, wordByWord]);

  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const show = reducedMotion || inView;

  // HEADING VARIANT: Overflow-hidden line/word mask translating 110% -> 0%
  if (variant === 'heading') {
    const Tag = (as ?? 'h2') as 'h1' | 'h2' | 'h3' | 'span' | 'div' | 'p';

    if (wordTokens) {
      return (
        <Tag ref={setRef} className={className} style={style}>
          {wordTokens.map((token, idx) => (
            <React.Fragment key={`${token.word}-${idx}`}>
              <span className="inline-block overflow-hidden align-bottom py-[0.07em] -my-[0.07em]">
                <span
                  className={`inline-block ${token.className ?? ''}`}
                  style={{
                    transform: show ? 'translate3d(0, 0%, 0)' : 'translate3d(0, 112%, 0)',
                    transitionProperty: reducedMotion ? 'none' : 'transform',
                    transitionDuration: reducedMotion ? '0ms' : show ? '760ms' : '320ms',
                    transitionTimingFunction: easing,
                    transitionDelay: reducedMotion
                      ? '0ms'
                      : show
                        ? `${Math.round((delay + idx * wordStagger) * 1000)}ms`
                        : '0ms',
                  }}
                >
                  {token.word}
                </span>
              </span>
              {idx < wordTokens.length - 1 ? ' ' : null}
            </React.Fragment>
          ))}
        </Tag>
      );
    }

    return (
      <Tag ref={setRef} className={`overflow-hidden ${className}`} style={style}>
        <span
          className="block"
          style={{
            transform: show ? 'translate3d(0, 0%, 0)' : 'translate3d(0, 110%, 0)',
            transitionProperty: reducedMotion ? 'none' : 'transform',
            transitionDuration: reducedMotion ? '0ms' : show ? '760ms' : '320ms',
            transitionTimingFunction: easing,
            transitionDelay: reducedMotion ? '0ms' : show ? `${Math.round(delay * 1000)}ms` : '0ms',
          }}
        >
          {children}
        </span>
      </Tag>
    );
  }

  // PARAGRAPH / BLOCK VARIANT: Starts opacity 0 + translateY(25px) -> opacity 1 + translateY(0)
  const Tag = (as ?? (variant === 'paragraph' ? 'p' : 'div')) as
    | 'p'
    | 'div'
    | 'span'
    | 'h1'
    | 'h2'
    | 'h3';

  return (
    <Tag
      ref={setRef}
      className={className}
      style={{
        ...style,
        opacity: show ? 1 : 0,
        transform: show ? 'translate3d(0, 0px, 0)' : 'translate3d(0, 25px, 0)',
        transitionProperty: reducedMotion ? 'none' : 'opacity, transform',
        transitionDuration: reducedMotion ? '0ms' : show ? '720ms' : '300ms',
        transitionTimingFunction: easing,
        transitionDelay: reducedMotion ? '0ms' : show ? `${Math.round(delay * 1000)}ms` : '0ms',
      }}
    >
      {children}
    </Tag>
  );
}
