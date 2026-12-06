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
  Zap,
  Grid2x2,
  Timer as TimerIcon,
} from 'lucide-react';
import { WordItem, TimerSettings, getKobunPart } from '../types';
import { speakWord, playAlertSound } from '../utils/audio';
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
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../utils/meaning';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { UmeBlossomSvg } from './JapaneseDecorations';
import { SiteLogo } from './SiteLogo';

export type DojoMode = 'select' | 'quiz' | 'timeattack' | 'memory' | 'flashcard';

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
  onExit,
}) => {
  const [mode, setMode] = useState<DojoMode>(initialMode);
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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (mode === 'quiz') {
      persistSession(quizIndex + (quizFinished ? 0 : 1), quizFinished);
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
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    sessionStartRef.current = Date.now();
    savedRef.current = false;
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
      recordWordHit(currentQuestion.target.id);
      const nextCombo = combo + 1;
      setCorrectCount(c => c + 1);
      setCombo(nextCombo);
      setBestCombo(b => Math.max(b, nextCombo));
      if (settings.soundEnabled) playAlertSound('ping', settings.soundVolume * 0.5);
      if (nextCombo === 5 || nextCombo === 10) fireConfetti(false);
    } else {
      recordWordMiss(currentQuestion.target.id);
      setCombo(0);
      setMissedWords(prev =>
        prev.some(w => w.id === currentQuestion.target.id) ? prev : [...prev, currentQuestion.target]
      );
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
      }
      if (settings.soundEnabled) playAlertSound('ping', settings.soundVolume * 0.5);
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
      if (settings.soundEnabled) playAlertSound('beep', settings.soundVolume * 0.4);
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
    if (card.kind === 'word' && settings.speechEnabled) {
      speakWord(card.wordItem.word, card.wordItem.reading || card.wordItem.word);
    }

    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      setMemoryMoves(m => m + 1);
      const first = memoryCards[nextFlipped[0]];
      const second = memoryCards[nextFlipped[1]];

      if (first.wordId === second.wordId && first.kind !== second.kind) {
        // Matched!
        recordWordHit(first.wordId);
        if (settings.soundEnabled) playAlertSound('ping', settings.soundVolume * 0.5);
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
          if (settings.soundEnabled) playAlertSound('chime', settings.soundVolume);
          persistSession(totalPairs, true, Math.max(2, memoryElapsedSec));
        }
      } else {
        // Mismatch — record miss slightly & hide after brief look
        recordWordMiss(first.wordId);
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
      if (!mastered.has(currentFlashWord.id)) {
        handleToggleMastered(currentFlashWord.id);
      }
      setFlashMasteredSessionCount(c => c + 1);
    } else {
      recordWordMiss(currentFlashWord.id);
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
    if (mode === 'timeattack' && validAllForRush.length < 4) {
      return '60秒タイムアタックを始めるには、意味が入力された単語が全体で4語以上必要です。';
    }
    if (mode === 'memory' && memoryCards.length < 4) {
      return '古文神経衰弱を始めるには、異なる意味を持つ単語が2語以上必要です。';
    }
    if (mode === 'flashcard' && flashDeck.length === 0) {
      return 'めくり稽古を行う単語がありません。ホーム画面で範囲を確認してください。';
    }
    return null;
  }, [mode, quizDeck.length, validAllForRush.length, memoryCards.length, flashDeck.length]);

  const modeTabs: Array<{
    id: DojoMode;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    activeBg: string;
  }> = [
    { id: 'quiz', label: 'かるた四択', shortLabel: 'かるた', icon: Sparkles, activeBg: 'bg-[#B83B2A]' },
    { id: 'timeattack', label: '60秒疾風', shortLabel: '60秒', icon: Zap, activeBg: 'bg-[#B46914]' },
    { id: 'memory', label: '神経衰弱', shortLabel: '札合', icon: Grid2x2, activeBg: 'bg-[#2F5D46]' },
    { id: 'flashcard', label: 'めくり札', shortLabel: 'めくり', icon: Layers, activeBg: 'bg-[#1E3F5A]' },
  ];

  return (
    <div className="fixed inset-0 h-[100dvh] washi-canvas text-[#1F1B18] flex flex-col justify-between overflow-hidden select-none z-40">
      {/* Compact Header */}
      <header className="shrink-0 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-2.5 sm:px-6 py-2.5 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExit}
            className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1F1B18] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">ホーム</span>
          </button>
          <SiteLogo className="w-7 h-7 sm:w-8 sm:h-8" />
          {mode !== 'select' && (
            <button
              type="button"
              onClick={() => switchMode('select')}
              className="min-h-[40px] px-2 sm:px-2.5 py-1.5 rounded-lg border border-[#D4CBB8] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-semibold text-[#8C2A1C] cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center"
            >
              <span className="sm:hidden">道場</span>
              <span className="hidden sm:inline">4種選択</span>
            </button>
          )}
        </div>

        {/* 4-Mode Switcher or Hub Title */}
        {mode === 'select' ? (
          <div className="flex items-center gap-2 font-mincho font-bold text-sm sm:text-base text-[#1F1B18]">
            <span>ゲーム道場（四つの稽古）</span>
          </div>
        ) : (
          <div className="inline-flex p-1 rounded-xl bg-[#EFE8D8] border border-[#DDD4C0] overflow-x-auto max-w-full">
            {modeTabs.map(tab => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchMode(tab.id)}
                  className={`min-h-[34px] px-2 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? `${tab.activeBg} text-[#FCF9F2] shadow-xs`
                      : 'text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="text-xs font-mono tabular-nums text-[#5C544B] shrink-0 hidden sm:block min-w-[46px] text-right">
          {mode === 'select' && <span>{words.length}語</span>}
          {mode === 'quiz' && !quizFinished && quizDeck.length > 0 && (
            <span>
              {quizIndex + 1}/{quizDeck.length}
            </span>
          )}
          {mode === 'timeattack' && (
            <span className={rushRemainingSec <= 10 && rushPhase === 'running' ? 'text-[#B83B2A] font-bold' : ''}>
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
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {mode === 'select' ? (
          /* ================= 0. 4-CHOICE GAME DOJO HUB ================= */
          <div className="w-full max-w-4xl space-y-5 sm:space-y-6 animate-wa-rise my-auto py-2">
            <div className="text-center space-y-2 px-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-mincho font-bold tracking-[0.22em] text-[#B83B2A]">
                <UmeBlossomSvg className="w-4 h-4 animate-wa-ume" petalColor="#B83B2A" />
                <span>道場の演目を選ぶ</span>
                <UmeBlossomSvg className="w-4 h-4 animate-wa-ume" petalColor="#B83B2A" />
              </div>
              <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1F1B18]">
                どの道場で稽古しますか？
              </h1>
              <p className="text-xs sm:text-sm text-[#5C544B]">
                現在の選択範囲（No.{settings.rangeStart}〜{settings.rangeEnd}・{words.length}語）をもとに4種類のゲームで学習できます。
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5">
              {[
                {
                  id: 'quiz' as DojoMode,
                  title: 'かるた',
                  subtitle: '四択・10問勝負',
                  desc: '古語に合う現代語訳を4択から選ぶ王道稽古。音声読み上げと連勝コンボに対応しています。',
                  recordLabel: `最高連勝：${bestKarutaComboRecord}連勝`,
                  icon: Sparkles,
                  accentBorder: 'border-[#B83B2A]/40 hover:border-[#B83B2A]',
                  iconBg: 'bg-[#B83B2A] text-[#FCF9F2]',
                  actionText: 'かるたを始める →',
                  actionColor: 'text-[#B83B2A]',
                  disabled: quizDeck.length === 0,
                },
                {
                  id: 'timeattack' as DojoMode,
                  title: '60秒疾風',
                  subtitle: 'タイムアタック',
                  desc: '60秒間で何語答えられるか挑戦！連勝でスコア倍率が上がり、5連勝ごとに+2秒延長されます。',
                  recordLabel: `歴代最高：${bestTimeAttackRecord}点`,
                  icon: Zap,
                  accentBorder: 'border-[#B46914]/40 hover:border-[#B46914]',
                  iconBg: 'bg-[#B46914] text-[#FCF9F2]',
                  actionText: '60秒疾風へ →',
                  actionColor: 'text-[#B46914]',
                  disabled: validAllForRush.length < 4,
                },
                {
                  id: 'memory' as DojoMode,
                  title: '神経衰弱',
                  subtitle: '古語 × 意味 札合わせ',
                  desc: '裏返った12枚の札から「古文単語」と「現代語訳」のペアを揃える記憶パズルです。',
                  recordLabel:
                    bestMemoryRecord !== null ? `最速記録：${bestMemoryRecord}秒` : '最速記録：未挑戦',
                  icon: Grid2x2,
                  accentBorder: 'border-[#2F5D46]/40 hover:border-[#2F5D46]',
                  iconBg: 'bg-[#2F5D46] text-[#FCF9F2]',
                  actionText: '神経衰弱を始める →',
                  actionColor: 'text-[#2F5D46]',
                  disabled: memoryCards.length < 4,
                },
                {
                  id: 'flashcard' as DojoMode,
                  title: 'めくり札',
                  subtitle: '両面カード暗記',
                  desc: '札をタップして意味と備考・派生語を確認し、「覚えた」「要復習」に仕分けます。',
                  recordLabel: `対象札：${words.length}枚`,
                  icon: Layers,
                  accentBorder: 'border-[#1E3F5A]/40 hover:border-[#1E3F5A]',
                  iconBg: 'bg-[#1E3F5A] text-[#FCF9F2]',
                  actionText: 'めくり札を始める →',
                  actionColor: 'text-[#1E3F5A]',
                  disabled: words.length === 0,
                },
              ].map(card => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={card.disabled}
                    onClick={() => switchMode(card.id)}
                    className={`wa-card rounded-2xl p-5 sm:p-6 text-left border transition-all flex flex-col justify-between gap-4 cursor-pointer hover:-translate-y-0.5 active:scale-[0.99] disabled:opacity-45 disabled:pointer-events-none ${card.accentBorder}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-xs shrink-0 ${card.iconBg}`}
                          >
                            <Icon className="w-6 h-6" />
                          </div>
                          <div>
                            <div className="text-[11px] font-medium text-[#6B635B]">
                              {card.subtitle}
                            </div>
                            <h2 className="font-mincho text-xl font-bold text-[#1F1B18]">
                              {card.title}
                            </h2>
                          </div>
                        </div>
                        <span className="px-2 py-1 rounded-md bg-[#F5F0E6] border border-[#E5DEC9] text-[11px] font-mono tabular-nums text-[#5C544B] shrink-0">
                          {card.recordLabel}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#5C544B] leading-relaxed">
                        {card.desc}
                      </p>
                    </div>

                    <div
                      className={`pt-2.5 border-t border-[#E5DEC9]/80 flex items-center justify-end text-xs sm:text-sm font-bold ${card.actionColor}`}
                    >
                      <span>{card.actionText}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : emptyState ? (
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
          /* ================= 1. KARUTA QUIZ ================= */
          quizFinished ? (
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
            currentQuestion && (
              <div className="w-full max-w-2xl flex flex-col gap-3 sm:gap-4 animate-wa-rise">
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
        ) : mode === 'timeattack' ? (
          /* ================= 2. 60-SECOND TIME ATTACK (疾風) ================= */
          rushPhase === 'ready' ? (
            <div className="w-full max-w-md wa-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#B46914] text-[#FCF9F2] shadow-sm">
                <Zap className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div className="space-y-2">
                <h2 className="font-mincho text-2xl font-bold text-[#1F1B18]">60秒 疾風タイムアタック</h2>
                <p className="text-xs sm:text-sm text-[#5C544B] leading-relaxed">
                  60秒間に何語答えられるか挑戦！連続正解で倍率が上がり、5連勝ごとに <strong className="text-[#B83B2A]">+2.0秒</strong> 延長されます。
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#6B635B]">3連勝〜</div>
                  <div className="font-mono font-bold text-[#B46914] mt-0.5">×1.5倍</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#6B635B]">6連勝〜</div>
                  <div className="font-mono font-bold text-[#B83B2A] mt-0.5">×2.0倍</div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#6B635B]">現在の最高</div>
                  <div className="font-mono font-bold text-[#1F1B18] mt-0.5 tabular-nums">
                    {bestTimeAttackRecord}点
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={startTimeAttack}
                className="w-full min-h-[50px] rounded-xl bg-[#B46914] hover:bg-[#92520D] text-[#FCF9F2] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Zap className="w-4 h-4 fill-current" />
                <span>60秒チャレンジ開始</span>
              </button>
            </div>
          ) : rushPhase === 'finished' ? (
            <div className="w-full max-w-md wa-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#B46914] text-[#FCF9F2] shadow-sm">
                <Trophy className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                {isNewRushHighScore && (
                  <div className="inline-block px-2.5 py-0.5 rounded bg-[#B83B2A] text-[#FCF9F2] text-[10px] font-bold mb-1.5">
                    自己最高記録更新！
                  </div>
                )}
                <h2 className="font-mincho text-2xl font-bold text-[#1F1B18]">タイムアップ！</h2>
                <div className="font-mono text-4xl font-bold text-[#B46914] mt-2 tabular-nums">
                  {rushScore} <span className="text-sm font-normal text-[#5C544B]">点</span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#5C544B]">正解数</div>
                  <div className="font-mono text-lg font-bold text-[#2F5D46] tabular-nums">
                    {rushCorrectCount}/{rushAnsweredCount}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#5C544B]">最高連勝</div>
                  <div className="font-mono text-lg font-bold text-[#B83B2A] tabular-nums">
                    {rushBestCombo}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#5C544B]">歴代最高</div>
                  <div className="font-mono text-lg font-bold text-[#1F1B18] tabular-nums">
                    {bestTimeAttackRecord}
                  </div>
                </div>
              </div>

              {rushMissedWords.length > 0 && (
                <div className="p-3 rounded-xl bg-[#FDF2F0] border border-[#B83B2A]/30 text-left space-y-1.5">
                  <div className="text-xs font-bold text-[#8C2A1C]">
                    ミスした単語（ダッシュボードへ記録済）
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                    {rushMissedWords.map(mw => (
                      <button
                        key={mw.id}
                        type="button"
                        onClick={() => handleToggleBookmark(mw.id)}
                        className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer flex items-center gap-1 ${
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
                </div>
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={startTimeAttack}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#B46914] hover:bg-[#92520D] text-[#FCF9F2] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>もう一度</span>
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
            rushQuestion && (
              <div className="w-full max-w-2xl flex flex-col gap-3 sm:gap-4">
                {/* Score & Countdown HUD */}
                <div className="wa-card rounded-xl p-3 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-base text-[#B46914] tabular-nums">
                        {rushScore}点
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#EFE8D8] border border-[#DDD4C0] font-mono font-bold text-[#1F1B18]">
                        ×{rushMultiplier.toFixed(1)}
                      </span>
                      {rushCombo >= 2 && (
                        <span className="inline-flex items-center gap-1 text-[#B83B2A] font-bold">
                          <Flame className="w-3.5 h-3.5 fill-current" />
                          {rushCombo}連勝
                        </span>
                      )}
                    </div>
                    <div
                      className={`flex items-center gap-1 font-mono font-bold text-base tabular-nums ${
                        rushRemainingSec <= 10 ? 'text-[#B83B2A]' : 'text-[#1F1B18]'
                      }`}
                    >
                      <TimerIcon className="w-4 h-4" />
                      <span>{rushRemainingSec.toFixed(1)}秒</span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-[#E5DEC9] rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, (rushRemainingSec / 60) * 100)}%` }}
                      className={`h-full transition-all duration-100 ${
                        rushRemainingSec <= 10 ? 'bg-[#B83B2A]' : 'bg-[#B46914]'
                      }`}
                    />
                  </div>
                </div>

                {/* Question Card */}
                <div className="wa-card rounded-2xl p-5 sm:p-7 text-center space-y-2 relative">
                  <div className="text-[11px] font-mono text-[#6B635B]">No.{rushQuestion.target.id}</div>
                  <div className="font-mincho text-3xl sm:text-4xl font-bold text-[#1F1B18]">
                    {rushQuestion.target.word}
                  </div>
                  {rushQuestion.target.kanji && (
                    <div className="text-xs font-mincho text-[#5C544B]">
                      【{rushQuestion.target.kanji}】
                    </div>
                  )}
                  {rushFeedback && (
                    <div
                      className={`inline-block mt-1 px-3 py-0.5 rounded text-xs font-bold ${
                        rushFeedback.isCorrect
                          ? 'bg-[#ECFDF5] text-[#2F5D46]'
                          : 'bg-[#FDF2F0] text-[#B83B2A]'
                      }`}
                    >
                      {rushFeedback.deltaText}
                    </div>
                  )}
                </div>

                {/* Choices */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {rushQuestion.choices.map((choice, idx) => {
                    let cls =
                      'bg-[#FCF9F2] border-[#D4CBB8] hover:border-[#B46914] hover:bg-[#F5F0E6] text-[#1F1B18]';
                    if (rushFeedback) {
                      if (choice.isCorrect) {
                        cls = 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F]';
                      } else if (rushFeedback.idx === idx) {
                        cls = 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]';
                      }
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={rushFeedback !== null}
                        onClick={() => handleSelectRushChoice(idx)}
                        className={`min-h-[58px] p-3.5 rounded-xl border text-left transition-colors cursor-pointer text-xs sm:text-sm font-medium leading-snug ${cls}`}
                      >
                        {choice.meaningText}
                      </button>
                    );
                  })}
                </div>
              </div>
            )
          )
        ) : mode === 'memory' ? (
          /* ================= 3. MEMORY MATCH (古文神経衰弱) ================= */
          memoryFinished ? (
            <div className="w-full max-w-md wa-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-wa-rise">
              <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#2F5D46] text-[#FCF9F2] shadow-sm">
                <Trophy className="w-8 h-8" />
                <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
              </div>

              <div>
                {isNewMemoryBest && (
                  <div className="inline-block px-2.5 py-0.5 rounded bg-[#2F5D46] text-[#FCF9F2] text-[10px] font-bold mb-1.5">
                    最速クリア更新！
                  </div>
                )}
                <h2 className="font-mincho text-2xl font-bold text-[#1F1B18]">札合わせ 制覇！</h2>
                <p className="text-xs text-[#5C544B] mt-1">すべての古文単語と意味を揃えました。</p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#5C544B]">クリア時間</div>
                  <div className="font-mono text-lg font-bold text-[#2F5D46] tabular-nums">
                    {memoryElapsedSec}秒
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#5C544B]">手数</div>
                  <div className="font-mono text-lg font-bold text-[#1F1B18] tabular-nums">
                    {memoryMoves}回
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#5C544B]">最速記録</div>
                  <div className="font-mono text-lg font-bold text-[#B83B2A] tabular-nums">
                    {bestMemoryRecord ?? memoryElapsedSec}秒
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={restartMemory}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#2F5D46] hover:bg-[#234735] text-[#FCF9F2] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>新しい札で遊ぶ</span>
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
            <div className="w-full max-w-3xl flex flex-col gap-3 sm:gap-4 animate-wa-rise">
              <div className="flex items-center justify-between text-xs px-1">
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span>
                    揃い <strong className="text-[#2F5D46]">{matchedWordIds.size}</strong>/{memoryCards.length / 2}組
                  </span>
                  <span className="text-[#6B635B]">手数 {memoryMoves}回</span>
                  <span className="text-[#6B635B]">{memoryElapsedSec}秒</span>
                </div>
                <button
                  type="button"
                  onClick={restartMemory}
                  className="px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>シャッフル</span>
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
                {memoryCards.map((card, idx) => {
                  const isMatched = matchedWordIds.has(card.wordId);
                  const isFlippedCard = isMatched || flippedIndices.includes(idx);

                  return (
                    <button
                      key={card.uid}
                      type="button"
                      disabled={isMatched || memoryLocked}
                      onClick={() => handleFlipMemoryCard(idx)}
                      className={`min-h-[92px] sm:min-h-[112px] p-2.5 rounded-xl border transition-all flex flex-col items-center justify-center text-center cursor-pointer disabled:cursor-default ${
                        isMatched
                          ? 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F]'
                          : isFlippedCard
                          ? card.kind === 'word'
                            ? 'bg-[#FCF9F2] border-[#B83B2A] text-[#1F1B18] shadow-sm'
                            : 'bg-[#F5F0E6] border-[#1E3F5A] text-[#1F1B18] shadow-sm'
                          : 'bg-gradient-to-br from-[#2C2420] to-[#1A1614] border-[#4A3F38] hover:border-[#B83B2A] text-[#D4CBB8]'
                      }`}
                    >
                      {isFlippedCard ? (
                        <>
                          <span
                            className={`text-[10px] font-mono mb-1 px-1.5 py-0.5 rounded ${
                              isMatched
                                ? 'bg-[#2F5D46] text-[#FCF9F2]'
                                : card.kind === 'word'
                                ? 'bg-[#FDF2F0] text-[#B83B2A]'
                                : 'bg-[#F0F4F8] text-[#1E3F5A]'
                            }`}
                          >
                            {card.kind === 'word' ? '古語' : '意味'}
                          </span>
                          <span
                            className={`${
                              card.kind === 'word'
                                ? 'font-mincho text-base sm:text-lg font-bold'
                                : 'text-[11px] sm:text-xs font-medium leading-snug line-clamp-3'
                            }`}
                          >
                            {card.text}
                          </span>
                        </>
                      ) : (
                        <div className="flex flex-col items-center gap-1 opacity-75">
                          <UmeBlossomSvg className="w-6 h-6" petalColor="#D97683" />
                          <span className="font-mincho text-[10px] tracking-widest">言の葉札</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )
        ) : flashFinished ? (
          /* ================= 4. FLASHCARD FINISHED ================= */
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
