import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Volume2,
  Star,
  CheckCircle,
  RotateCcw,
  Sparkles,
  Flame,
  Trophy,
  Layers,
  Home,
  BookOpen,
} from 'lucide-react';
import { WordItem, TimerSettings, getKobunPart } from '../types';
import { speakWord } from '../utils/audio';
import { recordLearningSession } from '../utils/history';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
} from '../utils/wordbook';
import { recordKarutaResult, recordFlashcardReviewed } from '../utils/gamification';
import { formatMeaningsPlain, parseMeaningEntries } from '../utils/meaning';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { UmeBlossomSvg } from './JapaneseDecorations';

export type DojoMode = 'quiz' | 'flashcard';

interface PracticeDojoScreenProps {
  words: WordItem[];
  allWords: WordItem[];
  settings: TimerSettings;
  initialMode: DojoMode;
  onExit: () => void;
}

interface QuizQuestion {
  target: WordItem;
  choices: Array<{
    wordId: number;
    meaningText: string;
    isCorrect: boolean;
  }>;
}

function getPlainMeaning(w: WordItem): string {
  const entries =
    w.meanings && w.meanings.length > 0 ? w.meanings : parseMeaningEntries(w.meaning || '');
  const plain = formatMeaningsPlain(entries);
  return plain || w.meaning || '（意味未入力）';
}

function buildQuizDeck(pool: WordItem[], allWords: WordItem[], count = 10): QuizQuestion[] {
  const validPool = pool.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  const distractorSource = allWords.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  if (validPool.length === 0 || distractorSource.length < 4) return [];

  const shuffled = [...validPool].sort(() => Math.random() - 0.5).slice(0, Math.min(count, validPool.length));

  return shuffled.map(target => {
    const targetMeaning = getPlainMeaning(target);
    const others = distractorSource
      .filter(w => w.id !== target.id && getPlainMeaning(w) !== targetMeaning)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const choices = [
      { wordId: target.id, meaningText: targetMeaning, isCorrect: true },
      ...others.map(o => ({
        wordId: o.id,
        meaningText: getPlainMeaning(o),
        isCorrect: false,
      })),
    ].sort(() => Math.random() - 0.5);

    return { target, choices };
  });
}

