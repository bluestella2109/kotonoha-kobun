import React from 'react';
import { Delete, SkipForward, Keyboard } from 'lucide-react';

export type SushidaKeyboardLayout = 'kana50' | 'qwerty';

interface SushidaKeyboardProps {
  layout: SushidaKeyboardLayout;
  onLayoutChange: (layout: SushidaKeyboardLayout) => void;
  disabled?: boolean;
  canTransformDakuten: boolean;
  canTransformHandakuten: boolean;
  canTransformSmall: boolean;
  activeFlashKey?: string | null;
  onCharInput: (ch: string) => void;
  onTransformLast: (kind: 'dakuten' | 'handakuten' | 'small') => void;
  onBackspace: () => void;
  onClearAll: () => void;
  onSubmit: () => void;
  onSkip: () => void;
}

const KANA_50_ROWS: Array<
  Array<{
    label: string;
    value: string;
    kind?: 'char' | 'dakuten' | 'handakuten' | 'small' | 'backspace' | 'clear';
  }>
> = [
  [
    { label: 'あ', value: 'あ' },
    { label: 'か', value: 'か' },
    { label: 'さ', value: 'さ' },
    { label: 'た', value: 'た' },
    { label: 'な', value: 'な' },
    { label: 'は', value: 'は' },
    { label: 'ま', value: 'ま' },
    { label: 'や', value: 'や' },
    { label: 'ら', value: 'ら' },
    { label: 'わ', value: 'わ' },
    { label: '゛', value: '゛', kind: 'dakuten' },
  ],
  [
    { label: 'い', value: 'い' },
    { label: 'き', value: 'き' },
    { label: 'し', value: 'し' },
    { label: 'ち', value: 'ち' },
    { label: 'に', value: 'に' },
    { label: 'ひ', value: 'ひ' },
    { label: 'み', value: 'み' },
    { label: 'ゐ', value: 'ゐ' },
    { label: 'り', value: 'り' },
    { label: 'を', value: 'を' },
    { label: '゜', value: '゜', kind: 'handakuten' },
  ],
  [
    { label: 'う', value: 'う' },
    { label: 'く', value: 'く' },
    { label: 'す', value: 'す' },
    { label: 'つ', value: 'つ' },
    { label: 'ぬ', value: 'ぬ' },
    { label: 'ふ', value: 'ふ' },
    { label: 'む', value: 'む' },
    { label: 'ゆ', value: 'ゆ' },
    { label: 'る', value: 'る' },
    { label: 'ん', value: 'ん' },
    { label: '小', value: '小', kind: 'small' },
  ],
  [
    { label: 'え', value: 'え' },
    { label: 'け', value: 'け' },
    { label: 'せ', value: 'せ' },
    { label: 'て', value: 'て' },
    { label: 'ね', value: 'ね' },
    { label: 'へ', value: 'へ' },
    { label: 'め', value: 'め' },
    { label: 'ゑ', value: 'ゑ' },
    { label: 'れ', value: 'れ' },
    { label: 'ー', value: 'ー' },
    { label: '⌫', value: 'backspace', kind: 'backspace' },
  ],
  [
    { label: 'お', value: 'お' },
    { label: 'こ', value: 'こ' },
    { label: 'そ', value: 'そ' },
    { label: 'と', value: 'と' },
    { label: 'の', value: 'の' },
    { label: 'ほ', value: 'ほ' },
    { label: 'も', value: 'も' },
    { label: 'よ', value: 'よ' },
    { label: 'ろ', value: 'ろ' },
    { label: '消', value: 'clear', kind: 'clear' },
    { label: '決定', value: 'submit' },
  ],
];

const QWERTY_ROWS: Array<
  Array<{ label: string; value: string; kind?: 'char' | 'backspace' | 'clear' | 'submit' }>
> = [
  [
    { label: 'Q', value: 'q' },
    { label: 'W', value: 'w' },
    { label: 'E', value: 'e' },
    { label: 'R', value: 'r' },
    { label: 'T', value: 't' },
    { label: 'Y', value: 'y' },
    { label: 'U', value: 'u' },
    { label: 'I', value: 'i' },
    { label: 'O', value: 'o' },
    { label: 'P', value: 'p' },
  ],
  [
    { label: 'A', value: 'a' },
    { label: 'S', value: 's' },
    { label: 'D', value: 'd' },
    { label: 'F', value: 'f' },
    { label: 'G', value: 'g' },
    { label: 'H', value: 'h' },
    { label: 'J', value: 'j' },
    { label: 'K', value: 'k' },
    { label: 'L', value: 'l' },
    { label: 'ー', value: '-' },
  ],
  [
    { label: 'Z', value: 'z' },
    { label: 'X', value: 'x' },
    { label: 'C', value: 'c' },
    { label: 'V', value: 'v' },
    { label: 'B', value: 'b' },
    { label: 'N', value: 'n' },
    { label: 'M', value: 'm' },
    { label: '⌫', value: 'backspace', kind: 'backspace' },
    { label: '全消', value: 'clear', kind: 'clear' },
    { label: '決定', value: 'submit', kind: 'submit' },
  ],
];

