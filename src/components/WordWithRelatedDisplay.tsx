import React from 'react';
import { Eye, Lightbulb } from 'lucide-react';
import { WordItem } from '../types';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';

interface WordWithRelatedDisplayProps {
  word: WordItem;
  showKanji?: boolean;
  showConjugation?: boolean;
  /** Whether meanings & notes should be displayed right now. Words themselves are ALWAYS visible side-by-side! */
  showMeanings?: boolean;
  /** Whether to render the meaning area at all (e.g., false in Karuta quiz prompt before answering) */
  includeMeaningArea?: boolean;
  showNotes?: boolean;
  /** Optional mnemonic to show under main word when meanings are visible */
  mnemonic?: string;
  boldOnly?: boolean;
  centered?: boolean;
  size?: 'lg' | 'md' | 'sm';
  compactMeaning?: boolean;
  /** Optional reveal action when showMeanings is false */
  onRevealMeanings?: () => void;
  revealPromptText?: string;
  /** Optional override slot below main word's meaning (e.g. WordKnowledgeCard) */
  mainExtraSlot?: React.ReactNode;
}

export const WordWithRelatedDisplay: React.FC<WordWithRelatedDisplayProps> = ({
  word,
  showKanji = true,
  showConjugation = true,
  showMeanings = true,
  includeMeaningArea = true,
  showNotes = true,
  mnemonic,
  boldOnly = false,
  centered = true,
  size = 'lg',
  compactMeaning = false,
  onRevealMeanings,
  revealPromptText = 'タップして意味を表示',
  mainExtraSlot,
}) => {
  const related = word.relatedForms || [];
  const hasRelated = related.length > 0;

  const wordTextClass =
    size === 'lg'
      ? hasRelated
        ? 'font-mincho text-2xl sm:text-3xl font-bold tracking-wide text-[#1F1B18] break-words max-w-full leading-tight'
        : 'font-mincho text-2xl sm:text-4xl font-bold tracking-wide text-[#1F1B18] break-words max-w-full leading-tight'
      : size === 'md'
      ? 'font-mincho text-xl sm:text-2xl font-bold tracking-tight text-[#1F1B18] break-words max-w-full leading-snug'
      : 'font-mincho text-base sm:text-lg font-bold tracking-tight text-[#1F1B18] break-words max-w-full leading-snug';

  const kanjiTextClass =
    size === 'lg'
      ? 'mt-0.5 text-xs sm:text-sm font-mincho text-[#5C544B] tracking-wider'
      : 'mt-0.5 text-xs font-mincho text-[#5C544B]';

  const badgeSize = size === 'lg' && !hasRelated ? 'md' : 'sm';

  if (!hasRelated) {
    return (
      <div className={`w-full flex flex-col ${centered ? 'items-center text-center' : 'items-start text-left'}`}>
        <div className={`py-1 flex flex-col ${centered ? 'items-center' : 'items-start'} justify-center w-full`}>
          <div className={wordTextClass}>{word.word}</div>
          {showKanji && word.kanji && <div className={kanjiTextClass}>【{word.kanji}】</div>}
          {showConjugation && (word.partOfSpeech || word.conjugation) && (
            <div className={`mt-1.5 flex ${centered ? 'justify-center' : 'justify-start'}`}>
              <PartOfSpeechBadge
                partOfSpeech={word.partOfSpeech}
                conjugation={word.conjugation}
                size={badgeSize}
              />
            </div>
          )}
        </div>

        {includeMeaningArea && (
          <div
            className={`w-full pt-2 mt-1.5 border-t border-[#E5DEC9] min-h-[2.25rem] flex flex-col ${
              centered ? 'items-center' : 'items-stretch'
            } justify-center gap-1.5`}
          >
            {showMeanings ? (
              <div className={`w-full flex flex-col ${centered ? 'items-center' : 'items-start'} gap-1.5 animate-tanzaku-unfold`}>
                <MeaningDisplay
                  meaning={word.meaning}
                  meanings={word.meanings}
                  compact={compactMeaning}
                  centered={centered}
                  boldOnly={boldOnly}
                />
                {showNotes && word.notes && (
                  <p className="text-[11px] text-[#6B635B] leading-snug max-w-lg">
                    備考：{word.notes}
                  </p>
                )}
                {showNotes && mnemonic && (
                  <div className="w-full max-w-lg px-2.5 py-1.5 rounded-lg bg-[#FEF8EC] dark:bg-[#2B2418] border border-[#E5DEC9] dark:border-[#4B3E2B] text-[11px] text-[#6B4A12] dark:text-[#EBB862] flex items-start gap-1.5 text-left leading-snug">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B46914] dark:text-[#EBB862]" />
                    <span>{mnemonic}</span>
                  </div>
                )}
                {mainExtraSlot}
              </div>
            ) : (
              <button
                type="button"
                onClick={onRevealMeanings}
                disabled={!onRevealMeanings}
                className="flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#F5F0E6] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-xs font-medium text-[#5C544B] hover:text-[#1F1B18] transition-colors cursor-pointer disabled:cursor-default"
              >
                <Eye className="w-3.5 h-3.5 text-[#B83B2A]" />
                <span>{revealPromptText}</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // Horizontal side-by-side columns: Main Word on the Left, Related / Derived Words on the Right with identical layout
  const totalCols = 1 + related.length;
  const colMinWidth =
    size === 'sm'
      ? '112px'
      : size === 'md'
      ? '125px'
      : totalCols >= 3
      ? '145px'
      : '135px';
  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `repeat(${totalCols}, minmax(${colMinWidth}, 1fr))`,
  };

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-auto">
      <div
        className="grid divide-x divide-[#D4CBB8] items-stretch w-full min-w-0"
        style={gridStyle}
      >
        {/* Column 1: Main Word */}
        <div
          className={`px-2.5 sm:px-3.5 py-1 flex flex-col ${
            centered ? 'items-center text-center' : 'items-start text-left'
          } justify-between min-w-0`}
        >
          <div className={`w-full flex flex-col ${centered ? 'items-center' : 'items-start'}`}>
            <span className="inline-block px-2 py-0.5 rounded bg-[#EFE8D8] border border-[#D4CBB8] text-[#5C544B] text-[10px] font-semibold tracking-wider mb-1">
              見出し語
            </span>
            <div className={wordTextClass}>{word.word}</div>
            {showKanji && word.kanji && <div className={kanjiTextClass}>【{word.kanji}】</div>}
            {showConjugation && (word.partOfSpeech || word.conjugation) && (
              <div className={`mt-1.5 flex ${centered ? 'justify-center' : 'justify-start'}`}>
                <PartOfSpeechBadge
                  partOfSpeech={word.partOfSpeech}
                  conjugation={word.conjugation}
                  size={badgeSize}
                />
              </div>
            )}
          </div>

          {includeMeaningArea && (
            <div
              className={`w-full pt-2 mt-2 border-t border-[#E5DEC9] flex flex-col ${
                centered ? 'items-center' : 'items-stretch'
              } gap-1.5 flex-1 justify-start`}
            >
              {showMeanings ? (
                <div className={`w-full flex flex-col ${centered ? 'items-center' : 'items-start'} gap-1.5 animate-tanzaku-unfold`}>
                  <MeaningDisplay
                    meaning={word.meaning}
                    meanings={word.meanings}
                    compact={compactMeaning}
                    centered={centered}
                    boldOnly={boldOnly}
                  />
                  {showNotes && word.notes && (
                    <p className="text-[11px] text-[#6B635B] leading-snug">
                      備考：{word.notes}
                    </p>
                  )}
                  {showNotes && mnemonic && (
                    <div className="w-full px-2 py-1.5 rounded-lg bg-[#FEF8EC] dark:bg-[#2B2418] border border-[#E5DEC9] dark:border-[#4B3E2B] text-[11px] text-[#6B4A12] dark:text-[#EBB862] flex items-start gap-1 text-left leading-snug">
                      <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#B46914] dark:text-[#EBB862]" />
                      <span>{mnemonic}</span>
                    </div>
                  )}
                  {mainExtraSlot}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onRevealMeanings}
                  disabled={!onRevealMeanings}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F5F0E6] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-[11px] font-medium text-[#5C544B] hover:text-[#1F1B18] transition-colors cursor-pointer disabled:cursor-default"
                >
                  <Eye className="w-3.5 h-3.5 text-[#B83B2A] shrink-0" />
                  <span className="truncate">{revealPromptText}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Columns 2..N: Related / Derived Words in Exact Same Layout */}
        {related.map((rel, rIdx) => (
          <div
            key={rIdx}
            className={`px-2.5 sm:px-3.5 py-1 flex flex-col ${
              centered ? 'items-center text-center' : 'items-start text-left'
            } justify-between min-w-0`}
          >
            <div className={`w-full flex flex-col ${centered ? 'items-center' : 'items-start'}`}>
              <span className="inline-block px-2 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-semibold tracking-wider mb-1">
                {rel.relationType || '関連語'}
              </span>
              <div className={wordTextClass}>{rel.word}</div>
              {showKanji && rel.kanji && <div className={kanjiTextClass}>【{rel.kanji}】</div>}
              {showConjugation && (rel.partOfSpeech || rel.conjugation) && (
                <div className={`mt-1.5 flex ${centered ? 'justify-center' : 'justify-start'}`}>
                  <PartOfSpeechBadge
                    partOfSpeech={rel.partOfSpeech}
                    conjugation={rel.conjugation}
                    size={badgeSize}
                  />
                </div>
              )}
            </div>

            {includeMeaningArea && (
              <div
                className={`w-full pt-2 mt-2 border-t border-[#E5DEC9] flex flex-col ${
                  centered ? 'items-center' : 'items-stretch'
                } gap-1.5 flex-1 justify-start`}
              >
                {showMeanings ? (
                  <div className={`w-full flex flex-col ${centered ? 'items-center' : 'items-start'} gap-1.5 animate-tanzaku-unfold`}>
                    <MeaningDisplay
                      meaning=""
                      meanings={rel.meanings}
                      compact={compactMeaning}
                      centered={centered}
                      boldOnly={boldOnly}
                    />
                    {showNotes && rel.notes && (
                      <p className="text-[11px] text-[#6B635B] leading-snug">
                        備考：{rel.notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onRevealMeanings}
                    disabled={!onRevealMeanings}
                    className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#F5F0E6] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-[11px] font-medium text-[#5C544B] hover:text-[#1F1B18] transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#B83B2A] shrink-0" />
                    <span className="truncate">{revealPromptText}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
