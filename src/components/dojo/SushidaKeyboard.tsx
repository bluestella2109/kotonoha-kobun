import React from 'react';
import { Delete, RotateCcw, SkipForward, CheckCircle, Keyboard } from 'lucide-react';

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
    sub?: string;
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
    { label: '゛', value: '゛', kind: 'dakuten', sub: '濁' },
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
    { label: '゜', value: '゜', kind: 'handakuten', sub: '半' },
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
    { label: '小', value: '小', kind: 'small', sub: 'ゃっ' },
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
    { label: '全消', value: 'clear', kind: 'clear' },
    { label: '決定', value: 'submit' },
  ],
];

const QWERTY_ROWS: Array<Array<{ label: string; value: string; kind?: 'char' | 'backspace' | 'clear' | 'submit' }>> = [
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
    <div className="w-full rounded-2xl border-2 border-[#C6A463]/70 bg-[#EFE8D8] dark:bg-[#231D18] p-2 sm:p-3 space-y-2 shadow-inner select-none touch-manipulation">
      {/* Keyboard Header Bar: Mode Switcher (かな50音 / QWERTYローマ字) + Skip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-[#E3D9C4] dark:bg-[#191511] border border-[#CFC5B0]">
          <button
            type="button"
            onClick={() => onLayoutChange('kana50')}
            className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              layout === 'kana50'
                ? 'bg-[#B83B2A] text-[#FCF9F2] shadow-xs'
                : 'text-[#5C544B] hover:text-[#1F1B18]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>かな50音</span>
          </button>
          <button
            type="button"
            onClick={() => onLayoutChange('qwerty')}
            className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              layout === 'qwerty'
                ? 'bg-[#1E3F5A] text-[#FCF9F2] shadow-xs'
                : 'text-[#5C544B] hover:text-[#1F1B18]'
            }`}
          >
            <span>ローマ字（QWERTY）</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden md:inline text-[11px] text-[#6B635B]">
            PCキーボードでの直接タイピングにも対応
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={onSkip}
            className="min-h-[32px] px-3 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] dark:bg-[#2E2720] hover:bg-[#F5F0E6] disabled:opacity-45 text-xs font-bold text-[#5C544B] flex items-center gap-1 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>この皿を流す</span>
          </button>
        </div>
      </div>

      {/* Main Key Grid */}
      {layout === 'kana50' ? (
        <div className="space-y-1 sm:space-y-1.5">
          {KANA_50_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-11 gap-1 sm:gap-1.5">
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
                  'bg-[#FCF9F2] dark:bg-[#322A22] hover:bg-[#F7EFE0] active:bg-[#E8DBC2] text-[#1F1B18] border-[#CFC5B0] shadow-[0_2px_0_0_rgba(140,120,90,0.35)]';

                if (isSubmit) {
                  btnClass =
                    'bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] border-[#8C2A1C] shadow-[0_2px_0_0_rgba(100,20,15,0.45)]';
                } else if (isActionBackspace || isActionClear) {
                  btnClass =
                    'bg-[#E6DEC8] dark:bg-[#3E342A] hover:bg-[#DAD0B6] text-[#5C544B] border-[#BFB49D] shadow-[0_2px_0_0_rgba(120,105,80,0.3)]';
                } else if (isActionDakuten || isActionHandakuten || isActionSmall) {
                  btnClass = modifierReady
                    ? 'bg-[#FEF3C7] dark:bg-[#4A3818] hover:bg-[#FDE68A] text-[#92400E] border-[#D97706] shadow-[0_2px_0_0_rgba(180,105,20,0.45)] ring-1 ring-[#F59E0B]'
                    : 'bg-[#E9E1CE] dark:bg-[#362E26] text-[#8C8378] border-[#CFC5B0]';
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
                    className={`min-h-[42px] sm:min-h-[46px] rounded-lg sm:rounded-xl border font-mincho font-bold flex flex-col items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 active:scale-95 disabled:opacity-45 ${btnClass} ${
                      isHighlighted ? 'scale-95 ring-2 ring-[#B83B2A]' : ''
                    }`}
                  >
                    {isActionBackspace ? (
                      <Delete className="w-4 h-4 sm:w-5 sm:h-5" />
                    ) : isActionClear ? (
                      <span className="text-[11px] sm:text-xs font-sans font-bold flex items-center gap-0.5">
                        <RotateCcw className="w-3 h-3 hidden sm:inline" />
                        <span>全消</span>
                      </span>
                    ) : isSubmit ? (
                      <span className="text-[11px] sm:text-xs font-sans font-bold flex items-center gap-0.5">
                        <CheckCircle className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>決定</span>
                      </span>
                    ) : (
                      <>
                        <span className="text-base sm:text-xl leading-none">{key.label}</span>
                        {key.sub && (
                          <span className="text-[9px] font-sans leading-none mt-0.5 opacity-80">
                            {key.sub}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-1.5 sm:space-y-2">
          {QWERTY_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-10 gap-1 sm:gap-1.5">
              {row.map(key => {
                const isActionBackspace = key.kind === 'backspace';
                const isActionClear = key.kind === 'clear';
                const isSubmit = key.kind === 'submit';
                const isHighlighted = activeFlashKey === key.value;

                let btnClass =
                  'bg-[#FCF9F2] dark:bg-[#322A22] hover:bg-[#F7EFE0] active:bg-[#E8DBC2] text-[#1F1B18] border-[#CFC5B0] shadow-[0_2px_0_0_rgba(140,120,90,0.35)]';

                if (isSubmit) {
                  btnClass =
                    'bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] border-[#8C2A1C] shadow-[0_2px_0_0_rgba(100,20,15,0.45)]';
                } else if (isActionBackspace || isActionClear) {
                  btnClass =
                    'bg-[#E6DEC8] dark:bg-[#3E342A] hover:bg-[#DAD0B6] text-[#5C544B] border-[#BFB49D] shadow-[0_2px_0_0_rgba(120,105,80,0.3)]';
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
                    className={`min-h-[48px] sm:min-h-[54px] rounded-xl border font-mono font-bold flex items-center justify-center cursor-pointer transition-transform active:translate-y-0.5 active:scale-95 disabled:opacity-45 ${btnClass} ${
                      isHighlighted ? 'scale-95 ring-2 ring-[#B83B2A] bg-[#FEF3C7]' : ''
                    }`}
                  >
                    {isActionBackspace ? (
                      <Delete className="w-5 h-5" />
                    ) : isActionClear ? (
                      <span className="text-xs font-sans font-bold">全消</span>
                    ) : isSubmit ? (
                      <span className="text-xs font-sans font-bold">決定</span>
                    ) : (
                      <span className="text-lg sm:text-xl">{key.label}</span>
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
