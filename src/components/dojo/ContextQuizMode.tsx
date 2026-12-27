import React, { useState, useMemo, useRef } from 'react';
import {
  ScrollText,
  CheckCircle,
  XCircle,
  Trophy,
  RotateCcw,
  BookOpen,
} from 'lucide-react';
import { WordItem, TimerSettings } from '../../types';
import {
  playQuizPinponSound,
  playQuizBubuuSound,
  playHyoshigiSound,
  playDojoFanfareSound,
  playCardFlipSound,
} from '../../utils/audio';
import { recordLearningSession } from '../../utils/history';
import { triggerWaCutin } from '../../utils/cutin';
import { recordKarutaResult, recordWordHit, recordWordMiss } from '../../utils/gamification';
import { buildContextQuizDeck, getWordKnowledge } from '../../utils/wordKnowledge';
import { PartOfSpeechBadge } from '../PartOfSpeechBadge';
import { WordWithRelatedDisplay } from '../WordWithRelatedDisplay';
import { StampCelebrationOverlay, StampCelebrationData } from '../StampCelebrationOverlay';
import { QuizStageFrame } from './QuizStageFrame';

interface ContextQuizModeProps {
  words: WordItem[];
  allWords: WordItem[];
  settings: TimerSettings;
  onExitToHome: () => void;
  onBackToSelect?: () => void;
}

