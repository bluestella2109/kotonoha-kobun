import React, { useEffect, useRef, useState } from 'react';

/**
 * Checks whether the user prefers reduced motion.
 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  return reduced;
}

/**
 * Lightweight rAF-throttled window scroll Y hook for parallax and kinetic typography.
 */
export function useSmoothScrollY(): number {
  const [scrollY, setScrollY] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    let ticking = false;

    const update = () => {
      setScrollY(window.scrollY || 0);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [reduced]);

  return reduced ? 0 : scrollY;
}

/**
 * Tracks a section element's relative progress (-1..1 around viewport center) for subtle parallax.
 */
export function useElementParallax(
  ref: React.RefObject<HTMLElement | null>,
  maxOffsetPx = 28
): number {
  const [offset, setOffset] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    let ticking = false;

    const update = () => {
      const el = ref.current;
      if (!el) {
        ticking = false;
        return;
      }
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const center = rect.top + rect.height * 0.5;
      const normalized = Math.max(-1, Math.min(1, (center - vh * 0.5) / (vh * 0.85)));
      setOffset(Number((normalized * maxOffsetPx).toFixed(2)));
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ref, maxOffsetPx, reduced]);

  return reduced ? 0 : offset;
}

interface TextRevealProps {
  text: string;
  className?: string;
  /** Delay before the first character starts (ms). */
  baseDelayMs?: number;
  /** Per-character stagger delay (ms). */
  staggerMs?: number;
  /** If true, animates immediately on mount (ideal for above-the-fold hero headings). */
  immediate?: boolean;
  /** Re-trigger animation when this key changes (e.g., season switch). */
  revealKey?: string | number;
  /** Use vertical slide (for horizontal headings) or horizontal drift (for vertical writing). */
  direction?: 'up' | 'right';
}

/**
 * Character-by-character text reveal with accessible aria-label.
 */
export const TextReveal: React.FC<TextRevealProps> = ({
  text,
  className = '',
  baseDelayMs = 80,
  staggerMs = 42,
  immediate = false,
  revealKey,
  direction = 'up',
}) => {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [visible, setVisible] = useState(immediate || reduced);

  useEffect(() => {
    if (reduced) {
      setVisible(true);
      return;
    }
    if (immediate) {
      setVisible(false);
      const id = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(id);
    }

    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [immediate, reduced, revealKey]);

  const chars = Array.from(text);

  return (
    <span
      ref={containerRef}
      className={className}
      aria-label={text}
    >
      {chars.map((ch, idx) => {
        const delay = baseDelayMs + idx * staggerMs;
        const hiddenTransform =
          direction === 'right'
            ? 'translate3d(10px, 0, 0)'
            : 'translate3d(0, 0.42em, 0)';
        return (
          <span
            key={`${revealKey ?? 'k'}-${idx}-${ch}`}
            aria-hidden="true"
            className="inline-block will-change-transform"
            style={
              reduced
                ? undefined
                : {
                    opacity: visible ? 1 : 0,
                    transform: visible ? 'translate3d(0, 0, 0)' : hiddenTransform,
                    transitionProperty: 'opacity, transform',
                    transitionDuration: '620ms',
                    transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                    transitionDelay: visible ? `${delay}ms` : '0ms',
                  }
            }
          >
            {ch === ' ' ? '\u00A0' : ch}
          </span>
        );
      })}
    </span>
  );
};

interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Cursor attraction multiplier (default 0.2). */
  strength?: number;
  /** Maximum displacement in px (default 7). */
  maxOffset?: number;
}

/**
 * Subtle magnetic button that glides lightly toward the pointer on fine-pointer desktop devices.
 */
export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 0.28,
  maxOffset = 9,
  className = '',
  style,
  onMouseMove,
  onMouseLeave,
  children,
  disabled,
  ...rest
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (disabled || reduced || !btnRef.current) return;
    if (window.matchMedia && !window.matchMedia('(pointer: fine)').matches) return;

    const rect = btnRef.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width * 0.5)) * strength;
    const dy = (e.clientY - (rect.top + rect.height * 0.5)) * strength;
    const clamp = (v: number) => Math.max(-maxOffset, Math.min(maxOffset, v));
    setHovered(true);
    setOffset({ x: clamp(dx), y: clamp(dy) });
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    setHovered(false);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <button
      ref={btnRef}
      disabled={disabled}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={className}
      style={{
        ...style,
        transform:
          reduced || (offset.x === 0 && offset.y === 0)
            ? style?.transform
            : `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0)`,
        transition: hovered
          ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease, border-color 180ms ease, color 180ms ease'
          : 'transform 460ms cubic-bezier(0.16, 1, 0.3, 1), background-color 180ms ease, border-color 180ms ease, color 180ms ease',
      }}
      {...rest}
    >
      {children}
    </button>
  );
};

