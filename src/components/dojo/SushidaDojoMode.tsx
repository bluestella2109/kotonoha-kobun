import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Music,
  Flame,
  Lightbulb,
  Coins,
  TrendingUp,
  TrendingDown,
  Utensils,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import { WordItem, TimerSettings } from '../../types';
import {
  playSushiKeyClickSound,
  playSushiBackspaceSound,
  playSushiUrgentTickSound,
  playSushiErrorTapSound,
  playSushiServeSound,
  playSushiCashSound,
  playSushiComboFeverSound,
  playSushiMissSound,
  playDojoFanfareSound,
  playHyoshigiSound,
  playCardFlipSound,
  startSushiBgm,
  stopSushiBgm,
  setSushiBgmOptions,
} from '../../utils/audio';
import { recordLearningSession } from '../../utils/history';
import {
  getGamificationStats,
  recordSushidaResult,
  recordWordHit,
  recordWordMiss,
} from '../../utils/gamification';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../../utils/meaning';
import { getWordKnowledge } from '../../utils/wordKnowledge';
import {
  convertRomajiLive,
  judgeSushidaInput,
  getSushidaTargetCandidates,
} from '../../utils/sushidaRomaji';
import { StampCelebrationOverlay, StampCelebrationData } from '../StampCelebrationOverlay';
import {
  SUSHI_VARIETIES,
  SushiVariety,
  SushiPlateIllustration,
  SushiChefIllustration,
} from './SushidaArtwork';
import {
  SushidaKeyboard,
  SushidaKeyboardLayout,
  applyKanaModifier,
  canApplyKanaModifier,
} from './SushidaKeyboard';

interface SushidaDojoModeProps {
  words: WordItem[];
  allWords: WordItem[];
  settings: TimerSettings;
  onBackToDojo: () => void;
  onExitToHome: () => void;
}

type SushidaPhase = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'ROUND_SUMMARY';
type CourseId = 'easy' | 'normal' | 'hard';
type HintPolicy = 'auto' | 'always' | 'none';
type DeckSourceMode = 'supplement' | 'range_only';

interface CourseConfig {
  id: CourseId;
  label: string;
  badge: string;
  secondsPerPlate: number;
  plateCount: number;
  entryFee: number;
  yenPerPlate: number;
  accentColor: string;
  desc: string;
}

const ENTRY_FEE_YEN = 3000;
const YEN_PER_PLATE = 100;
const KB_LAYOUT_STORAGE_KEY = 'kobuntimer_sushida_kb_layout_v1';

const COURSES: Record<CourseId, CourseConfig> = {
  easy: {
    id: 'easy',
    label: 'お手軽・梅コース',
    badge: 'ゆっくり 10秒 / 全35皿',
    secondsPerPlate: 10.0,
    plateCount: 35,
    entryFee: ENTRY_FEE_YEN,
    yenPerPlate: YEN_PER_PLATE,
    accentColor: '#2F5D46',
    desc: '1皿10秒でじっくり味わう。最大3,500円分（+500円お得）まで狙えます。',
  },
  normal: {
    id: 'normal',
    label: 'お勧め・竹コース',
    badge: '標準 7.5秒 / 全42皿',
    secondsPerPlate: 7.5,
    plateCount: 42,
    entryFee: ENTRY_FEE_YEN,
    yenPerPlate: YEN_PER_PLATE,
    accentColor: '#B46914',
    desc: '本家さながらの爽快テンポ！最大4,200円分（+1,200円お得）を目指せます。',
  },
  hard: {
    id: 'hard',
    label: '高級通・松コース',
    badge: '高速 5.5秒 / 全50皿',
    secondsPerPlate: 5.5,
    plateCount: 50,
    entryFee: ENTRY_FEE_YEN,
    yenPerPlate: YEN_PER_PLATE,
    accentColor: '#B83B2A',
    desc: '超高速回転レーン！完食できれば最大5,000円分（+2,000円の大黒字）！',
  },
};

interface PlateOrder {
  uid: string;
  word: WordItem;
  meaningSummary: string;
  sushi: SushiVariety;
  primaryTarget: string;
}

interface FloatingCoin {
  id: number;
  text: string;
  isBonus?: boolean;
}

function getDefaultKeyboardLayout(): SushidaKeyboardLayout {
  try {
    const saved = localStorage.getItem(KB_LAYOUT_STORAGE_KEY);
    if (saved === 'kana50' || saved === 'qwerty') return saved;
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      return 'kana50';
    }
  } catch {
    // ignore
  }
  return 'kana50';
}

function getReadableMeaning(word: WordItem): string {
  const entries =
    word.meanings && word.meanings.length > 0
      ? word.meanings
      : parseMeaningEntries(word.meaning || '');
  if (entries.length > 0) {
    return entries
      .slice(0, 3)
      .map(e => stripMeaningMarkers(e.text))
      .filter(Boolean)
      .join(' ／ ');
  }
  const plain = formatMeaningsPlain(entries) || stripMeaningMarkers(word.meaning || '');
  return plain || '';
}

function buildSushidaOrders(
  selectedWords: WordItem[],
  allWords: WordItem[],
  count: number,
  sourceMode: DeckSourceMode
): PlateOrder[] {
  const filterValid = (list: WordItem[]) =>
    list.filter(w => Boolean(w.word?.trim()) && Boolean(getReadableMeaning(w)));

  const validSelected = filterValid(selectedWords);
  const validAll = filterValid(allWords);
  const primaryPool = validSelected.length > 0 ? validSelected : validAll;
  if (primaryPool.length === 0) return [];

  const chosenWords: WordItem[] = [];
  const shuffledSelected = [...primaryPool].sort(() => Math.random() - 0.5);
  for (const w of shuffledSelected) {
    if (chosenWords.length >= count) break;
    chosenWords.push(w);
  }

  if (chosenWords.length < count) {
    if (sourceMode === 'supplement') {
      const usedIds = new Set(chosenWords.map(w => w.id));
      const extras = validAll
        .filter(w => !usedIds.has(w.id))
        .sort(() => Math.random() - 0.5);
      for (const w of extras) {
        if (chosenWords.length >= count) break;
        chosenWords.push(w);
      }
    }
    let safety = 0;
    const cycleBase = sourceMode === 'range_only' ? primaryPool : validAll;
    while (chosenWords.length < count && cycleBase.length > 0 && safety < 20) {
      safety += 1;
      const round = [...cycleBase].sort(() => Math.random() - 0.5);
      for (const w of round) {
        if (chosenWords.length >= count) break;
        const last = chosenWords[chosenWords.length - 1];
        if (cycleBase.length > 1 && last && last.id === w.id) continue;
        chosenWords.push(w);
      }
    }
  }

  return chosenWords.map((word, idx) => {
    const sushi = SUSHI_VARIETIES[(idx + Math.floor(Math.random() * 2)) % SUSHI_VARIETIES.length];
    const { primaryDisplay } = getSushidaTargetCandidates(word);
    return {
      uid: `plate-${idx}-${word.id}-${Math.random().toString(36).slice(2, 6)}`,
      word,
      meaningSummary: getReadableMeaning(word),
      sushi,
      primaryTarget: primaryDisplay,
    };
  });
}

