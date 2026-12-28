import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Star,
  CheckCircle,
  RotateCcw,
  Sparkles,
  Flame,
  Trophy,
  Layers,
  Home,
  BookOpen,
  Zap,
  Grid2x2,
  Timer as TimerIcon,
  Highlighter,
  ArrowRightLeft,
  ListChecks,
  Keyboard,
  Swords,
  ScrollText,
  Utensils,
  Menu,
} from 'lucide-react';
import { WordItem, TimerSettings, getKobunPart } from '../types';
import {
  playAlertSound,
  playQuizPinponSound,
  playQuizBubuuSound,
  playHyoshigiSound,
  playCardFlipSound,
} from '../utils/audio';
import { recordLearningSession } from '../utils/history';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
} from '../utils/wordbook';
import {
  getGamificationStats,
  recordKarutaResult,
  recordFlashcardReviewed,
  recordTimeAttackScore,
  recordMemoryClear,
  recordWordMiss,
  recordWordHit,
} from '../utils/gamification';
import {
  formatMeaningsPlain,
  parseMeaningEntries,
  stripMeaningMarkers,
  getResolvedMeanings,
  hasBoldMeaning,
  getBoldOnlyPlainMeaning,
} from '../utils/meaning';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { WordWithRelatedDisplay } from './WordWithRelatedDisplay';
import { getWordKnowledge } from '../utils/wordKnowledge';
import { UmeBlossomSvg } from './JapaneseDecorations';
import { SiteLogo } from './SiteLogo';
import { StampCelebrationOverlay, StampCelebrationData } from './StampCelebrationOverlay';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { TypingDojoMode } from './dojo/TypingDojoMode';
import { BossBattleMode } from './dojo/BossBattleMode';
import { ContextQuizMode } from './dojo/ContextQuizMode';
import { SushidaDojoMode } from './dojo/SushidaDojoMode';
import { QuizStageFrame } from './dojo/QuizStageFrame';
import { triggerWaCutin } from '../utils/cutin';

export type DojoMode =
  | 'select'
  | 'sushida'
  | 'quiz'
  | 'bold_quiz'
  | 'reverse_quiz'
  | 'polysemy_quiz'
  | 'typing'
  | 'boss_battle'
  | 'context_quiz'
  | 'timeattack'
  | 'memory'
  | 'flashcard';

interface PracticeDojoScreenProps {
  words: WordItem[];
  allWords: WordItem[];
  settings: TimerSettings;
  initialMode: DojoMode;
  isCustomFocus?: boolean;
  onExit: () => void;
  onToggleMenu?: () => void;
}

interface QuizQuestion {
  target: WordItem;
  choices: Array<{
    wordId: number;
    meaningText: string;
    isCorrect: boolean;
  }>;
}

interface ReverseQuizQuestion {
  target: WordItem;
  choices: Array<{
    wordId: number;
    wordText: string;
    kanjiText: string;
    relatedForms?: WordItem['relatedForms'];
    isCorrect: boolean;
  }>;
}

interface PolysemyOption {
  uid: string;
  text: string;
  isTrue: boolean;
}

interface PolysemyQuestion {
  target: WordItem;
  trueCount: number;
  options: PolysemyOption[];
}

interface MemoryCard {
  uid: string;
  wordId: number;
  kind: 'word' | 'meaning';
  text: string;
  subText?: string;
  wordItem: WordItem;
}

function getPlainMeaning(w: WordItem): string {
  const entries =
    w.meanings && w.meanings.length > 0 ? w.meanings : parseMeaningEntries(w.meaning || '');
  const plain = formatMeaningsPlain(entries);
  return plain || stripMeaningMarkers(w.meaning || '') || '（意味未入力）';
}

function buildQuizDeck(pool: WordItem[], allWords: WordItem[], count = 10): QuizQuestion[] {
  const validPool = pool.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  const distractorSource = allWords.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  if (validPool.length === 0 || distractorSource.length < 4) return [];

  const shuffled = [...validPool]
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.min(count, validPool.length));

  return shuffled.map(target => buildSingleQuestion(target, distractorSource));
}

function buildSingleQuestion(target: WordItem, distractorSource: WordItem[]): QuizQuestion {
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
}

function buildBoldQuizDeck(pool: WordItem[], allWords: WordItem[], count = 10): QuizQuestion[] {
  const rangeBold = pool.filter(w => w.word && hasBoldMeaning(w));
  const allBold = allWords.filter(w => w.word && hasBoldMeaning(w));
  const validPool = rangeBold.length > 0 ? rangeBold : allBold;
  const allWithMeaning = allWords.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  if (validPool.length === 0 || allWithMeaning.length < 4) return [];

  const shuffled = [...validPool]
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.min(count, validPool.length));

  return shuffled.map(target => {
    const targetBoldMeaning = getBoldOnlyPlainMeaning(target);
    const boldDistractors = allBold
      .filter(w => w.id !== target.id && getBoldOnlyPlainMeaning(w) !== targetBoldMeaning)
      .sort(() => Math.random() - 0.5);

    const extraDistractors = allWithMeaning
      .filter(
        w =>
          w.id !== target.id &&
          !boldDistractors.some(b => b.id === w.id) &&
          getPlainMeaning(w) !== targetBoldMeaning
      )
      .sort(() => Math.random() - 0.5);

    const combinedOthers = [...boldDistractors, ...extraDistractors].slice(0, 3);
    const choices = [
      { wordId: target.id, meaningText: targetBoldMeaning, isCorrect: true },
      ...combinedOthers.map(o => ({
        wordId: o.id,
        meaningText: hasBoldMeaning(o) ? getBoldOnlyPlainMeaning(o) : getPlainMeaning(o),
        isCorrect: false,
      })),
    ].sort(() => Math.random() - 0.5);

    return { target, choices };
  });
}

function buildReverseQuizDeck(
  pool: WordItem[],
  allWords: WordItem[],
  count = 10
): ReverseQuizQuestion[] {
  const validPool = pool.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  const distractorSource = allWords.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  if (validPool.length === 0 || distractorSource.length < 4) return [];

  const shuffled = [...validPool]
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.min(count, validPool.length));

  return shuffled.map(target => {
    const others = distractorSource
      .filter(w => w.id !== target.id && w.word !== target.word)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const choices = [
      {
        wordId: target.id,
        wordText: target.word,
        kanjiText: target.kanji || '',
        relatedForms: target.relatedForms,
        isCorrect: true,
      },
      ...others.map(o => ({
        wordId: o.id,
        wordText: o.word,
        kanjiText: o.kanji || '',
        relatedForms: o.relatedForms,
        isCorrect: false,
      })),
    ].sort(() => Math.random() - 0.5);

    return { target, choices };
  });
}

function buildPolysemyQuizDeck(
  pool: WordItem[],
  allWords: WordItem[],
  count = 8
): PolysemyQuestion[] {
  const rangePoly = pool.filter(w => w.word && getResolvedMeanings(w).length >= 2);
  const allPoly = allWords.filter(w => w.word && getResolvedMeanings(w).length >= 2);
  const validPool = rangePoly.length > 0 ? rangePoly : allPoly;
  if (validPool.length === 0) return [];

  const shuffled = [...validPool]
    .sort(() => Math.random() - 0.5)
    .slice(0, Math.min(count, validPool.length));

  return shuffled
    .map(target => {
      const trueEntries = getResolvedMeanings(target).slice(0, 4);
      const trueSet = new Set(trueEntries.map(e => e.text));

      const distractorTexts: string[] = [];
      const shuffledOthers = allWords
        .filter(w => w.id !== target.id)
        .sort(() => Math.random() - 0.5);

      for (const other of shuffledOthers) {
        const otherEntries = getResolvedMeanings(other);
        for (const oe of otherEntries) {
          if (
            oe.text &&
            !trueSet.has(oe.text) &&
            !distractorTexts.includes(oe.text)
          ) {
            distractorTexts.push(oe.text);
          }
          if (distractorTexts.length >= Math.max(2, 6 - trueEntries.length)) break;
        }
        if (distractorTexts.length >= Math.max(2, 6 - trueEntries.length)) break;
      }

      if (distractorTexts.length === 0) return null;

      const options: PolysemyOption[] = [
        ...trueEntries.map((e, i) => ({
          uid: `t_${target.id}_${i}`,
          text: e.text,
          isTrue: true,
        })),
        ...distractorTexts.map((txt, i) => ({
          uid: `d_${target.id}_${i}`,
          text: txt,
          isTrue: false,
        })),
      ].sort(() => Math.random() - 0.5);

      return {
        target,
        trueCount: trueEntries.length,
        options,
      };
    })
    .filter((q): q is PolysemyQuestion => q !== null);
}

function buildMemoryDeck(pool: WordItem[], allWords: WordItem[], pairCount = 6): MemoryCard[] {
  const validPool = pool.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  const fallbackPool = allWords.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）');
  const source = validPool.length >= pairCount ? validPool : fallbackPool;
  if (source.length < 2) return [];

  // Deduplicate by meaning so pairs are unambiguous
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  const picked: WordItem[] = [];
  const seenMeanings = new Set<string>();

  for (const w of shuffled) {
    const m = getPlainMeaning(w);
    if (!seenMeanings.has(m)) {
      seenMeanings.add(m);
      picked.push(w);
    }
    if (picked.length >= pairCount) break;
  }

  if (picked.length < 2) return [];

  const cards: MemoryCard[] = [];
  for (const w of picked) {
    cards.push({
      uid: `w_${w.id}`,
      wordId: w.id,
      kind: 'word',
      text: w.word,
      subText: w.kanji ? `【${w.kanji}】` : `No.${w.id}`,
      wordItem: w,
    });
    cards.push({
      uid: `m_${w.id}`,
      wordId: w.id,
      kind: 'meaning',
      text: getPlainMeaning(w),
      subText: `No.${w.id}`,
      wordItem: w,
    });
  }

  return cards.sort(() => Math.random() - 0.5);
}