interface ImageMaskRevealProps {
  className?: string;
  /** Re-runs wipe animation when key changes (e.g., season switch). */
  maskKey?: string | number;
  /** Reveal direction. */
  direction?: 'up' | 'left' | 'inset';
  immediate?: boolean;
  delayMs?: number;
  children: React.ReactNode;
}

/**
 * Unfurls images through an animated clip-path mask on mount or viewport entry.
 */
export const ImageMaskReveal: React.FC<ImageMaskRevealProps> = ({
  className = '',
  maskKey,
  direction = 'up',
  immediate = false,
  delayMs = 0,
  children,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(immediate || reduced);

  useEffect(() => {
    if (reduced) {
      setRevealed(true);
      return;
    }
    if (immediate) {
      setRevealed(false);
      const id = window.requestAnimationFrame(() => setRevealed(true));
      return () => window.cancelAnimationFrame(id);
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [immediate, reduced, maskKey]);

  const hiddenClip =
    direction === 'left'
      ? 'inset(0% 0% 0% 100%)'
      : direction === 'inset'
      ? 'inset(6% 6% 6% 6%)'
      : 'inset(100% 0% 0% 0%)';

  return (
    <div
      ref={ref}
      className={`overflow-hidden ${className}`}
      style={
        reduced
          ? undefined
          : {
              clipPath: revealed ? 'inset(0% 0% 0% 0%)' : hiddenClip,
              WebkitClipPath: revealed ? 'inset(0% 0% 0% 0%)' : hiddenClip,
              transform: revealed ? 'scale(1)' : 'scale(1.045)',
              opacity: revealed ? 1 : 0.72,
              transitionProperty: 'clip-path, -webkit-clip-path, transform, opacity',
              transitionDuration: '880ms, 880ms, 1050ms, 620ms',
              transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
              transitionDelay: revealed ? `${delayMs}ms` : '0ms',
            }
      }
    >
      {children}
    </div>
  );
};

interface CountUpNumberProps {
  value: number;
  durationMs?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  formatter?: (val: number) => string;
}

/**
 * Smoothly counts up numeric learning metrics once scrolled into view.
 */
export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  durationMs = 1100,
  prefix = '',
  suffix = '',
  className = '',
  formatter,
}) => {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [inView, setInView] = useState(false);
  const [displayValue, setDisplayValue] = useState(reduced ? value : 0);
  const prevValueRef = useRef(0);

  useEffect(() => {
    if (reduced) {
      setDisplayValue(value);
      prevValueRef.current = value;
      return;
    }
    const node = spanRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduced, value]);

  useEffect(() => {
    if (reduced) {
      setDisplayValue(value);
      return;
    }
    if (!inView) return;

    const from = prevValueRef.current;
    const to = value;
    if (from === to) {
      setDisplayValue(to);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = Math.round(from + (to - from) * eased);
      setDisplayValue(current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevValueRef.current = to;
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, inView, durationMs, reduced]);

  const formatted = formatter ? formatter(displayValue) : displayValue.toLocaleString('ja-JP');

  return (
    <span ref={spanRef} className={`font-num ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

interface KineticMarqueeBandProps {
  phrases: string[];
  className?: string;
}

/**
 * Scroll-linked horizontal kinetic typography ribbon rendered in cream & soft enji.
 */
export const KineticMarqueeBand: React.FC<KineticMarqueeBandProps> = ({
  phrases,
  className = '',
}) => {
  const scrollY = useSmoothScrollY();
  const shiftX = -(scrollY * 0.28) % 640;

  return (
    <div
      className={`w-full overflow-hidden border-y border-[var(--wa-border)] bg-[var(--wa-surface)] py-3 select-none ${className}`}
      aria-hidden="true"
    >
      <div
        className="flex items-center gap-10 whitespace-nowrap will-change-transform"
        style={{ transform: `translate3d(${shiftX.toFixed(1)}px, 0, 0)` }}
      >
        {[...phrases, ...phrases, ...phrases, ...phrases].map((phrase, idx) => (
          <span
            key={`${phrase}-${idx}`}
            className="font-mincho text-xs sm:text-sm tracking-[0.28em] uppercase text-[#9E4B54]/75 dark:text-[#D79199]/75 shrink-0"
          >
            {phrase}
          </span>
        ))}
      </div>
    </div>
  );
};
