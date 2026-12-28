import React, { useRef } from 'react';
import { Delete, CornerDownLeft, Trash2, SkipForward } from 'lucide-react';

interface SushidaKeyboardProps {
  disabled?: boolean;
  activeFlashKey?: string | null;
  onCharInput: (ch: string) => void;
  onBackspace: () => void;
  onClearAll: () => void;
  onSubmit: () => void;
  onSkip: () => void;
}

const ROW_1_LETTERS = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'];
const ROW_2_LETTERS = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'];
const ROW_3_LETTERS = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'];

/** Decorative sakura blossom branch (top-left) inspired by the reference image */
const SakuraBranchDecor: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 280 140" fill="none" aria-hidden="true" className={className}>
    {/* Soft branch */}
    <path
      d="M-12 24C28 38 66 56 108 66c32 8 62 2 92-12M68 54c18-16 32-32 46-48M104 64c24 14 48 20 74 22"
      stroke="#7E5746"
      strokeWidth="4.2"
      strokeLinecap="round"
      opacity="0.7"
    />
    <path
      d="M108 66c22-4 44-16 64-32M42 42c16-14 26-26 32-40"
      stroke="#8D6654"
      strokeWidth="2.4"
      strokeLinecap="round"
      opacity="0.62"
    />
    {/* Five-petal sakura flowers */}
    {[
      { x: 54, y: 24, r: 15, c1: '#F7C1BF', c2: '#EFA3A4' },
      { x: 96, y: 42, r: 13.5, c1: '#FAD1CE', c2: '#F1A9AA' },
      { x: 132, y: 22, r: 12.5, c1: '#F9C9C6', c2: '#EB9B9D' },
      { x: 118, y: 74, r: 11.5, c1: '#FAD2CF', c2: '#EE9FA1' },
      { x: 162, y: 48, r: 10.5, c1: '#F7C2BF', c2: '#E99A9D' },
      { x: 30, y: 54, r: 11, c1: '#FAD6D3', c2: '#EEA8AA' },
      { x: 76, y: 80, r: 9.5, c1: '#F8C4C1', c2: '#EC9FA1' },
      { x: 18, y: 12, r: 10, c1: '#FAD4D1', c2: '#EC9EA0' },
    ].map((f, idx) => (
      <g key={idx} transform={`translate(${f.x}, ${f.y})`} opacity="0.92">
        {[0, 72, 144, 216, 288].map(angle => (
          <path
            key={angle}
            d={`M0 0 C${-f.r * 0.42} ${-f.r * 0.36}, ${-f.r * 0.46} ${-f.r * 0.92}, ${-f.r * 0.12} ${-f.r * 0.98} L0 ${-f.r * 0.8} L${f.r * 0.12} ${-f.r * 0.98} C${f.r * 0.46} ${-f.r * 0.92}, ${f.r * 0.42} ${-f.r * 0.36}, 0 0Z`}
            fill={angle % 144 === 0 ? f.c1 : f.c2}
            stroke="#D6868A"
            strokeWidth="0.6"
            transform={`rotate(${angle})`}
          />
        ))}
        <circle cx="0" cy="0" r={f.r * 0.22} fill="#DC7B7F" />
        <circle cx="0" cy="0" r={f.r * 0.11} fill="#F5D993" />
      </g>
    ))}
    {/* Floating sakura petals */}
    <path d="M214 34c7-4 13 0 11 6-3 5-10 4-14 0 0-3 1-5 3-6Z" fill="#EE9E9F" opacity="0.72" transform="rotate(-18 218 37)" />
    <path d="M188 78c6-4 11-1 9 5-2 4-8 3-11 0 0-2 0-4 2-5Z" fill="#F2B1B2" opacity="0.68" transform="rotate(22 191 80)" />
    <path d="M242 56c5-3 9-1 7 4-2 3-7 2-9 0 0-2 0-3 2-4Z" fill="#EFA3A4" opacity="0.6" transform="rotate(-32 244 58)" />
  </svg>
);

