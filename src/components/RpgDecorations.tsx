import React from 'react';

/**
 * 和風ファンタジーRPGの四隅金箔装飾（カードや枠の角を彩る）
 */
export const RpgCornerOrnaments: React.FC<{
  colorClass?: string;
  sizeClass?: string;
}> = ({ colorClass = 'text-[#C6A463]', sizeClass = 'w-3.5 h-3.5' }) => (
  <>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute top-2 left-2 ${sizeClass} ${colorClass} opacity-45`}
      aria-hidden="true"
    >
      <path d="M2 14 V4 Q2 2 4 2 H14" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute top-2 right-2 ${sizeClass} ${colorClass} opacity-45`}
      aria-hidden="true"
    >
      <path d="M10 2 H20 Q22 2 22 4 V14" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute bottom-2 left-2 ${sizeClass} ${colorClass} opacity-45`}
      aria-hidden="true"
    >
      <path d="M2 10 V20 Q2 22 4 22 H14" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute bottom-2 right-2 ${sizeClass} ${colorClass} opacity-45`}
      aria-hidden="true"
    >
      <path d="M10 22 H20 Q22 22 22 20 V10" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  </>
);

/**
 * 金箔と和風ラインによる静かな見出し区切り
 */
export const RpgCrestDivider: React.FC<{
  label?: string;
  className?: string;
}> = ({ label, className = '' }) => (
  <div className={`flex items-center gap-3 ${className}`} aria-hidden={!label}>
    <div
      className="h-[1px] flex-1"
      style={{
        background: 'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--wa-gold) 65%, transparent) 100%)',
      }}
    />
    {label && (
      <span className="font-mincho text-[11px] font-bold tracking-[0.2em] shrink-0 text-[#8C2A1C] dark:text-[#E5B85C]">
        {label}
      </span>
    )}
    <div
      className="h-[1px] flex-1"
      style={{
        background: 'linear-gradient(270deg, transparent 0%, color-mix(in srgb, var(--wa-gold) 65%, transparent) 100%)',
      }}
    />
  </div>
);

/**
 * 家紋風印章（段位や図鑑ランクなどに使用）
 */
export const RpgMonSeal: React.FC<{
  kanji: string;
  tier?: 'gold' | 'crimson' | 'emerald' | 'indigo';
  size?: 'sm' | 'md' | 'lg';
}> = ({ kanji, tier = 'crimson', size = 'md' }) => {
  const sizeMap = {
    sm: 'w-9 h-9 text-base rounded-lg',
    md: 'w-12 h-12 text-xl rounded-xl',
    lg: 'w-16 h-16 text-2xl rounded-2xl',
  };
  const styleMap = {
    gold: 'bg-gradient-to-br from-[#F5E6B8] via-[#C6A463] to-[#92621A] text-[#1F150B] border border-[#FEF3C7] shadow-[0_4px_14px_-4px_rgba(198,164,99,0.45)]',
    crimson:
      'bg-gradient-to-br from-[#C8402F] via-[#B32E3C] to-[#7F1D1D] text-[#FCF9F2] border border-[#E5B85C]/80 shadow-[0_4px_14px_-4px_rgba(133,29,40,0.4)]',
    emerald:
      'bg-gradient-to-br from-[#377155] via-[#2A5C44] to-[#1A3B2B] text-[#FCF9F2] border border-[#A7F3D0]/50 shadow-[0_4px_14px_-4px_rgba(42,92,68,0.4)]',
    indigo:
      'bg-gradient-to-br from-[#2B587D] via-[#1E4463] to-[#102536] text-[#FCF9F2] border border-[#93C5FD]/50 shadow-[0_4px_14px_-4px_rgba(30,68,99,0.4)]',
  };

  return (
    <div
      className={`relative font-mincho font-bold flex items-center justify-center shrink-0 select-none ${sizeMap[size]} ${styleMap[tier]}`}
    >
      <span className="relative z-10">{kanji}</span>
      <span
        className="pointer-events-none absolute inset-1 rounded-[inherit] border border-white/20"
        aria-hidden="true"
      />
    </div>
  );
};
