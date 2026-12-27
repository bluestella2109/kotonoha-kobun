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
 * Robust scroll Y reader compatible with iPadOS Safari, iframes, and nested scrolling.
 */
function getDocumentScrollY(): number {
  if (typeof window === 'undefined') return 0;
  return Math.max(
    window.scrollY || 0,
    window.pageYOffset || 0,
    document.scrollingElement?.scrollTop || 0,
    document.documentElement?.scrollTop || 0,
    document.body?.scrollTop || 0
  );
}

/**
 * Checks if an element is currently visible (or just below) the viewport.
 */
function isElementNearViewport(el: HTMLElement | null, extraPx = 80): boolean {
  if (!el || typeof window === 'undefined') return false;
  const rect = el.getBoundingClientRect();
  const vh = window.visualViewport?.height || window.innerHeight || 800;
  return rect.top <= vh + extraPx && rect.bottom >= -extraPx;
}

/**
 * Subscribes to scroll changes reliably on both desktop and iPadOS Safari
 * (including momentum coasting after touch release and visualViewport shifts).
 */
function subscribeScroll(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  let rafId = 0;
  let coastUntil = 0;
  let ticking = false;

  const tick = () => {
    ticking = false;
    onUpdate();
    if (performance.now() < coastUntil) {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const schedule = (coastMs = 0) => {
    if (coastMs > 0) {
      coastUntil = Math.max(coastUntil, performance.now() + coastMs);
    }
    if (!ticking) {
      ticking = true;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const onScroll = () => schedule(120);
  const onTouchMove = () => schedule(180);
  const onTouchEnd = () => schedule(950);
  const onResize = () => schedule(0);

  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });
  window.visualViewport?.addEventListener('scroll', onScroll, { passive: true });
  window.visualViewport?.addEventListener('resize', onResize, { passive: true });

  onUpdate();

  return () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('resize', onResize);
    window.visualViewport?.removeEventListener('scroll', onScroll);
    window.visualViewport?.removeEventListener('resize', onResize);
  };
}

/**
 * Lightweight rAF-throttled scroll Y hook for parallax and kinetic typography.
 */
export function useSmoothScrollY(): number {
  const [scrollY, setScrollY] = useState(0);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    let last = -1;
    return subscribeScroll(() => {
      const next = getDocumentScrollY();
      if (Math.abs(next - last) >= 0.4) {
        last = next;
        setScrollY(next);
      }
    });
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
    let last = 9999;

    return subscribeScroll(() => {
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.visualViewport?.height || window.innerHeight || 1;
      const center = rect.top + rect.height * 0.5;
      const normalized = Math.max(-1, Math.min(1, (center - vh * 0.5) / (vh * 0.85)));
      const next = Number((normalized * maxOffsetPx).toFixed(2));
      if (Math.abs(next - last) >= 0.25) {
        last = next;
        setOffset(next);
      }
    });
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
 * Character-by-character text reveal with reliable Safari/iPadOS initial paint commit.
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
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reduced) {
      setVisible(true);
      return;
    }

    if (immediate) {
      setVisible(false);
      let raf1 = 0;
      let raf2 = 0;
      const timer = window.setTimeout(() => setVisible(true), 70);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        window.clearTimeout(timer);
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    const node = containerRef.current;
    if (!node) return;

    if (isElementNearViewport(node, 60)) {
      const t = window.setTimeout(() => setVisible(true), 60);
      return () => window.clearTimeout(t);
    }

    const onScrollFallback = () => {
      if (isElementNearViewport(node, 60)) {
        setVisible(true);
      }
    };

    const unsubScroll = subscribeScroll(onScrollFallback);
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            setVisible(true);
            observer?.disconnect();
          }
        },
        { threshold: 0.05, rootMargin: '60px 0px' }
      );
      observer.observe(node);
    }

    return () => {
      unsubScroll();
      observer?.disconnect();
    };
  }, [immediate, reduced, revealKey]);

  const chars = Array.from(text);

  return (
    <span ref={containerRef} className={className} aria-label={text}>
      {chars.map((ch, idx) => {
        const delay = baseDelayMs + idx * staggerMs;
        const hiddenTransform =
          direction === 'right'
            ? 'translate3d(12px, 0, 0)'
            : 'translate3d(0, 0.48em, 0)';
        const showTransform = 'translate3d(0, 0, 0)';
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
                    transform: visible ? showTransform : hiddenTransform,
                    WebkitTransform: visible ? showTransform : hiddenTransform,
                    transitionProperty: 'opacity, transform',
                    transitionDuration: '680ms',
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
  /** Pointer/touch attraction multiplier (default 0.28). */
  strength?: number;
  /** Maximum displacement in px (default 9). */
  maxOffset?: number;
}

/**
 * Tactile magnetic button supporting both desktop mouse hover AND iPad/touch finger tracking.
 */
export const MagneticButton: React.FC<MagneticButtonProps> = ({
  strength = 0.28,
  maxOffset = 9,
  className = '',
  style,
  onMouseMove,
  onMouseLeave,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  onTouchCancel,
  children,
  disabled,
  ...rest
}) => {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const reduced = usePrefersReducedMotion();
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const applyClientPos = (clientX: number, clientY: number) => {
    if (disabled || reduced || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const dx = (clientX - (rect.left + rect.width * 0.5)) * strength;
    const dy = (clientY - (rect.top + rect.height * 0.5)) * strength;
    const clamp = (v: number) => Math.max(-maxOffset, Math.min(maxOffset, v));
    setActive(true);
    setOffset({ x: clamp(dx), y: clamp(dy) });
  };

  const resetPos = () => {
    setActive(false);
    setOffset({ x: 0, y: 0 });
  };

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    applyClientPos(e.clientX, e.clientY);
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    resetPos();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLButtonElement>) => {
    onTouchStart?.(e);
    const touch = e.touches[0];
    if (touch) applyClientPos(touch.clientX, touch.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLButtonElement>) => {
    onTouchMove?.(e);
    const touch = e.touches[0];
    if (touch) applyClientPos(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLButtonElement>) => {
    onTouchEnd?.(e);
    window.setTimeout(resetPos, 90);
  };

  const handleTouchCancel = (e: React.TouchEvent<HTMLButtonElement>) => {
    onTouchCancel?.(e);
    resetPos();
  };

  const transformValue =
    reduced || (offset.x === 0 && offset.y === 0 && !active)
      ? style?.transform
      : `translate3d(${offset.x.toFixed(2)}px, ${offset.y.toFixed(2)}px, 0) scale(${
          active ? 0.985 : 1
        })`;

  return (
    <button
      ref={btnRef}
      disabled={disabled}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className={className}
      style={{
        ...style,
        transform: transformValue,
        WebkitTransform: transformValue,
        transition: active
          ? 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1), background-color 180ms ease, border-color 180ms ease, color 180ms ease'
          : 'transform 520ms cubic-bezier(0.16, 1, 0.3, 1), background-color 180ms ease, border-color 180ms ease, color 180ms ease',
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
 * Unfurls images through an animated clip-path mask on mount or viewport entry,
 * tuned for reliable playback on iPadOS Safari.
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
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (reduced) {
      setRevealed(true);
      return;
    }

    if (immediate) {
      setRevealed(false);
      let raf1 = 0;
      let raf2 = 0;
      const timer = window.setTimeout(() => setRevealed(true), 80);
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setRevealed(true);
        });
      });
      return () => {
        window.clearTimeout(timer);
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    }

    const node = ref.current;
    if (!node) return;

    if (isElementNearViewport(node, 60)) {
      const t = window.setTimeout(() => setRevealed(true), 70);
      return () => window.clearTimeout(t);
    }

    const onScrollFallback = () => {
      if (isElementNearViewport(node, 60)) {
        setRevealed(true);
      }
    };

    const unsubScroll = subscribeScroll(onScrollFallback);
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            setRevealed(true);
            observer?.disconnect();
          }
        },
        { threshold: 0.05, rootMargin: '60px 0px' }
      );
      observer.observe(node);
    }

    return () => {
      unsubScroll();
      observer?.disconnect();
    };
  }, [immediate, reduced, maskKey]);

  const hiddenClip =
    direction === 'left'
      ? 'inset(0% 0% 0% 100%)'
      : direction === 'inset'
      ? 'inset(7% 7% 7% 7%)'
      : 'inset(100% 0% 0% 0%)';
  const openClip = 'inset(0% 0% 0% 0%)';
  const scaleTransform = revealed ? 'scale(1)' : 'scale(1.06)';

  return (
    <div
      ref={ref}
      className={`overflow-hidden ${className}`}
      style={
        reduced
          ? undefined
          : {
              clipPath: revealed ? openClip : hiddenClip,
              WebkitClipPath: revealed ? openClip : hiddenClip,
              transform: scaleTransform,
              WebkitTransform: scaleTransform,
              opacity: revealed ? 1 : 0.65,
              transitionProperty: 'clip-path, -webkit-clip-path, transform, opacity',
              transitionDuration: '980ms, 980ms, 1180ms, 680ms',
              transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
              transitionDelay: revealed ? `${delayMs}ms` : '0ms',
              willChange: 'clip-path, transform, opacity',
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
    if (!node) return;

    if (isElementNearViewport(node, 60)) {
      setInView(true);
      return;
    }

    const unsubScroll = subscribeScroll(() => {
      if (isElementNearViewport(node, 60)) setInView(true);
    });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            setInView(true);
            observer?.disconnect();
          }
        },
        { threshold: 0.05, rootMargin: '60px 0px' }
      );
      observer.observe(node);
    }

    return () => {
      unsubScroll();
      observer?.disconnect();
    };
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
 * Scroll-linked + gently gliding horizontal kinetic typography ribbon in cream & soft enji.
 * Stays gracefully animated on iPad even at rest and accelerates as you scroll.
 */
export const KineticMarqueeBand: React.FC<KineticMarqueeBandProps> = ({
  phrases,
  className = '',
}) => {
  const scrollY = useSmoothScrollY();
  const shiftX = -(scrollY * 0.34) % 640;

  return (
    <div
      className={`w-full overflow-hidden border-y border-[var(--wa-border)] bg-[var(--wa-surface)] py-3 select-none ${className}`}
      aria-hidden="true"
    >
      <div
        className="will-change-transform"
        style={{
          transform: `translate3d(${shiftX.toFixed(1)}px, 0, 0)`,
          WebkitTransform: `translate3d(${shiftX.toFixed(1)}px, 0, 0)`,
        }}
      >
        <div className="flex w-max items-center gap-10 whitespace-nowrap animate-wa-marquee-glide">
          {[...phrases, ...phrases, ...phrases, ...phrases].map((phrase, idx) => (
            <span
              key={`${phrase}-${idx}`}
              className="font-mincho text-xs sm:text-sm tracking-[0.28em] uppercase text-[#9E4B54]/78 dark:text-[#D79199]/78 shrink-0"
            >
              {phrase}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
