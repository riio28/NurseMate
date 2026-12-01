import React, { useRef, useState } from 'react';
import { useNurseMate } from '../context/NurseMateContext';
import { playChime } from '../utils/audio';

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  cursorLabel?: string;
  strength?: number;
}

export function MagneticButton({
  children,
  className = '',
  cursorLabel,
  strength = 0.25,
  onClick,
  ...rest
}: MagneticButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const { prefersReducedMotion, soundEnabled } = useNurseMate();
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    setOffset({ x: dx, y: dy });
  };

  const handlePointerLeave = () => {
    setOffset({ x: 0, y: 0 });
  };

  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      data-cursor={cursorLabel}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={(e) => {
        playChime(soundEnabled, 528, 0.14, 0.025);
        onClick?.(e);
      }}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className={`whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