const DAKUTEN_MAP: Record<string, string> = {
  か: 'が', が: 'か',
  き: 'ぎ', ぎ: 'き',
  く: 'ぐ', ぐ: 'く',
  け: 'げ', げ: 'け',
  こ: 'ご', ご: 'こ',
  さ: 'ざ', ざ: 'さ',
  し: 'じ', じ: 'し',
  す: 'ず', ず: 'す',
  せ: 'ぜ', ぜ: 'せ',
  そ: 'ぞ', ぞ: 'そ',
  た: 'だ', だ: 'た',
  ち: 'ぢ', ぢ: 'ち',
  つ: 'づ', づ: 'つ',
  て: 'で', で: 'て',
  と: 'ど', ど: 'と',
  は: 'ば', ば: 'は', ぱ: 'ば',
  ひ: 'び', び: 'ひ', ぴ: 'び',
  ふ: 'ぶ', ぶ: 'ふ', ぷ: 'ぶ',
  へ: 'べ', べ: 'へ', ぺ: 'べ',
  ほ: 'ぼ', ぼ: 'ほ', ぽ: 'ぼ',
  う: 'ゔ', ゔ: 'う',
};

const HANDAKUTEN_MAP: Record<string, string> = {
  は: 'ぱ', ば: 'ぱ', ぱ: 'は',
  ひ: 'ぴ', び: 'ぴ', ぴ: 'ひ',
  ふ: 'ぷ', ぶ: 'ぷ', ぷ: 'ふ',
  へ: 'ぺ', べ: 'ぺ', ぺ: 'へ',
  ほ: 'ぽ', ぼ: 'ぽ', ぽ: 'ほ',
};

const SMALL_MAP: Record<string, string> = {
  あ: 'ぁ', ぁ: 'あ',
  い: 'ぃ', ぃ: 'い',
  う: 'ぅ', ぅ: 'う',
  え: 'ぇ', ぇ: 'え',
  お: 'ぉ', ぉ: 'お',
  つ: 'っ', っ: 'つ',
  や: 'ゃ', ゃ: 'や',
  ゆ: 'ゅ', ゅ: 'ゆ',
  よ: 'ょ', ょ: 'よ',
  わ: 'ゎ', ゎ: 'わ',
};

export function applyKanaModifier(current: string, kind: 'dakuten' | 'handakuten' | 'small'): string {
  if (!current) return current;
  const last = current.slice(-1);
  const map =
    kind === 'dakuten' ? DAKUTEN_MAP : kind === 'handakuten' ? HANDAKUTEN_MAP : SMALL_MAP;
  const replaced = map[last];
  if (!replaced) return current;
  return current.slice(0, -1) + replaced;
}

export function canApplyKanaModifier(current: string, kind: 'dakuten' | 'handakuten' | 'small'): boolean {
  if (!current) return false;
  const last = current.slice(-1);
  const map =
    kind === 'dakuten' ? DAKUTEN_MAP : kind === 'handakuten' ? HANDAKUTEN_MAP : SMALL_MAP;
  return Boolean(map[last]);
}