export const ContextQuizMode: React.FC<ContextQuizModeProps> = ({
  words,
  allWords,
  settings,
  onExitToHome,
  onBackToSelect,
}) => {
  const [deckSeed, setDeckSeed] = useState(1);
  const [index, setIndex] = useState(0);
  const [pickedIdx, setPickedIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [finished, setFinished] = useState(false);
  const [stamp, setStamp] = useState<StampCelebrationData | null>(null);

  const sessionStartRef = useRef<number>(Date.now());

  const deck = useMemo(
    () => buildContextQuizDeck(words, allWords, 10),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, allWords, deckSeed]
  );

  const currentQ = deck[index] || null;
  const currentKnowledge = useMemo(
    () => (currentQ ? getWordKnowledge(currentQ.target, allWords) : null),
    [currentQ, allWords]
  );

  const renderHighlightedExcerpt = (excerpt: string, targetForm: string) => {
    if (!targetForm) return excerpt;
    const idx = excerpt.indexOf(targetForm);
    if (idx < 0) return excerpt;
    return (
      <>
        <span>{excerpt.slice(0, idx)}</span>
        <mark className="px-1.5 py-0.5 rounded bg-[var(--wa-season-soft)] dark:bg-[#4A252B] text-[var(--wa-season-accent-deep)] dark:text-[#F6B4BC] font-bold underline decoration-[var(--wa-season-accent)] decoration-2 underline-offset-4">
          {targetForm}
        </mark>
        <span>{excerpt.slice(idx + targetForm.length)}</span>
      </>
    );
  };

  const handleSelect = (choiceIdx: number) => {
    if (pickedIdx !== null || !currentQ) return;
    setPickedIdx(choiceIdx);

    const chosen = currentQ.choices[choiceIdx];
    if (chosen?.isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setBestCombo(prev => Math.max(prev, nextCombo));
      setCorrectCount(c => c + 1);
      recordWordHit(currentQ.target.id);
      playQuizPinponSound(settings.soundVolume);

      if (nextCombo >= 3 && nextCombo % 3 === 0) {
        playHyoshigiSound(settings.soundVolume, 2);
        triggerWaCutin({
          sealText: nextCombo >= 6 ? '名読' : '見事',
          title: `${nextCombo}連続 文脈正解！`,
          subtitle: '古文の流れから意味をしっかり掴めています',
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
        setStamp({
          id: Date.now(),
          sealText: nextCombo >= 6 ? '名読' : '見事',
          label: `${nextCombo}連続 文脈正解！`,
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
      }
    } else {
      setCombo(0);
      recordWordMiss(currentQ.target.id);
      playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleNext = () => {
    playCardFlipSound(0.35);
    if (index + 1 >= deck.length) {
      setFinished(true);
      recordKarutaResult(correctCount, bestCombo);
      const elapsedSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000));
      recordLearningSession({
        durationSeconds: elapsedSec,
        wordsCount: deck.length,
        rangeStart: settings.rangeStart,
        rangeEnd: settings.rangeEnd,
        displayMode: settings.displayMode,
        completed: true,
      });
      if (correctCount >= Math.ceil(deck.length * 0.7)) {
        playDojoFanfareSound(settings.soundVolume);
        setStamp({
          id: Date.now(),
          sealText: '修了',
          label: '文脈クイズ 完了！',
          subLabel: `${correctCount}/${deck.length} 問正解`,
          tone: 'gold',
        });
      }
      return;
    }
    setIndex(i => i + 1);
    setPickedIdx(null);
  };

  const restart = () => {
    playCardFlipSound(0.4);
    setDeckSeed(s => s + 1);
    setIndex(0);
    setPickedIdx(null);
    setCorrectCount(0);
    setCombo(0);
    setBestCombo(0);
    setFinished(false);
    sessionStartRef.current = Date.now();
  };

  if (deck.length === 0) {
    return (
      <div className="w-full max-w-md wa-deck-card rounded-2xl p-7 text-center space-y-4 animate-tanzaku-unfold">
        <ScrollText className="w-10 h-10 text-[var(--wa-ink-muted)] mx-auto" />
        <h2 className="font-mincho text-lg font-bold text-[var(--wa-ink)]">
          文脈クイズを作成できる単語がありません
        </h2>
        <button
          type="button"
          onClick={onExitToHome}
          className="wa-tactile-cta wa-tactile-cta--enji min-h-[46px] px-6 py-2.5 text-xs cursor-pointer"
        >
          ホームへ戻る
        </button>
      </div>
    );
  }

  if (finished) {
    const rate = Math.round((correctCount / Math.max(1, deck.length)) * 100);
    return (
      <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-tanzaku-unfold">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
          <Trophy className="w-8 h-8" />
        </div>
        <div>
          <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">文脈クイズ 完了</h2>
          <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
            正答率 {rate}% ・ 最高 {bestCombo} 連勝
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
            <div className="text-[var(--wa-ink-muted)]">正解数</div>
            <div className="font-mono text-2xl font-bold text-[var(--wa-success)] tabular-nums mt-0.5">
              {correctCount} / {deck.length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
            <div className="text-[var(--wa-ink-muted)]">最高連勝</div>
            <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent)] tabular-nums mt-0.5">
              {bestCombo} 連勝
            </div>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={restart}
            className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>もう一度</span>
          </button>
          <button
            type="button"
            onClick={onExitToHome}
            className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs cursor-pointer"
          >
            ホームへ
          </button>
        </div>
      </div>
    );
  }

  const isAnswered = pickedIdx !== null;
  const isPickedCorrect = isAnswered && currentQ?.choices[pickedIdx]?.isCorrect;
  const progressPct = ((index + (isAnswered ? 1 : 0)) / Math.max(1, deck.length)) * 100;

  return (
    <>
      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />
      {currentQ && (
        <QuizStageFrame
          progressPct={progressPct}
          combo={combo}
          rightMeta={`${index + 1} / ${deck.length}`}
          onClose={onBackToSelect || onExitToHome}
          promptBadge={
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wa-season-accent)]">
              <ScrollText className="w-3.5 h-3.5" />
              <span>文脈クイズ ・ {currentQ.source}</span>
            </div>
          }
          promptTitle={`「${currentQ.targetForm}」の文脈に合う意味を選んでください`}
          footer={
            isAnswered ? (
              <div
                className={`rounded-2xl border p-4 space-y-3 animate-tanzaku-unfold ${
                  isPickedCorrect
                    ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)]'
                    : 'bg-[var(--wa-danger-bg)] border-[var(--wa-danger-border)]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {isPickedCorrect ? (
                    <CheckCircle className="w-5 h-5 text-[var(--wa-success)] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[var(--wa-danger)] shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0 space-y-1 text-xs">
                    <div
                      className={`font-mincho font-bold text-sm ${
                        isPickedCorrect
                          ? 'text-[var(--wa-success)]'
                          : 'text-[var(--wa-danger)]'
                      }`}
                    >
                      {isPickedCorrect ? '正解です！' : '正解を確認しましょう'}
                    </div>
                    {currentQ.fullTranslation && (
                      <p className="text-[var(--wa-ink)] leading-relaxed">
                        <span className="font-bold">現代語訳：</span>
                        {currentQ.fullTranslation}
                      </p>
                    )}
                    {currentKnowledge?.mnemonic && (
                      <p className="text-[var(--wa-ink-muted)] leading-relaxed">
                        <span className="font-bold">覚え方：</span>
                        {currentKnowledge.mnemonic}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  className={`w-full min-h-[48px] wa-tactile-cta text-sm cursor-pointer ${
                    isPickedCorrect ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                  }`}
                >
                  {index + 1 >= deck.length ? '結果を見る' : '次の一節へ'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled
                className="w-full min-h-[48px] wa-tactile-cta wa-tactile-cta--disabled text-sm"
              >
                選択肢をタップして回答
              </button>
            )
          }
        >
          {/* Stacked Card Prompt */}
          <div className="wa-deck-stack">
            <div
              key={`${currentQ.target.id}-${index}`}
              className={`wa-deck-card p-5 sm:p-6 space-y-3.5 ${
                isAnswered
                  ? isPickedCorrect
                    ? 'wa-deck-card--correct'
                    : 'wa-deck-card--wrong'
                  : 'wa-deck-card--enter'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--wa-ink-muted)]">
                <span className="inline-flex items-center gap-1 font-medium">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
                  <span>{currentQ.source}</span>
                </span>
                <div className="flex items-center gap-1.5 font-mono">
                  <span>No.{currentQ.target.id}</span>
                  {currentQ.target.partOfSpeech && (
                    <PartOfSpeechBadge partOfSpeech={currentQ.target.partOfSpeech} size="sm" />
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)]">
                <p className="font-mincho text-base sm:text-lg leading-loose text-[var(--wa-ink)]">
                  {renderHighlightedExcerpt(currentQ.excerpt, currentQ.targetForm)}
                </p>
              </div>

              {currentQ.target.relatedForms && currentQ.target.relatedForms.length > 0 && (
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)]/70 border border-[var(--wa-border-subtle)]">
                  <WordWithRelatedDisplay
                    word={currentQ.target}
                    showMeanings={isAnswered}
                    includeMeaningArea={isAnswered}
                    showNotes={false}
                    size="sm"
                    compactMeaning
                    centered
                  />
                </div>
              )}
            </div>
          </div>

          {/* Full-width Tactile Choice Rows */}
          <div className="space-y-2.5">
            {currentQ.choices.map((choice, cIdx) => {
              const isPicked = pickedIdx === cIdx;
              let stateClass = '';
              if (isAnswered) {
                if (choice.isCorrect) stateClass = 'wa-tactile-choice--correct font-bold';
                else if (isPicked) stateClass = 'wa-tactile-choice--wrong';
                else stateClass = 'wa-tactile-choice--dim';
              }

              return (
                <button
                  key={`${choice.text}-${cIdx}`}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleSelect(cIdx)}
                  className={`w-full min-h-[54px] px-4 py-3 wa-tactile-choice text-left text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${stateClass}`}
                >
                  <span className="leading-snug">{choice.text}</span>
                  {isAnswered && choice.isCorrect && (
                    <CheckCircle className="w-4 h-4 shrink-0 text-[var(--wa-success)]" />
                  )}
                  {isAnswered && !choice.isCorrect && isPicked && (
                    <XCircle className="w-4 h-4 shrink-0 text-[var(--wa-danger)]" />
                  )}
                </button>
              );
            })}
          </div>
        </QuizStageFrame>
      )}
    </>
  );
};