/** Decorative gold Kasumi cloud & Seigaiha wave pattern */
const GoldWaveCloudDecor: React.FC<{ className?: string; flip?: boolean }> = ({
  className = '',
  flip = false,
}) => (
  <svg
    viewBox="0 0 280 120"
    fill="none"
    aria-hidden="true"
    className={className}
    style={flip ? { transform: 'scale(-1, -1)' } : undefined}
  >
    {/* Seigaiha wave arcs */}
    <g stroke="#C69D50" strokeWidth="1.25" opacity="0.45">
      {[170, 214, 258].map((cx, i) => (
        <g key={`a-${i}`}>
          <circle cx={cx} cy={14} r={34} />
          <circle cx={cx} cy={14} r={26} />
          <circle cx={cx} cy={14} r={18} />
          <circle cx={cx} cy={14} r={10} />
        </g>
      ))}
      {[192, 236, 280].map((cx, i) => (
        <g key={`b-${i}`}>
          <circle cx={cx} cy={38} r={34} />
          <circle cx={cx} cy={38} r={26} />
          <circle cx={cx} cy={38} r={18} />
          <circle cx={cx} cy={38} r={10} />
        </g>
      ))}
    </g>
    {/* Kasumi stylized horizontal gold cloud bands */}
    <path
      d="M12 22h118c10 0 10 11 0 11H84c-10 0-10 11 0 11h104c9 0 9 10 0 10H36c-10 0-10-10 0-10h24c10 0 10-11 0-11H12c-8 0-8-11 0-11Z"
      fill="#D4AF63"
      fillOpacity="0.22"
      stroke="#BA9244"
      strokeWidth="1.1"
      strokeOpacity="0.52"
    />
    <path
      d="M108 66h96c7 0 7 9 0 9h-58c-7 0-7 8 0 8h72"
      stroke="#BA9244"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeOpacity="0.45"
    />
  </svg>
);

/** Subtle floral gold flourish inside the corner of Enji action keys */
const KeyCornerBlossom: React.FC = () => (
  <svg
    viewBox="0 0 56 36"
    fill="none"
    aria-hidden="true"
    className="pointer-events-none select-none absolute bottom-0 right-0 w-10 h-6 sm:w-12 sm:h-7 opacity-35"
  >
    {[
      { x: 44, y: 26, r: 7 },
      { x: 30, y: 31, r: 5.5 },
      { x: 50, y: 14, r: 4.5 },
    ].map((f, i) => (
      <g key={i} transform={`translate(${f.x}, ${f.y})`}>
        {[0, 72, 144, 216, 288].map(a => (
          <ellipse
            key={a}
            cx="0"
            cy={-f.r * 0.6}
            rx={f.r * 0.42}
            ry={f.r * 0.56}
            fill="#F6D7C2"
            transform={`rotate(${a})`}
          />
        ))}
        <circle cx="0" cy="0" r={f.r * 0.24} fill="#E9B872" />
      </g>
    ))}
  </svg>
);

