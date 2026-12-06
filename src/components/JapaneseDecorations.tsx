import React, { useEffect, useState } from 'react';

/**
 * 伝統的な「梅の花（五弁梅花）」SVGモチーフ
 */
export const UmeBlossomSvg: React.FC<{
  className?: string;
  petalColor?: string;
  centerColor?: string;
}> = ({
  className = 'w-6 h-6',
  petalColor = '#D96B78',
  centerColor = '#F5E6B8',
}) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <g transform="translate(32,32)">
      {[0, 72, 144, 216, 288].map(deg => (
        <circle
          key={deg}
          cx="0"
          cy="-15"
          r="11.5"
          fill={petalColor}
          transform={`rotate(${deg})`}
        />
      ))}
      <circle cx="0" cy="0" r="6.5" fill="#B83B2A" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
        <g key={deg} transform={`rotate(${deg})`}>
          <line x1="0" y1="0" x2="0" y2="-9" stroke={centerColor} strokeWidth="1.2" />
          <circle cx="0" cy="-9.5" r="1.4" fill={centerColor} />
        </g>
      ))}
    </g>
  </svg>
);

/**
 * 舞い散る「梅の花びら（一弁）」SVGモチーフ
 */
export const UmePetalSvg: React.FC<{
  className?: string;
  petalColor?: string;
}> = ({ className = 'w-4 h-4', petalColor = '#E38D98' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <path
      d="M16 3 C23 6, 27 14, 24 22 C21 28, 13 30, 9 25 C5 20, 7 10, 16 3 Z"
      fill={petalColor}
    />
    <path
      d="M16 7 C17 13, 16 19, 13 24"
      stroke="#FCF9F2"
      strokeOpacity="0.45"
      strokeWidth="1.2"
      strokeLinecap="round"
      fill="none"
    />
  </svg>
);

/**
 * 伝統的な「和雲・瑞雲（雲文様）」SVGモチーフ
 */
export const KumoCloudSvg: React.FC<{
  className?: string;
  color?: string;
}> = ({ className = 'w-32 h-12', color = '#8C7B65' }) => (
  <svg viewBox="0 0 180 64" className={className} fill="none" aria-hidden="true">
    <path
      d="M12 44 H146 C158 44 166 37 166 28 C166 19 158 13 148 13 C143 13 139 15 136 18 C132 10 123 5 113 5 C99 5 88 14 86 26 C81 22 75 20 68 20 C56 20 46 28 45 38 H18 C11 38 7 41 12 44 Z"
      fill={color}
      fillOpacity="0.09"
      stroke={color}
      strokeOpacity="0.22"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <path
      d="M36 53 H164"
      stroke={color}
      strokeOpacity="0.18"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <path
      d="M62 29 C67 25 76 26 79 32"
      stroke={color}
      strokeOpacity="0.2"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

interface FallingPetalSpec {
  id: number;
  leftPct: number;
  sizeClass: string;
  durationSec: number;
  delaySec: number;
  opacity: number;
  color: string;
  kind: 'blossom' | 'petal';
  variant: 'a' | 'b';
}

const FALLING_UME_SPECS: FallingPetalSpec[] = [
  { id: 1, leftPct: 4, sizeClass: 'w-4 h-4', durationSec: 13, delaySec: -2, opacity: 0.45, color: '#D96B78', kind: 'petal', variant: 'a' },
  { id: 2, leftPct: 11, sizeClass: 'w-5 h-5', durationSec: 17, delaySec: -9, opacity: 0.35, color: '#E38D98', kind: 'blossom', variant: 'b' },
  { id: 3, leftPct: 18, sizeClass: 'w-3.5 h-3.5', durationSec: 12, delaySec: -5, opacity: 0.5, color: '#C84B5C', kind: 'petal', variant: 'a' },
  { id: 4, leftPct: 26, sizeClass: 'w-4 h-4', durationSec: 16, delaySec: -12, opacity: 0.38, color: '#ECA8B0', kind: 'petal', variant: 'b' },
  { id: 5, leftPct: 33, sizeClass: 'w-6 h-6', durationSec: 19, delaySec: -7, opacity: 0.28, color: '#D97683', kind: 'blossom', variant: 'a' },
  { id: 6, leftPct: 42, sizeClass: 'w-3.5 h-3.5', durationSec: 14, delaySec: -11, opacity: 0.46, color: '#E38D98', kind: 'petal', variant: 'b' },
  { id: 7, leftPct: 50, sizeClass: 'w-4 h-4', durationSec: 15, delaySec: -3, opacity: 0.4, color: '#B83B2A', kind: 'petal', variant: 'a' },
  { id: 8, leftPct: 58, sizeClass: 'w-5 h-5', durationSec: 20, delaySec: -14, opacity: 0.3, color: '#E699A3', kind: 'blossom', variant: 'b' },
  { id: 9, leftPct: 65, sizeClass: 'w-3.5 h-3.5', durationSec: 12.5, delaySec: -6, opacity: 0.48, color: '#D96B78', kind: 'petal', variant: 'a' },
  { id: 10, leftPct: 73, sizeClass: 'w-4.5 h-4.5', durationSec: 16.5, delaySec: -1, opacity: 0.36, color: '#C85564', kind: 'petal', variant: 'b' },
  { id: 11, leftPct: 81, sizeClass: 'w-6 h-6', durationSec: 18.5, delaySec: -10, opacity: 0.32, color: '#D96B78', kind: 'blossom', variant: 'a' },
  { id: 12, leftPct: 88, sizeClass: 'w-4 h-4', durationSec: 13.5, delaySec: -8, opacity: 0.48, color: '#E38D98', kind: 'petal', variant: 'b' },
  { id: 13, leftPct: 94, sizeClass: 'w-3.5 h-3.5', durationSec: 15, delaySec: -4, opacity: 0.42, color: '#C84B5C', kind: 'petal', variant: 'a' },
  { id: 14, leftPct: 22, sizeClass: 'w-4 h-4', durationSec: 21, delaySec: -16, opacity: 0.28, color: '#F0B7BE', kind: 'petal', variant: 'b' },
  { id: 15, leftPct: 77, sizeClass: 'w-3.5 h-3.5', durationSec: 14.5, delaySec: -13, opacity: 0.44, color: '#ECA8B0', kind: 'petal', variant: 'a' },
];

interface TapBurst {
  id: number;
  x: number;
  y: number;
  variant: 'red' | 'pink' | 'indigo';
}

/**
 * 画面タップ・クリック時に「梅の花＋水面の波紋」がふわりと広がる和タッチ演出レイヤー
 */
export const WaTouchRippleLayer: React.FC = () => {
  const [bursts, setBursts] = useState<TapBurst[]>([]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let counter = 0;
    const handlePointerDown = (e: PointerEvent) => {
      if (e.button && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      // Don't spawn distracting bursts while typing inside inputs
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      counter += 1;
      const variants: TapBurst['variant'][] = ['red', 'pink', 'indigo'];
      const burst: TapBurst = {
        id: counter,
        x: e.clientX,
        y: e.clientY,
        variant: variants[counter % variants.length],
      };

      setBursts(prev => [...prev.slice(-6), burst]);
      window.setTimeout(() => {
        setBursts(prev => prev.filter(b => b.id !== burst.id));
      }, 720);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[95] overflow-hidden"
      aria-hidden="true"
    >
      {bursts.map(burst => {
        const petalFill =
          burst.variant === 'red'
            ? '#C84B5C'
            : burst.variant === 'pink'
            ? '#E38D98'
            : '#4A6D8C';
        const ringColor =
          burst.variant === 'indigo'
            ? 'border-[#1E3F5A]/35'
            : 'border-[#B83B2A]/35';

        return (
          <React.Fragment key={burst.id}>
            <span
              style={{ left: burst.x, top: burst.y }}
              className={`fixed w-12 h-12 rounded-full border ${ringColor} animate-wa-tap-ring`}
            />
            <span
              style={{ left: burst.x, top: burst.y }}
              className="fixed w-7 h-7 animate-wa-tap-blossom"
            >
              <UmeBlossomSvg className="w-full h-full" petalColor={petalFill} />
            </span>
          </React.Fragment>
        );
      })}
    </div>
  );
};

/**
 * 梅の花が舞い散る「梅吹雪」＆スクロール連動「瑞雲」前面演出レイヤー
 * テキスト操作やクリックを一切妨げない前面専用レイヤー（z-[90] + pointer-events-none）
 */
export const WaAmbientBackdrop: React.FC = () => {
  const [scrollY, setScrollY] = useState(0);
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(768, window.innerHeight || 1024) : 1024
  );

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(() => {
          setScrollY(window.scrollY || 0);
          ticking = false;
        });
      }
    };
    const updateHeight = () => {
      const h = window.innerHeight || document.documentElement?.clientHeight || 1024;
      setViewportHeight(Math.max(640, h));
    };
    updateHeight();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateHeight, { passive: true });
    window.addEventListener('orientationchange', updateHeight, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateHeight);
      window.removeEventListener('orientationchange', updateHeight);
    };
  }, []);

  const cloudShift = Math.min(48, scrollY * 0.08);
  const petalShift = Math.min(64, scrollY * 0.12);
  const rotateDeg = Math.min(35, scrollY * 0.05);
  const fallDistancePx = viewportHeight + 140;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden select-none"
      style={{
        height: '100dvh',
        ['--ume-fall-distance' as string]: `${fallDistancePx}px`,
      }}
      aria-hidden="true"
    >
      {/* 梅吹雪：すべての画面の前面で優雅に舞い落ちる梅花と花びら（iPad WebKit対応） */}
      {FALLING_UME_SPECS.map(spec => (
        <div
          key={spec.id}
          style={{
            left: `${spec.leftPct}%`,
            top: '-48px',
            animationDuration: `${spec.durationSec}s`,
            animationDelay: `${spec.delaySec}s`,
          }}
          className={`absolute ${
            spec.variant === 'a' ? 'animate-ume-fall-a' : 'animate-ume-fall-b'
          } ${spec.id % 3 === 0 ? 'hidden md:block' : ''}`}
        >
          <div style={{ opacity: Math.min(0.75, spec.opacity + 0.16) }}>
            {spec.kind === 'blossom' ? (
              <UmeBlossomSvg className={spec.sizeClass} petalColor={spec.color} />
            ) : (
              <UmePetalSvg className={spec.sizeClass} petalColor={spec.color} />
            )}
          </div>
        </div>
      ))}

      {/* 左上の瑞雲＋梅 */}
      <div
        className="absolute top-14 -left-6 opacity-55 animate-wa-cloud"
        style={{ transform: `translate3d(${cloudShift}px, ${-cloudShift * 0.25}px, 0)` }}
      >
        <KumoCloudSvg className="w-36 sm:w-48 h-14 text-[#8C7B65]" />
      </div>
      <div
        className="absolute top-20 left-2 sm:left-5 animate-wa-ume opacity-55"
        style={{ transform: `translate3d(0, ${petalShift * 0.3}px, 0) rotate(${rotateDeg}deg)` }}
      >
        <UmeBlossomSvg className="w-6 h-6 sm:w-8 sm:h-8" petalColor="#D97683" />
      </div>

      {/* 右上の瑞雲＋小梅 */}
      <div
        className="absolute top-20 -right-8 opacity-50 animate-wa-cloud-reverse"
        style={{ transform: `translate3d(${-cloudShift}px, ${cloudShift * 0.2}px, 0)` }}
      >
        <KumoCloudSvg className="w-40 sm:w-52 h-14 text-[#1E3F5A]" color="#1E3F5A" />
      </div>
      <div
        className="hidden sm:block absolute top-28 right-5 animate-wa-ume opacity-45"
        style={{
          animationDelay: '150ms',
          transform: `translate3d(0, ${petalShift * 0.45}px, 0) rotate(${-rotateDeg}deg)`,
        }}
      >
        <UmeBlossomSvg className="w-6 h-6" petalColor="#E49AA3" />
      </div>

      {/* 下部コーナーの雲文様 */}
      <div
        className="hidden md:block absolute bottom-6 -left-6 opacity-45 animate-wa-cloud"
        style={{ transform: `translate3d(${cloudShift * 0.5}px, 0, 0)` }}
      >
        <KumoCloudSvg className="w-44 h-14" color="#B83B2A" />
      </div>
      <div
        className="absolute bottom-8 right-3 sm:right-8 opacity-45"
        style={{ transform: `translate3d(0, ${-petalShift * 0.25}px, 0) rotate(${rotateDeg * 1.2}deg)` }}
      >
        <UmeBlossomSvg className="w-7 h-7 sm:w-8 sm:h-8" petalColor="#C85564" />
      </div>
    </div>
  );
};

/**
 * カード等のスクロール表示アニメーション用ラッパー
 */
export const WaScrollReveal: React.FC<{
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}> = ({ children, className = '', delayMs = 0 }) => {
  return (
    <div
      className={`animate-wa-rise ${className}`}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {children}
    </div>
  );
};
