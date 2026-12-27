import React, { useRef } from 'react';
import { Delete, SkipForward, CornerDownLeft, RotateCcw } from 'lucide-react';

interface SushidaKeyboardProps {
  disabled?: boolean;
  activeFlashKey?: string | null;
  onCharInput: (ch: string) => void;
  onBackspace: () => void;
  onClearAll: () => void;
  onSubmit: () => void;
  onSkip: () => void;
}

interface KeyDef {
  label: string;
  value: string;
  subLabel?: string;
  kind?: 'char' | 'vowel' | 'backspace' | 'clear' | 'submit';
  colSpan?: number;
}

const ROW_1: KeyDef[] = [
  { label: 'Q', value: 'q', kind: 'char' },
  { label: 'W', value: 'w', kind: 'char' },
  { label: 'E', value: 'e', kind: 'vowel' },
  { label: 'R', value: 'r', kind: 'char' },
  { label: 'T', value: 't', kind: 'char' },
  { label: 'Y', value: 'y', kind: 'char' },
  { label: 'U', value: 'u', kind: 'vowel' },
  { label: 'I', value: 'i', kind: 'vowel' },
  { label: 'O', value: 'o', kind: 'vowel' },
  { label: 'P', value: 'p', kind: 'char' },
];

const ROW_2: KeyDef[] = [
  { label: 'A', value: 'a', kind: 'vowel' },
  { label: 'S', value: 's', kind: 'char' },
  { label: 'D', value: 'd', kind: 'char' },
  { label: 'F', value: 'f', kind: 'char' },
  { label: 'G', value: 'g', kind: 'char' },
  { label: 'H', value: 'h', kind: 'char' },
  { label: 'J', value: 'j', kind: 'char' },
  { label: 'K', value: 'k', kind: 'char' },
  { label: 'L', value: 'l', kind: 'char' },
  { label: 'ー', value: '-', kind: 'char' },
];

