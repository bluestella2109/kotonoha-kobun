import React from 'react';

/**
 * 和風ファンタジーRPGの四隅金箔装飾（カードや枠の角を彩る）
 */
export const RpgCornerOrnaments: React.FC<{
  colorClass?: string;
  sizeClass?: string;
}> = ({ colorClass = 'text-[#C6A463]', sizeClass = 'w-4 h-4' }) => (
  <>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute top-1.5 left-1.5 ${sizeClass} ${colorClass} opacity-75`}
      aria-hidden="true"
    >
      <path d="M2 14 V4 Q2 2 4 2 H14" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="5.5" cy="5.5" r="1.4" fill="currentColor" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute top-1.5 right-1.5 ${sizeClass} ${colorClass} opacity-75`}
      aria-hidden="true"
    >
      <path d="M10 2 H20 Q22 2 22 4 V14" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18.5" cy="5.5" r="1.4" fill="currentColor" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute bottom-1.5 left-1.5 ${sizeClass} ${colorClass} opacity-75`}
      aria-hidden="true"
    >
      <path d="M2 10 V20 Q2 22 4 22 H14" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="5.5" cy="18.5" r="1.4" fill="currentColor" />
    </svg>
    <svg
      viewBox="0 0 24 24"
      className={`pointer-events-none absolute bottom-1.5 right-1.5 ${sizeClass} ${colorClass} opacity-75`}
      aria-hidden="true"
    >
      <path d="M10 22 H20 Q22 22 22 20 V10" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18.5" cy="18.5" r="1.4" fill="currentColor" />
    </svg>
  </>
);

/**
 * 金箔と菱紋によるRPG見出し装飾ライン
 */
export const RpgCrestDivider: React.FC<{
  label?: string;
  className?: string;
}> = ({ label, className = '' }) => (
  <div className={`flex items-center gap-2.5 ${className}`} aria-hidden={!label}>
    <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#C6A463]/70 to-[#C6A463]" />
    <div className="flex items-center gap-1.5 shrink-0">
      <span className="w-1.5 h-1.5 rotate-45 bg-[#C6A463] inline-block" />
      {label && (
        <span className="font-mincho text-[11px] font-bold tracking-[0.22em] text-[#8C2A1C] dark:text-[#E5B85C]">
          {label}
        </span>
      )}
      <span className="w-1.5 h-1.5 rotate-45 bg-[#C6A463] inline-block" />
    </div>
    <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#C6A463]/70 to-[#C6A463]" />
  </div>
);

/**
 * RPG家紋風シールド紋章（段位や図鑑ランクなどに使用）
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
    gold: 'bg-gradient-to-br from-[#F5E6B8] via-[#C6A463] to-[#92621A] text-[#1F150B] border-2 border-[#FEF3C7] shadow-[0_6px_18px_-4px_rgba(198,164,99,0.55)]',
    crimson:
      'bg-gradient-to-br from-[#D04533] via-[#B83B2A] to-[#7F1D1D] text-[#FCF9F2] border-2 border-[#E5B85C]/80 shadow-[0_6px_18px_-4px_rgba(184,59,42,0.45)]',
    emerald:
      'bg-gradient-to-br from-[#3D7A5B] via-[#2F5D46] to-[#1A3B2B] text-[#FCF9F2] border-2 border-[#A7F3D0]/55 shadow-[0_6px_18px_-4px_rgba(47,93,70,0.45)]',
    indigo:
      'bg-gradient-to-br from-[#2B587D] via-[#1E3F5A] to-[#102536] text-[#FCF9F2] border-2 border-[#93C5FD]/55 shadow-[0_6px_18px_-4px_rgba(30,63,90,0.45)]',
  };

  return (
    <div
      className={`relative font-mincho font-bold flex items-center justify-center shrink-0 select-none ${sizeMap[size]} ${styleMap[tier]}`}
    >
      <span className="relative z-10 drop-shadow-xs">{kanji}</span>
      <span
        className="pointer-events-none absolute inset-1 rounded-[inherit] border border-white/25"
        aria-hidden="true"
      />
    </div>
  );
};