export const SushidaKeyboard: React.FC<SushidaKeyboardProps> = ({
  layout,
  onLayoutChange,
  disabled = false,
  canTransformDakuten,
  canTransformHandakuten,
  canTransformSmall,
  activeFlashKey,
  onCharInput,
  onTransformLast,
  onBackspace,
  onClearAll,
  onSubmit,
  onSkip,
}) => {
  return (
    <div className="w-full rounded-xl border-2 border-[#A66E2B] bg-[#E2B778]/90 dark:bg-[#2F2114] px-1.5 py-1.5 sm:px-2.5 sm:py-2 space-y-1 shadow-inner select-none touch-manipulation">
      {/* Ultra-Compact Header Bar */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#C99652] dark:bg-[#1E150C] border border-[#9E6B28]">
          <button
            type="button"
            onClick={() => onLayoutChange('kana50')}
            className={`h-6 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              layout === 'kana50'
                ? 'bg-[#B83B2A] text-[#FCF9F2] shadow-2xs'
                : 'text-[#3B2611] dark:text-[#D4CBB8] hover:bg-white/20'
            }`}
          >
            <Keyboard className="w-3 h-3" />
            <span>50音</span>
          </button>
          <button
            type="button"
            onClick={() => onLayoutChange('qwerty')}
            className={`h-6 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              layout === 'qwerty'
                ? 'bg-[#1E3F5A] text-[#FCF9F2] shadow-2xs'
                : 'text-[#3B2611] dark:text-[#D4CBB8] hover:bg-white/20'
            }`}
          >
            <span>ローマ字</span>
          </button>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onSkip}
          className="h-6 px-2.5 rounded-md border border-[#9E6B28] bg-[#FCF7EC] dark:bg-[#3A2C1E] hover:bg-[#F3E8D2] disabled:opacity-45 text-[11px] font-bold text-[#4A3219] dark:text-[#F4EFE6] flex items-center gap-1 cursor-pointer"
        >
          <SkipForward className="w-3 h-3" />
          <span>皿を流す</span>
        </button>
      </div>

      {/* Main Compact Key Grid */}
      {layout === 'kana50' ? (
        <div className="space-y-1">
          {KANA_50_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-11 gap-1">
              {row.map(key => {
                const isActionDakuten = key.kind === 'dakuten';
                const isActionHandakuten = key.kind === 'handakuten';
                const isActionSmall = key.kind === 'small';
                const isActionBackspace = key.kind === 'backspace';
                const isActionClear = key.kind === 'clear';
                const isSubmit = key.value === 'submit';

                const modifierReady =
                  (isActionDakuten && canTransformDakuten) ||
                  (isActionHandakuten && canTransformHandakuten) ||
                  (isActionSmall && canTransformSmall);

                const isHighlighted = activeFlashKey === key.value;

                let btnClass =
                  'bg-[#FFFDF8] dark:bg-[#3A2E23] hover:bg-[#FEF6E6] active:bg-[#F5E4C4] text-[#2B1D0E] dark:text-[#F4EFE6] border-[#B6894C] shadow-[0_1.5px_0_0_rgba(120,76,24,0.42)]';

                if (isSubmit) {
                  btnClass =
                    'bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] border-[#7D2216] shadow-[0_1.5px_0_0_rgba(90,20,14,0.5)]';
                } else if (isActionBackspace || isActionClear) {
                  btnClass =
                    'bg-[#EFE2C8] dark:bg-[#463829] hover:bg-[#E4D1AE] text-[#4A3219] dark:text-[#EADCC6] border-[#A87D43] shadow-[0_1.5px_0_0_rgba(110,70,22,0.35)]';
                } else if (isActionDakuten || isActionHandakuten || isActionSmall) {
                  btnClass = modifierReady
                    ? 'bg-[#FEF3C7] dark:bg-[#523E18] hover:bg-[#FDE68A] text-[#92400E] border-[#D97706] ring-1 ring-[#F59E0B] shadow-[0_1.5px_0_0_rgba(180,105,20,0.45)]'
                    : 'bg-[#EAD9BA] dark:bg-[#3F3225] text-[#7D6344] border-[#B08852]';
                }

                return (
                  <button
                    key={key.label + rIdx}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (isActionDakuten) onTransformLast('dakuten');
                      else if (isActionHandakuten) onTransformLast('handakuten');
                      else if (isActionSmall) onTransformLast('small');
                      else if (isActionBackspace) onBackspace();
                      else if (isActionClear) onClearAll();
                      else if (isSubmit) onSubmit();
                      else onCharInput(key.value);
                    }}
                    className={`h-[30px] sm:h-[33px] rounded-md sm:rounded-lg border font-mincho font-bold flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 active:scale-95 disabled:opacity-45 ${btnClass} ${
                      isHighlighted ? 'scale-95 ring-2 ring-[#B83B2A]' : ''
                    }`}
                  >
                    {isActionBackspace ? (
                      <Delete className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    ) : isActionClear || isSubmit ? (
                      <span className="text-[10px] sm:text-xs font-sans font-bold">
                        {key.label}
                      </span>
                    ) : (
                      <span className="text-sm sm:text-base leading-none">{key.label}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          {QWERTY_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-10 gap-1">
              {row.map(key => {
                const isActionBackspace = key.kind === 'backspace';
                const isActionClear = key.kind === 'clear';
                const isSubmit = key.kind === 'submit';
                const isHighlighted = activeFlashKey === key.value;

                let btnClass =
                  'bg-[#FFFDF8] dark:bg-[#3A2E23] hover:bg-[#FEF6E6] active:bg-[#F5E4C4] text-[#2B1D0E] dark:text-[#F4EFE6] border-[#B6894C] shadow-[0_1.5px_0_0_rgba(120,76,24,0.42)]';

                if (isSubmit) {
                  btnClass =
                    'bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] border-[#7D2216] shadow-[0_1.5px_0_0_rgba(90,20,14,0.5)]';
                } else if (isActionBackspace || isActionClear) {
                  btnClass =
                    'bg-[#EFE2C8] dark:bg-[#463829] hover:bg-[#E4D1AE] text-[#4A3219] dark:text-[#EADCC6] border-[#A87D43] shadow-[0_1.5px_0_0_rgba(110,70,22,0.35)]';
                }

                return (
                  <button
                    key={key.label + rIdx}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      if (isActionBackspace) onBackspace();
                      else if (isActionClear) onClearAll();
                      else if (isSubmit) onSubmit();
                      else onCharInput(key.value);
                    }}
                    className={`h-[38px] sm:h-[42px] rounded-lg border font-mono font-bold flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 active:scale-95 disabled:opacity-45 ${btnClass} ${
                      isHighlighted ? 'scale-95 ring-2 ring-[#B83B2A] bg-[#FEF3C7]' : ''
                    }`}
                  >
                    {isActionBackspace ? (
                      <Delete className="w-4 h-4" />
                    ) : isActionClear || isSubmit ? (
                      <span className="text-[11px] font-sans font-bold">{key.label}</span>
                    ) : (
                      <span className="text-base sm:text-lg">{key.label}</span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
