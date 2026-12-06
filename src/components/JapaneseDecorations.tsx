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
 * スクロール連動＆オープニング「瑞雲・梅花」背景装飾レイヤー
 * テキスト操作やクリックを邪魔しない背面専用レイヤー（pointer-events-none）
 */
export const WaAmbientBackdrop: React.FC = () => {
  const [scrollY, setScrollY] = useState(0);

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
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const cloudShift = Math.min(48, scrollY * 0.08);
  const petalShift = Math.min(64, scrollY * 0.12);
  const rotateDeg = Math.min(35, scrollY * 0.05);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* 左上の瑞雲＋梅 */}
      <div
        className="absolute top-14 -left-4 opacity-80 animate-wa-cloud"
        style={{ transform: `translate3d(${cloudShift}px, ${-cloudShift * 0.25}px, 0)` }}
      >
        <KumoCloudSvg className="w-36 sm:w-48 h-14 text-[#8C7B65]" />
      </div>
      <div
        className="absolute top-20 left-3 sm:left-6 animate-wa-ume opacity-45"
        style={{ transform: `translate3d(0, ${petalShift * 0.3}px, 0) rotate(${rotateDeg}deg)` }}
      >
        <UmeBlossomSvg className="w-7 h-7 sm:w-9 sm:h-9" petalColor="#D97683" />
      </div>

      {/* 右上の瑞雲＋小梅 */}
      <div
        className="absolute top-20 -right-6 opacity-75 animate-wa-cloud-reverse"
        style={{ transform: `translate3d(${-cloudShift}px, ${cloudShift * 0.2}px, 0)` }}
      >
        <KumoCloudSvg className="w-40 sm:w-52 h-14 text-[#1E3F5A]" color="#1E3F5A" />
      </div>
      <div
        className="hidden sm:block absolute top-28 right-8 animate-wa-ume opacity-35"
        style={{
          animationDelay: '150ms',
          transform: `translate3d(0, ${petalShift * 0.45}px, 0) rotate(${-rotateDeg}deg)`,
        }}
      >
        <UmeBlossomSvg className="w-6 h-6" petalColor="#E49AA3" />
      </div>

      {/* 下部コーナーの雲文様 */}
      <div
        className="hidden md:block absolute bottom-10 -left-4 opacity-60 animate-wa-cloud"
        style={{ transform: `translate3d(${cloudShift * 0.5}px, 0, 0)` }}
      >
        <KumoCloudSvg className="w-44 h-14" color="#B83B2A" />
      </div>
      <div
        className="absolute bottom-14 right-4 sm:right-10 opacity-30"
        style={{ transform: `translate3d(0, ${-petalShift * 0.25}px, 0) rotate(${rotateDeg * 1.2}deg)` }}
      >
        <UmeBlossomSvg className="w-8 h-8" petalColor="#C85564" />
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