// 12-column row: 7 letters + 2-col Backspace + 1-col Clear + 2-col Submit
const ROW_3: KeyDef[] = [
  { label: 'Z', value: 'z', kind: 'char', colSpan: 1 },
  { label: 'X', value: 'x', kind: 'char', colSpan: 1 },
  { label: 'C', value: 'c', kind: 'char', colSpan: 1 },
  { label: 'V', value: 'v', kind: 'char', colSpan: 1 },
  { label: 'B', value: 'b', kind: 'char', colSpan: 1 },
  { label: 'N', value: 'n', kind: 'char', colSpan: 1 },
  { label: 'M', value: 'm', kind: 'char', colSpan: 1 },
  { label: '1字消', value: 'backspace', kind: 'backspace', colSpan: 2 },
  { label: '全消', value: 'clear', kind: 'clear', colSpan: 1 },
  { label: '決定', value: 'submit', kind: 'submit', colSpan: 2 },
];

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

  const triggerAction = (key: KeyDef) => {
    if (disabled) return;
    if (key.kind === 'backspace') onBackspace();
    else if (key.kind === 'clear') onClearAll();
    else if (key.kind === 'submit') onSubmit();
    else onCharInput(key.value);
  };

  const renderKeyButton = (key: KeyDef, idx: number, includeSpan = false) => {
    const isActionBackspace = key.kind === 'backspace';
    const isActionClear = key.kind === 'clear';
    const isSubmit = key.kind === 'submit';
    const isVowel = key.kind === 'vowel';
    const isHighlighted = activeFlashKey === key.value;

    let btnClass =
      'bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] active:bg-[var(--wa-surface-alt)] text-[var(--wa-ink)] border-[var(--wa-border-strong)] border-b-[3px] shadow-2xs';

    if (isVowel) {
      btnClass =
        'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] hover:bg-[var(--wa-season-soft-hover)] dark:hover:bg-[#492A30] text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] border-[var(--wa-season-accent)]/45 border-b-[3px] shadow-2xs';
    } else if (isSubmit) {
      btnClass =
        'bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] active:bg-[var(--wa-season-accent-deep)] text-[#FDFBF6] border-[var(--wa-season-accent-deep)] border-b-[3px] shadow-xs';
    } else if (isActionBackspace || isActionClear) {
      btnClass =
        'bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-ink)] border-[var(--wa-border-strong)] border-b-[3px] shadow-2xs';
    }

    const colClass =
      includeSpan && key.colSpan === 2
        ? 'col-span-2'
        : includeSpan
          ? 'col-span-1'
          : '';

    return (
      <button
        key={`${key.value}-${idx}`}
        type="button"
        disabled={disabled}
        onPointerDown={e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          lastPointerFireRef.current = Date.now();
          triggerAction(key);
        }}
        onClick={e => {
          // キーボードフォーカスのEnter/Space押下時のみ反応（PointerDownとの二重実行を防止）
          if (e.detail === 0 || Date.now() - lastPointerFireRef.current > 350) {
            triggerAction(key);
          }
        }}
        aria-label={
          isActionBackspace
            ? 'ひらがなを1文字消去'
            : isActionClear
              ? 'すべて消去'
              : isSubmit
                ? '決定して判定'
                : key.label
        }
        className={`${colClass} h-[42px] sm:h-[47px] rounded-lg sm:rounded-xl border font-mono font-bold flex items-center justify-center gap-1 cursor-pointer transition-[transform,background-color] duration-75 active:translate-y-[2px] active:border-b disabled:opacity-45 touch-manipulation select-none ${btnClass} ${
          isHighlighted ? 'translate-y-[2px] border-b ring-2 ring-[var(--wa-season-accent)] bg-[var(--wa-season-soft)]' : ''
        }`}
      >
        {isActionBackspace ? (
          <>
            <Delete className="w-4 h-4 sm:w-[18px] sm:h-[18px] shrink-0" />
            <span className="text-[11px] sm:text-xs font-sans font-bold">消去</span>
          </>
        ) : isActionClear ? (
          <span className="text-[10px] sm:text-xs font-sans font-bold flex items-center gap-0.5">
            <RotateCcw className="w-3 h-3 hidden sm:inline shrink-0" />
            <span>全消</span>
          </span>
        ) : isSubmit ? (
          <>
            <CornerDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-sans font-bold">決定</span>
          </>
        ) : (
          <span className="text-base sm:text-xl leading-none tracking-tight">{key.label}</span>
        )}
      </button>
    );
  };

  return (
    <div className="w-full rounded-xl border border-[var(--wa-border-strong)] bg-[var(--wa-surface-alt)] px-1.5 py-2 sm:px-2.5 sm:py-2.5 space-y-1.5 shadow-sm select-none touch-manipulation">
      {/* Compact Header Strip */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-[var(--wa-season-accent)] text-[#FDFBF6] text-[10px] sm:text-[11px] font-bold shrink-0">
            ローマ字入力
          </span>
          <span className="text-[10px] sm:text-[11px] font-semibold text-[var(--wa-ink-muted)] truncate">
            「ん」＝NN ・ 1文字ずつ削除 ・ PCキー直接入力も可
          </span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onSkip}
          className="h-7 px-2.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:border-[var(--wa-season-accent)] disabled:opacity-45 text-[11px] font-bold text-[var(--wa-ink)] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
        >
          <SkipForward className="w-3 h-3" />
          <span>皿を流す</span>
        </button>
      </div>

      {/* 3-Row Ergonomic Touch/Click QWERTY Grid */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
          {ROW_1.map((k, idx) => renderKeyButton(k, idx, false))}
        </div>
        <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
          {ROW_2.map((k, idx) => renderKeyButton(k, idx, false))}
        </div>
        <div className="grid grid-cols-12 gap-1 sm:gap-1.5">
          {ROW_3.map((k, idx) => renderKeyButton(k, idx, true))}
        </div>
      </div>
    </div>
  );
};