export const PracticeDojoScreen: React.FC<PracticeDojoScreenProps> = ({
  words,
  allWords,
  settings,
  initialMode,
  isCustomFocus = false,
  onExit,
  onToggleMenu,
}) => {
  const [mode, setMode] = useState<DojoMode>(initialMode);
  const [dojoStamp, setDojoStamp] = useState<StampCelebrationData | null>(null);
  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());
  const [bestTimeAttackRecord, setBestTimeAttackRecord] = useState<number>(
    () => getGamificationStats().bestTimeAttackScore
  );
  const [bestMemoryRecord, setBestMemoryRecord] = useState<number | null>(
    () => getGamificationStats().bestMemorySeconds
  );
  const [bestKarutaComboRecord, setBestKarutaComboRecord] = useState<number>(
    () => getGamificationStats().bestKarutaCombo
  );
  const [bestSushidaPlatesRecord, setBestSushidaPlatesRecord] = useState<number>(
    () => getGamificationStats().bestSushidaPlates
  );

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const sessionStartRef = useRef<number>(Date.now());
  const savedRef = useRef(false);

  // --- 1. KARUTA QUIZ STATE ---
  const [quizDeck, setQuizDeck] = useState<QuizQuestion[]>(() => buildQuizDeck(words, allWords, 10));
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [missedWords, setMissedWords] = useState<WordItem[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);

  // --- 1B. BOLD-ONLY KARUTA STATE ---
  const [boldQuizDeck, setBoldQuizDeck] = useState<QuizQuestion[]>(() =>
    buildBoldQuizDeck(words, allWords, 10)
  );
  const [boldQuizIndex, setBoldQuizIndex] = useState(0);
  const [boldSelectedIdx, setBoldSelectedIdx] = useState<number | null>(null);
  const [boldCorrectCount, setBoldCorrectCount] = useState(0);
  const [boldCombo, setBoldCombo] = useState(0);
  const [boldBestCombo, setBoldBestCombo] = useState(0);
  const [boldMissedWords, setBoldMissedWords] = useState<WordItem[]>([]);
  const [boldQuizFinished, setBoldQuizFinished] = useState(false);

  // --- 1C. REVERSE QUIZ (現代語→古語) STATE ---
  const [reverseDeck, setReverseDeck] = useState<ReverseQuizQuestion[]>(() =>
    buildReverseQuizDeck(words, allWords, 10)
  );
  const [reverseIndex, setReverseIndex] = useState(0);
  const [reverseSelectedIdx, setReverseSelectedIdx] = useState<number | null>(null);
  const [reverseCorrectCount, setReverseCorrectCount] = useState(0);
  const [reverseCombo, setReverseCombo] = useState(0);
  const [reverseBestCombo, setReverseBestCombo] = useState(0);
  const [reverseMissedWords, setReverseMissedWords] = useState<WordItem[]>([]);
  const [reverseFinished, setReverseFinished] = useState(false);

  // --- 1D. POLYSEMY ALL-MEANING QUIZ (多義語 全意味当て切り) STATE ---
  const [polyDeck, setPolyDeck] = useState<PolysemyQuestion[]>(() =>
    buildPolysemyQuizDeck(words, allWords, 8)
  );
  const [polyIndex, setPolyIndex] = useState(0);
  const [polySelectedUids, setPolySelectedUids] = useState<Set<string>>(new Set());
  const [polySubmitted, setPolySubmitted] = useState(false);
  const [polyCorrectCount, setPolyCorrectCount] = useState(0);
  const [polyCombo, setPolyCombo] = useState(0);
  const [polyBestCombo, setPolyBestCombo] = useState(0);
  const [polyMissedWords, setPolyMissedWords] = useState<WordItem[]>([]);
  const [polyFinished, setPolyFinished] = useState(false);

  // --- 2. TIME ATTACK (60s RUSH) STATE ---
  const validPoolForRush = useMemo(
    () => words.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）'),
    [words]
  );
  const validAllForRush = useMemo(
    () => allWords.filter(w => w.word && getPlainMeaning(w) !== '（意味未入力）'),
    [allWords]
  );

  const pickNextRushQuestion = useCallback((): QuizQuestion | null => {
    const src = validPoolForRush.length > 0 ? validPoolForRush : validAllForRush;
    if (src.length === 0 || validAllForRush.length < 4) return null;
    const target = src[Math.floor(Math.random() * src.length)];
    return buildSingleQuestion(target, validAllForRush);
  }, [validPoolForRush, validAllForRush]);

  const [rushPhase, setRushPhase] = useState<'ready' | 'running' | 'finished'>('ready');
  const [rushRemainingSec, setRushRemainingSec] = useState<number>(60.0);
  const [rushScore, setRushScore] = useState<number>(0);
  const [rushCombo, setRushCombo] = useState<number>(0);
  const [rushBestCombo, setRushBestCombo] = useState<number>(0);
  const [rushCorrectCount, setRushCorrectCount] = useState<number>(0);
  const [rushAnsweredCount, setRushAnsweredCount] = useState<number>(0);
  const [rushQuestion, setRushQuestion] = useState<QuizQuestion | null>(() => pickNextRushQuestion());
  const [rushFeedback, setRushFeedback] = useState<{
    idx: number;
    isCorrect: boolean;
    deltaText: string;
  } | null>(null);
  const [rushMissedWords, setRushMissedWords] = useState<WordItem[]>([]);
  const [isNewRushHighScore, setIsNewRushHighScore] = useState(false);

  // --- 3. MEMORY MATCH (神経衰弱) STATE ---
  const [memoryCards, setMemoryCards] = useState<MemoryCard[]>(() =>
    buildMemoryDeck(words, allWords, 6)
  );
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedWordIds, setMatchedWordIds] = useState<Set<number>>(new Set());
  const [memoryMoves, setMemoryMoves] = useState<number>(0);
  const [memoryElapsedSec, setMemoryElapsedSec] = useState<number>(0);
  const [memoryLocked, setMemoryLocked] = useState<boolean>(false);
  const [memoryStarted, setMemoryStarted] = useState<boolean>(false);
  const [memoryFinished, setMemoryFinished] = useState<boolean>(false);
  const [isNewMemoryBest, setIsNewMemoryBest] = useState<boolean>(false);

  // --- 4. FLASHCARD STATE ---
  const [flashDeck, setFlashDeck] = useState<WordItem[]>(() => [...words]);
  const [flashIndex, setFlashIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [flashReviewIds, setFlashReviewIds] = useState<number[]>([]);
  const [flashMasteredSessionCount, setFlashMasteredSessionCount] = useState(0);
  const [flashFinished, setFlashFinished] = useState(false);

  const fireConfetti = useCallback((big = false) => {
    try {
      confetti({
        particleCount: big ? 85 : 32,
        spread: big ? 75 : 50,
        origin: { y: 0.65 },
        colors: ['#B83B2A', '#D96B78', '#1E3F5A', '#D97706', '#2F5D46'],
      });
    } catch {
      // ignore confetti issues
    }
  }, []);

  const persistSession = useCallback(
    (wordsReviewed: number, completed: boolean, customDurationSec?: number) => {
      if (savedRef.current) return;
      const elapsedSec =
        customDurationSec !== undefined
          ? customDurationSec
          : Math.round((Date.now() - sessionStartRef.current) / 1000);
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
    if (mode === 'quiz') {
      persistSession(quizIndex + (quizFinished ? 0 : 1), quizFinished);
    } else if (mode === 'bold_quiz') {
      persistSession(boldQuizIndex + (boldQuizFinished ? 0 : 1), boldQuizFinished);
    } else if (mode === 'reverse_quiz') {
      persistSession(reverseIndex + (reverseFinished ? 0 : 1), reverseFinished);
    } else if (mode === 'polysemy_quiz') {
      persistSession(polyIndex + (polyFinished ? 0 : 1), polyFinished);
    } else if (mode === 'timeattack') {
      persistSession(rushAnsweredCount, rushPhase === 'finished');
    } else if (mode === 'memory') {
      persistSession(matchedWordIds.size, memoryFinished, memoryElapsedSec);
    } else if (mode === 'flashcard') {
      persistSession(flashIndex, flashFinished);
    }
    onExit();
  }, [
    mode,
    quizIndex,
    quizFinished,
    boldQuizIndex,
    boldQuizFinished,
    reverseIndex,
    reverseFinished,
    polyIndex,
    polyFinished,
    rushAnsweredCount,
    rushPhase,
    matchedWordIds.size,
    memoryFinished,
    memoryElapsedSec,
    flashIndex,
    flashFinished,
    persistSession,
    onExit,
  ]);

  const switchMode = (nextMode: DojoMode) => {
    if (nextMode === mode) return;
    sessionStartRef.current = Date.now();
    savedRef.current = false;
    setBestSushidaPlatesRecord(getGamificationStats().bestSushidaPlates);
    setMode(nextMode);
    if (nextMode === 'quiz') {
      setQuizDeck(buildQuizDeck(words, allWords, 10));
      setQuizIndex(0);
      setSelectedChoiceIdx(null);
      setCorrectCount(0);
      setCombo(0);
      setBestCombo(0);
      setMissedWords([]);
      setQuizFinished(false);
    } else if (nextMode === 'bold_quiz') {
      setBoldQuizDeck(buildBoldQuizDeck(words, allWords, 10));
      setBoldQuizIndex(0);
      setBoldSelectedIdx(null);
      setBoldCorrectCount(0);
      setBoldCombo(0);
      setBoldBestCombo(0);
      setBoldMissedWords([]);
      setBoldQuizFinished(false);
    } else if (nextMode === 'reverse_quiz') {
      setReverseDeck(buildReverseQuizDeck(words, allWords, 10));
      setReverseIndex(0);
      setReverseSelectedIdx(null);
      setReverseCorrectCount(0);
      setReverseCombo(0);
      setReverseBestCombo(0);
      setReverseMissedWords([]);
      setReverseFinished(false);
    } else if (nextMode === 'polysemy_quiz') {
      setPolyDeck(buildPolysemyQuizDeck(words, allWords, 8));
      setPolyIndex(0);
      setPolySelectedUids(new Set());
      setPolySubmitted(false);
      setPolyCorrectCount(0);
      setPolyCombo(0);
      setPolyBestCombo(0);
      setPolyMissedWords([]);
      setPolyFinished(false);
    } else if (nextMode === 'timeattack') {
      setRushPhase('ready');
      setRushRemainingSec(60.0);
      setRushScore(0);
      setRushCombo(0);
      setRushBestCombo(0);
      setRushCorrectCount(0);
      setRushAnsweredCount(0);
      setRushFeedback(null);
      setRushMissedWords([]);
      setIsNewRushHighScore(false);
    } else if (nextMode === 'memory') {
      setMemoryCards(buildMemoryDeck(words, allWords, 6));
      setFlippedIndices([]);
      setMatchedWordIds(new Set());
      setMemoryMoves(0);
      setMemoryElapsedSec(0);
      setMemoryLocked(false);
      setMemoryStarted(false);
      setMemoryFinished(false);
      setIsNewMemoryBest(false);
    } else if (nextMode === 'flashcard') {
      setFlashDeck([...words]);
      setFlashIndex(0);
      setIsFlipped(false);
      setFlashReviewIds([]);
      setFlashMasteredSessionCount(0);
      setFlashFinished(false);
    }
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

  // ================= 1. QUIZ LOGIC =================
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

  const currentQuestion = quizDeck[quizIndex] || null;

  const handleSelectChoice = (idx: number) => {
    if (!currentQuestion || selectedChoiceIdx !== null) return;
    setSelectedChoiceIdx(idx);
    const picked = currentQuestion.choices[idx];
    if (picked.isCorrect) {
      recordWordHit(currentQuestion.target.id);
      const nextCombo = combo + 1;
      setCorrectCount(c => c + 1);
      setCombo(nextCombo);
      setBestCombo(b => Math.max(b, nextCombo));
      if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
      if (nextCombo >= 3 && nextCombo % 3 === 0) {
        if (settings.soundEnabled) playHyoshigiSound(settings.soundVolume, 2);
        setDojoStamp({
          id: Date.now(),
          sealText: nextCombo >= 6 ? '神速' : 'あっぱれ',
          label: `${nextCombo}連勝達成！`,
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
      }
      if (nextCombo === 5 || nextCombo === 10 || nextCombo === 15) {
        fireConfetti(false);
        triggerWaCutin({
          sealText: nextCombo >= 10 ? '無双' : '連閃',
          title: `${nextCombo}連続正解！`,
          subtitle: '四択かるた・集中力アップ',
          tone: nextCombo >= 10 ? 'gold' : 'crimson',
        });
      }
    } else {
      recordWordMiss(currentQuestion.target.id);
      setCombo(0);
      setMissedWords(prev =>
        prev.some(w => w.id === currentQuestion.target.id) ? prev : [...prev, currentQuestion.target]
      );
      if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleNextQuestion = () => {
    if (quizIndex + 1 < quizDeck.length) {
      setQuizIndex(i => i + 1);
      setSelectedChoiceIdx(null);
    } else {
      setQuizFinished(true);
      const updated = recordKarutaResult(correctCount, bestCombo);
      setBestKarutaComboRecord(updated.bestKarutaCombo);
      persistSession(quizDeck.length, true);
      if (correctCount >= Math.ceil(quizDeck.length * 0.7)) {
        fireConfetti(true);
      }
    }
  };

  // ================= 1B. BOLD-ONLY KARUTA LOGIC =================
  const restartBoldQuiz = (customPool?: WordItem[]) => {
    const source = customPool && customPool.length > 0 ? customPool : words;
    setBoldQuizDeck(buildBoldQuizDeck(source, allWords, 10));
    setBoldQuizIndex(0);
    setBoldSelectedIdx(null);
    setBoldCorrectCount(0);
    setBoldCombo(0);
    setBoldBestCombo(0);
    setBoldMissedWords([]);
    setBoldQuizFinished(false);
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  const currentBoldQuestion = boldQuizDeck[boldQuizIndex] || null;

  const handleSelectBoldChoice = (idx: number) => {
    if (!currentBoldQuestion || boldSelectedIdx !== null) return;
    setBoldSelectedIdx(idx);
    const picked = currentBoldQuestion.choices[idx];
    if (picked.isCorrect) {
      recordWordHit(currentBoldQuestion.target.id);
      const nextCombo = boldCombo + 1;
      setBoldCorrectCount(c => c + 1);
      setBoldCombo(nextCombo);
      setBoldBestCombo(b => Math.max(b, nextCombo));
      if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
      if (nextCombo === 5 || nextCombo === 10) {
        fireConfetti(false);
        triggerWaCutin({
          sealText: nextCombo >= 10 ? '極意' : '見抜',
          title: `${nextCombo}連勝・最重要意味！`,
          subtitle: '太字の核を射抜きました',
          tone: nextCombo >= 10 ? 'gold' : 'crimson',
        });
      }
    } else {
      recordWordMiss(currentBoldQuestion.target.id);
      setBoldCombo(0);
      setBoldMissedWords(prev =>
        prev.some(w => w.id === currentBoldQuestion.target.id)
          ? prev
          : [...prev, currentBoldQuestion.target]
      );
      if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleNextBoldQuestion = () => {
    if (boldQuizIndex + 1 < boldQuizDeck.length) {
      setBoldQuizIndex(i => i + 1);
      setBoldSelectedIdx(null);
    } else {
      setBoldQuizFinished(true);
      const updated = recordKarutaResult(boldCorrectCount, boldBestCombo);
      setBestKarutaComboRecord(updated.bestKarutaCombo);
      persistSession(boldQuizDeck.length, true);
      if (boldCorrectCount >= Math.ceil(boldQuizDeck.length * 0.7)) {
        fireConfetti(true);
      }
    }
  };

  // ================= 1C. REVERSE QUIZ LOGIC (現代語→古語) =================
  const restartReverseQuiz = (customPool?: WordItem[]) => {
    const source = customPool && customPool.length > 0 ? customPool : words;
    setReverseDeck(buildReverseQuizDeck(source, allWords, 10));
    setReverseIndex(0);
    setReverseSelectedIdx(null);
    setReverseCorrectCount(0);
    setReverseCombo(0);
    setReverseBestCombo(0);
    setReverseMissedWords([]);
    setReverseFinished(false);
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  const currentReverseQuestion = reverseDeck[reverseIndex] || null;

  const handleSelectReverseChoice = (idx: number) => {
    if (!currentReverseQuestion || reverseSelectedIdx !== null) return;
    setReverseSelectedIdx(idx);
    const picked = currentReverseQuestion.choices[idx];
    if (picked.isCorrect) {
      recordWordHit(currentReverseQuestion.target.id);
      const nextCombo = reverseCombo + 1;
      setReverseCorrectCount(c => c + 1);
      setReverseCombo(nextCombo);
      setReverseBestCombo(b => Math.max(b, nextCombo));
      if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
      if (nextCombo === 5 || nextCombo === 10) {
        fireConfetti(false);
        triggerWaCutin({
          sealText: '雅語',
          title: `${nextCombo}連勝・逆引き制覇！`,
          subtitle: '現代語から古語が瞬時に浮かぶ境地',
          tone: nextCombo >= 10 ? 'gold' : 'indigo',
        });
      }
    } else {
      recordWordMiss(currentReverseQuestion.target.id);
      setReverseCombo(0);
      setReverseMissedWords(prev =>
        prev.some(w => w.id === currentReverseQuestion.target.id)
          ? prev
          : [...prev, currentReverseQuestion.target]
      );
      if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleNextReverseQuestion = () => {
    if (reverseIndex + 1 < reverseDeck.length) {
      setReverseIndex(i => i + 1);
      setReverseSelectedIdx(null);
    } else {
      setReverseFinished(true);
      const updated = recordKarutaResult(reverseCorrectCount, reverseBestCombo);
      setBestKarutaComboRecord(updated.bestKarutaCombo);
      persistSession(reverseDeck.length, true);
      if (reverseCorrectCount >= Math.ceil(reverseDeck.length * 0.7)) {
        fireConfetti(true);
      }
    }
  };

  // ================= 1D. POLYSEMY ALL-MEANING LOGIC (多義語 全意味当て切り) =================
  const restartPolyQuiz = (customPool?: WordItem[]) => {
    const source = customPool && customPool.length > 0 ? customPool : words;
    setPolyDeck(buildPolysemyQuizDeck(source, allWords, 8));
    setPolyIndex(0);
    setPolySelectedUids(new Set());
    setPolySubmitted(false);
    setPolyCorrectCount(0);
    setPolyCombo(0);
    setPolyBestCombo(0);
    setPolyMissedWords([]);
    setPolyFinished(false);
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  const currentPolyQuestion = polyDeck[polyIndex] || null;

  const handleTogglePolyOption = (uid: string) => {
    if (polySubmitted) return;
    setPolySelectedUids(prev => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const polyCurrentExactMatch = useMemo(() => {
    if (!currentPolyQuestion) return false;
    const trueUids = currentPolyQuestion.options.filter(o => o.isTrue).map(o => o.uid);
    return (
      polySelectedUids.size === trueUids.length &&
      trueUids.every(uid => polySelectedUids.has(uid))
    );
  }, [currentPolyQuestion, polySelectedUids]);

  const handleSubmitPoly = () => {
    if (!currentPolyQuestion || polySubmitted || polySelectedUids.size === 0) return;
    setPolySubmitted(true);
    if (polyCurrentExactMatch) {
      recordWordHit(currentPolyQuestion.target.id);
      const nextCombo = polyCombo + 1;
      setPolyCorrectCount(c => c + 1);
      setPolyCombo(nextCombo);
      setPolyBestCombo(b => Math.max(b, nextCombo));
      if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
      if (nextCombo === 5) {
        fireConfetti(false);
        triggerWaCutin({
          sealText: '悉皆',
          title: '5連続 全意味当て切り！',
          subtitle: '多義語の網羅が極めて正確です',
          tone: 'emerald',
        });
      }
    } else {
      recordWordMiss(currentPolyQuestion.target.id);
      setPolyCombo(0);
      setPolyMissedWords(prev =>
        prev.some(w => w.id === currentPolyQuestion.target.id)
          ? prev
          : [...prev, currentPolyQuestion.target]
      );
      if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleNextPolyQuestion = () => {
    if (polyIndex + 1 < polyDeck.length) {
      setPolyIndex(i => i + 1);
      setPolySelectedUids(new Set());
      setPolySubmitted(false);
    } else {
      setPolyFinished(true);
      const updated = recordKarutaResult(polyCorrectCount, polyBestCombo);
      setBestKarutaComboRecord(updated.bestKarutaCombo);
      persistSession(polyDeck.length, true);
      if (polyCorrectCount >= Math.ceil(polyDeck.length * 0.7)) {
        fireConfetti(true);
      }
    }
  };

  // ================= 2. TIME ATTACK (60s RUSH) LOGIC =================
  const startTimeAttack = () => {
    setRushPhase('running');
    setRushRemainingSec(60.0);
    setRushScore(0);
    setRushCombo(0);
    setRushBestCombo(0);
    setRushCorrectCount(0);
    setRushAnsweredCount(0);
    setRushFeedback(null);
    setRushMissedWords([]);
    setIsNewRushHighScore(false);
    setRushQuestion(pickNextRushQuestion());
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  useEffect(() => {
    if (mode !== 'timeattack' || rushPhase !== 'running') return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      setRushRemainingSec(prev => {
        const next = Math.max(0, prev - dt);
        if (next <= 0) {
          window.clearInterval(timer);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [mode, rushPhase]);

  useEffect(() => {
    if (mode === 'timeattack' && rushPhase === 'running' && rushRemainingSec <= 0) {
      setRushPhase('finished');
      const prevBest = getGamificationStats().bestTimeAttackScore;
      const updated = recordTimeAttackScore(rushScore, rushBestCombo, rushCorrectCount);
      setBestTimeAttackRecord(updated.bestTimeAttackScore);
      if (rushScore > prevBest && rushScore > 0) {
        setIsNewRushHighScore(true);
        fireConfetti(true);
      } else if (rushScore >= 100) {
        fireConfetti(true);
      }
      if (settings.soundEnabled) playAlertSound('chime', settings.soundVolume);
      persistSession(Math.max(1, rushAnsweredCount), true);
    }
  }, [
    mode,
    rushPhase,
    rushRemainingSec,
    rushScore,
    rushBestCombo,
    rushCorrectCount,
    rushAnsweredCount,
    settings.soundEnabled,
    settings.soundVolume,
    fireConfetti,
    persistSession,
  ]);

  const rushMultiplier = rushCombo >= 6 ? 2.0 : rushCombo >= 3 ? 1.5 : 1.0;

  const handleSelectRushChoice = (idx: number) => {
    if (rushPhase !== 'running' || !rushQuestion || rushFeedback !== null) return;
    const choice = rushQuestion.choices[idx];
    setRushAnsweredCount(c => c + 1);

    if (choice.isCorrect) {
      recordWordHit(rushQuestion.target.id);
      const nextCombo = rushCombo + 1;
      const mult = nextCombo >= 6 ? 2.0 : nextCombo >= 3 ? 1.5 : 1.0;
      const pts = Math.round(10 * mult);
      const timeBonus = nextCombo > 0 && nextCombo % 5 === 0 ? 2.0 : 0;

      setRushCombo(nextCombo);
      setRushBestCombo(b => Math.max(b, nextCombo));
      setRushCorrectCount(c => c + 1);
      setRushScore(s => s + pts);
      if (timeBonus > 0) {
        setRushRemainingSec(sec => Math.min(60, sec + timeBonus));
        fireConfetti(false);
        triggerWaCutin({
          sealText: nextCombo >= 10 ? '連続' : '連勝',
          title: `${nextCombo}連勝・制限時間 +2秒！`,
          subtitle: '怒涛の勢いで言葉を射抜く',
          tone: nextCombo >= 10 ? 'gold' : 'crimson',
        });
      }
      if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
      setRushFeedback({
        idx,
        isCorrect: true,
        deltaText: timeBonus > 0 ? `+${pts}点 / +2秒` : `+${pts}点`,
      });
    } else {
      recordWordMiss(rushQuestion.target.id);
      setRushCombo(0);
      setRushMissedWords(prev =>
        prev.some(w => w.id === rushQuestion.target.id) ? prev : [...prev, rushQuestion.target]
      );
      if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
      setRushFeedback({
        idx,
        isCorrect: false,
        deltaText: 'ミス！連勝リセット',
      });
    }

    window.setTimeout(() => {
      setRushFeedback(null);
      setRushQuestion(pickNextRushQuestion());
    }, 360);
  };

  // ================= 3. MEMORY MATCH (神経衰弱) LOGIC =================
  const restartMemory = () => {
    setMemoryCards(buildMemoryDeck(words, allWords, 6));
    setFlippedIndices([]);
    setMatchedWordIds(new Set());
    setMemoryMoves(0);
    setMemoryElapsedSec(0);
    setMemoryLocked(false);
    setMemoryStarted(false);
    setMemoryFinished(false);
    setIsNewMemoryBest(false);
    sessionStartRef.current = Date.now();
    savedRef.current = false;
  };

  useEffect(() => {
    if (mode !== 'memory' || !memoryStarted || memoryFinished) return;
    const timer = window.setInterval(() => {
      setMemoryElapsedSec(s => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, memoryStarted, memoryFinished]);

  const handleFlipMemoryCard = (idx: number) => {
    if (memoryLocked || memoryFinished) return;
    const card = memoryCards[idx];
    if (!card || matchedWordIds.has(card.wordId) || flippedIndices.includes(idx)) return;

    if (!memoryStarted) setMemoryStarted(true);

    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemoryMoves(m => m + 1);
      const first = memoryCards[nextFlipped[0]];
      const second = memoryCards[nextFlipped[1]];

      if (first.wordId === second.wordId && first.kind !== second.kind) {
        // Matched!
        recordWordHit(first.wordId);
        if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
        const nextMatched = new Set(matchedWordIds);
        nextMatched.add(first.wordId);
        setMatchedWordIds(nextMatched);
        setFlippedIndices([]);

        const totalPairs = memoryCards.length / 2;
        if (nextMatched.size === totalPairs) {
          setMemoryFinished(true);
          const prevBest = getGamificationStats().bestMemorySeconds;
          const updated = recordMemoryClear(Math.max(1, memoryElapsedSec));
          setBestMemoryRecord(updated.bestMemorySeconds);
          if (prevBest === null || Math.max(1, memoryElapsedSec) < prevBest) {
            setIsNewMemoryBest(true);
          }
          fireConfetti(true);
          if (settings.soundEnabled) {
            window.setTimeout(() => playAlertSound('chime', settings.soundVolume), 260);
          }
          persistSession(totalPairs, true, Math.max(2, memoryElapsedSec));
        }
      } else {
        // Mismatch — record miss slightly & hide after brief look
        recordWordMiss(first.wordId);
        if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
        setMemoryLocked(true);
        window.setTimeout(() => {
          setFlippedIndices([]);
          setMemoryLocked(false);
        }, 720);
      }
    }
  };

  // ================= 4. FLASHCARD LOGIC =================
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

  const currentFlashWord = flashDeck[flashIndex] || null;

  const handleFlashJudge = (known: boolean) => {
    if (!currentFlashWord) return;
    if (known) {
      recordWordHit(currentFlashWord.id);
      if (settings.soundEnabled) playQuizPinponSound(settings.soundVolume);
      if (!mastered.has(currentFlashWord.id)) {
        handleToggleMastered(currentFlashWord.id);
      }
      setFlashMasteredSessionCount(c => c + 1);
    } else {
      recordWordMiss(currentFlashWord.id);
      if (settings.soundEnabled) playQuizBubuuSound(settings.soundVolume);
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

  const boldWordsAvailableCount = useMemo(
    () => allWords.filter(w => w.word && hasBoldMeaning(w)).length,
    [allWords]
  );
  const polyWordsAvailableCount = useMemo(
    () => allWords.filter(w => w.word && getResolvedMeanings(w).length >= 2).length,
    [allWords]
  );

  const emptyState = useMemo(() => {
    if (mode === 'quiz' && quizDeck.length === 0) {
      return 'かるた四択を出題するには、意味が入力された単語が全体で4語以上必要です。';
    }
    if (mode === 'bold_quiz' && boldQuizDeck.length === 0) {
      return '太字意味限定かるたを出題するには、編集画面またはスプレッドシートで **太字** に設定された単語が必要です。';
    }
    if (mode === 'reverse_quiz' && reverseDeck.length === 0) {
      return '現代語から古語 逆引きクイズを出題するには、意味が入力された単語が全体で4語以上必要です。';
    }
    if (mode === 'polysemy_quiz' && polyDeck.length === 0) {
      return '多義語全意味当て切りモードには、意味が2つ以上登録された単語が1語以上必要です。';
    }
    if (mode === 'timeattack' && validAllForRush.length < 4) {
      return '60秒タイムアタックを始めるには、意味が入力された単語が全体で4語以上必要です。';
    }
    if (mode === 'memory' && memoryCards.length < 4) {
      return '古文神経衰弱を始めるには、異なる意味を持つ単語が2語以上必要です。';
    }
    if (mode === 'flashcard' && flashDeck.length === 0) {
      return 'めくり暗記を行う単語がありません。ホーム画面で範囲を確認してください。';
    }
    return null;
  }, [
    mode,
    quizDeck.length,
    boldQuizDeck.length,
    reverseDeck.length,
    polyDeck.length,
    validAllForRush.length,
    memoryCards.length,
    flashDeck.length,
  ]);

  const modeTabs: Array<{
    id: DojoMode;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'sushida', label: '古文寿司打', shortLabel: '寿司打', icon: Utensils },
    { id: 'quiz', label: 'かるた4択', shortLabel: '4択', icon: Sparkles },
    { id: 'typing', label: 'タイピング', shortLabel: '入力', icon: Keyboard },
    { id: 'boss_battle', label: 'ボス戦クイズ', shortLabel: 'ボス戦', icon: Swords },
    { id: 'context_quiz', label: '文脈クイズ', shortLabel: '文脈', icon: ScrollText },
    { id: 'bold_quiz', label: '重要意味4択', shortLabel: '重要', icon: Highlighter },
    { id: 'reverse_quiz', label: '意味から古語', shortLabel: '逆引き', icon: ArrowRightLeft },
    { id: 'polysemy_quiz', label: '多義語全当て', shortLabel: '多義語', icon: ListChecks },
    { id: 'timeattack', label: '60秒チャレンジ', shortLabel: '60秒', icon: Zap },
    { id: 'memory', label: '神経衰弱', shortLabel: '神経衰弱', icon: Grid2x2 },
    { id: 'flashcard', label: 'めくりカード', shortLabel: 'めくり', icon: Layers },
  ];

  const activeTabMeta = modeTabs.find(t => t.id === mode);

  return (
    <div className="h-[100dvh] w-full washi-canvas text-[var(--wa-ink)] flex flex-col overflow-hidden select-none relative z-10">
      <StampCelebrationOverlay stamp={dojoStamp} onDone={() => setDojoStamp(null)} />
      {/* Refined Cream & Enji Header */}
      <header className="shrink-0 bg-[var(--wa-surface)]/95 backdrop-blur-md border-b border-[var(--wa-border)] z-20">
        <div className="px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onToggleMenu && (
              <button
                type="button"
                onClick={onToggleMenu}
                aria-label="メニューを開く"
                className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-[#211918] hover:bg-[#322624] text-[#F4EAE2] border border-[#C9AE82]/35 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={handleExit}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-alt)] hover:border-[var(--wa-season-accent)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">ホーム</span>
            </button>
            <SiteLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-mincho font-bold text-sm sm:text-base text-[var(--wa-ink)] truncate">
                {mode === 'select' ? 'クイズ・練習' : activeTabMeta?.label || 'クイズ・練習'}
              </span>
              {isCustomFocus && mode === 'select' && (
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-[var(--wa-season-soft)] dark:bg-[#3A2226] border border-[var(--wa-season-accent)]/25 text-[10px] font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] whitespace-nowrap">
                  今日の復習10語
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {mode !== 'select' && (
              <button
                type="button"
                onClick={() => switchMode('select')}
                className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:border-[var(--wa-season-accent)] text-xs font-semibold text-[var(--wa-season-accent)] cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center transition-colors"
              >
                <span className="sm:hidden">一覧へ</span>
                <span className="hidden sm:inline">練習一覧へ</span>
              </button>
            )}
            <div className="hidden sm:block">
              <ThemeSwitcherBar compact />
            </div>
            <div className="text-xs font-mono tabular-nums text-[var(--wa-ink-muted)] shrink-0 min-w-[44px] text-right">
              {mode === 'select' && <span>{words.length}語</span>}
              {mode === 'quiz' && !quizFinished && quizDeck.length > 0 && (
                <span>
                  {quizIndex + 1}/{quizDeck.length}
                </span>
              )}
              {mode === 'bold_quiz' && !boldQuizFinished && boldQuizDeck.length > 0 && (
                <span>
                  {boldQuizIndex + 1}/{boldQuizDeck.length}
                </span>
              )}
              {mode === 'reverse_quiz' && !reverseFinished && reverseDeck.length > 0 && (
                <span>
                  {reverseIndex + 1}/{reverseDeck.length}
                </span>
              )}
              {mode === 'polysemy_quiz' && !polyFinished && polyDeck.length > 0 && (
                <span>
                  {polyIndex + 1}/{polyDeck.length}
                </span>
              )}
              {mode === 'timeattack' && (
                <span
                  className={
                    rushRemainingSec <= 10 && rushPhase === 'running'
                      ? 'text-[var(--wa-season-accent)] font-bold'
                      : ''
                  }
                >
                  {rushRemainingSec.toFixed(1)}s
                </span>
              )}
              {mode === 'memory' && (
                <span>
                  {matchedWordIds.size}/{memoryCards.length / 2}組
                </span>
              )}
              {mode === 'flashcard' && !flashFinished && flashDeck.length > 0 && (
                <span>
                  {flashIndex + 1}/{flashDeck.length}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Dedicated Horizontally Scrollable Mode Switcher Ribbon */}
        {mode !== 'select' && (
          <div className="border-t border-[var(--wa-border-subtle)] bg-[var(--wa-surface-alt)]/80 px-3 sm:px-6 py-1.5 overflow-x-auto">
            <div className="flex items-center gap-1.5 w-max min-w-full">
              {modeTabs.map(tab => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchMode(tab.id)}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 border ${
                      active
                        ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] border-[var(--wa-season-accent-deep)] shadow-2xs'
                        : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)] hover:border-[var(--wa-season-accent)]/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden md:inline">{tab.label}</span>
                    <span className="md:hidden">{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Main Content (safe centering without clipping top of tall content) */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        <div
          className={`min-h-full w-full flex flex-col items-center ${
            mode === 'sushida' ? 'p-1.5 sm:p-3 pb-5' : 'p-3 sm:p-6 pb-8'
          }`}
        >
          <div className="my-auto w-full flex justify-center">
        {mode === 'select' ? (
          /* ================= 0. GAME HUB ================= */
          <div className="w-full max-w-5xl space-y-6 animate-wa-rise py-2">
            {/* Compact Header + Personal Records Summary */}
            <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[var(--wa-shadow-card)]">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-bold tracking-wider text-[var(--wa-season-accent)]">
                  {isCustomFocus ? '今日の復習 · 10語集中' : '古文練習・クエスト選択'}
                </div>
                <h1 className="font-mincho text-2xl sm:text-[26px] font-bold text-[var(--wa-ink)] leading-tight">
                  どの方法で練習しますか？
                </h1>
                <p className="text-xs sm:text-sm text-[var(--wa-ink-muted)]">
                  {isCustomFocus
                    ? `復習タイミングが来た ${words.length} 語を集中的に確認できます。`
                    : `選択中の範囲：No.${settings.rangeStart}〜${settings.rangeEnd}（全${words.length}語）`}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0 border-t lg:border-t-0 lg:border-l border-[var(--wa-border-subtle)] pt-3 lg:pt-0 lg:pl-5 text-center">
                <div className="px-2">
                  <div className="text-[10px] text-[var(--wa-ink-muted)] whitespace-nowrap">寿司打最高</div>
                  <div className="font-mono text-sm sm:text-base font-bold text-[var(--wa-ink)] tabular-nums whitespace-nowrap">
                    {bestSushidaPlatesRecord > 0 ? `${bestSushidaPlatesRecord}皿` : '—'}
                  </div>
                </div>
                <div className="px-2 border-x border-[var(--wa-border-subtle)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)] whitespace-nowrap">かるた連勝</div>
                  <div className="font-mono text-sm sm:text-base font-bold text-[var(--wa-season-accent)] tabular-nums whitespace-nowrap">
                    {bestKarutaComboRecord > 0 ? `${bestKarutaComboRecord}回` : '—'}
                  </div>
                </div>
                <div className="px-2">
                  <div className="text-[10px] text-[var(--wa-ink-muted)] whitespace-nowrap">60秒最高点</div>
                  <div className="font-mono text-sm sm:text-base font-bold text-[var(--wa-ink)] tabular-nums whitespace-nowrap">
                    {bestTimeAttackRecord > 0 ? `${bestTimeAttackRecord}点` : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 1: 2 Balanced Featured Picks (Above the fold) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                  おすすめの始め方
                </h2>
                <span className="text-[11px] text-[var(--wa-ink-muted)] font-mono">2モード</span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
                {/* Featured 1: 古文寿司打 */}
                <button
                  type="button"
                  disabled={allWords.length === 0}
                  onClick={() => switchMode('sushida')}
                  className="rounded-2xl border-2 border-[var(--wa-season-accent)]/40 border-b-[4px] bg-gradient-to-br from-[var(--wa-season-soft)]/80 via-[var(--wa-surface)] to-[var(--wa-surface)] dark:from-[#382125] dark:via-[#241C1D] dark:to-[#241C1D] hover:border-[var(--wa-season-accent)] p-5 text-left flex flex-col justify-between gap-4 cursor-pointer disabled:opacity-45 transition-all active:translate-y-[1px]"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] flex items-center justify-center shrink-0 shadow-xs">
                      <Utensils className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-bold text-[var(--wa-season-accent)]">
                        人気タイピング · コース選択あり
                      </div>
                      <h3 className="font-mincho text-xl font-bold text-[var(--wa-ink)] leading-snug">
                        古文寿司打
                      </h3>
                      <p className="text-xs sm:text-sm text-[var(--wa-ink-muted)] leading-relaxed">
                        流れる現代語訳に合わせて古文単語をローマ字で素早く入力します。連続正解でフィーバー演出も。
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[var(--wa-season-accent)]/20 flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--wa-ink-muted)]">
                      {bestSushidaPlatesRecord > 0
                        ? `自己ベスト：${bestSushidaPlatesRecord}皿`
                        : '自己ベスト：未記録'}
                    </span>
                    <span className="px-4 py-1.5 rounded-lg bg-[var(--wa-season-accent)] text-[#FDFBF6] font-bold whitespace-nowrap">
                      始める
                    </span>
                  </div>
                </button>

                {/* Featured 2: かるた4択クイズ */}
                <button
                  type="button"
                  disabled={quizDeck.length === 0}
                  onClick={() => switchMode('quiz')}
                  className="rounded-2xl border-2 border-[var(--wa-border-strong)] border-b-[4px] bg-[var(--wa-surface)] hover:border-[var(--wa-season-accent)] hover:bg-[var(--wa-season-soft)]/35 p-5 text-left flex flex-col justify-between gap-4 cursor-pointer disabled:opacity-45 transition-all active:translate-y-[1px]"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-[var(--wa-season-accent-deep)] text-[#FDFBF6] flex items-center justify-center shrink-0 shadow-xs">
                      <Sparkles className="w-6 h-6" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-bold text-[var(--wa-season-accent)]">
                        まずはここから · 10問4択
                      </div>
                      <h3 className="font-mincho text-xl font-bold text-[var(--wa-ink)] leading-snug">
                        かるた4択クイズ
                      </h3>
                      <p className="text-xs sm:text-sm text-[var(--wa-ink-muted)] leading-relaxed">
                        古文単語に合う現代語訳を4枚の札から選びます。スキマ時間の確認にぴったりです。
                      </p>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[var(--wa-border-subtle)] flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--wa-ink-muted)]">
                      最高連勝：{bestKarutaComboRecord}連勝
                    </span>
                    <span className="px-4 py-1.5 rounded-lg bg-[var(--wa-season-soft)] dark:bg-[#3A2226] border border-[var(--wa-season-accent)]/40 text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] font-bold whitespace-nowrap">
                      始める
                    </span>
                  </div>
                </button>
              </div>
            </section>

            {/* Section 2: 3 Equal Core Training Cards */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--wa-border-subtle)] pb-2 px-1">
                <h2 className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                  定番・暗記トレーニング
                </h2>
                <span className="text-[11px] text-[var(--wa-ink-muted)] font-mono">3モード</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {[
                  {
                    id: 'flashcard' as DojoMode,
                    title: 'めくりカード',
                    subtitle: '両面カード暗記',
                    desc: 'カードをめくって意味や覚え方を確認し、「覚えた」「まだ」に仕分けます。',
                    recordLabel: `対象：${words.length}枚`,
                    icon: Layers,
                    iconBg:
                      'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] border border-[var(--wa-season-accent)]/25',
                    disabled: words.length === 0,
                  },
                  {
                    id: 'timeattack' as DojoMode,
                    title: '60秒スピード挑戦',
                    subtitle: '延長ありタイムアタック',
                    desc: '60秒で何問正解できるか挑戦。5連勝ごとに制限時間が+2秒延長されます。',
                    recordLabel: `最高点：${bestTimeAttackRecord}点`,
                    icon: Zap,
                    iconBg: 'bg-[var(--wa-season-accent)] text-[#FDFBF6]',
                    disabled: validAllForRush.length < 4,
                  },
                  {
                    id: 'memory' as DojoMode,
                    title: '古文神経衰弱',
                    subtitle: '12枚ペア探しパズル',
                    desc: '裏返ったカードから「古文単語」と「現代語訳」のペアを揃えて覚えます。',
                    recordLabel:
                      bestMemoryRecord !== null ? `最速：${bestMemoryRecord}秒` : '最速：未記録',
                    icon: Grid2x2,
                    iconBg: 'bg-[var(--wa-season-accent-deep)] text-[#FDFBF6]',
                    disabled: memoryCards.length < 4,
                  },
                ].map(card => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={card.disabled}
                      onClick={() => switchMode(card.id)}
                      className="wa-tactile-choice p-4 sm:p-5 text-left flex flex-col justify-between gap-3.5 cursor-pointer disabled:opacity-45 disabled:pointer-events-none h-full"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[var(--wa-season-accent)] truncate">
                              {card.subtitle}
                            </div>
                            <h3 className="font-mincho text-base font-bold text-[var(--wa-ink)] leading-snug truncate">
                              {card.title}
                            </h3>
                          </div>
                        </div>
                        <p className="text-xs text-[var(--wa-ink-muted)] leading-relaxed">
                          {card.desc}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[var(--wa-border-subtle)] flex items-center justify-between text-xs gap-2">
                        <span className="font-mono tabular-nums text-[var(--wa-ink-muted)] truncate">
                          {card.recordLabel}
                        </span>
                        <span className="font-bold text-[var(--wa-season-accent)] whitespace-nowrap shrink-0">
                          始める →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Section 3: 3x2 Balanced Practical & Weakness Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between border-b border-[var(--wa-border-subtle)] pb-2 px-1">
                <h2 className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                  弱点対策・実戦モード
                </h2>
                <span className="text-[11px] text-[var(--wa-ink-muted)] font-mono">6モード</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {[
                  {
                    id: 'bold_quiz' as DojoMode,
                    title: '重要意味4択クイズ',
                    badge: `${boldWordsAvailableCount}語`,
                    desc: 'テストによく出る一番大事な意味だけを4択で確認します。',
                    icon: Highlighter,
                    iconBg: 'bg-[var(--wa-season-accent-deep)] text-[#FDFBF6]',
                    disabled: boldQuizDeck.length === 0,
                  },
                  {
                    id: 'reverse_quiz' as DojoMode,
                    title: '現代語 → 古語 逆引き',
                    badge: '逆引き4択',
                    desc: '現代語訳を見て、当てはまる古文単語を4択から選びます。',
                    icon: ArrowRightLeft,
                    iconBg:
                      'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] border border-[var(--wa-season-accent)]/25',
                    disabled: reverseDeck.length === 0,
                  },
                  {
                    id: 'polysemy_quiz' as DojoMode,
                    title: '多義語 意味すべて選び',
                    badge: `${polyWordsAvailableCount}語`,
                    desc: '複数の意味を持つ重要単語の意味を漏れなくすべて選びます。',
                    icon: ListChecks,
                    iconBg: 'bg-[var(--wa-season-accent)] text-[#FDFBF6]',
                    disabled: polyDeck.length === 0,
                  },
                  {
                    id: 'boss_battle' as DojoMode,
                    title: 'ボス戦クイズ',
                    badge: '5ステージ',
                    desc: '紫式部や清少納言などの相手と勝負しながら連続正解を狙います。',
                    icon: Swords,
                    iconBg: 'bg-[var(--wa-season-accent-deep)] text-[#FDFBF6]',
                    disabled: words.length === 0,
                  },
                  {
                    id: 'typing' as DojoMode,
                    title: 'タイピング入力',
                    badge: 'ヒントあり',
                    desc: '意味や古語を直接キーボードで入力して、確実な定着を目指します。',
                    icon: Keyboard,
                    iconBg:
                      'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] border border-[var(--wa-season-accent)]/25',
                    disabled: words.length === 0,
                  },
                  {
                    id: 'context_quiz' as DojoMode,
                    title: '古文の一節・文脈クイズ',
                    badge: '読解練習',
                    desc: '実際の古文の短い文章を読み、その場面に合う意味を選びます。',
                    icon: ScrollText,
                    iconBg: 'bg-[var(--wa-season-accent)] text-[#FDFBF6]',
                    disabled: words.length === 0,
                  },
                ].map(spec => {
                  const Icon = spec.icon;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      disabled={spec.disabled}
                      onClick={() => switchMode(spec.id)}
                      className="wa-tactile-choice p-4 text-left flex flex-col justify-between gap-3 cursor-pointer disabled:opacity-45 disabled:pointer-events-none h-full"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${spec.iconBg}`}
                            >
                              <Icon className="w-4 h-4" />
                            </div>
                            <h3 className="font-mincho text-sm font-bold text-[var(--wa-ink)] leading-snug">
                              {spec.title}
                            </h3>
                          </div>
                          <span className="text-[10px] font-mono tabular-nums text-[var(--wa-ink-muted)] shrink-0 pt-0.5 whitespace-nowrap">
                            {spec.badge}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--wa-ink-muted)] leading-relaxed">
                          {spec.desc}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-[var(--wa-border-subtle)] flex items-center justify-end text-xs font-bold text-[var(--wa-season-accent)] whitespace-nowrap">
                        始める →
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        ) : emptyState ? (
          <div className="w-full max-w-md wa-deck-card rounded-2xl p-7 text-center space-y-4 animate-wa-rise">
            <BookOpen className="w-10 h-10 text-[var(--wa-ink-muted)] mx-auto" />
            <h2 className="font-mincho text-lg font-bold text-[var(--wa-ink)]">単語が不足しています</h2>
            <p className="text-xs text-[var(--wa-ink-muted)] leading-relaxed">{emptyState}</p>
            <button
              type="button"
              onClick={handleExit}
              className="wa-tactile-cta wa-tactile-cta--enji min-h-[46px] px-6 py-2.5 text-xs cursor-pointer"
            >
              ホームへ戻る
            </button>
          </div>
        ) : mode === 'sushida' ? (
          <SushidaDojoMode
            words={words}
            allWords={allWords}
            settings={settings}
            onBackToDojo={() => switchMode('select')}
            onExitToHome={handleExit}
          />
        ) : mode === 'typing' ? (
          <TypingDojoMode
            words={words}
            allWords={allWords}
            settings={settings}
            onExitToHome={handleExit}
            onBackToSelect={() => switchMode('select')}
          />
        ) : mode === 'boss_battle' ? (
          <BossBattleMode
            words={words}
            allWords={allWords}
            settings={settings}
            onExitToHome={handleExit}
            onBackToSelect={() => switchMode('select')}
          />
        ) : mode === 'context_quiz' ? (
          <ContextQuizMode
            words={words}
            allWords={allWords}
            settings={settings}
            onExitToHome={handleExit}
            onBackToSelect={() => switchMode('select')}
          />
        ) : mode === 'quiz' ? (
          /* ================= 1. KARUTA 4-CHOICE QUIZ ================= */
          quizFinished ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
                <Trophy className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)]">
                  かるた4択クイズ 完了
                </h2>
                <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                  正答率 {Math.round((correctCount / Math.max(1, quizDeck.length)) * 100)}%
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">正解数</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-success)] mt-0.5 tabular-nums">
                    {correctCount} <span className="text-xs font-normal">/ {quizDeck.length}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">最高連勝</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent)] mt-0.5 tabular-nums">
                    {bestCombo} <span className="text-xs font-normal">連勝</span>
                  </div>
                </div>
              </div>

              {missedWords.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[var(--wa-season-soft)] dark:bg-[#361D22] border border-[var(--wa-season-accent)]/30 text-left space-y-2">
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#FAC5CB]">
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
                            ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)] font-semibold'
                            : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        <span>{mw.word}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => restartQuiz(missedWords)}
                    className="w-full min-h-[40px] wa-tactile-cta wa-tactile-cta--enji text-xs cursor-pointer"
                  >
                    間違えた単語だけやり直す
                  </button>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => restartQuiz()}
                  className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            currentQuestion && (() => {
              const isAnswered = selectedChoiceIdx !== null;
              const isPickedCorrect =
                isAnswered && currentQuestion.choices[selectedChoiceIdx]?.isCorrect;
              const progressPct =
                ((quizIndex + (isAnswered ? 1 : 0)) / Math.max(1, quizDeck.length)) * 100;

              return (
                <QuizStageFrame
                  progressPct={progressPct}
                  combo={combo}
                  rightMeta={`${quizIndex + 1} / ${quizDeck.length}`}
                  onClose={() => switchMode('select')}
                  promptTitle="同じ意味の言葉を選んでください"
                  footer={
                    isAnswered ? (
                      <div
                        className={`rounded-2xl border p-4 space-y-3 animate-tanzaku-unfold ${
                          isPickedCorrect
                            ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)]'
                            : 'bg-[var(--wa-danger-bg)] border-[var(--wa-danger-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mincho font-bold text-sm sm:text-base ${
                              isPickedCorrect
                                ? 'text-[var(--wa-success)]'
                                : 'text-[var(--wa-danger)]'
                            }`}
                          >
                            {isPickedCorrect ? '正解です！' : '正解を確認しましょう'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(currentQuestion.target.id)}
                            className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                              bookmarks.has(currentQuestion.target.id)
                                ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)]'
                                : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                bookmarks.has(currentQuestion.target.id) ? 'fill-current' : ''
                              }`}
                            />
                            <span>要復習</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleNextQuestion}
                          className={`w-full min-h-[48px] wa-tactile-cta text-sm cursor-pointer ${
                            isPickedCorrect ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                          }`}
                        >
                          {quizIndex + 1 < quizDeck.length ? '次の問題へ' : '結果を見る'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full min-h-[48px] wa-tactile-cta wa-tactile-cta--disabled text-sm"
                      >
                        選択肢をタップしてください
                      </button>
                    )
                  }
                >
                  {/* Stacked Card Prompt */}
                  <div className="wa-deck-stack">
                    <div
                      key={`${currentQuestion.target.id}-${quizIndex}`}
                      className={`wa-deck-card px-5 py-7 sm:py-9 text-center space-y-2 ${
                        isAnswered
                          ? isPickedCorrect
                            ? 'wa-deck-card--correct'
                            : 'wa-deck-card--wrong'
                          : 'wa-deck-card--enter'
                      }`}
                    >
                      <div className="text-[11px] font-mono text-[var(--wa-ink-muted)]">
                        No.{currentQuestion.target.id} ・{' '}
                        {getKobunPart(currentQuestion.target.id)?.shortName}
                      </div>
                      <WordWithRelatedDisplay
                        word={currentQuestion.target}
                        includeMeaningArea={false}
                        size="lg"
                        centered
                      />
                    </div>
                  </div>

                  {/* Tactile 2x2 Grid Choices */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentQuestion.choices.map((choice, idx) => {
                      const isPicked = selectedChoiceIdx === idx;
                      let stateCls = '';
                      if (isAnswered) {
                        if (choice.isCorrect) stateCls = 'wa-tactile-choice--correct font-bold';
                        else if (isPicked) stateCls = 'wa-tactile-choice--wrong';
                        else stateCls = 'wa-tactile-choice--dim';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() => handleSelectChoice(idx)}
                          className={`min-h-[68px] px-4 py-3.5 wa-tactile-choice text-center sm:text-left flex items-center justify-center sm:justify-start cursor-pointer disabled:cursor-default ${stateCls}`}
                        >
                          <span className="text-xs sm:text-sm font-semibold leading-snug break-words">
                            {choice.meaningText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </QuizStageFrame>
              );
            })()
          )
        ) : mode === 'bold_quiz' ? (
          /* ================= 1B. BOLD-ONLY KARUTA QUIZ ================= */
          boldQuizFinished ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent-deep)] text-[#FDFBF6] shadow-sm">
                <Highlighter className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                <div className="text-xs font-bold text-[var(--wa-season-accent)] mb-1">
                  テスト直前・重要意味4択
                </div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)]">
                  重要意味4択クイズ 完了
                </h2>
                <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                  正答率 {Math.round((boldCorrectCount / Math.max(1, boldQuizDeck.length)) * 100)}%
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">正解数</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-success)] mt-0.5 tabular-nums">
                    {boldCorrectCount}{' '}
                    <span className="text-xs font-normal">/ {boldQuizDeck.length}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">最高連勝</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent)] mt-0.5 tabular-nums">
                    {boldBestCombo} <span className="text-xs font-normal">連勝</span>
                  </div>
                </div>
              </div>

              {boldMissedWords.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[var(--wa-season-soft)] dark:bg-[#361D22] border border-[var(--wa-season-accent)]/30 text-left space-y-2">
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#FAC5CB]">
                    間違えた重要語（{boldMissedWords.length}語）
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {boldMissedWords.map(mw => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => handleToggleBookmark(mw.id)}
                        className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer flex items-center gap-1 ${
                          bookmarks.has(mw.id)
                            ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)] font-semibold'
                            : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        <span>{mw.word}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => restartBoldQuiz(boldMissedWords)}
                    className="w-full min-h-[40px] wa-tactile-cta wa-tactile-cta--enji text-xs cursor-pointer"
                  >
                    間違えた重要語だけやり直す
                  </button>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => restartBoldQuiz()}
                  className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            currentBoldQuestion && (() => {
              const isAnswered = boldSelectedIdx !== null;
              const isPickedCorrect =
                isAnswered && currentBoldQuestion.choices[boldSelectedIdx]?.isCorrect;
              const progressPct =
                ((boldQuizIndex + (isAnswered ? 1 : 0)) / Math.max(1, boldQuizDeck.length)) * 100;

              return (
                <QuizStageFrame
                  progressPct={progressPct}
                  combo={boldCombo}
                  rightMeta={`${boldQuizIndex + 1} / ${boldQuizDeck.length}`}
                  onClose={() => switchMode('select')}
                  promptBadge={
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wa-season-accent)]">
                      <Highlighter className="w-3.5 h-3.5" />
                      <span>重要意味（太字）限定</span>
                    </span>
                  }
                  promptTitle="もっとも大事な意味（太字）を選んでください"
                  footer={
                    isAnswered ? (
                      <div
                        className={`rounded-2xl border p-4 space-y-3 animate-tanzaku-unfold ${
                          isPickedCorrect
                            ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)]'
                            : 'bg-[var(--wa-danger-bg)] border-[var(--wa-danger-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mincho font-bold text-sm sm:text-base ${
                              isPickedCorrect
                                ? 'text-[var(--wa-success)]'
                                : 'text-[var(--wa-danger)]'
                            }`}
                          >
                            {isPickedCorrect ? '重要意味を正解！' : '正解を確認しましょう'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(currentBoldQuestion.target.id)}
                            className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                              bookmarks.has(currentBoldQuestion.target.id)
                                ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)]'
                                : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                bookmarks.has(currentBoldQuestion.target.id) ? 'fill-current' : ''
                              }`}
                            />
                            <span>要復習</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleNextBoldQuestion}
                          className={`w-full min-h-[48px] wa-tactile-cta text-sm cursor-pointer ${
                            isPickedCorrect ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                          }`}
                        >
                          {boldQuizIndex + 1 < boldQuizDeck.length ? '次の問題へ' : '結果を見る'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full min-h-[48px] wa-tactile-cta wa-tactile-cta--disabled text-sm"
                      >
                        選択肢をタップしてください
                      </button>
                    )
                  }
                >
                  <div className="wa-deck-stack">
                    <div
                      key={`${currentBoldQuestion.target.id}-${boldQuizIndex}`}
                      className={`wa-deck-card px-5 py-7 sm:py-9 text-center space-y-2 ${
                        isAnswered
                          ? isPickedCorrect
                            ? 'wa-deck-card--correct'
                            : 'wa-deck-card--wrong'
                          : 'wa-deck-card--enter'
                      }`}
                    >
                      <div className="text-[11px] font-mono text-[var(--wa-ink-muted)]">
                        No.{currentBoldQuestion.target.id} ・{' '}
                        {getKobunPart(currentBoldQuestion.target.id)?.shortName}
                      </div>
                      <WordWithRelatedDisplay
                        word={currentBoldQuestion.target}
                        includeMeaningArea={false}
                        size="lg"
                        centered
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentBoldQuestion.choices.map((choice, idx) => {
                      const isPicked = boldSelectedIdx === idx;
                      let stateCls = '';
                      if (isAnswered) {
                        if (choice.isCorrect) stateCls = 'wa-tactile-choice--correct font-bold';
                        else if (isPicked) stateCls = 'wa-tactile-choice--wrong';
                        else stateCls = 'wa-tactile-choice--dim';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() => handleSelectBoldChoice(idx)}
                          className={`min-h-[68px] px-4 py-3.5 wa-tactile-choice text-center sm:text-left flex items-center justify-center sm:justify-start cursor-pointer disabled:cursor-default ${stateCls}`}
                        >
                          <span className="text-xs sm:text-sm font-bold leading-snug break-words">
                            {choice.meaningText}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </QuizStageFrame>
              );
            })()
          )
        ) : mode === 'reverse_quiz' ? (
          /* ================= 1C. REVERSE QUIZ (現代語→古語 逆引き) ================= */
          reverseFinished ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
                <ArrowRightLeft className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                <div className="text-xs font-bold text-[var(--wa-season-accent)] mb-1">
                  現代語から古語
                </div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)]">
                  逆引きクイズ 完了
                </h2>
                <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                  正答率 {Math.round((reverseCorrectCount / Math.max(1, reverseDeck.length)) * 100)}%
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">正解数</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-success)] mt-0.5 tabular-nums">
                    {reverseCorrectCount}{' '}
                    <span className="text-xs font-normal">/ {reverseDeck.length}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">最高連勝</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent)] mt-0.5 tabular-nums">
                    {reverseBestCombo} <span className="text-xs font-normal">連勝</span>
                  </div>
                </div>
              </div>

              {reverseMissedWords.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[var(--wa-season-soft)] dark:bg-[#361D22] border border-[var(--wa-season-accent)]/30 text-left space-y-2">
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#FAC5CB]">
                    間違えた単語（{reverseMissedWords.length}語）
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {reverseMissedWords.map(mw => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => handleToggleBookmark(mw.id)}
                        className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer flex items-center gap-1 ${
                          bookmarks.has(mw.id)
                            ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)] font-semibold'
                            : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        <span>{mw.word}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => restartReverseQuiz(reverseMissedWords)}
                    className="w-full min-h-[40px] wa-tactile-cta wa-tactile-cta--enji text-xs cursor-pointer"
                  >
                    間違えた単語だけやり直す
                  </button>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => restartReverseQuiz()}
                  className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            currentReverseQuestion && (() => {
              const isAnswered = reverseSelectedIdx !== null;
              const isPickedCorrect =
                isAnswered && currentReverseQuestion.choices[reverseSelectedIdx]?.isCorrect;
              const progressPct =
                ((reverseIndex + (isAnswered ? 1 : 0)) / Math.max(1, reverseDeck.length)) * 100;

              return (
                <QuizStageFrame
                  progressPct={progressPct}
                  combo={reverseCombo}
                  rightMeta={`${reverseIndex + 1} / ${reverseDeck.length}`}
                  onClose={() => switchMode('select')}
                  promptBadge={
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wa-season-accent)]">
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>現代語から古語</span>
                    </span>
                  }
                  promptTitle="この意味にあたる古文単語を選んでください"
                  footer={
                    isAnswered ? (
                      <div
                        className={`rounded-2xl border p-4 space-y-3 animate-tanzaku-unfold ${
                          isPickedCorrect
                            ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)]'
                            : 'bg-[var(--wa-danger-bg)] border-[var(--wa-danger-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mincho font-bold text-sm sm:text-base ${
                              isPickedCorrect
                                ? 'text-[var(--wa-success)]'
                                : 'text-[var(--wa-danger)]'
                            }`}
                          >
                            {isPickedCorrect
                              ? `正解！「${currentReverseQuestion.target.word}」`
                              : `正解は「${currentReverseQuestion.target.word}」`}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(currentReverseQuestion.target.id)}
                            className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                              bookmarks.has(currentReverseQuestion.target.id)
                                ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)]'
                                : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                bookmarks.has(currentReverseQuestion.target.id) ? 'fill-current' : ''
                              }`}
                            />
                            <span>要復習</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleNextReverseQuestion}
                          className={`w-full min-h-[48px] wa-tactile-cta text-sm cursor-pointer ${
                            isPickedCorrect ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                          }`}
                        >
                          {reverseIndex + 1 < reverseDeck.length ? '次の問題へ' : '結果を見る'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full min-h-[48px] wa-tactile-cta wa-tactile-cta--disabled text-sm"
                      >
                        古文単語をタップしてください
                      </button>
                    )
                  }
                >
                  <div className="wa-deck-stack">
                    <div
                      key={`${currentReverseQuestion.target.id}-${reverseIndex}`}
                      className={`wa-deck-card px-5 py-6 sm:py-8 text-center space-y-3 ${
                        isAnswered
                          ? isPickedCorrect
                            ? 'wa-deck-card--correct'
                            : 'wa-deck-card--wrong'
                          : 'wa-deck-card--enter'
                      }`}
                    >
                      <div className="text-[11px] font-mono text-[var(--wa-ink-muted)]">
                        No.{currentReverseQuestion.target.id} ・{' '}
                        {getKobunPart(currentReverseQuestion.target.id)?.shortName}
                      </div>
                      <div className="py-1 flex justify-center">
                        <MeaningDisplay
                          meaning={currentReverseQuestion.target.meaning}
                          meanings={currentReverseQuestion.target.meanings}
                          centered
                        />
                      </div>
                      {(currentReverseQuestion.target.partOfSpeech ||
                        currentReverseQuestion.target.conjugation) && (
                        <div className="flex justify-center">
                          <PartOfSpeechBadge
                            partOfSpeech={currentReverseQuestion.target.partOfSpeech}
                            conjugation={currentReverseQuestion.target.conjugation}
                            size="sm"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {currentReverseQuestion.choices.map((choice, idx) => {
                      const isPicked = reverseSelectedIdx === idx;
                      let stateCls = '';
                      if (isAnswered) {
                        if (choice.isCorrect) stateCls = 'wa-tactile-choice--correct font-bold';
                        else if (isPicked) stateCls = 'wa-tactile-choice--wrong';
                        else stateCls = 'wa-tactile-choice--dim';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={isAnswered}
                          onClick={() => handleSelectReverseChoice(idx)}
                          className={`min-h-[76px] p-3.5 wa-tactile-choice text-left flex items-center justify-center cursor-pointer disabled:cursor-default ${stateCls}`}
                        >
                          {choice.relatedForms && choice.relatedForms.length > 0 ? (
                            <div className="w-full overflow-x-auto">
                              <div className="flex items-stretch justify-center divide-x divide-[var(--wa-border)] gap-2">
                                <div className="min-w-0 pr-1.5 text-center">
                                  <div className="text-[9px] font-semibold text-[var(--wa-ink-muted)]">
                                    見出し語
                                  </div>
                                  <div className="font-mincho text-base sm:text-lg font-bold leading-snug">
                                    {choice.wordText}
                                  </div>
                                  {isAnswered && choice.kanjiText && (
                                    <div className="text-[11px] opacity-75 truncate">
                                      【{choice.kanjiText}】
                                    </div>
                                  )}
                                </div>
                                {choice.relatedForms.map((rel, rIdx) => (
                                  <div key={rIdx} className="min-w-0 pl-2 text-center">
                                    <div className="text-[9px] font-semibold text-[var(--wa-season-accent)]">
                                      {rel.relationType || '関連語'}
                                    </div>
                                    <div className="font-mincho text-base sm:text-lg font-bold leading-snug">
                                      {rel.word}
                                    </div>
                                    {isAnswered && rel.kanji && (
                                      <div className="text-[11px] opacity-75 truncate">
                                        【{rel.kanji}】
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="text-center min-w-0">
                              <div className="font-mincho text-lg sm:text-xl font-bold leading-snug truncate">
                                {choice.wordText}
                              </div>
                              {isAnswered && choice.kanjiText && (
                                <div className="text-[11px] opacity-75 truncate">
                                  【{choice.kanjiText}】
                                </div>
                              )}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </QuizStageFrame>
              );
            })()
          )
        ) : mode === 'polysemy_quiz' ? (
          /* ================= 1D. POLYSEMY ALL-MEANING QUIZ ================= */
          polyFinished ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
                <ListChecks className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                <div className="text-xs font-bold text-[var(--wa-season-accent)] mb-1">
                  多義語 意味すべて選び
                </div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)]">
                  多義語クイズ 完了
                </h2>
                <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                  全問一致率 {Math.round((polyCorrectCount / Math.max(1, polyDeck.length)) * 100)}%
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">全意味正解</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-success)] mt-0.5 tabular-nums">
                    {polyCorrectCount}{' '}
                    <span className="text-xs font-normal">/ {polyDeck.length}</span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[11px] text-[var(--wa-ink-muted)]">最高連勝</div>
                  <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent)] mt-0.5 tabular-nums">
                    {polyBestCombo} <span className="text-xs font-normal">連勝</span>
                  </div>
                </div>
              </div>

              {polyMissedWords.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[var(--wa-season-soft)] dark:bg-[#361D22] border border-[var(--wa-season-accent)]/30 text-left space-y-2">
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#FAC5CB]">
                    取りこぼした多義語（{polyMissedWords.length}語）
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {polyMissedWords.map(mw => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => handleToggleBookmark(mw.id)}
                        className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer flex items-center gap-1 ${
                          bookmarks.has(mw.id)
                            ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)] font-semibold'
                            : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        <span>{mw.word}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => restartPolyQuiz(polyMissedWords)}
                    className="w-full min-h-[40px] wa-tactile-cta wa-tactile-cta--enji text-xs cursor-pointer"
                  >
                    間違えた多義語だけやり直す
                  </button>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => restartPolyQuiz()}
                  className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            currentPolyQuestion && (() => {
              const progressPct =
                ((polyIndex + (polySubmitted ? 1 : 0)) / Math.max(1, polyDeck.length)) * 100;

              return (
                <QuizStageFrame
                  progressPct={progressPct}
                  combo={polyCombo}
                  rightMeta={`${polyIndex + 1} / ${polyDeck.length}`}
                  onClose={() => switchMode('select')}
                  promptBadge={
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wa-season-accent)]">
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>多義語チャレンジ</span>
                    </span>
                  }
                  promptTitle={`当てはまる意味をすべて（${currentPolyQuestion.trueCount}個）選んでください`}
                  footer={
                    !polySubmitted ? (
                      <button
                        type="button"
                        disabled={polySelectedUids.size === 0}
                        onClick={handleSubmitPoly}
                        className="w-full min-h-[48px] wa-tactile-cta wa-tactile-cta--enji text-sm cursor-pointer"
                      >
                        判定する（{polySelectedUids.size} / {currentPolyQuestion.trueCount}個選択中）
                      </button>
                    ) : (
                      <div
                        className={`rounded-2xl border p-4 space-y-3 animate-tanzaku-unfold ${
                          polyCurrentExactMatch
                            ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)]'
                            : 'bg-[var(--wa-danger-bg)] border-[var(--wa-danger-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mincho font-bold text-sm ${
                              polyCurrentExactMatch
                                ? 'text-[var(--wa-success)]'
                                : 'text-[var(--wa-danger)]'
                            }`}
                          >
                            {polyCurrentExactMatch
                              ? '完璧！すべての意味を当てました'
                              : '見落とし・誤選択を確認しましょう'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(currentPolyQuestion.target.id)}
                            className={`min-h-[34px] px-3 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                              bookmarks.has(currentPolyQuestion.target.id)
                                ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)]'
                                : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                bookmarks.has(currentPolyQuestion.target.id) ? 'fill-current' : ''
                              }`}
                            />
                            <span>要復習</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleNextPolyQuestion}
                          className={`w-full min-h-[48px] wa-tactile-cta text-sm cursor-pointer ${
                            polyCurrentExactMatch ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                          }`}
                        >
                          {polyIndex + 1 < polyDeck.length ? '次の多義語へ' : '結果を見る'}
                        </button>
                      </div>
                    )
                  }
                >
                  <div className="wa-deck-stack">
                    <div
                      key={`${currentPolyQuestion.target.id}-${polyIndex}`}
                      className={`wa-deck-card px-5 py-6 text-center space-y-2 ${
                        polySubmitted
                          ? polyCurrentExactMatch
                            ? 'wa-deck-card--correct'
                            : 'wa-deck-card--wrong'
                          : 'wa-deck-card--enter'
                      }`}
                    >
                      <div className="text-[11px] font-mono text-[var(--wa-ink-muted)]">
                        No.{currentPolyQuestion.target.id} ・{' '}
                        {getKobunPart(currentPolyQuestion.target.id)?.shortName}
                      </div>
                      <WordWithRelatedDisplay
                        word={currentPolyQuestion.target}
                        includeMeaningArea={false}
                        size="lg"
                        centered
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentPolyQuestion.options.map(opt => {
                      const isSelected = polySelectedUids.has(opt.uid);
                      let stateCls = isSelected ? 'wa-tactile-choice--selected' : '';
                      let badgeText: string | null = isSelected ? '選択中' : null;
                      let badgeCls = 'bg-[var(--wa-season-accent)] text-[#FDFBF6]';

                      if (polySubmitted) {
                        if (opt.isTrue && isSelected) {
                          stateCls = 'wa-tactile-choice--correct font-bold';
                          badgeText = '正解';
                          badgeCls = 'bg-[var(--wa-success)] text-white';
                        } else if (opt.isTrue && !isSelected) {
                          stateCls = 'border-[var(--wa-warning)] bg-[var(--wa-warning-bg)]';
                          badgeText = '見落とし';
                          badgeCls = 'bg-[var(--wa-warning)] text-white';
                        } else if (!opt.isTrue && isSelected) {
                          stateCls = 'wa-tactile-choice--wrong';
                          badgeText = '誤選択';
                          badgeCls = 'bg-[var(--wa-danger)] text-white';
                        } else {
                          stateCls = 'wa-tactile-choice--dim';
                          badgeText = null;
                        }
                      }

                      return (
                        <button
                          key={opt.uid}
                          type="button"
                          disabled={polySubmitted}
                          onClick={() => handleTogglePolyOption(opt.uid)}
                          className={`min-h-[58px] px-4 py-3 wa-tactile-choice text-left flex items-center justify-between gap-2.5 cursor-pointer disabled:cursor-default ${stateCls}`}
                        >
                          <span className="text-xs sm:text-sm font-medium leading-snug break-words">
                            {opt.text}
                          </span>
                          {badgeText && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${badgeCls}`}>
                              {badgeText}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </QuizStageFrame>
              );
            })()
          )
        ) : mode === 'timeattack' ? (
          /* ================= 2. 60-SECOND TIME ATTACK ================= */
          rushPhase === 'ready' ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
                <Zap className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div className="space-y-2">
                <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">60秒チャレンジ</h2>
                <p className="text-xs sm:text-sm text-[var(--wa-ink-muted)] leading-relaxed">
                  60秒間に何問答えられるか挑戦！連勝でスコア倍率が上がり、5連勝ごとに
                  <strong className="text-[var(--wa-season-accent)]"> +2.0秒</strong> 延長されます。
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">3連勝〜</div>
                  <div className="font-mono font-bold text-[var(--wa-season-accent)] mt-0.5">倍率 1.5倍</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">6連勝〜</div>
                  <div className="font-mono font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] mt-0.5">
                    倍率 2.0倍
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">自己ベスト</div>
                  <div className="font-mono font-bold text-[var(--wa-ink)] mt-0.5 tabular-nums">
                    {bestTimeAttackRecord}点
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={startTimeAttack}
                className="w-full min-h-[50px] wa-tactile-cta wa-tactile-cta--enji text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>60秒チャレンジ開始</span>
              </button>
            </div>
          ) : rushPhase === 'finished' ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
                <Trophy className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                {isNewRushHighScore && (
                  <div className="text-xs font-bold text-[var(--wa-season-accent)] mb-1">
                    自己最高記録更新！
                  </div>
                )}
                <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">タイムアップ！</h2>
                <div className="font-mono text-4xl font-bold text-[var(--wa-season-accent)] mt-2 tabular-nums">
                  {rushScore} <span className="text-sm font-normal text-[var(--wa-ink-muted)]">点</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">正解数</div>
                  <div className="font-mono text-lg font-bold text-[var(--wa-success)] tabular-nums">
                    {rushCorrectCount}/{rushAnsweredCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">最高連勝</div>
                  <div className="font-mono text-lg font-bold text-[var(--wa-season-accent)] tabular-nums">
                    {rushBestCombo}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">自己ベスト</div>
                  <div className="font-mono text-lg font-bold text-[var(--wa-ink)] tabular-nums">
                    {bestTimeAttackRecord}
                  </div>
                </div>
              </div>

              {rushMissedWords.length > 0 && (
                <div className="p-3 rounded-xl bg-[var(--wa-season-soft)] dark:bg-[#361D22] border border-[var(--wa-season-accent)]/30 text-left space-y-1.5">
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#FAC5CB]">
                    間違えた単語
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                    {rushMissedWords.map(mw => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => handleToggleBookmark(mw.id)}
                        className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer flex items-center gap-1 ${
                          bookmarks.has(mw.id)
                            ? 'bg-[var(--wa-warning-bg)] border-[var(--wa-warning-border)] text-[var(--wa-warning)] font-semibold'
                            : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                        }`}
                      >
                        <Star className={`w-3 h-3 ${bookmarks.has(mw.id) ? 'fill-current' : ''}`} />
                        <span>{mw.word}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={startTimeAttack}
                  className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            rushQuestion && (
              <QuizStageFrame
                progressPct={Math.min(100, (rushRemainingSec / 60) * 100)}
                progressActive={rushRemainingSec > 10}
                combo={rushCombo}
                onClose={() => switchMode('select')}
                rightMeta={
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-[var(--wa-season-accent)] font-bold">{rushScore}点</span>
                    <span>·</span>
                    <TimerIcon className="w-3 h-3" />
                    <span className={rushRemainingSec <= 10 ? 'text-[var(--wa-season-accent)] font-bold' : ''}>
                      {rushRemainingSec.toFixed(1)}s
                    </span>
                  </span>
                }
                promptBadge={
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wa-season-accent)] font-mono">
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>倍率 {rushMultiplier.toFixed(1)}倍</span>
                  </span>
                }
                promptTitle="素早く同じ意味を選んでください"
              >
                <div className="wa-deck-stack">
                  <div
                    key={`${rushQuestion.target.id}-${rushAnsweredCount}`}
                    className={`wa-deck-card px-5 py-7 text-center space-y-2 ${
                      rushFeedback
                        ? rushFeedback.isCorrect
                          ? 'wa-deck-card--correct'
                          : 'wa-deck-card--wrong'
                        : 'wa-deck-card--enter'
                    }`}
                  >
                    <div className="text-[11px] font-mono text-[var(--wa-ink-muted)]">
                      No.{rushQuestion.target.id}
                    </div>
                    <WordWithRelatedDisplay
                      word={rushQuestion.target}
                      includeMeaningArea={false}
                      showConjugation={false}
                      size="lg"
                      centered
                    />
                    {rushFeedback && (
                      <div
                        className={`inline-block mt-1 px-3 py-0.5 rounded-lg text-xs font-bold ${
                          rushFeedback.isCorrect
                            ? 'bg-[var(--wa-success-bg)] text-[var(--wa-success)]'
                            : 'bg-[var(--wa-danger-bg)] text-[var(--wa-danger)]'
                        }`}
                      >
                        {rushFeedback.deltaText}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {rushQuestion.choices.map((choice, idx) => {
                    let stateCls = '';
                    if (rushFeedback) {
                      if (choice.isCorrect) stateCls = 'wa-tactile-choice--correct font-bold';
                      else if (rushFeedback.idx === idx) stateCls = 'wa-tactile-choice--wrong';
                      else stateCls = 'wa-tactile-choice--dim';
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={rushFeedback !== null}
                        onClick={() => handleSelectRushChoice(idx)}
                        className={`min-h-[64px] px-4 py-3.5 wa-tactile-choice text-left text-xs sm:text-sm font-semibold leading-snug cursor-pointer disabled:cursor-default ${stateCls}`}
                      >
                        {choice.meaningText}
                      </button>
                    );
                  })}
                </div>
              </QuizStageFrame>
            )
          )
        ) : mode === 'memory' ? (
          /* ================= 3. MEMORY MATCH (神経衰弱) ================= */
          memoryFinished ? (
            <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
                <Trophy className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                {isNewMemoryBest && (
                  <div className="text-xs font-bold text-[var(--wa-season-accent)] mb-1">
                    最速クリア更新！
                  </div>
                )}
                <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">
                  神経衰弱 クリア！
                </h2>
                <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                  すべての古文単語と意味を揃えました。
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">クリア時間</div>
                  <div className="font-mono text-lg font-bold text-[var(--wa-success)] tabular-nums">
                    {memoryElapsedSec}秒
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">めくり回数</div>
                  <div className="font-mono text-lg font-bold text-[var(--wa-ink)] tabular-nums">
                    {memoryMoves}回
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                  <div className="text-[10px] text-[var(--wa-ink-muted)]">最速記録</div>
                  <div className="font-mono text-lg font-bold text-[var(--wa-season-accent)] tabular-nums">
                    {bestMemoryRecord ?? memoryElapsedSec}秒
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={restartMemory}
                  className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>ホームへ</span>
                </button>
              </div>
            </div>
          ) : (
            <QuizStageFrame
              progressPct={(matchedWordIds.size / Math.max(1, memoryCards.length / 2)) * 100}
              progressActive={matchedWordIds.size > 0}
              onClose={() => switchMode('select')}
              maxWidthClass="max-w-3xl"
              rightMeta={`${matchedWordIds.size}/${memoryCards.length / 2}組 ・ ${memoryElapsedSec}秒`}
              promptTitle="「古語」と「意味」のペアを揃えてください"
              footer={
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-mono text-[var(--wa-ink-muted)]">
                    めくり回数：{memoryMoves}回
                  </span>
                  <button
                    type="button"
                    onClick={restartMemory}
                    className="wa-tactile-choice px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>シャッフル</span>
                  </button>
                </div>
              }
            >
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {memoryCards.map((card, idx) => {
                  const isMatched = matchedWordIds.has(card.wordId);
                  const isFlippedCard = isMatched || flippedIndices.includes(idx);

                  return (
                    <button
                      key={card.uid}
                      type="button"
                      disabled={isMatched || memoryLocked}
                      onClick={() => handleFlipMemoryCard(idx)}
                      className={`min-h-[96px] sm:min-h-[116px] p-2.5 rounded-2xl border-2 border-b-[4px] transition-all flex flex-col items-center justify-center text-center cursor-pointer disabled:cursor-default ${
                        isMatched
                          ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success)] text-[var(--wa-success)]'
                          : isFlippedCard
                          ? card.kind === 'word'
                            ? 'bg-[var(--wa-surface)] border-[var(--wa-season-accent)] text-[var(--wa-ink)]'
                            : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border-strong)] text-[var(--wa-ink)]'
                          : 'bg-[#2B1F21] border-[#4A3337] hover:border-[var(--wa-season-accent)] text-[#F2E7E0] active:translate-y-[1px]'
                      }`}
                    >
                      {isFlippedCard ? (
                        <>
                          <span
                            className={`text-[10px] font-bold mb-1 px-1.5 py-0.5 rounded ${
                              isMatched
                                ? 'bg-[var(--wa-success)] text-white'
                                : card.kind === 'word'
                                ? 'bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)]'
                                : 'bg-[var(--wa-surface-elevated)] text-[var(--wa-ink-muted)]'
                            }`}
                          >
                            {card.kind === 'word' ? '古語' : '意味'}
                          </span>
                          {card.kind === 'word' &&
                          card.wordItem.relatedForms &&
                          card.wordItem.relatedForms.length > 0 ? (
                            <div className="flex items-center justify-center gap-1.5 divide-x divide-[var(--wa-border)] flex-wrap">
                              <span className="font-mincho text-sm sm:text-base font-bold">
                                {card.text}
                              </span>
                              {card.wordItem.relatedForms.map((rel, rIdx) => (
                                <span
                                  key={rIdx}
                                  className="pl-1.5 font-mincho text-sm sm:text-base font-bold"
                                >
                                  {rel.word}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span
                              className={`${
                                card.kind === 'word'
                                  ? 'font-mincho text-base sm:text-lg font-bold'
                                  : 'text-[11px] sm:text-xs font-medium leading-snug line-clamp-3'
                              }`}
                            >
                              {card.text}
                            </span>
                          )}
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 opacity-80">
                          <UmeBlossomSvg className="w-6 h-6" petalColor="#E0949D" />
                          <span className="font-mincho text-[10px] tracking-widest">言の葉札</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </QuizStageFrame>
          )
        ) : flashFinished ? (
          /* ================= 4. FLASHCARD FINISHED ================= */
          <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
            <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-sm">
              <CheckCircle className="w-8 h-8" />
              <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
            </div>

            <div>
              <h2 className="font-mincho text-xl font-bold text-[var(--wa-ink)]">
                めくりカード 完了
              </h2>
              <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                {flashDeck.length} 枚のカードを確認しました。
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[var(--wa-success-bg)] border border-[var(--wa-success-border)]">
                <div className="text-[11px] text-[var(--wa-success)]">覚えたカード</div>
                <div className="font-mono text-2xl font-bold text-[var(--wa-success)] mt-0.5 tabular-nums">
                  {flashMasteredSessionCount} 枚
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--wa-warning-bg)] border border-[var(--wa-warning-border)]">
                <div className="text-[11px] text-[var(--wa-warning)]">要復習のカード</div>
                <div className="font-mono text-2xl font-bold text-[var(--wa-warning)] mt-0.5 tabular-nums">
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
                className="w-full min-h-[46px] wa-tactile-cta wa-tactile-cta--enji text-xs cursor-pointer"
              >
                要復習の {flashReviewIds.length} 枚だけをもう一度確認
              </button>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => restartFlashcards()}
                className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold cursor-pointer"
              >
                最初から
              </button>
              <button
                type="button"
                onClick={handleExit}
                className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs cursor-pointer"
              >
                ホームへ
              </button>
            </div>
          </div>
        ) : (
          /* ACTIVE 3D FLIP FLASHCARD */
          currentFlashWord && (
            <QuizStageFrame
              progressPct={((flashIndex + 1) / Math.max(1, flashDeck.length)) * 100}
              onClose={() => switchMode('select')}
              maxWidthClass={
                currentFlashWord.relatedForms && currentFlashWord.relatedForms.length > 0
                  ? 'max-w-2xl'
                  : 'max-w-lg'
              }
              rightMeta={`${flashIndex + 1} / ${flashDeck.length}`}
              promptTitle="カードをタップして意味を確認しましょう"
              footer={
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleFlashJudge(false)}
                    className="wa-tactile-choice min-h-[54px] px-4 py-3 font-bold text-xs sm:text-sm text-[var(--wa-warning)] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Star className="w-4 h-4 fill-current" />
                    <span>まだ・要復習</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFlashJudge(true)}
                    className="wa-tactile-cta wa-tactile-cta--green min-h-[54px] px-4 py-3 text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>覚えた！次へ</span>
                  </button>
                </div>
              }
            >
              <div
                onClick={() => {
                  if (settings.soundEnabled) playCardFlipSound(settings.soundVolume);
                  setIsFlipped(f => !f);
                }}
                className="perspective-1000 w-full cursor-pointer wa-deck-stack"
              >
                <div
                  className={`relative w-full z-[2] ${
                    currentFlashWord.relatedForms && currentFlashWord.relatedForms.length > 0
                      ? 'min-h-[340px] sm:min-h-[380px]'
                      : 'min-h-[290px] sm:min-h-[330px]'
                  } transition-transform duration-500 transform-style-3d ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* FRONT */}
                  <div className="absolute inset-0 backface-hidden wa-deck-card p-6 sm:p-8 flex flex-col items-center justify-between text-center overflow-y-auto">
                    <div className="w-full flex items-center justify-between text-xs text-[var(--wa-ink-muted)] font-mono shrink-0">
                      <span>
                        No.{currentFlashWord.id} ・ {getKobunPart(currentFlashWord.id)?.shortName}
                      </span>
                    </div>

                    <div className="w-full py-3">
                      <WordWithRelatedDisplay
                        word={currentFlashWord}
                        includeMeaningArea={false}
                        size="lg"
                        centered
                      />
                    </div>

                    <div className="text-xs text-[var(--wa-ink-muted)] font-mincho shrink-0">
                      タップして意味を確認
                    </div>
                  </div>

                  {/* BACK */}
                  <div className="absolute inset-0 backface-hidden rotate-y-180 wa-deck-card p-5 sm:p-7 flex flex-col items-center justify-between text-center overflow-y-auto">
                    <div className="w-full flex items-center justify-between pb-2 border-b border-[var(--wa-border-subtle)] text-xs shrink-0">
                      <span className="font-mincho font-bold text-[var(--wa-ink)]">
                        {currentFlashWord.word}
                        {currentFlashWord.kanji ? `（${currentFlashWord.kanji}）` : ''}
                      </span>
                      <span className="font-mono text-[var(--wa-ink-muted)]">
                        No.{currentFlashWord.id}
                      </span>
                    </div>

                    <div className="py-3 w-full">
                      <WordWithRelatedDisplay
                        word={currentFlashWord}
                        showMeanings
                        includeMeaningArea
                        showNotes
                        mnemonic={getWordKnowledge(currentFlashWord, allWords).mnemonic}
                        size="md"
                        centered
                      />
                    </div>

                    <div className="text-xs text-[var(--wa-ink-muted)] shrink-0">
                      下のボタンで記録して次へ
                    </div>
                  </div>
                </div>
              </div>
            </QuizStageFrame>
          )
        )}
          </div>
        </div>
      </main>
    </div>
  );
};
