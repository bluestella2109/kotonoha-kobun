import React from 'react';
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
 * Renders a conjugation cell vertically.
 * When separated by '/', the LEFT of '/' renders vertically on the RIGHT half,
 * and the RIGHT of '/' renders vertically on the LEFT half.
 * Empty sides keep their 50% column track completely blank without collapsing.
 */
export const VerticalConjugationCell: React.FC<{
  value: string;
  compact?: boolean;
}> = ({ value, compact = false }) => {
  const hasSlash = value.includes('/');
  if (!hasSlash) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <span
          className={`wa-vertical-rl font-mincho font-semibold leading-none tracking-wide ${
            compact ? 'text-xs sm:text-sm' : 'text-[13px] sm:text-sm'
          }`}
        >
          {value}
        </span>
      </div>
    );
  }

  const slashIdx = value.indexOf('/');
  const leftOfSlash = value.slice(0, slashIdx).trim(); // Visually placed on RIGHT
  const rightOfSlash = value.slice(slashIdx + 1).trim(); // Visually placed on LEFT

  return (
    <div className="wa-jodoshi-split-grid w-full h-full items-center gap-0.5">
      <div className="flex items-center justify-center min-h-[2.4rem] min-w-[1.1rem]">
        {rightOfSlash ? (
          <span
            className={`wa-vertical-rl font-mincho font-semibold leading-none tracking-tight ${
              compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-[13px]'
            }`}
          >
            {rightOfSlash}
          </span>
        ) : (
          <span className="invisible select-none text-xs" aria-hidden="true">
            あ
          </span>
        )}
      </div>

      <div className="flex items-center justify-center min-h-[2.4rem] min-w-[1.1rem]">
        {leftOfSlash ? (
          <span
            className={`wa-vertical-rl font-mincho font-semibold leading-none tracking-tight ${
              compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-[13px]'
            }`}
          >
            {leftOfSlash}
          </span>
        ) : (
          <span className="invisible select-none text-xs" aria-hidden="true">
            あ
          </span>
        )}
      </div>
    </div>
  );
};

/**
 * Detail conjugation table ordered LEFT-TO-RIGHT:
 * 基本形 → 未然形 → 連用形 → 終止形 → 連体形 → 已然形 → 命令形
 */
export const HorizontalConjugationTable: React.FC<{
  entry: JodoshiEntry;
  compact?: boolean;
}> = ({ entry, compact = false }) => {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-center text-xs">
        <thead>
          <tr>
            <th className="border border-[#BFB5A2] wa-jodoshi-rose py-1.5 px-2 font-mincho font-bold whitespace-nowrap">
              基本形
            </th>
            {CONJUGATION_ROWS.map(r => (
              <th
                key={r.key}
                className="border border-[#BFB5A2] bg-[#EAE2D0] dark:bg-[#2B241C] py-1.5 px-2 font-mincho font-bold whitespace-nowrap"
              >
                {r.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td
              className={`border border-[#BFB5A2] wa-jodoshi-rose p-2 align-middle ${
                compact ? 'h-14' : 'h-16'
              }`}
            >
              <VerticalConjugationCell value={entry.word} compact={compact} />
            </td>
            {CONJUGATION_ROWS.map(r => (
              <td
                key={r.key}
                className={`border border-[#BFB5A2] bg-[#FCF9F2] p-2 align-middle ${
                  compact ? 'h-14' : 'h-16'
                }`}
              >
                <VerticalConjugationCell value={entry.conjugations[r.key]} compact={compact} />
              </td>
            ))}
          </tr>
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
 * Renders every meaning strictly one per line with slightly larger legible typography.
 */
export const JodoshiMeaningLines: React.FC<{
  meanings: JodoshiMeaningItem[];
  size?: 'sm' | 'md' | 'lg';
}> = ({ meanings, size = 'md' }) => {
  const titleCls =
    size === 'lg'
      ? 'text-base sm:text-lg font-bold'
      : size === 'sm'
      ? 'text-xs sm:text-sm font-bold'
      : 'text-sm sm:text-base font-bold';
  const glossCls =
    size === 'lg'
      ? 'text-xs sm:text-sm'
      : size === 'sm'
      ? 'text-[11px] sm:text-xs'
      : 'text-xs sm:text-sm';

  return (
    <div className="space-y-1.5 text-left">
      {meanings.map((m, idx) => (
        <div key={idx} className="leading-relaxed">
          <span className={`${titleCls} text-[#8C2A1C]`}>
            {m.number}
            {m.label}
          </span>
          {m.gloss && (
            <span className={`${glossCls} text-[#5C544B] ml-1`}>（{m.gloss}）</span>
          )}
        </div>
      ))}
    </div>
  );
};
