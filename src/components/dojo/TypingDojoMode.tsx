import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Keyboard,
  Lightbulb,
  Send,
  SkipForward,
  CheckCircle,
  XCircle,
  Trophy,
  RotateCcw,
} from 'lucide-react';
import { WordItem, TimerSettings, getKobunPart } from '../../types';
import {
  playQuizPinponSound,
  playQuizBubuuSound,
  playHyoshigiSound,
  playDojoFanfareSound,
  playCardFlipSound,
} from '../../utils/audio';
import { recordLearningSession } from '../../utils/history';
import { triggerWaCutin } from '../../utils/cutin';
import {
  recordKarutaResult,
  recordWordHit,
  recordWordMiss,
} from '../../utils/gamification';
import { getWordKnowledge, judgeTypingAnswer } from '../../utils/wordKnowledge';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../../utils/meaning';
import { PartOfSpeechBadge } from '../PartOfSpeechBadge';
import { MeaningDisplay } from '../MeaningDisplay';
import { WordWithRelatedDisplay } from '../WordWithRelatedDisplay';
import { StampCelebrationOverlay, StampCelebrationData } from '../StampCelebrationOverlay';
import { QuizStageFrame } from './QuizStageFrame';

interface TypingDojoModeProps {
  words: WordItem[];
  allWords: WordItem[];
  settings: TimerSettings;
  onExitToHome: () => void;
  onBackToSelect?: () => void;
}

