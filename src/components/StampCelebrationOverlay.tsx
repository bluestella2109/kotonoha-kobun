import React, { useEffect, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { SEASON_THEMES, useAppTheme } from '../utils/theme';
import { playMilestoneGoldChime } from '../utils/audio';

export interface StampCelebrationData {
  id: number;
  sealText: string;
  label: string;
  subLabel?: string;
  tone?: 'crimson' | 'gold' | 'emerald';
  soundEnabled?: boolean;
  soundVolume?: number;
}

interface StampCelebrationOverlayProps {
  stamp: StampCelebrationData | null;
  onDone?: () => void;
}

const BURST_VECTORS = [
  { x: -92, y: -74, r: -180, size: 7, delay: 0 },
  { x: -58, y: -102, r: 140, size: 6, delay: 30 },
  { x: -12, y: -112, r: -210, size: 8, delay: 15 },
  { x: 46, y: -98, r: 190, size: 6, delay: 45 },
  { x: 96, y: -68, r: 240, size: 7, delay: 20 },
  { x: 112, y: -14, r: -150, size: 6, delay: 55 },
  { x: 92, y: 48, r: 200, size: 7, delay: 35 },
  { x: -98, y: 44, r: -220, size: 6, delay: 40 },
  { x: -116, y: -18, r: 165, size: 6, delay: 25 },
  { x: 32, y: 84, r: 130, size: 5, delay: 60 },
];

export const StampCelebrationOverlay: React.FC<StampCelebrationOverlayProps> = ({
  stamp,
  onDone,
}) => {
  const { theme } = useAppTheme();

  const burstColors = useMemo(() => {
    const seasonPetals = SEASON_THEMES[theme.season].petalColors;
    return ['#E5B85C', '#F5E6B8', ...seasonPetals];
  }, [theme.season]);

  useEffect(() => {
    if (!stamp) return;
    if (stamp.soundEnabled !== false && stamp.tone === 'gold') {
      playMilestoneGoldChime((stamp.soundVolume ?? 0.65) * 0.72);
    }
    if (theme.effectsIntensity === 'lively') {
      try {
        confetti({
          particleCount: stamp.tone === 'gold' ? 68 : 34,
          spread: stamp.tone === 'gold' ? 80 : 58,
          origin: { y: 0.56 },
          colors: burstColors,
        });
      } catch {
        // ignore if reduced motion or canvas unavailable
      }
    }
    const timer = window.setTimeout(() => {
      onDone?.();
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [stamp, theme.effectsIntensity, burstColors, onDone]);

  if (!stamp) return null;

  const badgeGradient =
    stamp.tone === 'gold'
      ? 'from-[#C89B3C] via-[#B46914] to-[#8C4D0E] border-[#FDE68A]'
      : stamp.tone === 'emerald'
      ? 'from-[#2A5C44] to-[#1A3B2B] border-[#A7F3D0]'
      : 'from-[#C83D2D] to-[#8C2A1C] border-[#FDE68A]';

  return (
    <div
      key={stamp.id}
      className="pointer-events-none fixed inset-0 z-[96] flex items-center justify-center p-4"
      aria-live="polite"
    >
      <div className="relative flex items-center justify-center">
        {theme.effectsIntensity !== 'calm' &&
          BURST_VECTORS.map((v, idx) => (
            <span
              key={idx}
              className="wa-gold-burst-particle absolute rounded-xs"
              style={
                {
                  width: `${v.size}px`,
                  height: `${Math.max(4, v.size - 2)}px`,
                  backgroundColor: burstColors[idx % burstColors.length],
                  animationDelay: `${v.delay}ms`,
                  '--burst-x': `${v.x}px`,
                  '--burst-y': `${v.y}px`,
                  '--burst-r': `${v.r}deg`,
                } as React.CSSProperties
              }
              aria-hidden="true"
            />
          ))}

        <div
          className={`relative z-10 animate-stamp-big px-6 py-4 rounded-2xl bg-gradient-to-br ${badgeGradient} border-2 text-[#FCF9F2] shadow-[0_14px_38px_rgba(26,22,20,0.4)] flex flex-col items-center justify-center text-center min-w-[148px]`}
        >
          <div className="font-mincho text-2xl sm:text-3xl font-bold tracking-[0.2em]">
            {stamp.sealText}
          </div>
          <div className="mt-1 px-2.5 py-0.5 rounded bg-[#1A1614]/35 text-[11px] font-bold tracking-wider">
            {stamp.label}
          </div>
          {stamp.subLabel && (
            <div className="mt-0.5 text-[10px] opacity-90 font-medium">{stamp.subLabel}</div>
          )}
        </div>
      </div>
    </div>
  );
};
