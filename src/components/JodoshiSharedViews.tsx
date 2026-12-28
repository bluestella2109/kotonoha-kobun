import React from 'react';
import { Minus } from 'lucide-react';
import { JodoshiConjugations, JodoshiEntry, JodoshiMeaningItem } from '../data/jodoshiData';

export interface ConjugationRowDef {
  key: keyof JodoshiConjugations;
  label: string;
}

export const CONJUGATION_ROWS: ConjugationRowDef[] = [
  { key: 'mizen', label: '未然形' },
  { key: 'renyo', label: '連用形' },
  { key: 'shushi', label: '終止形' },
  { key: 'rentai', label: '連体形' },
  { key: 'izen', label: '已然形' },
  { key: 'meirei', label: '命令形' },
];

/**
 * Convert ASCII parentheses to fullwidth for uniform vertical CJK bracket orientation,
 * without mutating underlying stored data.
 */
function toVerticalGlyphText(raw: string): string {
  return (raw || '')
    .replace(/\(/g, '（')
    .replace(/\)/g, '）')
    .trim();
}

function renderVerticalTextOrNone(text: string, cls: string) {
  if (!text || text === '◯' || text === '○' || text === '-' || text === 'なし') {
    return <Minus className="w-3.5 h-3.5 text-[#8C8378] opacity-55 inline-block" aria-label="なし" />;
  }
  return (
    <span
      className={`wa-vertical-nowrap inline-block font-mincho font-semibold leading-none tracking-normal align-middle ${cls}`}
    >
      {text}
    </span>
  );
}

/**
 * Split conjugation values into RIGHT and LEFT vertical columns:
 * 1) '/' separated: left of '/' -> RIGHT track, right of '/' -> LEFT track (preserving blank side)
 * 2) '〈...〉' alternate form (e.g. む〈ん〉, むず〈んず〉, けむ〈けん〉): base -> RIGHT track, 〈...〉 -> LEFT track
 * Both sides enforce `wa-vertical-nowrap` so vertical text NEVER wraps mid-word.
 */
function splitConjugationSides(raw: string): {
  isSplit: boolean;
  rightText: string;
  leftText: string;
} {
  const val = (raw || '').trim();
  if (val.includes('/')) {
    const slashIdx = val.indexOf('/');
    return {
      isSplit: true,
      rightText: toVerticalGlyphText(val.slice(0, slashIdx)),
      leftText: toVerticalGlyphText(val.slice(slashIdx + 1)),
    };
  }

  const angleMatch = val.match(/^([^〈]+)(〈[^〉]+〉.*)$/);
  if (angleMatch) {
    return {
      isSplit: true,
      rightText: toVerticalGlyphText(angleMatch[1]),
      leftText: toVerticalGlyphText(angleMatch[2]),
    };
  }

  return {
    isSplit: false,
    rightText: toVerticalGlyphText(val),
    leftText: '',
  };
}

/**
 * Renders a conjugation cell vertically without arbitrary mid-word line breaks.
 * - '/' left side -> RIGHT column, '/' right side -> LEFT column (empty side kept blank)
 * - '〈...〉' variant -> main form on RIGHT column, '〈...〉' on LEFT column
 */
export const VerticalConjugationCell: React.FC<{
  value: string;
  compact?: boolean;
}> = ({ value, compact = false }) => {
  const { isSplit, rightText, leftText } = splitConjugationSides(value);
  const singleTextCls = compact
    ? 'text-[11px] sm:text-xs'
    : 'text-[12px] sm:text-[13px]';
  const splitTextCls = compact
    ? 'text-[10px] sm:text-[11px]'
    : 'text-[11px] sm:text-xs';

  if (!isSplit) {
    return (
      <div className="w-full text-center py-0.5">
        {renderVerticalTextOrNone(rightText, singleTextCls)}
      </div>
    );
  }

  return (
    <div className="wa-jodoshi-split-grid w-fit mx-auto items-center gap-0.5 py-0.5">
      {/* Visual LEFT track: right of '/' OR 〈...〉 */}
      <div className="text-center min-w-[0.9rem]">
        {leftText ? (
          renderVerticalTextOrNone(leftText, splitTextCls)
        ) : (
          <span className="invisible select-none text-[10px]" aria-hidden="true">
            あ
          </span>
        )}
      </div>

      {/* Visual RIGHT track: left of '/' OR main form before 〈...〉 */}
      <div className="text-center min-w-[0.9rem]">
        {rightText ? (
          renderVerticalTextOrNone(rightText, splitTextCls)
        ) : (
          <span className="invisible select-none text-[10px]" aria-hidden="true">
            あ
          </span>
        )}
      </div>
    </div>
  );
};

/**
 * Strictly VERTICAL conjugation table used across Detail Modal, Flashcard, and Timer:
 * Top-to-bottom order: 基本形 → 未然形 → 連用形 → 終止形 → 連体形 → 已然形 → 命令形
 * Labels sit on the right column, matching traditional vertical Japanese charts.
 */