export const PracticeDojoScreen: React.FC<PracticeDojoScreenProps> = ({
  words,
  allWords,
  settings,
  initialMode,
  onExit,
}) => {
  const [mode, setMode] = useState<DojoMode>(initialMode);
  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());

  const sessionStartRef = useRef<number>(Date.now());
  const savedRef = useRef(false);

  // --- QUIZ STATE ---
  const [quizDeck, setQuizDeck] = useState<QuizQuestion[]>(() => buildQuizDeck(words, allWords, 10));
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [missedWords, setMissedWords] = useState<WordItem[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  // --- FLASHCARD STATE ---
  const [flashDeck, setFlashDeck] = useState<WordItem[]>(() => [...words]);
  const [flashIndex, setFlashIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [flashReviewIds, setFlashReviewIds] = useState<number[]>([]);
  const [flashMasteredSessionCount, setFlashMasteredSessionCount] = useState(0);
  const [flashFinished, setFlashFinished] = useState(false);

  const persistSession = useCallback(
    (wordsReviewed: number, completed: boolean) => {
      if (savedRef.current) return;
      const elapsedSec = Math.round((Date.now() - sessionStartRef.current) / 1000);
      if (elapsedSec < 2 || wordsReviewed <= 0) return;

      const ids = words.map(w => w.id);
      const minId = ids.length > 0 ? Math.min(...ids) : settings.rangeStart;
      const maxId = ids.length > 0 ? Math.max(...ids) : settings.rangeEnd;

      recordLearningSession({
        durationSeconds: elapsedSec,
        wordsCount: wordsReviewed,
        rangeStart: minId,
        rangeEnd: maxId,
        displayMode: 'word_and_timer',
        completed,
      });
      savedRef.current = true;
    },
    [words, settings.rangeStart, settings.rangeEnd]
  );

  const handleExit = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const reviewed = mode === 'quiz' ? quizIndex + (quizFinished ? 0 : 1) : flashIndex;
    persistSession(reviewed, mode === 'quiz' ? quizFinished : flashFinished);
    onExit();
  }, [mode, quizIndex, quizFinished, flashIndex, flashFinished, persistSession, onExit]);

  const restartQuiz = (customPool?: WordItem[]) => {
    const source = customPool && customPool.length > 0 ? customPool : words;
    setQuizDeck(buildQuizDeck(source, allWords, 10));
    setQuizIndex(0);
    setSelectedChoiceIdx(null);
    setCorrectCount(0);
    setCombo(0);
    setBestCombo(0);
    setMissedWords([]);
    setQuizFinished(false);
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  const restartFlashcards = (customDeck?: WordItem[]) => {
    setFlashDeck(customDeck && customDeck.length > 0 ? [...customDeck] : [...words]);
    setFlashIndex(0);
    setIsFlipped(false);
    setFlashReviewIds([]);
    setFlashMasteredSessionCount(0);
    setFlashFinished(false);
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id);
    setBookmarks(new Set(getWordBookmarks()));
    setMastered(new Set(getMasteredWords()));
  };

  const handleToggleMastered = (id: number) => {
    toggleWordMastered(id);
    setBookmarks(new Set(getWordBookmarks()));
    setMastered(new Set(getMasteredWords()));
  };

  // Trigger confetti on achievements
  const fireConfetti = useCallback((big = false) => {
    try {
      confetti({
        particleCount: big ? 80 : 32,
        spread: big ? 75 : 50,
        origin: { y: 0.65 },
        colors: ['#B83B2A', '#D96B78', '#1E3F5A', '#D97706', '#2F5D46'],
      });
    } catch {
      // ignore confetti issues
    }
  }, []);

  const currentQuestion = quizDeck[quizIndex] || null;

  useEffect(() => {
    if (mode === 'quiz' && !quizFinished && currentQuestion && settings.speechEnabled) {
      speakWord(
        currentQuestion.target.word,
        currentQuestion.target.reading || currentQuestion.target.word
      );
    }
  }, [mode, quizIndex, quizFinished, currentQuestion, settings.speechEnabled]);

  const handleSelectChoice = (idx: number) => {
    if (!currentQuestion || selectedChoiceIdx !== null) return;
    setSelectedChoiceIdx(idx);
    const picked = currentQuestion.choices[idx];
    if (picked.isCorrect) {
      const nextCombo = combo + 1;
      setCorrectCount(c => c + 1);
      setCombo(nextCombo);
      setBestCombo(b => Math.max(b, nextCombo));
      if (nextCombo === 5 || nextCombo === 10) {
        fireConfetti(false);
      }
    } else {
      setCombo(0);
      setMissedWords(prev => [...prev, currentQuestion.target]);
    }
  };

  const handleNextQuestion = () => {
    if (quizIndex + 1 < quizDeck.length) {
      setQuizIndex(i => i + 1);
      setSelectedChoiceIdx(null);
    } else {
      setQuizFinished(true);
      recordKarutaResult(correctCount, bestCombo);
      persistSession(quizDeck.length, true);
      if (correctCount >= Math.ceil(quizDeck.length * 0.7)) {
        fireConfetti(true);
      }
    }
  };

  const currentFlashWord = flashDeck[flashIndex] || null;

  const handleFlashJudge = (known: boolean) => {
    if (!currentFlashWord) return;
    if (known) {
      if (!mastered.has(currentFlashWord.id)) {
        handleToggleMastered(currentFlashWord.id);
      }
      setFlashMasteredSessionCount(c => c + 1);
    } else {
      if (!bookmarks.has(currentFlashWord.id)) {
        handleToggleBookmark(currentFlashWord.id);
      }
      setFlashReviewIds(prev => [...prev, currentFlashWord.id]);
    }

    if (flashIndex + 1 < flashDeck.length) {
      setIsFlipped(false);
      setTimeout(() => setFlashIndex(i => i + 1), 120);
    } else {
      setFlashFinished(true);
      recordFlashcardReviewed(flashDeck.length);
      persistSession(flashDeck.length, true);
      if (flashReviewIds.length === 0 && known) {
        fireConfetti(true);
      }
    }
  };

  const emptyState = useMemo(() => {
    if (mode === 'quiz' && quizDeck.length === 0) {
      return 'かるた四択を出題するには、意味が入力された単語が全体で4語以上必要です。';
    }
    if (mode === 'flashcard' && flashDeck.length === 0) {
      return 'めくり稽古を行う単語がありません。ホーム画面で範囲を確認してください。';
    }
    return null;
  }, [mode, quizDeck.length, flashDeck.length]);

  return (
    <div className="fixed inset-0 h-[100dvh] washi-canvas text-[#1F1B18] flex flex-col justify-between overflow-hidden select-none z-40">
      {/* Compact Header */}
      <header className="shrink-0 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 z-20">
        <button
          type="button"
          onClick={handleExit}
          className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1F1B18] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>ホーム</span>
        </button>

        {/* Mode Switcher */}
        <div className="inline-flex p-1 rounded-xl bg-[#EFE8D8] border border-[#DDD4C0]">
          <button
            type="button"
            onClick={() => setMode('quiz')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              mode === 'quiz'
                ? 'bg-[#B83B2A] text-[#FCF9F2] shadow-xs'
                : 'text-[#5C544B] hover:text-[#1F1B18]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>かるた四択</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('flashcard')}
            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              mode === 'flashcard'
                ? 'bg-[#1E3F5A] text-[#FCF9F2] shadow-xs'
                : 'text-[#5C544B] hover:text-[#1F1B18]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>めくり札</span>
          </button>
        </div>

        <div className="text-xs font-mono tabular-nums text-[#5C544B] shrink-0">
          {mode === 'quiz' && !quizFinished && quizDeck.length > 0 && (
            <span>
              {quizIndex + 1}/{quizDeck.length}
            </span>
          )}
          {mode === 'flashcard' && !flashFinished && flashDeck.length > 0 && (
            <span>
              {flashIndex + 1}/{flashDeck.length}
            </span>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {emptyState ? (
          <div className="w-full max-w-md wa-card rounded-2xl p-7 text-center space-y-4 animate-wa-rise">
            <BookOpen className="w-10 h-10 text-[#9E9382] mx-auto" />
            <h2 className="font-mincho text-lg font-bold text-[#1F1B18]">単語が不足しています</h2>
            <p className="text-xs text-[#5C544B] leading-relaxed">{emptyState}</p>
            <button
              type="button"
              onClick={handleExit}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#B83B2A] text-[#FCF9F2] text-xs font-bold cursor-pointer"
            >
              ホームへ戻る
            </button>
          </div>
        ) : mode === 'quiz' ? (
          quizFinished ? (
            /* QUIZ FINISHED SUMMARY */
            <div className="w-full max-w-md wa-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#B83B2A] text-[#FCF9F2] shadow-sm">
                <Trophy className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18]">
                  かるた道場 稽古完了
                </h2>
                <p className="text-xs text-[#5C544B] mt-1">
                  正答率 {Math.round((correctCount / Math.max(1, quizDeck.length)) * 100)}%
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[11px] text-[#5C544B]">正解数</div>
                  <div className="font-mono text-2xl font-bold text-[#2F5D46] mt-0.5 tabular-nums">
                    {correctCount} <span className="text-xs font-normal">/ {quizDeck.length}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[11px] text-[#5C544B]">最高連勝</div>
                  <div className="font-mono text-2xl font-bold text-[#B83B2A] mt-0.5 tabular-nums">
                    {bestCombo} <span className="text-xs font-normal">連勝</span>
                  </div>
                </div>
              </div>

              {missedWords.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#B83B2A]/30 text-left space-y-2">
                  <div className="text-xs font-bold text-[#8C2A1C]">
                    間違えた単語（{missedWords.length}語）
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {missedWords.map(mw => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => handleToggleBookmark(mw.id)}
                        className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer flex items-center gap-1 ${
                          bookmarks.has(mw.id)
                            ? 'bg-[#FEF3C7] border-[#B46914] text-[#92400E] font-semibold'
                            : 'bg-[#FCF9F2] border-[#CFC5B0] text-[#1F1B18]'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${bookmarks.has(mw.id) ? 'fill-[#B46914]' : ''}`} />
                        <span>{mw.word}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => restartQuiz(missedWords)}
                    className="w-full min-h-[38px] rounded-lg bg-[#B83B2A] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                  >
                    間違えた単語だけ再挑戦
                  </button>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => restartQuiz()}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-bold text-[#1F1B18] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一勝負</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#1F1B18] text-[#FCF9F2] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            /* ACTIVE QUIZ */
            currentQuestion && (
              <div className="w-full max-w-2xl flex flex-col gap-3 sm:gap-4 animate-wa-rise">
                {/* Score & Combo Bar */}
                <div className="flex items-center justify-between px-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#5C544B]">
                      正解 <strong className="text-[#2F5D46]">{correctCount}</strong>
                    </span>
                    {combo >= 2 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#FDF2F0] border border-[#B83B2A]/40 text-[#B83B2A] font-bold animate-wa-ume">
                        <Flame className="w-3.5 h-3.5 fill-current" />
                        <span>{combo}連勝</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#6B635B]">
                    No.{currentQuestion.target.id} ｜ {getKobunPart(currentQuestion.target.id)?.shortName}
                  </div>
                </div>

                {/* Question Card */}
                <div className="wa-card rounded-2xl p-5 sm:p-7 text-center space-y-2.5 relative">
                  <button
                    type="button"
                    onClick={() =>
                      speakWord(
                        currentQuestion.target.word,
                        currentQuestion.target.reading || currentQuestion.target.word
                      )
                    }
                    className="absolute top-3.5 right-3.5 min-h-[36px] min-w-[36px] p-2 rounded-lg bg-[#F5F0E6] border border-[#CFC5B0] text-[#1E3F5A] hover:bg-[#EFE8D8] cursor-pointer"
                    title="音声再生"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>

                  <div className="font-mincho text-3xl sm:text-4xl font-bold text-[#1F1B18] tracking-wide pt-1">
                    {currentQuestion.target.word}
                  </div>

                  {currentQuestion.target.kanji && (
                    <div className="text-xs sm:text-sm font-mincho text-[#5C544B]">
                      【{currentQuestion.target.kanji}】
                    </div>
                  )}

                  {(currentQuestion.target.partOfSpeech || currentQuestion.target.conjugation) && (
                    <div className="flex justify-center pt-0.5">
                      <PartOfSpeechBadge
                        partOfSpeech={currentQuestion.target.partOfSpeech}
                        conjugation={currentQuestion.target.conjugation}
                        size="sm"
                      />
                    </div>
                  )}
                </div>

                {/* 4 Karuta Choice Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {currentQuestion.choices.map((choice, idx) => {
                    const isAnswered = selectedChoiceIdx !== null;
                    const isPicked = selectedChoiceIdx === idx;
                    const labels = ['イ', 'ロ', 'ハ', 'ニ'];

                    let cardStyle =
                      'bg-[#FCF9F2] border-[#D4CBB8] hover:border-[#1E3F5A] hover:bg-[#F5F0E6] text-[#1F1B18]';
                    if (isAnswered) {
                      if (choice.isCorrect) {
                        cardStyle = 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F] ring-2 ring-[#2F5D46]/30';
                      } else if (isPicked && !choice.isCorrect) {
                        cardStyle = 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]';
                      } else {
                        cardStyle = 'bg-[#F5F0E6]/60 border-[#E5DEC9] text-[#8C8378] opacity-70';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectChoice(idx)}
                        className={`min-h-[60px] p-3.5 rounded-xl border text-left transition-all flex items-start gap-2.5 cursor-pointer disabled:cursor-default ${cardStyle}`}
                      >
                        <span className="w-6 h-6 rounded-md bg-[#EFE8D8] border border-[#CFC5B0] text-[11px] font-mincho font-bold text-[#1F1B18] flex items-center justify-center shrink-0 mt-0.5">
                          {labels[idx]}
                        </span>
                        <span className="text-xs sm:text-sm font-medium leading-snug break-words">
                          {choice.meaningText}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Instant Result Bar + Next */}
                {selectedChoiceIdx !== null && (
                  <div className="p-3.5 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8] flex flex-wrap items-center justify-between gap-2.5 animate-wa-rise">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mincho font-bold text-sm ${
                          currentQuestion.choices[selectedChoiceIdx].isCorrect
                            ? 'text-[#2F5D46]'
                            : 'text-[#B83B2A]'
                        }`}
                      >
                        {currentQuestion.choices[selectedChoiceIdx].isCorrect ? '◎ お見事！正解' : '✕ 惜しい！'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(currentQuestion.target.id)}
                        className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                          bookmarks.has(currentQuestion.target.id)
                            ? 'bg-[#FEF3C7] border-[#B46914] text-[#92400E]'
                            : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B]'
                        }`}
                      >
                        <Star
                          className={`w-3 h-3 ${
                            bookmarks.has(currentQuestion.target.id) ? 'fill-[#B46914]' : ''
                          }`}
                        />
                        <span>要復習</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                    >
                      {quizIndex + 1 < quizDeck.length ? '次の問題へ →' : '結果を見る →'}
                    </button>
                  </div>
                )}
              </div>
            )
          )
        ) : flashFinished ? (
          /* FLASHCARD FINISHED */
          <div className="w-full max-w-md wa-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
            <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#1E3F5A] text-[#FCF9F2] shadow-sm">
              <CheckCircle className="w-8 h-8" />
              <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
            </div>

            <div>
              <h2 className="font-mincho text-xl font-bold text-[#1F1B18]">めくり稽古 完了</h2>
              <p className="text-xs text-[#5C544B] mt-1">
                {flashDeck.length} 枚の札を確認しました。
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#2F5D46]/30">
                <div className="text-[11px] text-[#2F5D46]">覚えた札</div>
                <div className="font-mono text-2xl font-bold text-[#2F5D46] mt-0.5 tabular-nums">
                  {flashMasteredSessionCount} 枚
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#B46914]/30">
                <div className="text-[11px] text-[#92400E]">要復習の札</div>
                <div className="font-mono text-2xl font-bold text-[#92400E] mt-0.5 tabular-nums">
                  {flashReviewIds.length} 枚
                </div>
              </div>
            </div>

            {flashReviewIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const idSet = new Set(flashReviewIds);
                  restartFlashcards(words.filter(w => idSet.has(w.id)));
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold cursor-pointer"
              >
                要復習の {flashReviewIds.length} 枚だけをもう一度めくる
              </button>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => restartFlashcards()}
                className="flex-1 min-h-[44px] rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-bold text-[#1F1B18] cursor-pointer"
              >
                最初から
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="flex-1 min-h-[44px] rounded-xl bg-[#1F1B18] text-[#FCF9F2] text-xs font-bold cursor-pointer"
              >
                ホームへ
              </button>
            </div>
          </div>
        ) : (
          /* ACTIVE 3D FLIP FLASHCARD */
          currentFlashWord && (
            <div className="w-full max-w-lg flex flex-col gap-4 animate-wa-rise">
              <div className="flex items-center justify-between text-xs text-[#5C544B] px-1">
                <span className="font-mono font-semibold">
                  札 {flashIndex + 1} / {flashDeck.length}
                </span>
                <span>カードをタップして裏返す</span>
              </div>

              <div
                onClick={() => setIsFlipped(f => !f)}
                className="perspective-1000 w-full cursor-pointer"
              >
                <div
                  className={`relative w-full min-h-[290px] sm:min-h-[330px] transition-transform duration-500 transform-style-3d ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* FRONT */}
                  <div className="absolute inset-0 backface-hidden wa-card rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-between text-center">
                    <div className="w-full flex items-center justify-between text-xs text-[#6B635B] font-mono">
                      <span>
                        No.{currentFlashWord.id} ｜ {getKobunPart(currentFlashWord.id)?.shortName}
                      </span>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          speakWord(currentFlashWord.word, currentFlashWord.reading || currentFlashWord.word);
                        }}
                        className="min-h-[36px] min-w-[36px] p-2 rounded-lg bg-[#F5F0E6] border border-[#CFC5B0] text-[#1E3F5A] cursor-pointer"
                        title="読み上げ"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-2.5 py-4">
                      <div className="font-mincho text-4xl sm:text-5xl font-bold text-[#1F1B18]">
                        {currentFlashWord.word}
                      </div>
                      {currentFlashWord.kanji && (
                        <div className="text-sm font-mincho text-[#5C544B]">
                          【{currentFlashWord.kanji}】
                        </div>
                      )}
                      {(currentFlashWord.partOfSpeech || currentFlashWord.conjugation) && (
                        <div className="flex justify-center pt-1">
                          <PartOfSpeechBadge
                            partOfSpeech={currentFlashWord.partOfSpeech}
                            conjugation={currentFlashWord.conjugation}
                            size="md"
                          />
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-[#8C8378] font-mincho">
                      タップして意味を確認 ↻
                    </div>
                  </div>

                  {/* BACK */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 wa-card rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-between text-center overflow-y-auto">
                    <div className="w-full flex items-center justify-between pb-2 border-b border-[#E5DEC9] text-xs">
                      <span className="font-mincho font-bold text-[#1F1B18]">
                        {currentFlashWord.word}
                        {currentFlashWord.kanji ? `（${currentFlashWord.kanji}）` : ''}
                      </span>
                      <span className="font-mono text-[#6B635B]">No.{currentFlashWord.id}</span>
                    </div>

                    <div className="py-4 w-full flex flex-col items-center gap-3">
                      <MeaningDisplay
                        meaning={currentFlashWord.meaning}
                        meanings={currentFlashWord.meanings}
                        centered
                      />
                      {currentFlashWord.notes && (
                        <div className="text-xs text-[#5C544B] bg-[#F5F0E6] px-3 py-1.5 rounded-lg border border-[#E5DEC9]">
                          備考：{currentFlashWord.notes}
                        </div>
                      )}
                      {currentFlashWord.relatedForms && currentFlashWord.relatedForms.length > 0 && (
                        <div className="text-[11px] text-[#1E3F5A] bg-[#F5F0E6] px-3 py-1.5 rounded-lg border border-[#DDD4C0]">
                          {currentFlashWord.relatedForms
                            .map(r => `[${r.relationType}] ${r.word}`)
                            .join(' ／ ')}
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-[#8C8378]">下のボタンで記憶状況を記録</div>
                  </div>
                </div>
              </div>

              {/* Thumb-friendly Bottom Action Bar */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleFlashJudge(false)}
                  className="min-h-[52px] px-4 py-3 rounded-xl border border-[#B46914] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <Star className="w-4 h-4 fill-[#B46914]" />
                  <span>まだ・要復習</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFlashJudge(true)}
                  className="min-h-[52px] px-4 py-3 rounded-xl bg-[#2F5D46] hover:bg-[#234735] text-[#FCF9F2] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>覚えた！次へ</span>
                </button>
              </div>
            </div>
          )
        )}
      </main>
    </div>
  );
};