export const SushidaDojoMode: React.FC<SushidaDojoModeProps> = ({
  words,
  allWords,
  settings,
  onBackToDojo,
  onExitToHome,
}) => {
  const [phase, setPhase] = useState<SushidaPhase>('TITLE_MENU');
  const [courseId, setCourseId] = useState<CourseId>('normal');
  const [hintPolicy, setHintPolicy] = useState<HintPolicy>('auto');
  const [sourceMode, setSourceMode] = useState<DeckSourceMode>('supplement');
  const [muted, setMuted] = useState<boolean>(!settings.soundEnabled);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(settings.soundEnabled);
  const [kbLayout, setKbLayout] = useState<SushidaKeyboardLayout>(() => getDefaultKeyboardLayout());

  const [orders, setOrders] = useState<PlateOrder[]>([]);
  const [plateIndex, setPlateIndex] = useState(0);
  const [plateElapsedMs, setPlateElapsedMs] = useState(0);
  const [inputValue, setInputValue] = useState('');
  const [activeFlashKey, setActiveFlashKey] = useState<string | null>(null);

  const [eatenPlates, setEatenPlates] = useState<PlateOrder[]>([]);
  const [missedPlates, setMissedPlates] = useState<PlateOrder[]>([]);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [chefMood, setChefMood] = useState<'idle' | 'happy' | 'miss' | 'celebrate'>('idle');
  const [chefSpeech, setChefSpeech] = useState('へい、らっしゃい！');
  const [floatingCoins, setFloatingCoins] = useState<FloatingCoin[]>([]);
  const [plateResolution, setPlateResolution] = useState<{
    type: 'eaten' | 'missed';
    answerText: string;
    sushi: SushiVariety;
  } | null>(null);
  const [wrongShake, setWrongShake] = useState(false);
  const [manualHintRevealed, setManualHintRevealed] = useState(false);
  const [stamp, setStamp] = useState<StampCelebrationData | null>(null);
  const [bestRecord, setBestRecord] = useState(() => {
    const s = getGamificationStats();
    return { plates: s.bestSushidaPlates, profit: s.bestSushidaProfit };
  });

  const beltRef = useRef<HTMLDivElement>(null);
  const [beltWidthPx, setBeltWidthPx] = useState(640);
  const sessionStartRef = useRef<number>(Date.now());
  const plateStartRef = useRef<number>(Date.now());
  const pausedAccumMsRef = useRef<number>(0);
  const pauseStartedAtRef = useRef<number | null>(null);
  const resolvingRef = useRef<boolean>(false);
  const eatenRef = useRef<PlateOrder[]>([]);
  const bestComboRef = useRef<number>(0);
  const lastUrgentTickSecRef = useRef<number>(-1);
  const flashTimerRef = useRef<number | null>(null);

  const course = COURSES[courseId];
  const limitMs = course.secondsPerPlate * 1000;
  const currentOrder = orders[plateIndex] || null;
  const isFever = combo >= 5;

  const handleLayoutChange = (next: SushidaKeyboardLayout) => {
    setKbLayout(next);
    try {
      localStorage.setItem(KB_LAYOUT_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const el = beltRef.current;
    if (!el) return;
    const updateWidth = () => {
      setBeltWidthPx(el.clientWidth || 640);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  // Procedural Edo Japanese BGM Lifecycle
  useEffect(() => {
    if (phase === 'PLAYING' && bgmEnabled && !muted) {
      startSushiBgm(Math.max(0.2, settings.soundVolume * 0.55), isFever);
    } else {
      stopSushiBgm();
    }
    return () => stopSushiBgm();
  }, [phase, bgmEnabled, muted, settings.soundVolume]);

  useEffect(() => {
    setSushiBgmOptions(
      !muted && bgmEnabled ? Math.max(0.2, settings.soundVolume * 0.55) : 0,
      isFever
    );
  }, [isFever, muted, bgmEnabled, settings.soundVolume]);

  const earnedYen = eatenPlates.length * YEN_PER_PLATE;
  const netProfitYen = earnedYen - ENTRY_FEE_YEN;
  const platesNeededForBreakEven = Math.max(0, 30 - eatenPlates.length);

  const spawnCoin = useCallback((text: string, isBonus = false) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setFloatingCoins(prev => [...prev.slice(-4), { id, text, isBonus }]);
    window.setTimeout(() => {
      setFloatingCoins(prev => prev.filter(c => c.id !== id));
    }, 1100);
  }, []);

  const flashKeyVisual = useCallback((keyVal: string) => {
    setActiveFlashKey(keyVal);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setActiveFlashKey(null);
    }, 130);
  }, []);

  const triggerSmallConfetti = useCallback((big = false) => {
    try {
      confetti({
        particleCount: big ? 95 : 32,
        spread: big ? 86 : 56,
        origin: { y: 0.58 },
        colors: ['#B83B2A', '#EAB308', '#2F5D46', '#1E3F5A', '#FB923C'],
      });
    } catch {
      // ignore
    }
  }, []);

  const finishRound = useCallback(
    (finalEaten: PlateOrder[], finalBestCombo: number) => {
      stopSushiBgm();
      setPhase('ROUND_SUMMARY');
      const finalEarned = finalEaten.length * YEN_PER_PLATE;
      const finalNet = finalEarned - ENTRY_FEE_YEN;

      const updatedStats = recordSushidaResult(finalEaten.length, finalNet, finalBestCombo);
      setBestRecord({
        plates: updatedStats.bestSushidaPlates,
        profit: updatedStats.bestSushidaProfit,
      });

      const elapsedSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000));
      recordLearningSession({
        durationSeconds: elapsedSec,
        wordsCount: orders.length || finalEaten.length,
        rangeStart: settings.rangeStart,
        rangeEnd: settings.rangeEnd,
        displayMode: settings.displayMode,
        completed: true,
      });

      if (finalNet > 0) {
        setChefMood('celebrate');
        setChefSpeech(`お見事！${finalNet.toLocaleString()}円のお得だ！`);
        triggerSmallConfetti(true);
        if (!muted) playDojoFanfareSound(settings.soundVolume);
      } else if (finalNet === 0) {
        setChefMood('happy');
        setChefSpeech('ぴったり元を取ったね！');
        if (!muted) playHyoshigiSound(settings.soundVolume, 2);
      } else {
        setChefMood('miss');
        setChefSpeech('次はもっと食べて元を取ろう！');
        if (!muted) playSushiMissSound(settings.soundVolume);
      }
    },
    [orders.length, settings.rangeStart, settings.rangeEnd, settings.displayMode, settings.soundVolume, muted, triggerSmallConfetti]
  );

  const advanceToPlate = useCallback(
    (nextIndex: number, currentOrders: PlateOrder[], finalEaten: PlateOrder[], finalBestCombo: number) => {
      if (nextIndex >= currentOrders.length) {
        finishRound(finalEaten, finalBestCombo);
        return;
      }
      resolvingRef.current = false;
      lastUrgentTickSecRef.current = -1;
      setPlateResolution(null);
      setPlateIndex(nextIndex);
      setInputValue('');
      setManualHintRevealed(false);
      setPlateElapsedMs(0);
      plateStartRef.current = Date.now();
      pausedAccumMsRef.current = 0;
      pauseStartedAtRef.current = null;
      if (!muted) playSushiServeSound(settings.soundVolume);
    },
    [finishRound, muted, settings.soundVolume]
  );

  const startGame = () => {
    const built = buildSushidaOrders(words, allWords, course.plateCount, sourceMode);
    if (built.length === 0) return;

    if (!muted) playHyoshigiSound(settings.soundVolume, 2);
    setOrders(built);
    setPlateIndex(0);
    setInputValue('');
    setEatenPlates([]);
    eatenRef.current = [];
    setMissedPlates([]);
    setCombo(0);
    setBestCombo(0);
    bestComboRef.current = 0;
    setChefMood('idle');
    setChefSpeech('へいお待ち！一皿目！');
    setPlateResolution(null);
    setManualHintRevealed(false);
    setPlateElapsedMs(0);
    lastUrgentTickSecRef.current = -1;
    resolvingRef.current = false;
    sessionStartRef.current = Date.now();
    plateStartRef.current = Date.now();
    pausedAccumMsRef.current = 0;
    pauseStartedAtRef.current = null;
    setPhase('PLAYING');
  };

  const handlePauseToggle = useCallback(() => {
    if (phase === 'PLAYING') {
      pauseStartedAtRef.current = Date.now();
      setPhase('PAUSED');
    } else if (phase === 'PAUSED') {
      if (pauseStartedAtRef.current !== null) {
        pausedAccumMsRef.current += Date.now() - pauseStartedAtRef.current;
        pauseStartedAtRef.current = null;
      }
      setPhase('PLAYING');
    }
  }, [phase]);

  // Handle plate solved
  const handlePlateSolved = useCallback(
    (solvedOrder: PlateOrder) => {
      if (resolvingRef.current) return;
      resolvingRef.current = true;

      recordWordHit(solvedOrder.word.id);
      const nextCombo = combo + 1;
      const nextBestCombo = Math.max(bestComboRef.current, nextCombo);
      bestComboRef.current = nextBestCombo;

      const nextEaten = [...eatenRef.current, solvedOrder];
      eatenRef.current = nextEaten;

      setCombo(nextCombo);
      setBestCombo(nextBestCombo);
      setEatenPlates(nextEaten);
      setChefMood(nextCombo >= 5 ? 'celebrate' : 'happy');
      setChefSpeech(
        nextCombo >= 10
          ? `神業 ${nextCombo}連続！へいお次！`
          : nextCombo >= 5
            ? `${nextCombo}連食フィーバー！`
            : nextEaten.length === 30
              ? '30皿達成！元を取ったぞ！'
              : 'あいよっ！＋100円！'
      );

      if (!muted) {
        playSushiCashSound(settings.soundVolume, nextCombo);
        if (nextCombo > 0 && nextCombo % 5 === 0) {
          playSushiComboFeverSound(settings.soundVolume);
        }
      }
      spawnCoin(
        nextCombo >= 5 ? `+100円 (${nextCombo}連食!)` : '+100円',
        nextEaten.length >= 31 || nextCombo >= 5
      );

      if (nextEaten.length === 31) {
        triggerSmallConfetti(true);
        setStamp({
          id: Date.now(),
          sealText: '黒字',
          label: '31皿達成！ここから丸儲け！',
          tone: 'gold',
        });
      } else if (nextCombo > 0 && nextCombo % 5 === 0) {
        triggerSmallConfetti(false);
      }

      setPlateResolution({
        type: 'eaten',
        answerText: solvedOrder.primaryTarget,
        sushi: solvedOrder.sushi,
      });

      window.setTimeout(() => {
        advanceToPlate(plateIndex + 1, orders, nextEaten, nextBestCombo);
      }, 360);
    },
    [combo, muted, settings.soundVolume, spawnCoin, triggerSmallConfetti, advanceToPlate, plateIndex, orders]
  );

  // Handle plate missed (timeout or manual skip)
  const handlePlateMissed = useCallback(
    (missedOrder: PlateOrder, manualSkip = false) => {
      if (resolvingRef.current) return;
      resolvingRef.current = true;

      recordWordMiss(missedOrder.word.id);
      setCombo(0);
      setMissedPlates(prev => [...prev, missedOrder]);
      setChefMood('miss');
      setChefSpeech(manualSkip ? 'おっと見送り！次いくよ！' : 'あちゃ〜流れちまった！');
      if (!muted) playSushiMissSound(settings.soundVolume);

      setPlateResolution({
        type: 'missed',
        answerText: missedOrder.word.kanji
          ? `${missedOrder.word.word}（${missedOrder.word.kanji}）`
          : missedOrder.word.word,
        sushi: missedOrder.sushi,
      });

      window.setTimeout(() => {
        advanceToPlate(plateIndex + 1, orders, eatenRef.current, bestComboRef.current);
      }, 920);
    },
    [muted, settings.soundVolume, advanceToPlate, plateIndex, orders]
  );

  // Smooth 60fps per-plate timer loop driving the conveyor sushi motion + urgent tick sound
  useEffect(() => {
    if (phase !== 'PLAYING' || !currentOrder) return;

    let rafId = 0;
    const tick = () => {
      if (!resolvingRef.current) {
        const elapsed = Date.now() - plateStartRef.current - pausedAccumMsRef.current;
        if (elapsed >= limitMs) {
          setPlateElapsedMs(limitMs);
          handlePlateMissed(currentOrder, false);
          return;
        }
        setPlateElapsedMs(Math.max(0, elapsed));

        const remMs = limitMs - elapsed;
        if (remMs <= 2400) {
          const secTickBucket = Math.ceil(remMs / 600);
          if (secTickBucket !== lastUrgentTickSecRef.current) {
            lastUrgentTickSecRef.current = secTickBucket;
            if (!muted) playSushiUrgentTickSound(settings.soundVolume);
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, currentOrder, limitMs, handlePlateMissed, muted, settings.soundVolume]);

  // Unified Key Input Handler (from on-screen keyboard OR hardware keyboard)
  const applyNewInputValue = useCallback(
    (nextRaw: string, isBackspace = false) => {
      if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder) return;
      setInputValue(nextRaw);

      if (!muted) {
        if (isBackspace) {
          playSushiBackspaceSound(settings.soundVolume);
        } else {
          playSushiKeyClickSound(settings.soundVolume, nextRaw.length);
        }
      }

      const result = judgeSushidaInput(nextRaw, currentOrder.word, false);
      if (result.isMatch) {
        handlePlateSolved(currentOrder);
      }
    },
    [phase, currentOrder, muted, settings.soundVolume, handlePlateSolved]
  );

  const handleCharInput = useCallback(
    (ch: string) => {
      if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder) return;
      flashKeyVisual(ch);
      const nextVal = inputValue + ch;
      applyNewInputValue(nextVal, false);
    },
    [phase, currentOrder, inputValue, flashKeyVisual, applyNewInputValue]
  );

  const handleTransformLast = useCallback(
    (kind: 'dakuten' | 'handakuten' | 'small') => {
      if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder) return;
      const converted = convertRomajiLive(inputValue, false);
      const base = converted.kana + converted.pendingRomaji;
      const modified = applyKanaModifier(base, kind);
      if (modified !== base) {
        applyNewInputValue(modified, false);
      }
    },
    [phase, currentOrder, inputValue, applyNewInputValue]
  );

  const handleBackspace = useCallback(() => {
    if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder || !inputValue) return;
    flashKeyVisual('backspace');
    // If input has converted kana + pending or raw romaji, trim 1 character cleanly
    const nextVal = inputValue.slice(0, -1);
    applyNewInputValue(nextVal, true);
  }, [phase, currentOrder, inputValue, flashKeyVisual, applyNewInputValue]);

  const handleClearAll = useCallback(() => {
    if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder || !inputValue) return;
    flashKeyVisual('clear');
    applyNewInputValue('', true);
  }, [phase, currentOrder, inputValue, flashKeyVisual, applyNewInputValue]);

  const handleSubmit = useCallback(() => {
    if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder || !inputValue.trim()) return;
    flashKeyVisual('submit');
    const result = judgeSushidaInput(inputValue, currentOrder.word, true);
    if (result.isMatch) {
      handlePlateSolved(currentOrder);
    } else {
      if (!muted) playSushiErrorTapSound(settings.soundVolume);
      setWrongShake(true);
      window.setTimeout(() => setWrongShake(false), 360);
    }
  }, [phase, currentOrder, inputValue, flashKeyVisual, handlePlateSolved, muted, settings.soundVolume]);

  // Global physical hardware keyboard listener (works cleanly alongside custom touch keyboard without popping iPad OS keyboard)
  useEffect(() => {
    if (phase !== 'PLAYING' && phase !== 'PAUSED') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        handlePauseToggle();
        return;
      }

      if (phase !== 'PLAYING' || resolvingRef.current || !currentOrder) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
        return;
      }
      if (/^[a-zA-Z\-]$/.test(e.key)) {
        e.preventDefault();
        handleCharInput(e.key.toLowerCase());
      } else if (/^[\u3041-\u3096ー]$/.test(e.key)) {
        e.preventDefault();
        handleCharInput(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentOrder, handleBackspace, handleSubmit, handleCharInput, handlePauseToggle]);

  // Live conversion & prefix tracking for centered big display
  const liveConverted = useMemo(() => convertRomajiLive(inputValue, false), [inputValue]);
  const liveJudgement = useMemo(() => {
    if (!currentOrder) return null;
    return judgeSushidaInput(inputValue, currentOrder.word, true);
  }, [inputValue, currentOrder]);

  const modifierBase = liveConverted.kana + liveConverted.pendingRomaji;
  const canDakuten = canApplyKanaModifier(modifierBase, 'dakuten');
  const canHandakuten = canApplyKanaModifier(modifierBase, 'handakuten');
  const canSmall = canApplyKanaModifier(modifierBase, 'small');

  const progress = Math.min(1, Math.max(0, plateElapsedMs / Math.max(1, limitMs)));
  const remainingSec = Math.max(0, (limitMs - plateElapsedMs) / 1000);
  const isTimeUrgent = progress >= 0.7;

  // Bigger conveyor travel bounds for enlarged sushi illustration
  const carrierWidth = beltWidthPx < 520 ? 236 : 292;
  const usableTravel = Math.max(36, beltWidthPx - carrierWidth - 16);
  const carrierX = 8 + (1 - progress) * usableTravel;

  const showHintBox = useMemo(() => {
    if (!currentOrder) return false;
    if (manualHintRevealed) return true;
    if (hintPolicy === 'always') return true;
    if (hintPolicy === 'auto' && progress >= 0.65) return true;
    return false;
  }, [currentOrder, manualHintRevealed, hintPolicy, progress]);

  const hintText = useMemo(() => {
    if (!currentOrder) return '';
    const target = currentOrder.primaryTarget;
    if (hintPolicy === 'always' && !manualHintRevealed && progress < 0.65) {
      return `${target.slice(0, 1)}${'◯'.repeat(Math.max(0, target.length - 1))}（${target.length}文字）`;
    }
    return `最初「${target.slice(0, Math.min(2, target.length))}…」・全${target.length}文字`;
  }, [currentOrder, hintPolicy, manualHintRevealed, progress]);

  const validSourceCount = useMemo(
    () => words.filter(w => Boolean(w.word?.trim()) && Boolean(getReadableMeaning(w))).length,
    [words]
  );

  // ================= 1. TITLE & COURSE MENU =================
  if (phase === 'TITLE_MENU') {
    return (
      <div className="w-full max-w-4xl my-auto py-2 space-y-4 animate-wa-rise">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        <div className="rounded-3xl border-2 border-[#B46914]/50 bg-[#FCF9F2] dark:bg-[#1E1A17] overflow-hidden shadow-lg">
          {/* Hanging Indigo Noren & Lantern Shop Header */}
          <div className="relative bg-gradient-to-b from-[#1E3F5A] to-[#163047] px-4 sm:px-6 pt-3 pb-4 text-[#FCF9F2] border-b-4 border-[#C68B2C]">
            <div className="flex items-center justify-between gap-3">
              <div className="hidden sm:flex flex-col items-center animate-sushi-lantern shrink-0">
                <div className="w-11 h-14 rounded-full bg-gradient-to-b from-[#DC2626] to-[#991B1B] border-2 border-[#FDE68A] flex items-center justify-center shadow-md">
                  <span className="font-mincho font-bold text-lg text-[#FEF9C3]">寿</span>
                </div>
              </div>

              <div className="flex-1 flex flex-col items-center text-center space-y-2">
                <div className="flex items-center gap-1.5 sm:gap-2.5">
                  {['古', '文', '寿', '司', '打'].map((char, idx) => (
                    <div
                      key={idx}
                      className="w-10 sm:w-12 h-11 sm:h-13 rounded-b-xl bg-[#102538] border border-[#C6A463]/60 shadow-inner flex items-center justify-center animate-sushi-noren"
                      style={{ animationDelay: `${idx * 0.18}s` }}
                    >
                      <span className="font-mincho text-lg sm:text-xl font-bold text-[#FCF9F2]">
                        {char}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-xs sm:text-sm text-[#FDE68A] font-semibold">
                  意味を見て制限時間内に「古文単語」をタイピング！一皿 ＋100円で3,000円の元を取れ！
                </p>
              </div>

              <div className="shrink-0 flex flex-col items-center">
                <SushiChefIllustration mood="happy" className="w-18 h-18 sm:w-22 sm:h-22" />
              </div>
            </div>

            {/* Live Preview Conveyor Belt with Enlarged Sushi */}
            <div className="mt-3 relative h-22 sm:h-24 rounded-xl bg-[#2A211B] border border-[#5C4938] overflow-hidden flex items-center">
              <div className="absolute inset-0 flex items-center opacity-55">
                <div className="flex animate-sushi-belt whitespace-nowrap">
                  {Array.from({ length: 24 }).map((_, i) => (
                    <div
                      key={i}
                      className="w-16 h-22 border-r-2 border-[#5C4938]/70 bg-gradient-to-b from-[#3E3128] to-[#28201A] shrink-0"
                    />
                  ))}
                </div>
              </div>
              <div className="relative z-10 w-full flex items-center justify-around px-2">
                {[SUSHI_VARIETIES[0], SUSHI_VARIETIES[2], SUSHI_VARIETIES[5], SUSHI_VARIETIES[7]].map(
                  (v, idx) => (
                    <div
                      key={v.id}
                      className="animate-sushi-float flex flex-col items-center"
                      style={{ animationDelay: `${idx * 0.35}s` }}
                    >
                      <SushiPlateIllustration variety={v} className="w-24 h-18 sm:w-28 sm:h-22" />
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Course Rules & Selection Body */}
          <div className="p-4 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-[#FDF2F0] dark:bg-[#2E1E1D] border border-[#B83B2A]/30">
                <div className="text-[11px] font-bold text-[#8C2A1C]">最初のお支払い</div>
                <div className="font-mono text-xl font-black text-[#B83B2A] tabular-nums mt-0.5">
                  3,000円
                </div>
                <div className="text-[10px] text-[#5C544B]">入店時に先払いします</div>
              </div>
              <div className="p-3 rounded-xl bg-[#FEF8EC] dark:bg-[#2A2215] border border-[#B46914]/35">
                <div className="text-[11px] font-bold text-[#92400E]">1問正解するごと</div>
                <div className="font-mono text-xl font-black text-[#B46914] tabular-nums mt-0.5">
                  ＋100円
                </div>
                <div className="text-[10px] text-[#5C544B]">お皿が流れていく前に入力！</div>
              </div>
              <div className="p-3 rounded-xl bg-[#EEF6F1] dark:bg-[#172921] border border-[#2F5D46]/35">
                <div className="text-[11px] font-bold text-[#2F5D46]">お得になるライン</div>
                <div className="font-mono text-xl font-black text-[#2F5D46] tabular-nums mt-0.5">
                  31皿以上！
                </div>
                <div className="text-[10px] text-[#5C544B]">30皿で±0円、31皿目から黒字！</div>
              </div>
            </div>

            {/* Course Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mincho text-sm font-bold text-[#1F1B18]">
                  コース（お皿の流れる速さ）を選ぶ
                </span>
                {bestRecord.plates > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[#8C2A1C] font-bold">
                    自己最高：{bestRecord.plates}皿（
                    {bestRecord.profit !== null
                      ? `${bestRecord.profit >= 0 ? '+' : ''}${bestRecord.profit.toLocaleString()}円`
                      : ''}
                    ）
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['easy', 'normal', 'hard'] as CourseId[]).map(id => {
                  const c = COURSES[id];
                  const active = courseId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCourseId(id)}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        active
                          ? 'bg-[#FEF8EC] dark:bg-[#2B2418] border-[#B83B2A] shadow-sm -translate-y-0.5'
                          : 'bg-[#F5F0E6] dark:bg-[#25201C] border-[#DDD4C0] hover:border-[#B46914]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mincho font-bold text-sm text-[#1F1B18]">
                            {c.label}
                          </span>
                          {active && (
                            <span className="px-1.5 py-0.5 rounded bg-[#B83B2A] text-[#FCF9F2] text-[10px] font-bold">
                              選択中
                            </span>
                          )}
                        </div>
                        <div
                          className="text-xs font-mono font-bold"
                          style={{ color: c.accentColor }}
                        >
                          {c.badge}
                        </div>
                      </div>
                      <p className="text-[11px] text-[#5C544B] leading-relaxed">{c.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[#F5F0E6] dark:bg-[#25201C] border border-[#DDD4C0] space-y-2">
                <div className="text-[11px] font-bold text-[#5C544B]">
                  出題対象（現在範囲：{validSourceCount}語）
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSourceMode('supplement')}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
                      sourceMode === 'supplement'
                        ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                        : 'bg-[#FCF9F2] text-[#5C544B] border-[#D4CBB8]'
                    }`}
                  >
                    選択範囲＋不足補充
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('range_only')}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
                      sourceMode === 'range_only'
                        ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                        : 'bg-[#FCF9F2] text-[#5C544B] border-[#D4CBB8]'
                    }`}
                  >
                    選択範囲のみ（反復）
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F0E6] dark:bg-[#25201C] border border-[#DDD4C0] space-y-2">
                <div className="text-[11px] font-bold text-[#5C544B]">
                  文字ヒント表示
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'auto' as HintPolicy, label: '終盤ヒント' },
                    { id: 'always' as HintPolicy, label: '文字数表示' },
                    { id: 'none' as HintPolicy, label: 'なし' },
                  ].map(h => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setHintPolicy(h.id)}
                      className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors ${
                        hintPolicy === h.id
                          ? 'bg-[#B46914] text-[#FCF9F2] border-[#B46914]'
                          : 'bg-[#FCF9F2] text-[#5C544B] border-[#D4CBB8]'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
              <div className="text-[11px] text-[#5C544B] flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5 text-[#1E3F5A] shrink-0" />
                <span>専用キーボード（かな50音・ローマ字切替）を画面に搭載！iPadでも快適操作</span>
              </div>
              <button
                type="button"
                onClick={startGame}
                disabled={allWords.length === 0}
                className="min-h-[52px] px-7 py-3 rounded-2xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 text-[#FCF9F2] font-mincho text-base font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md active:scale-[0.99] transition-all shrink-0"
              >
                <Utensils className="w-5 h-5" />
                <span>3,000円を払って開店スタート！</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= 2. RESULT / SETTLEMENT SCREEN =================
  if (phase === 'ROUND_SUMMARY') {
    const isProfit = netProfitYen > 0;
    const isBreakEven = netProfitYen === 0;
    const rankLabel =
      eatenPlates.length >= 45
        ? '特上・古文寿司の大食漢'
        : eatenPlates.length >= 36
          ? '黒字達成・粋な常連客'
          : eatenPlates.length >= 30
            ? '元取り名人・堅実派'
            : eatenPlates.length >= 20
              ? '腹八分目・修行中の客'
              : '見習い食いしん坊';

    return (
      <div className="w-full max-w-2xl my-auto py-2 space-y-4 animate-wa-rise">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        <div className="rounded-3xl border-2 border-[#C6A463] bg-[#FCF9F2] dark:bg-[#1E1A17] overflow-hidden shadow-xl">
          <div
            className={`px-5 py-5 text-center border-b-2 ${
              isProfit
                ? 'bg-gradient-to-r from-[#B83B2A] via-[#C94836] to-[#B46914] text-[#FCF9F2] border-[#E5B85C]'
                : isBreakEven
                  ? 'bg-[#2F5D46] text-[#FCF9F2] border-[#8CA97B]'
                  : 'bg-[#2B2420] text-[#FCF9F2] border-[#5C4938]'
            }`}
          >
            <div className="flex items-center justify-center gap-3">
              <SushiChefIllustration
                mood={isProfit ? 'celebrate' : isBreakEven ? 'happy' : 'miss'}
                className="w-18 h-18 shrink-0"
              />
              <div className="text-left">
                <div className="text-xs font-bold opacity-90">{course.label}・お会計伝票</div>
                <h2 className="font-mincho text-2xl sm:text-3xl font-black tracking-tight tabular-nums">
                  {isProfit
                    ? `${netProfitYen.toLocaleString()}円分 お得！！`
                    : isBreakEven
                      ? '±0円（元を取った！）'
                      : `${Math.abs(netProfitYen).toLocaleString()}円分 損…`}
                </h2>
                <div className="text-xs font-semibold opacity-95 mt-0.5">
                  称号：{rankLabel}
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div className="rounded-2xl bg-[#F5F0E6] dark:bg-[#25201C] border border-[#D4CBB8] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs sm:text-sm text-[#5C544B]">
                <span>最初にお支払いした金額</span>
                <span className="font-mono font-bold tabular-nums text-[#1F1B18]">
                  3,000円
                </span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm text-[#5C544B]">
                <span>
                  食べたお寿司（{eatenPlates.length}皿 × 100円）
                </span>
                <span className="font-mono font-bold tabular-nums text-[#B46914]">
                  {earnedYen.toLocaleString()}円分
                </span>
              </div>
              <div className="border-t-2 border-dashed border-[#CFC5B0] pt-2.5 flex items-center justify-between">
                <span className="font-mincho font-bold text-sm sm:text-base text-[#1F1B18]">
                  最終収支（獲得 − 3,000円）
                </span>
                <span
                  className={`font-mono text-xl sm:text-2xl font-black tabular-nums flex items-center gap-1.5 ${
                    isProfit
                      ? 'text-[#2F5D46]'
                      : isBreakEven
                        ? 'text-[#1E3F5A]'
                        : 'text-[#B83B2A]'
                  }`}
                >
                  {isProfit ? (
                    <TrendingUp className="w-5 h-5" />
                  ) : (
                    !isBreakEven && <TrendingDown className="w-5 h-5" />
                  )}
                  <span>
                    {netProfitYen >= 0 ? '+' : ''}
                    {netProfitYen.toLocaleString()}円（
                    {isProfit ? '得' : isBreakEven ? '引分' : '損'}）
                  </span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9] flex flex-col justify-between">
                <div className="text-[11px] text-[#5C544B]">完食したお皿タワー</div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="font-mono text-2xl font-black text-[#1F1B18] tabular-nums">
                    {eatenPlates.length}
                    <span className="text-xs font-normal text-[#5C544B]"> / {orders.length}皿</span>
                  </div>
                  <div className="flex flex-col-reverse gap-0.5 max-h-12 overflow-hidden">
                    {eatenPlates.slice(0, 12).map((p, idx) => (
                      <div
                        key={idx}
                        className="w-9 h-1 rounded-full border border-black/15"
                        style={{ backgroundColor: p.sushi.plateColor }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9]">
                <div className="text-[11px] text-[#5C544B]">最高連続完食（コンボ）</div>
                <div className="font-mono text-2xl font-black text-[#B83B2A] mt-2 tabular-nums">
                  {bestCombo}
                  <span className="text-xs font-normal text-[#5C544B]"> 皿連続</span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9]">
                <div className="text-[11px] text-[#5C544B]">見逃したお皿</div>
                <div className="font-mono text-2xl font-black text-[#5C544B] mt-2 tabular-nums">
                  {missedPlates.length}
                  <span className="text-xs font-normal"> 皿</span>
                </div>
              </div>
            </div>

            {missedPlates.length > 0 && (
              <div className="rounded-2xl bg-[#FDF2F0] dark:bg-[#2E1E1D] border border-[#B83B2A]/30 p-3.5 space-y-2 text-left max-h-48 overflow-y-auto">
                <div className="text-xs font-bold text-[#8C2A1C] flex items-center gap-1.5">
                  <XCircle className="w-3.5 h-3.5" />
                  <span>流れてしまったお寿司（復習チェック・{missedPlates.length}語）</span>
                </div>
                <div className="space-y-1.5">
                  {missedPlates.map(mp => {
                    const kn = getWordKnowledge(mp.word, allWords);
                    return (
                      <div
                        key={mp.uid}
                        className="p-2 rounded-lg bg-[#FCF9F2] dark:bg-[#1E1A17] border border-[#E5DEC9] text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mincho font-bold text-sm text-[#1F1B18]">
                            {mp.word.word}
                            {mp.word.kanji ? `【${mp.word.kanji}】` : ''}
                          </span>
                          <span className="text-[10px] font-semibold text-[#6B635B]">
                            {mp.sushi.netaName}皿
                          </span>
                        </div>
                        <div className="text-[#5C544B]">{mp.meaningSummary}</div>
                        {kn?.mnemonic && (
                          <div className="text-[11px] text-[#92400E] dark:text-[#EBB862]">
                            覚え方：{kn.mnemonic}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={startGame}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <RotateCcw className="w-4 h-4" />
                <span>同じコースでもう一度食べる</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playCardFlipSound(0.35);
                  setPhase('TITLE_MENU');
                }}
                className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs sm:text-sm font-semibold text-[#1F1B18] cursor-pointer"
              >
                コース選択へ
              </button>
              <button
                type="button"
                onClick={onBackToDojo}
                className="min-h-[48px] px-4 py-2.5 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs sm:text-sm font-semibold text-[#5C544B] cursor-pointer"
              >
                道場トップ
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= 3. ACTIVE SUSHIDA CONVEYOR + CUSTOM KEYBOARD STAGE =================
  const targetCharsLen = liveJudgement?.targetLengthChars || currentOrder?.primaryTarget.length || 3;
  const matchedPrefixLen = liveJudgement?.matchedPrefixChars || 0;

  return (
    <div className="w-full max-w-4xl my-auto space-y-2.5 animate-wa-rise">
      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

      {/* Compact Top Economics & Audio/Pause HUD */}
      <div className="rounded-2xl bg-[#FCF9F2]/95 dark:bg-[#1E1A17]/95 border border-[#D4CBB8] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-[#B46914]" />
            <span className="font-mono text-sm sm:text-base font-black text-[#B46914] tabular-nums">
              {earnedYen.toLocaleString()}円
            </span>
          </div>

          <div
            className={`px-2 py-0.5 rounded-lg border text-xs font-mono font-bold tabular-nums ${
              netProfitYen > 0
                ? 'bg-[#ECFDF5] border-[#2F5D46]/45 text-[#2F5D46]'
                : netProfitYen === 0
                  ? 'bg-[#F0F4F8] border-[#1E3F5A]/45 text-[#1E3F5A]'
                  : 'bg-[#FDF2F0] border-[#B83B2A]/35 text-[#B83B2A]'
            }`}
          >
            {netProfitYen > 0
              ? `＋${netProfitYen.toLocaleString()}円 お得！`
              : netProfitYen === 0
                ? '±0円 元取達成！'
                : `${netProfitYen.toLocaleString()}円（あと${platesNeededForBreakEven}皿）`}
          </div>

          {combo >= 2 && (
            <div
              className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-mono font-black ${
                isFever
                  ? 'bg-[#FEF3C7] text-[#B83B2A] border border-[#EAB308] animate-pulse'
                  : 'text-[#B83B2A]'
              }`}
            >
              <Flame className="w-3.5 h-3.5 fill-current" />
              <span>{combo}連食{isFever ? ' FEVER!' : ''}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-xs font-mono font-bold tabular-nums text-[#5C544B] px-1.5">
            {plateIndex + 1}/{orders.length}皿
          </span>
          <button
            type="button"
            onClick={() => setBgmEnabled(b => !b)}
            title={bgmEnabled ? 'お祭りBGMをオフ' : 'お祭りBGMをオン'}
            className={`h-8 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
              bgmEnabled && !muted
                ? 'bg-[#FEF8EC] border-[#B46914]/50 text-[#92400E]'
                : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#8C8378]'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">BGM</span>
          </button>
          <button
            type="button"
            onClick={() => setMuted(m => !m)}
            aria-label={muted ? '音声をオンにする' : '音声をオフにする'}
            className="w-8 h-8 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center justify-center cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-[#8C2A1C]" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handlePauseToggle}
            className="h-8 px-2.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-bold text-[#1F1B18] flex items-center gap-1 cursor-pointer"
          >
            {phase === 'PAUSED' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{phase === 'PAUSED' ? '再開' : '休憩'}</span>
          </button>
        </div>
      </div>

      {/* Main Kaiten-Sushi Theater + Centered Large Display + Custom Keyboard */}
      <div
        className={`relative rounded-3xl border-2 bg-gradient-to-b from-[#FBF4E4] via-[#F4E6CC] to-[#EAD3AE] dark:from-[#211A15] dark:via-[#1C1612] dark:to-[#16110E] overflow-hidden shadow-xl transition-all ${
          isFever
            ? 'border-[#EAB308] animate-sushi-fever-border'
            : 'border-[#B46914]/60'
        }`}
      >
        {/* Top Hanging Noren / Chef / Eaten Stack Bar */}
        <div className="relative px-3 sm:px-5 pt-2 pb-1.5 flex items-center justify-between gap-2 border-b border-[#C6A463]/40 bg-[#1E3F5A]/10 dark:bg-black/25">
          {/* Customer Eaten Plate Stack */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex flex-col items-center">
              <div className="text-[10px] font-bold text-[#5C544B]">
                完食 {eatenPlates.length}皿
              </div>
              <div className="w-14 h-12 rounded-lg bg-[#FCF9F2]/85 dark:bg-[#2A221B] border border-[#D4CBB8] flex flex-col-reverse items-center justify-start p-1 overflow-hidden">
                {eatenPlates.length === 0 ? (
                  <span className="text-[9px] text-[#9E9382] my-auto">皿待ち</span>
                ) : (
                  eatenPlates.slice(-7).map((p, idx) => (
                    <div
                      key={p.uid + idx}
                      className="w-10 h-1.5 rounded-full border border-black/20 shrink-0 animate-sushi-plate-drop"
                      style={{ backgroundColor: p.sushi.plateColor }}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Chef & Speech Bubble */}
          <div className="flex items-center gap-2 sm:gap-3">
            <SushiChefIllustration mood={chefMood} className="w-14 h-14 sm:w-16 sm:h-16 shrink-0" />
            <div className="px-3 py-1.5 rounded-2xl bg-[#FCF9F2] dark:bg-[#2C241E] border-2 border-[#C6A463] shadow-xs max-w-[210px] sm:max-w-xs">
              <div className="text-xs sm:text-sm font-mincho font-bold text-[#1F1B18] leading-snug">
                {chefSpeech}
              </div>
            </div>
          </div>

          {/* Paper Lantern Accent */}
          <div className="hidden sm:flex items-center gap-2 shrink-0 animate-sushi-lantern">
            <div className="w-9 h-11 rounded-full bg-gradient-to-b from-[#DC2626] to-[#991B1B] border-2 border-[#FDE68A] flex items-center justify-center shadow-sm">
              <span className="font-mincho font-bold text-sm text-[#FEF9C3]">百</span>
            </div>
          </div>

          {/* Floating +100 yen Coins Popups */}
          <div className="pointer-events-none absolute inset-x-0 top-10 flex justify-center z-30">
            {floatingCoins.map(fc => (
              <div
                key={fc.id}
                className={`animate-sushi-coin px-4 py-1.5 rounded-full font-mono text-sm sm:text-base font-black shadow-lg border-2 ${
                  fc.isBonus
                    ? 'bg-[#EAB308] text-[#1F1B18] border-[#FEF08A]'
                    : 'bg-[#B83B2A] text-[#FCF9F2] border-[#FDE68A]'
                }`}
              >
                {fc.text}
              </div>
            ))}
          </div>
        </div>

        {/* === CONVEYOR BELT STAGE (With Enlarged Sushi Plates!) === */}
        <div
          ref={beltRef}
          className={`relative w-full h-[252px] sm:h-[282px] overflow-hidden select-none transition-colors ${
            isTimeUrgent && phase === 'PLAYING' && !plateResolution
              ? 'bg-[#DC2626]/5'
              : ''
          }`}
        >
          {/* Subtle Ambient Rear Conveyor Tier */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-2 h-11 pointer-events-none overflow-hidden opacity-25"
          >
            <div className="flex items-center gap-24 animate-sushi-bg-glide whitespace-nowrap">
              {[SUSHI_VARIETIES[1], SUSHI_VARIETIES[3], SUSHI_VARIETIES[4], SUSHI_VARIETIES[6]].map(
                (v, i) => (
                  <SushiPlateIllustration key={i} variety={v} className="w-16 h-12 shrink-0" />
                )
              )}
            </div>
          </div>

          {/* Kitchen Arch Tunnels (Left Exit / Right Entry) */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-4 sm:w-7 bg-gradient-to-r from-[#1A130F] via-[#1A130F]/60 to-transparent z-20 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-4 sm:w-7 bg-gradient-to-l from-[#1A130F] via-[#1A130F]/60 to-transparent z-20 pointer-events-none"
          />

          {/* Metallic & Hinoki Belt Track Base */}
          <div className="absolute inset-x-0 bottom-0 h-[118px] sm:h-[132px] bg-[#2D231C] border-t-4 border-[#B46914]/80 shadow-inner">
            <div className="absolute inset-0 overflow-hidden opacity-90">
              <div
                className={`flex h-full ${
                  phase === 'PLAYING'
                    ? courseId === 'hard' || isFever
                      ? 'animate-sushi-belt-fast'
                      : 'animate-sushi-belt'
                    : ''
                }`}
              >
                {Array.from({ length: 34 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="w-16 h-full border-r-2 border-[#1A1410] bg-gradient-to-b from-[#4B3D33] via-[#3A2E26] to-[#271F19] shrink-0 relative"
                  >
                    <div className="w-2 h-2 rounded-full bg-[#7A6857]/60 absolute top-2.5 left-2.5" />
                    <div className="w-2 h-2 rounded-full bg-[#7A6857]/60 absolute bottom-3 right-2.5" />
                  </div>
                ))}
              </div>
            </div>
            <div className="absolute inset-x-0 bottom-0 h-3 bg-gradient-to-r from-[#8C5828] via-[#B4783A] to-[#8C5828] border-t border-[#E5B85C]/50" />
          </div>

          {/* Active Moving Sushi Plate + Meaning Plaque */}
          {currentOrder && phase !== 'PAUSED' && !plateResolution && (
            <div
              className="absolute bottom-2 z-10 will-change-transform flex flex-col items-center"
              style={{
                width: `${carrierWidth}px`,
                transform: `translate3d(${carrierX}px, 0, 0)`,
              }}
            >
              <div
                className={`w-full rounded-2xl border-2 px-3 py-2 shadow-md transition-colors ${
                  isTimeUrgent
                    ? 'bg-[#FDF2F0] dark:bg-[#331B1A] border-[#DC2626] ring-2 ring-[#DC2626]/30'
                    : 'bg-[#FCF9F2] dark:bg-[#231D18] border-[#C6A463]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#6B635B]">
                  <span className="flex items-center gap-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full inline-block border border-black/20"
                      style={{ backgroundColor: currentOrder.sushi.plateColor }}
                    />
                    <span>{currentOrder.sushi.netaName}皿（＋100円）</span>
                  </span>
                  <span
                    className={`font-mono font-black tabular-nums ${
                      isTimeUrgent ? 'text-[#DC2626] animate-pulse' : 'text-[#1E3F5A]'
                    }`}
                  >
                    残 {remainingSec.toFixed(1)}s
                  </span>
                </div>

                <div className="mt-1 font-mincho text-base sm:text-lg font-bold text-[#1F1B18] leading-snug text-center line-clamp-2">
                  {currentOrder.meaningSummary}
                </div>

                <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E5DEC9] dark:bg-[#3B332C] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isTimeUrgent ? 'bg-[#DC2626]' : 'bg-[#2F5D46]'
                    }`}
                    style={{ width: `${Math.max(0, (1 - progress) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Larger Illustrated Sushi Dish */}
              <div className={isTimeUrgent ? 'animate-sushi-wobble' : 'animate-sushi-float'}>
                <SushiPlateIllustration
                  variety={currentOrder.sushi}
                  className="w-40 h-28 sm:w-48 sm:h-36 -mt-0.5"
                />
              </div>
            </div>
          )}

          {/* Resolution Celebration / Miss Overlay */}
          {plateResolution && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
              {plateResolution.type === 'eaten' ? (
                <div className="relative flex flex-col items-center">
                  <div className="absolute w-32 h-32 rounded-full bg-[#FACC15]/45 animate-sushi-spark-burst" />
                  <div className="animate-sushi-eat-fly flex flex-col items-center">
                    <SushiPlateIllustration
                      variety={plateResolution.sushi}
                      className="w-40 h-28 sm:w-48 sm:h-36"
                    />
                    <span className="px-4 py-1 rounded-full bg-[#2F5D46] text-[#FCF9F2] font-mincho font-bold text-base shadow-lg">
                      完食！ {plateResolution.answerText}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-6 py-3.5 rounded-2xl bg-[#1F1B18]/92 text-[#FCF9F2] border-2 border-[#B83B2A] shadow-xl text-center animate-wa-rise">
                  <div className="text-xs text-[#FCA5A5] font-bold">流れてしまった答え</div>
                  <div className="font-mincho text-2xl font-bold mt-0.5">
                    {plateResolution.answerText}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Paused Overlay */}
          {phase === 'PAUSED' && (
            <div className="absolute inset-0 z-30 bg-[#1F1B18]/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3 text-[#FCF9F2]">
              <div className="font-mincho text-2xl font-bold">ひと休み中</div>
              <p className="text-xs text-[#D4CBB8]">再開を押すとお皿が再び流れ始めます</p>
              <button
                type="button"
                onClick={handlePauseToggle}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-sm font-bold flex items-center gap-2 cursor-pointer shadow-md"
              >
                <Play className="w-4 h-4" />
                <span>稽古を再開する</span>
              </button>
            </div>
          )}
        </div>

        {/* === CENTERED LARGE TYPING DISPLAY BOX (Zero native iPad keyboard!) === */}
        <div className="bg-[#FCF9F2] dark:bg-[#1E1A17] border-t-2 border-[#D4CBB8] px-3 sm:px-5 py-3 space-y-2.5">
          <div
            className={`mx-auto w-full max-w-2xl rounded-2xl border-2 px-4 py-3 bg-[#F5F0E6] dark:bg-[#26201B] shadow-inner transition-colors ${
              wrongShake
                ? 'border-[#DC2626] animate-battle-shake'
                : matchedPrefixLen > 0
                  ? 'border-[#2F5D46]'
                  : 'border-[#C6A463]'
            }`}
          >
            {/* Big Centered Typed Text Display */}
            <div className="min-h-[54px] sm:min-h-[64px] flex items-center justify-center text-center">
              {inputValue.length === 0 ? (
                <span className="text-sm sm:text-base text-[#8C8378] font-medium">
                  下のキーボードで古文単語を入力してください
                </span>
              ) : (
                <div className="inline-flex items-baseline justify-center flex-wrap gap-0.5">
                  <span className="font-mincho text-3xl sm:text-4xl md:text-5xl font-black tracking-[0.14em] text-[#1F1B18] leading-none">
                    {liveConverted.kana}
                  </span>
                  {liveConverted.pendingRomaji && (
                    <span className="font-mono text-2xl sm:text-3xl font-bold text-[#B46914] opacity-85 leading-none">
                      {liveConverted.pendingRomaji}
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="inline-block w-0.5 h-8 sm:h-10 bg-[#B83B2A] ml-1 animate-pulse align-middle"
                  />
                </div>
              )}
            </div>

            {/* Sub-row: Match Progress Dots + Hint Toggle */}
            <div className="mt-2 pt-2 border-t border-[#E5DEC9] dark:border-[#3A322A] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#6B635B]">一致度</span>
                {currentOrder && (
                  <div className="inline-flex items-center gap-1.5">
                    {Array.from({ length: Math.min(8, targetCharsLen) }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-2.5 h-2.5 rounded-full transition-all ${
                          i < matchedPrefixLen
                            ? 'bg-[#2F5D46] scale-125'
                            : 'bg-[#D4CBB8] dark:bg-[#3A322B]'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              {currentOrder && (
                <div>
                  {showHintBox ? (
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#FEF8EC] border border-[#B46914]/40 text-[#92400E] font-bold">
                      {hintText}
                    </span>
                  ) : (
                    hintPolicy !== 'none' && (
                      <button
                        type="button"
                        onClick={() => setManualHintRevealed(true)}
                        className="text-[11px] font-bold text-[#B46914] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Lightbulb className="w-3.5 h-3.5" />
                        <span>ヒントを見る</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          </div>

          {/* === ON-SCREEN SITE KEYBOARD (Replaces iPadOS Default Keyboard) === */}
          <SushidaKeyboard
            layout={kbLayout}
            onLayoutChange={handleLayoutChange}
            disabled={phase !== 'PLAYING' || Boolean(plateResolution)}
            canTransformDakuten={canDakuten}
            canTransformHandakuten={canHandakuten}
            canTransformSmall={canSmall}
            activeFlashKey={activeFlashKey}
            onCharInput={handleCharInput}
            onTransformLast={handleTransformLast}
            onBackspace={handleBackspace}
            onClearAll={handleClearAll}
            onSubmit={handleSubmit}
            onSkip={() => currentOrder && handlePlateMissed(currentOrder, true)}
          />

          <div className="flex items-center justify-between text-[11px] text-[#6B635B] px-1">
            <span>正解した瞬間に自動で＋100円加算されます</span>
            <button
              type="button"
              onClick={() => {
                stopSushiBgm();
                onExitToHome();
              }}
              className="text-[#8C2A1C] font-semibold hover:underline cursor-pointer"
            >
              中断してホームへ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