export const VerticalConjugationTable: React.FC<{
  entry: JodoshiEntry;
  compact?: boolean;
}> = ({ entry, compact = false }) => {
  const rowPad = compact ? 'py-1 px-1.5' : 'py-1.5 px-2';
  const labelCls = compact ? 'text-[10px]' : 'text-[11px]';

  return (
    <div className="inline-block w-full rounded-xl overflow-hidden border border-[#BFB5A2] dark:border-[#4A3F37] bg-[#FCF9F2] dark:bg-[#211C18]">
      <table className="w-full border-collapse text-center" style={{ direction: 'ltr' }}>
        <tbody>
          <tr>
            <td className={`border-b border-r border-[#BFB5A2] dark:border-[#4A3F37] wa-jodoshi-rose ${rowPad} align-middle`}>
              <VerticalConjugationCell value={entry.word} compact={compact} />
            </td>
            <th
              className={`border-b border-[#BFB5A2] dark:border-[#4A3F37] bg-[#E3D4CD] dark:bg-[#412826] ${rowPad} ${labelCls} font-mincho font-bold whitespace-nowrap w-14 align-middle`}
            >
              基本形
            </th>
          </tr>
          {CONJUGATION_ROWS.map((r, idx) => (
            <tr key={r.key}>
              <td
                className={`${
                  idx < CONJUGATION_ROWS.length - 1 ? 'border-b ' : ''
                }border-r border-[#BFB5A2] dark:border-[#4A3F37] bg-[#FCF9F2] dark:bg-[#211C18] ${rowPad} align-middle`}
              >
                <VerticalConjugationCell value={entry.conjugations[r.key]} compact={compact} />
              </td>
              <th
                className={`${
                  idx < CONJUGATION_ROWS.length - 1 ? 'border-b ' : ''
                }border-[#BFB5A2] dark:border-[#4A3F37] bg-[#EAE2D0] dark:bg-[#2B241C] ${rowPad} ${labelCls} font-mincho font-bold whitespace-nowrap w-14 align-middle`}
              >
                {r.label}
              </th>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * Renders a classical sentence with the target auxiliary verb clearly underlined.
 */
export const UnderlinedSentence: React.FC<{
  sentence: string;
  underlineText: string;
  underlineIndex?: number;
  className?: string;
}> = ({ sentence, underlineText, underlineIndex, className = '' }) => {
  if (!underlineText || !sentence.includes(underlineText)) {
    return <span className={className}>{sentence}</span>;
  }

  const targetIdx =
    typeof underlineIndex === 'number' &&
    sentence.slice(underlineIndex, underlineIndex + underlineText.length) === underlineText
      ? underlineIndex
      : sentence.indexOf(underlineText);

  const before = sentence.slice(0, targetIdx);
  const after = sentence.slice(targetIdx + underlineText.length);

  return (
    <span className={className}>
      {before}
      <span className="inline-block px-0.5 mx-0.5 rounded-xs bg-[#FDF2F0] dark:bg-[#4A2522] text-[#B83B2A] dark:text-[#FFA39E] font-bold underline decoration-[#B83B2A] dark:decoration-[#FF7875] decoration-[3px] underline-offset-[5px]">
        {underlineText}
      </span>
      {after}
    </span>
  );
};

/**
 * Renders every meaning strictly one per line with larger legible typography,
 * per-meaning bold emphasis (isBold), optional per-meaning identification tip (tip),
 * and optional per-meaning mnemonic (mnemonic).
 */
export const JodoshiMeaningLines: React.FC<{
  meanings: JodoshiMeaningItem[];
  size?: 'sm' | 'md' | 'lg';
  showTips?: boolean;
  showMnemonics?: boolean;
  boldOnly?: boolean;
}> = ({ meanings, size = 'md', showTips = false, showMnemonics = true, boldOnly = false }) => {
  const boldFiltered = meanings.filter(m => m.isBold);
  const list = boldOnly && boldFiltered.length > 0 ? boldFiltered : meanings;

  const titleCls =
    size === 'lg'
      ? 'text-base sm:text-lg'
      : size === 'sm'
      ? 'text-xs sm:text-sm'
      : 'text-sm sm:text-base';
  const glossCls =
    size === 'lg'
      ? 'text-xs sm:text-sm'
      : size === 'sm'
      ? 'text-[11px] sm:text-xs'
      : 'text-xs sm:text-sm';

  return (
    <div className="space-y-1.5 text-left">
      {list.map((m, idx) => (
        <div
          key={idx}
          className={`leading-relaxed ${
            m.isBold
              ? 'px-2.5 py-1.5 rounded-lg border border-[var(--wa-season-accent)]/30 bg-[var(--wa-season-soft)]/75 dark:bg-[#3A2226]/70'
              : ''
          }`}
        >
          <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
            <span
              className={`inline-flex items-center justify-center min-w-[1.2rem] h-[1.2rem] px-1 rounded-sm text-[11px] font-bold mr-0.5 align-baseline ${
                m.isBold
                  ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6]'
                  : 'bg-[var(--wa-season-accent-deep)] dark:bg-[#6E3B42] text-[#FDFBF6]'
              }`}
            >
              {idx + 1}
            </span>
            <span
              className={`${titleCls} ${
                m.isBold
                  ? 'font-extrabold text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE]'
                  : 'font-bold text-[var(--wa-ink)]'
              }`}
            >
              {m.label}
            </span>
            {m.gloss && (
              <span
                className={`${glossCls} ${
                  m.isBold
                    ? 'font-semibold text-[var(--wa-ink)]'
                    : 'text-[var(--wa-ink-muted)]'
                }`}
              >
                （{m.gloss}）
              </span>
            )}
          </div>
          {showTips && m.tip && (
            <div className="text-[11px] text-[#3F6351] dark:text-[#8CCBA9] mt-1 leading-snug">
              <span className="font-bold">見分け方：</span>
              {m.tip}
            </div>
          )}
          {showMnemonics && m.mnemonic && (
            <div className="text-[11px] text-[#7A5324] dark:text-[#ECC884] bg-[#FBF4E6] dark:bg-[#312618] border border-[#E2CDA8] dark:border-[#554229] rounded-md px-2 py-0.5 mt-1 leading-snug">
              <span className="font-bold">覚え方：</span>
              {m.mnemonic}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