export const SushidaKeyboard: React.FC<SushidaKeyboardProps> = ({
  disabled = false,
  activeFlashKey,
  onCharInput,
  onBackspace,
  onClearAll,
  onSubmit,
  onSkip,
}) => {
  const lastPointerFireRef = useRef<number>(0);

  const handlePress = (
    e: React.PointerEvent<HTMLButtonElement>,
    action: () => void
  ) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    lastPointerFireRef.current = Date.now();
    action();
  };

  const handleClick = (
    e: React.MouseEvent<HTMLButtonElement>,
    action: () => void
  ) => {
    if (disabled) return;
    // Prevent double-firing after onPointerDown on touch/mouse; still allow keyboard Enter/Space
    if (e.detail === 0 || Date.now() - lastPointerFireRef.current > 350) {
      action();
    }
  };

  const renderLetterKey = (label: string) => {
    const val = label.toLowerCase();
    const isHighlighted = activeFlashKey === val;

    return (
      <button
        key={val}
        type="button"
        disabled={disabled}
        onPointerDown={e => handlePress(e, () => onCharInput(val))}
        onClick={e => handleClick(e, () => onCharInput(val))}
        aria-label={label}
        className={`flex-1 min-w-0 h-[44px] sm:h-[52px] md:h-[56px] rounded-[11px] sm:rounded-[13px] border border-[#D4B684] dark:border-[#6A5344] border-b-[3px] border-b-[#C4A16B] dark:border-b-[#4A382E] bg-gradient-to-b from-[#FCF6E8] to-[#F3E5CA] dark:from-[#362B27] dark:to-[#2A211E] hover:from-[#FFFBF2] hover:to-[#F8EBD2] dark:hover:from-[#423430] dark:hover:to-[#332824] text-[#3B281E] dark:text-[#F6EDE0] font-mincho font-semibold text-lg sm:text-[22px] md:text-[25px] leading-none flex items-center justify-center shadow-[0_2px_4px_rgba(90,62,36,0.14)] cursor-pointer select-none touch-manipulation transition-[transform,background-color,box-shadow] duration-75 active:translate-y-[2px] active:border-b disabled:opacity-45 ${
          isHighlighted
            ? 'translate-y-[2px] border-b ring-2 ring-[#9A2F33] dark:ring-[#E59FA7] from-[#FCECE8] to-[#F4D9D4] dark:from-[#4D292C] dark:to-[#3D2023]'
            : ''
        }`}
      >
        <span>{label}</span>
      </button>
    );
  };

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-[#D8BE94] dark:border-[#534237] bg-gradient-to-b from-[#F9F0DC] via-[#F4E6C9] to-[#EEDBB8] dark:from-[#261D1C] dark:via-[#211918] dark:to-[#1B1413] px-2 pt-2.5 pb-3 sm:px-3.5 sm:pt-3 sm:pb-4 shadow-[0_8px_24px_-12px_rgba(62,40,24,0.28)] select-none touch-manipulation">
      {/* Decorative Washi paper sakura branch & gold wave motifs matching reference image */}
      <SakuraBranchDecor className="pointer-events-none select-none absolute -top-2 -left-3 w-[190px] sm:w-[270px] h-auto z-0 opacity-85 dark:opacity-30" />
      <GoldWaveCloudDecor className="pointer-events-none select-none absolute -top-1 -right-2 w-[190px] sm:w-[260px] h-auto z-0 opacity-90 dark:opacity-35" />
      <GoldWaveCloudDecor
        flip
        className="pointer-events-none select-none absolute -bottom-2 -left-2 w-[170px] sm:w-[240px] h-auto z-0 opacity-85 dark:opacity-30"
      />
      <GoldWaveCloudDecor
        flip
        className="pointer-events-none select-none absolute -bottom-5 -right-8 w-[140px] sm:w-[200px] h-auto z-0 opacity-55 dark:opacity-22"
      />
      {/* Scattered floating sakura petals */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[18%] left-[38%] w-2.5 h-1.5 rounded-full bg-[#EB9E9F]/70 dark:bg-[#E59FA7]/35 rotate-[-24deg] z-0"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[26%] left-[56%] w-2 h-1.5 rounded-full bg-[#F1B2B2]/65 dark:bg-[#E59FA7]/30 rotate-[32deg] z-0"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[12%] left-[29%] w-2.5 h-1.5 rounded-full bg-[#EA9A9C]/65 dark:bg-[#E59FA7]/30 rotate-[14deg] z-0"
      />

      {/* Minimal Header Strip (unobtrusive ー key & Skip Plate) */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-1 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mincho text-[11px] sm:text-xs font-bold tracking-wider text-[#6A4A3A] dark:text-[#DFC7B0] whitespace-nowrap">
            ローマ字入力
          </span>
          <span className="hidden sm:inline text-[10.5px] text-[#7D614D] dark:text-[#BFA898] truncate">
            「ん」＝NN ・ 物理キー対応
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onPointerDown={e => handlePress(e, () => onCharInput('-'))}
            onClick={e => handleClick(e, () => onCharInput('-'))}
            aria-label="長音記号（ー）"
            title="長音記号（ー）を入力"
            className="h-7 px-2.5 rounded-lg border border-[#D4B684] dark:border-[#6A5344] bg-[#FCF6E8]/92 dark:bg-[#322723] hover:bg-[#FFFBF2] dark:hover:bg-[#3F312C] text-xs font-mincho font-bold text-[#3B281E] dark:text-[#F6EDE0] cursor-pointer disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            ー
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onSkip}
            className="h-7 px-2.5 rounded-lg border border-[#CFAF7E] dark:border-[#6A5344] bg-[#FCF6E8]/92 dark:bg-[#322723] hover:border-[#9A2F33] hover:text-[#9A2F33] dark:hover:text-[#F09BA4] disabled:opacity-45 text-[11px] font-bold text-[#4B3427] dark:text-[#EFE4D5] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
          >
            <SkipForward className="w-3 h-3 shrink-0" />
            <span>皿を流す</span>
          </button>
        </div>
      </div>

      {/* Staggered 3-Row Japanese Washi QWERTY Keyboard */}
      <div className="relative z-10 flex flex-col gap-1.5 sm:gap-2">
        {/* Row 1: Q–P + Enji Red Backspace */}
        <div className="flex items-stretch gap-1 sm:gap-1.5">
          {ROW_1_LETTERS.map(renderLetterKey)}
          <button
            type="button"
            disabled={disabled}
            onPointerDown={e => handlePress(e, onBackspace)}
            onClick={e => handleClick(e, onBackspace)}
            aria-label="ひらがなを1文字消去"
            className={`relative overflow-hidden w-[16%] sm:w-[15%] min-w-[54px] max-w-[126px] shrink-0 h-[44px] sm:h-[52px] md:h-[56px] rounded-[11px] sm:rounded-[13px] border border-[#C6995C]/75 border-b-[3px] border-b-[#6D1B1F] bg-gradient-to-b from-[#A8383D] to-[#8C2428] hover:from-[#B54146] hover:to-[#9B292D] active:from-[#8C2428] active:to-[#771C20] text-[#FCF6EB] flex items-center justify-center shadow-[0_3px_8px_rgba(92,24,28,0.34)] cursor-pointer select-none touch-manipulation transition-[transform,background-color] duration-75 active:translate-y-[2px] active:border-b disabled:opacity-45 ${
              activeFlashKey === 'backspace' ? 'translate-y-[2px] border-b ring-2 ring-[#E8C589]' : ''
            }`}
          >
            <KeyCornerBlossom />
            <Delete className="relative z-10 w-5 h-5 sm:w-6 sm:h-6 stroke-[1.9]" />
          </button>
        </div>

        {/* Row 2: Staggered A–L + Enji Red Enter/Return */}
        <div className="flex items-stretch gap-1 sm:gap-1.5 pl-[3.5%] sm:pl-[4%]">
          {ROW_2_LETTERS.map(renderLetterKey)}
          <button
            type="button"
            disabled={disabled}
            onPointerDown={e => handlePress(e, onSubmit)}
            onClick={e => handleClick(e, onSubmit)}
            aria-label="決定して判定"
            className={`relative overflow-hidden w-[19%] sm:w-[18.5%] min-w-[60px] max-w-[154px] shrink-0 h-[44px] sm:h-[52px] md:h-[56px] rounded-[11px] sm:rounded-[13px] border border-[#C6995C]/75 border-b-[3px] border-b-[#6D1B1F] bg-gradient-to-b from-[#A8383D] to-[#8C2428] hover:from-[#B54146] hover:to-[#9B292D] active:from-[#8C2428] active:to-[#771C20] text-[#FCF6EB] flex items-center justify-center shadow-[0_3px_8px_rgba(92,24,28,0.34)] cursor-pointer select-none touch-manipulation transition-[transform,background-color] duration-75 active:translate-y-[2px] active:border-b disabled:opacity-45 ${
              activeFlashKey === 'submit' ? 'translate-y-[2px] border-b ring-2 ring-[#E8C589]' : ''
            }`}
          >
            <KeyCornerBlossom />
            <CornerDownLeft className="relative z-10 w-5 h-5 sm:w-6 sm:h-6 stroke-[1.9]" />
          </button>
        </div>

        {/* Row 3: Staggered Z–M + Wide Cream 全消去 Button */}
        <div className="flex items-stretch gap-1 sm:gap-1.5 pl-[7.5%] sm:pl-[8.5%]">
          {ROW_3_LETTERS.map(renderLetterKey)}
          <button
            type="button"
            disabled={disabled}
            onPointerDown={e => handlePress(e, onClearAll)}
            onClick={e => handleClick(e, onClearAll)}
            aria-label="すべて消去"
            className={`w-[29%] sm:w-[30%] min-w-[82px] max-w-[238px] shrink-0 h-[44px] sm:h-[52px] md:h-[56px] rounded-[11px] sm:rounded-[13px] border border-[#D4B684] dark:border-[#6A5344] border-b-[3px] border-b-[#C4A16B] dark:border-b-[#4A382E] bg-gradient-to-b from-[#FCF6E8] to-[#F3E5CA] dark:from-[#362B27] dark:to-[#2A211E] hover:from-[#FFFBF2] hover:to-[#F8EBD2] dark:hover:from-[#423430] dark:hover:to-[#332824] text-[#3B281E] dark:text-[#F6EDE0] flex items-center justify-center gap-1.5 sm:gap-2 shadow-[0_2px_4px_rgba(90,62,36,0.14)] cursor-pointer select-none touch-manipulation transition-[transform,background-color] duration-75 active:translate-y-[2px] active:border-b disabled:opacity-45 whitespace-nowrap ${
              activeFlashKey === 'clear' ? 'translate-y-[2px] border-b ring-2 ring-[#9A2F33]' : ''
            }`}
          >
            <Trash2 className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0 stroke-[1.9]" />
            <span className="font-sans text-xs sm:text-sm font-bold tracking-wide">全消去</span>
          </button>
        </div>
      </div>
    </div>
  );
};