export const TypingDojoMode: React.FC<TypingDojoModeProps> = ({
  words,
  allWords,
  settings,
  onExitToHome,
  onBackToSelect,
}) => {
  const [targetKind, setTargetKind] = useState<'meaning' | 'reading'>('meaning');
  const [deckSeed, setDeckSeed] = useState(1);
  const [index, setIndex] = useState(0);
  const [userInput, setUserInput] = useState('');
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [judged, setJudged] = useState<{
    isCorrect: boolean;
    matchedExample: string;
    skipped?: boolean;
  } | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [finished, setFinished] = useState(false);
  const [stamp, setStamp] = useState<StampCelebrationData | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const sessionStartRef = useRef<number>(Date.now());

  const deck = useMemo(() => {
    const valid = words.filter(w => {
      const m = formatMeaningsPlain(w.meanings || []) || stripMeaningMarkers(w.meaning || '');
      return Boolean(w.word && m);
    });
    const shuffled = [...valid].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(10, shuffled.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [words, deckSeed, targetKind]);

  const currentWord = deck[index] || null;
  const knowledge = useMemo(
    () => (currentWord ? getWordKnowledge(currentWord, allWords) : null),
    [currentWord, allWords]
  );

  useEffect(() => {
    if (!judged && !finished) {
      inputRef.current?.focus();
    }
  }, [index, judged, finished, targetKind]);

  const firstCleanMeaning = useMemo(() => {
    if (!currentWord) return '';
    const entries =
      currentWord.meanings && currentWord.meanings.length > 0
        ? currentWord.meanings
        : parseMeaningEntries(currentWord.meaning || '');
    const first = entries.map(e => stripMeaningMarkers(e.text)).find(Boolean);
    return first || stripMeaningMarkers(currentWord.meaning || '');
  }, [currentWord]);

  const firstCharHint = useMemo(() => {
    if (!currentWord) return '';
    if (targetKind === 'reading') {
      const w = currentWord.word.trim();
      return `最初の文字：「${w.slice(0, Math.min(2, w.length))}…」 （全${w.length}文字）`;
    }
    return `ヒント頭文字：「${firstCleanMeaning.slice(0, Math.min(2, firstCleanMeaning.length))}…」`;
  }, [currentWord, targetKind, firstCleanMeaning]);

  const resetSession = (nextKind?: 'meaning' | 'reading') => {
    if (nextKind) setTargetKind(nextKind);
    playCardFlipSound(0.4);
    setDeckSeed(s => s + 1);
    setIndex(0);
    setUserInput('');
    setHintLevel(0);
    setJudged(null);
    setCorrectCount(0);
    setCombo(0);
    setBestCombo(0);
    setFinished(false);
    sessionStartRef.current = Date.now();
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentWord || judged) return;
    if (!userInput.trim()) return;

    const result = judgeTypingAnswer(userInput, currentWord, targetKind);
    setJudged(result);

    if (result.isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setBestCombo(prev => Math.max(prev, nextCombo));
      setCorrectCount(c => c + 1);
      recordWordHit(currentWord.id);
      playQuizPinponSound(settings.soundVolume);

      if (nextCombo >= 3 && nextCombo % 3 === 0) {
        playHyoshigiSound(settings.soundVolume, 2);
        triggerWaCutin({
          sealText: nextCombo >= 6 ? '神技' : '達筆',
          title: `${nextCombo}連続 記述正解！`,
          subtitle: '正確に言葉の意味・読みを捉えています',
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
        setStamp({
          id: Date.now(),
          sealText: nextCombo >= 6 ? '神技' : 'あっぱれ',
          label: `${nextCombo}連続記述正解！`,
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
      }
    } else {
      setCombo(0);
      recordWordMiss(currentWord.id);
      playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleSkip = () => {
    if (!currentWord || judged) return;
    setCombo(0);
    recordWordMiss(currentWord.id);
    playQuizBubuuSound(settings.soundVolume);
    setJudged({
      isCorrect: false,
      matchedExample: targetKind === 'reading' ? currentWord.word : firstCleanMeaning,
      skipped: true,
    });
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
          sealText: '見事',
          label: 'タイピング練習 完了！',
          subLabel: `${correctCount}/${deck.length} 問正解`,
          tone: 'gold',
        });
      }
      return;
    }
    setIndex(i => i + 1);
    setUserInput('');
    setHintLevel(0);
    setJudged(null);
  };

  if (deck.length === 0) {
    return (
      <div className="w-full max-w-md wa-deck-card rounded-2xl p-7 text-center space-y-4 animate-tanzaku-unfold">
        <Keyboard className="w-10 h-10 text-[var(--wa-ink-muted)] mx-auto" />
        <h2 className="font-mincho text-lg font-bold text-[var(--wa-ink)]">
          出題できる単語が不足しています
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
          <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">
            記述・タイピング練習 完了
          </h2>
          <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
            正答率 {rate}% ・ 最高 {bestCombo} 連続正解
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
            <div className="text-[11px] text-[var(--wa-ink-muted)]">正解数</div>
            <div className="font-mono text-2xl font-bold text-[var(--wa-success)] tabular-nums mt-0.5">
              {correctCount} / {deck.length}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
            <div className="text-[11px] text-[var(--wa-ink-muted)]">最高連勝</div>
            <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent)] tabular-nums mt-0.5">
              {bestCombo} 連勝
            </div>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => resetSession()}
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

  const progressPct = ((index + (judged ? 1 : 0)) / Math.max(1, deck.length)) * 100;

  return (
    <>
      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />
      {currentWord && (
        <QuizStageFrame
          progressPct={progressPct}
          combo={combo}
          rightMeta={`${index + 1} / ${deck.length}`}
          onClose={onBackToSelect || onExitToHome}
          maxWidthClass={currentWord.relatedForms?.length ? 'max-w-2xl' : 'max-w-xl'}
          promptBadge={
            <div className="inline-grid grid-cols-2 p-1 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] mb-1">
              <button
                type="button"
                onClick={() => resetSession('meaning')}
                className={`min-h-[34px] px-3.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  targetKind === 'meaning'
                    ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                意味を入力
              </button>
              <button
                type="button"
                onClick={() => resetSession('reading')}
                className={`min-h-[34px] px-3.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  targetKind === 'reading'
                    ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                古語を入力
              </button>
            </div>
          }
          promptTitle={
            targetKind === 'meaning'
              ? 'この古文単語の意味を入力してください'
              : 'この意味に合う古文単語を入力してください'
          }
          footer={
            judged ? (
              <div
                className={`rounded-2xl border p-4 space-y-3 animate-tanzaku-unfold ${
                  judged.isCorrect
                    ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)]'
                    : 'bg-[var(--wa-danger-bg)] border-[var(--wa-danger-border)]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {judged.isCorrect ? (
                    <CheckCircle className="w-5 h-5 text-[var(--wa-success)] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[var(--wa-danger)] shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-2 text-xs sm:text-sm flex-1 min-w-0">
                    <div
                      className={`font-mincho font-bold ${
                        judged.isCorrect
                          ? 'text-[var(--wa-success)]'
                          : 'text-[var(--wa-danger)]'
                      }`}
                    >
                      {judged.isCorrect
                        ? `正解！「${judged.matchedExample}」`
                        : judged.skipped
                        ? '模範解答を確認しましょう'
                        : `惜しい！（入力：「${userInput}」）`}
                    </div>
                    <WordWithRelatedDisplay
                      word={currentWord}
                      showMeanings
                      includeMeaningArea
                      showNotes
                      mnemonic={knowledge?.mnemonic}
                      centered={false}
                      size="md"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleNext}
                  className={`w-full min-h-[48px] wa-tactile-cta text-sm cursor-pointer ${
                    judged.isCorrect ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                  }`}
                >
                  {index + 1 >= deck.length ? '結果を見る' : '次の問題へ'}
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 shadow-xs">
                <button
                  type="button"
                  onClick={() => setHintLevel(h => (h < 2 ? ((h + 1) as 1 | 2) : h))}
                  disabled={hintLevel >= 2}
                  className="wa-tactile-choice min-h-[44px] px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 shrink-0 whitespace-nowrap"
                >
                  <Lightbulb className="w-4 h-4 text-[var(--wa-season-accent)]" />
                  <span>{hintLevel === 0 ? 'ヒント' : hintLevel === 1 ? 'さらに' : '済'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="wa-tactile-choice min-h-[44px] px-3.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <SkipForward className="w-4 h-4 text-[var(--wa-ink-muted)]" />
                  <span>答えを見る</span>
                </button>
                <button
                  type="button"
                  disabled={!userInput.trim()}
                  onClick={() => handleSubmit()}
                  className="flex-1 min-w-[140px] min-h-[44px] wa-tactile-cta wa-tactile-cta--enji text-sm flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>判定する</span>
                </button>
              </div>
            )
          }
        >
          {/* Stacked Prompt Card */}
          <div className="wa-deck-stack">
            <div
              key={`${currentWord.id}-${index}-${targetKind}`}
              className={`wa-deck-card p-5 sm:p-7 space-y-4 ${
                judged
                  ? judged.isCorrect
                    ? 'wa-deck-card--correct'
                    : 'wa-deck-card--wrong'
                  : 'wa-deck-card--enter'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--wa-ink-muted)] font-mono">
                <span>
                  No.{currentWord.id} ・ {getKobunPart(currentWord.id)?.shortName}
                </span>
                {targetKind === 'reading' && (currentWord.partOfSpeech || currentWord.conjugation) && (
                  <PartOfSpeechBadge
                    partOfSpeech={currentWord.partOfSpeech}
                    conjugation={currentWord.conjugation}
                    size="sm"
                  />
                )}
              </div>

              <div className="text-center py-2">
                {targetKind === 'meaning' ? (
                  <WordWithRelatedDisplay
                    word={currentWord}
                    includeMeaningArea={false}
                    size="lg"
                    centered
                  />
                ) : currentWord.relatedForms && currentWord.relatedForms.length > 0 ? (
                  <div className="w-full overflow-x-auto rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] p-3">
                    <div
                      className="grid divide-x divide-[var(--wa-border)] items-stretch"
                      style={{
                        gridTemplateColumns: `repeat(${1 + currentWord.relatedForms.length}, minmax(150px, 1fr))`,
                      }}
                    >
                      <div className="px-2.5 flex flex-col items-center gap-1.5">
                        <span className="inline-block px-2 py-0.5 rounded bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink-muted)] text-[10px] font-semibold">
                          見出し語
                        </span>
                        <MeaningDisplay
                          meaning={currentWord.meaning}
                          meanings={currentWord.meanings}
                          centered
                        />
                      </div>
                      {currentWord.relatedForms.map((rel, rIdx) => (
                        <div key={rIdx} className="px-2.5 flex flex-col items-center gap-1.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-[var(--wa-season-accent)] text-[#FDFBF6] text-[10px] font-semibold">
                            {rel.relationType || '関連語'}
                          </span>
                          <MeaningDisplay meaning="" meanings={rel.meanings} centered />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                    <MeaningDisplay
                      meaning={currentWord.meaning}
                      meanings={currentWord.meanings}
                      centered
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Progressive Hint Box */}
          {hintLevel > 0 && !judged && (
            <div className="p-3.5 rounded-xl bg-[var(--wa-warning-bg)] border border-[var(--wa-warning-border)] text-xs text-[var(--wa-warning)] space-y-1 animate-tanzaku-unfold">
              <div className="font-bold flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5" />
                <span>ヒント {hintLevel}</span>
              </div>
              <p className="text-[var(--wa-ink)]">{firstCharHint}</p>
              {hintLevel >= 2 && knowledge?.mnemonic && (
                <p className="text-[11px] text-[var(--wa-ink-muted)]">覚え方：{knowledge.mnemonic}</p>
              )}
            </div>
          )}

          {/* Input Box */}
          {!judged && (
            <form onSubmit={handleSubmit}>
              <input
                ref={inputRef}
                type="text"
                value={userInput}
                onChange={e => setUserInput(e.target.value)}
                placeholder={
                  targetKind === 'meaning'
                    ? '現代語訳を入力（例：しみじみと趣深い）'
                    : '古文単語を入力（例：あはれ / をかし）'
                }
                autoComplete="off"
                autoCorrect="off"
                className="w-full min-h-[52px] px-4 py-3 rounded-xl border-2 border-[var(--wa-border)] bg-[var(--wa-surface)] text-sm sm:text-base font-medium text-[var(--wa-ink)] placeholder:text-[var(--wa-ink-muted)]/60 focus:outline-none focus:border-[var(--wa-season-accent)] shadow-xs"
              />
            </form>
          )}
        </QuizStageFrame>
      )}
    </>
  );
};
