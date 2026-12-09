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
  BookOpen,
  X,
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
  LUXURY_GOLD_VARIETIES,
  SushiVariety,
  selectDynamicSushiVariety,
  SushiPlateIllustration,
  SoySauceDishSvg,
  YunomiTeaCupSvg,
  SushiChefIllustration,
  SushidaFeverBackdrop,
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
  shortLabel: string;
  secondsPerPlate: number;
  plateCount: number;
  showcaseSushi: SushiVariety;
  accentColor: string;
  desc: string;
}

const ENTRY_FEE_YEN = 3000;
const YEN_PER_PLATE = 100;
const KB_LAYOUT_STORAGE_KEY = 'kobuntimer_sushida_kb_layout_v1';

const COURSES: Record<CourseId, CourseConfig> = {
  easy: {
    id: 'easy',
    label: 'お手軽 3,000円コース',
    shortLabel: 'お手軽',
    secondsPerPlate: 10.0,
    plateCount: 35,
    showcaseSushi: SUSHI_VARIETIES[0], // 玉子
    accentColor: '#D97706',
    desc: '1皿 10秒 / 全35皿（最大 3,500円）',
  },
  normal: {
    id: 'normal',
    label: 'お勧め 3,000円コース',
    shortLabel: 'お勧め',
    secondsPerPlate: 7.5,
    plateCount: 42,
    showcaseSushi: SUSHI_VARIETIES[1], // まぐろ
    accentColor: '#2563EB',
    desc: '1皿 7.5秒 / 全42皿（最大 4,200円）',
  },
  hard: {
    id: 'hard',
    label: '高級通 3,000円コース',
    shortLabel: '高級通',
    secondsPerPlate: 5.5,
    plateCount: 50,
    showcaseSushi: SUSHI_VARIETIES[6], // うに
    accentColor: '#B83B2A',
    desc: '1皿 5.5秒 / 全50皿（最大 5,000円）',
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
    // 初期皿は並皿（玉子・まぐろ・サーモン・えび・はまち）をベースとし、コンボ・スコアに応じて動的に特選・金皿へ昇格させる
    const regularPool = SUSHI_VARIETIES.slice(0, 5);
    const sushi = regularPool[(idx + Math.floor(Math.random() * 2)) % regularPool.length];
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
  const [chefSpeech, setChefSpeech] = useState('へいお待ち！');
  const [floatingCoins, setFloatingCoins] = useState<FloatingCoin[]>([]);
  const [plateResolution, setPlateResolution] = useState<{
    type: 'eaten' | 'missed';
    answerText: string;
    sushi: SushiVariety;
  } | null>(null);
  const [wrongShake, setWrongShake] = useState(false);
  const [manualHintRevealed, setManualHintRevealed] = useState(false);
  const [showMissedModal, setShowMissedModal] = useState(false);
  const [stamp, setStamp] = useState<StampCelebrationData | null>(null);
  const [feverCutin, setFeverCutin] = useState<{
    id: number;
    title: string;
    subtitle: string;
    tier: 'fever' | 'super';
  } | null>(null);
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
  const earnedYen = eatenPlates.length * YEN_PER_PLATE;
  const netProfitYen = earnedYen - ENTRY_FEE_YEN;
  const remainingPlatesCount = Math.max(0, orders.length - plateIndex);
  const isFever = combo >= 5;

  const rawOrder = orders[plateIndex] || null;
  const currentOrder = useMemo<PlateOrder | null>(() => {
    if (!rawOrder) return null;
    const dynamicSushi = selectDynamicSushiVariety(
      rawOrder.sushi,
      combo,
      earnedYen,
      plateIndex
    );
    if (dynamicSushi.id === rawOrder.sushi.id) return rawOrder;
    return { ...rawOrder, sushi: dynamicSushi };
  }, [rawOrder, combo, earnedYen, plateIndex]);

  const plateTierCounts = useMemo(() => {
    let regular = 0;
    let premium = 0;
    let gold = 0;
    for (const p of eatenPlates) {
      if (p.sushi.tier === 'gold') gold += 1;
      else if (p.sushi.tier === 'premium' || p.sushi.isPremium) premium += 1;
      else regular += 1;
    }
    return { regular, premium, gold };
  }, [eatenPlates]);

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

  const spawnCoin = useCallback((text: string, isBonus = false) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setFloatingCoins(prev => [...prev.slice(-4), { id, text, isBonus }]);
    window.setTimeout(() => {
      setFloatingCoins(prev => prev.filter(c => c.id !== id));
    }, 1050);
  }, []);

  const flashKeyVisual = useCallback((keyVal: string) => {
    setActiveFlashKey(keyVal);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setActiveFlashKey(null);
    }, 120);
  }, []);

  const triggerSmallConfetti = useCallback((big = false) => {
    try {
      confetti({
        particleCount: big ? 95 : 34,
        spread: big ? 84 : 58,
        origin: { y: 0.55 },
        colors: ['#FDE047', '#F59E0B', '#F472B6', '#FDA4AF', '#B83B2A'],
      });
    } catch {
      // ignore
    }
  }, []);

  const triggerFeverSideShower = useCallback((isSuper = false) => {
    try {
      const colors = ['#FDE047', '#F59E0B', '#FEF08A', '#F9A8D4', '#FB7185'];
      const count = isSuper ? 44 : 28;
      confetti({
        particleCount: count,
        angle: 58,
        spread: 62,
        origin: { x: 0.08, y: 0.65 },
        colors,
      });
      confetti({
        particleCount: count,
        angle: 122,
        spread: 62,
        origin: { x: 0.92, y: 0.65 },
        colors,
      });
    } catch {
      // ignore
    }
  }, []);

  const finishRound = useCallback(
    (finalEaten: PlateOrder[], finalBestCombo: number) => {
      stopSushiBgm();
      setShowMissedModal(false);
      setFeverCutin(null);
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
        triggerSmallConfetti(true);
        if (!muted) playDojoFanfareSound(settings.soundVolume);
      } else if (finalNet === 0) {
        setChefMood('happy');
        if (!muted) playHyoshigiSound(settings.soundVolume, 2);
      } else {
        setChefMood('miss');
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

  const startGame = (overrideCourseId?: CourseId) => {
    const activeCourseId = overrideCourseId || courseId;
    if (overrideCourseId) setCourseId(overrideCourseId);
    const activeCourse = COURSES[activeCourseId];

    const built = buildSushidaOrders(words, allWords, activeCourse.plateCount, sourceMode);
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
    setChefSpeech('へいお待ち！');
    setPlateResolution(null);
    setManualHintRevealed(false);
    setShowMissedModal(false);
    setFeverCutin(null);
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
      const isGoldPlate = solvedOrder.sushi.tier === 'gold';
      const isPremiumPlate = solvedOrder.sushi.tier === 'premium' || solvedOrder.sushi.isPremium;
      setChefMood(isGoldPlate || nextCombo >= 5 ? 'celebrate' : 'happy');
      setChefSpeech(
        nextEaten.length === 30
          ? '30皿達成！次から黒字＆金皿！'
          : isGoldPlate
            ? `極上金皿！${solvedOrder.sushi.netaName}一丁！`
            : nextCombo >= 10
              ? `神業 ${nextCombo}連続！`
              : nextCombo >= 5
                ? `${nextCombo}連食フィーバー！`
                : isPremiumPlate
                  ? `特選${solvedOrder.sushi.netaName}！見事！`
                  : nextCombo === 3
                    ? '3連続！特選ネタ解禁！'
                    : 'あいよ＋100円！'
      );

      if (!muted) {
        playSushiCashSound(settings.soundVolume, nextCombo);
        if ((nextCombo > 0 && nextCombo % 5 === 0) || (isGoldPlate && nextCombo >= 5)) {
          playSushiComboFeverSound(settings.soundVolume);
        }
      }
      spawnCoin(
        isGoldPlate
          ? `+100円 ✨金皿(${nextCombo}連)`
          : nextCombo >= 5
            ? `+100円 (${nextCombo}連!)`
            : '+100円',
        isGoldPlate || nextEaten.length >= 31 || nextCombo >= 5
      );

      if (nextEaten.length === 31) {
        triggerFeverSideShower(true);
        setStamp({
          id: Date.now(),
          sealText: '黒字',
          label: '31皿達成！ここからお得！',
          tone: 'gold',
        });
      } else if (nextCombo > 0 && nextCombo % 5 === 0) {
        const isSuper = nextCombo >= 10;
        triggerFeverSideShower(isSuper);
        const cutinId = Date.now();
        setFeverCutin({
          id: cutinId,
          title: isSuper ? `神業 ${nextCombo}連続コンボ！` : `${nextCombo}連続フィーバー突入！`,
          subtitle: isSuper ? '金箔・花吹雪 乱舞中！' : '桜と金箔が舞い踊る！',
          tier: isSuper ? 'super' : 'fever',
        });
        window.setTimeout(() => {
          setFeverCutin(prev => (prev?.id === cutinId ? null : prev));
        }, 1900);
      } else if (isGoldPlate) {
        triggerSmallConfetti(false);
      }

      setPlateResolution({
        type: 'eaten',
        answerText: solvedOrder.primaryTarget,
        sushi: solvedOrder.sushi,
      });

      window.setTimeout(() => {
        advanceToPlate(plateIndex + 1, orders, nextEaten, nextBestCombo);
      }, 340);
    },
    [combo, muted, settings.soundVolume, spawnCoin, triggerSmallConfetti, triggerFeverSideShower, advanceToPlate, plateIndex, orders]
  );

  const handlePlateMissed = useCallback(
    (missedOrder: PlateOrder, manualSkip = false) => {
      if (resolvingRef.current) return;
      resolvingRef.current = true;

      recordWordMiss(missedOrder.word.id);
      setCombo(0);
      setMissedPlates(prev => [...prev, missedOrder]);
      setChefMood('miss');
      setChefSpeech(manualSkip ? 'おっと見送り！' : 'あちゃ〜流れた！');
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
      }, 860);
    },
    [muted, settings.soundVolume, advanceToPlate, plateIndex, orders]
  );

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
      applyNewInputValue(inputValue + ch, false);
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
    applyNewInputValue(inputValue.slice(0, -1), true);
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

  const carrierWidth = beltWidthPx < 520 ? 228 : 274;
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
    return `頭「${target.slice(0, Math.min(2, target.length))}…」全${target.length}字`;
  }, [currentOrder, hintPolicy, manualHintRevealed, progress]);

  const validSourceCount = useMemo(
    () => words.filter(w => Boolean(w.word?.trim()) && Boolean(getReadableMeaning(w))).length,
    [words]
  );

  // ================= 1. TITLE & COURSE SELECTION (IMG_0082 Wooden Board Style) =================
  if (phase === 'TITLE_MENU') {
    return (
      <div className="w-full max-w-3xl my-auto animate-wa-rise">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        <div className="relative sushi-wood-frame rounded-2xl border-4 border-[#9C6624] p-3 sm:p-5 shadow-2xl">
          {/* Decorative Corner Wood Pegs */}
          <span className="absolute top-2 left-2 w-2.5 h-2.5 rounded-full bg-[#B67C34] border border-[#7C4F19]" />
          <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#B67C34] border border-[#7C4F19]" />
          <span className="absolute bottom-2 left-2 w-2.5 h-2.5 rounded-full bg-[#B67C34] border border-[#7C4F19]" />
          <span className="absolute bottom-2 right-2 w-2.5 h-2.5 rounded-full bg-[#B67C34] border border-[#7C4F19]" />

          <div className="space-y-3 sm:space-y-4">
            {/* Title Header */}
            <div className="text-center space-y-1">
              <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-[#FCF6E8] border border-[#A66E2B] text-[11px] font-bold text-[#7C4A12]">
                <span>先払い 3,000円 ・ 1皿完食ごとに ＋100円（31皿目からお得！）</span>
              </div>
              <h2 className="font-mincho text-lg sm:text-2xl font-black text-[#2B1B0C] dark:text-[#FEF3C7]">
                設定を決めた後、コースを選んでください。
              </h2>
            </div>

            {/* Settings Cream Strip (IMG_0082 Cream Tab Bar Style) */}
            <div className="rounded-xl bg-[#F9F0DB] dark:bg-[#2A1E13] border-2 border-[#B37C3A] p-2 sm:p-2.5 flex flex-wrap items-center justify-between gap-2 shadow-inner">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[#6E491E] dark:text-[#D4CBB8]">
                  出題({validSourceCount}語):
                </span>
                <button
                  type="button"
                  onClick={() => setSourceMode('supplement')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border-2 transition-colors ${
                    sourceMode === 'supplement'
                      ? 'bg-[#FFFDF8] text-[#B83B2A] border-[#B83B2A]'
                      : 'bg-transparent text-[#5C4630] dark:text-[#C2B8AA] border-transparent hover:bg-white/50'
                  }`}
                >
                  範囲＋補充
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('range_only')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border-2 transition-colors ${
                    sourceMode === 'range_only'
                      ? 'bg-[#FFFDF8] text-[#B83B2A] border-[#B83B2A]'
                      : 'bg-transparent text-[#5C4630] dark:text-[#C2B8AA] border-transparent hover:bg-white/50'
                  }`}
                >
                  選択範囲のみ
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[#6E491E] dark:text-[#D4CBB8]">
                  ヒント:
                </span>
                {[
                  { id: 'auto' as HintPolicy, label: '終盤' },
                  { id: 'always' as HintPolicy, label: '文字数' },
                  { id: 'none' as HintPolicy, label: 'なし' },
                ].map(h => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHintPolicy(h.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border-2 transition-colors ${
                      hintPolicy === h.id
                        ? 'bg-[#FFFDF8] text-[#B83B2A] border-[#B83B2A]'
                        : 'bg-transparent text-[#5C4630] dark:text-[#C2B8AA] border-transparent hover:bg-white/50'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Horizontal Sushi Course Banners (IMG_0082 Iconic Layout) */}
            <div className="space-y-2.5">
              {(['easy', 'normal', 'hard'] as CourseId[]).map(id => {
                const c = COURSES[id];
                const selected = courseId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={allWords.length === 0}
                    onClick={() => startGame(id)}
                    className={`w-full group relative pl-24 sm:pl-32 pr-4 py-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-2 bg-[#FAF2E1] dark:bg-[#2B2015] hover:bg-[#FFFDF7] hover:-translate-y-0.5 active:scale-[0.99] shadow-md ${
                      selected
                        ? 'border-[#B83B2A] ring-2 ring-[#B83B2A]/40'
                        : 'border-[#8D5A20]'
                    }`}
                  >
                    {/* Overlapping 2-Piece Sushi Dish Illustration on Left */}
                    <div className="absolute -left-2 sm:left-1 top-1/2 -translate-y-1/2 pointer-events-none group-hover:scale-105 transition-transform">
                      <SushiPlateIllustration
                        variety={c.showcaseSushi}
                        className="w-24 h-16 sm:w-28 sm:h-20"
                      />
                    </div>

                    <div className="min-w-0">
                      <div
                        className="font-mincho text-xs sm:text-sm font-black"
                        style={{ color: c.accentColor }}
                      >
                        {c.shortLabel}
                      </div>
                      <div className="font-mincho text-base sm:text-xl font-black text-[#1F1B18] truncate">
                        3,000円コース
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="text-xs sm:text-sm font-bold text-[#3B2A18] dark:text-[#F4EFE6]">
                        {c.desc}
                      </div>
                      <div className="text-[11px] font-bold text-[#B83B2A]">
                        クリックして開店スタート →
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer Record & Note */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#4A2E10] dark:text-[#FDE68A] px-1">
              <span>
                {bestRecord.plates > 0
                  ? `自己ベスト：${bestRecord.plates}皿（${
                      bestRecord.profit !== null
                        ? `${bestRecord.profit >= 0 ? '+' : ''}${bestRecord.profit.toLocaleString()}円`
                        : ''
                    }）`
                  : '画面上の専用キーボードで入力できます（PCキーボードもOK）'}
              </span>
              <button
                type="button"
                onClick={onBackToDojo}
                className="px-3 py-1 rounded-lg bg-[#FAF2E1] border border-[#8D5A20] text-[#3B2611] hover:bg-white cursor-pointer"
              >
                道場選択へ戻る
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= 2. RESULT / SETTLEMENT SCREEN (IMG_0084 Paper Slip Style) =================
  if (phase === 'ROUND_SUMMARY') {
    const isProfit = netProfitYen > 0;
    const isBreakEven = netProfitYen === 0;

    return (
      <div className="w-full max-w-2xl my-auto animate-wa-rise">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        {/* Missed Words Modal Overlay */}
        {showMissedModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-2xl bg-[#FCF9F2] dark:bg-[#1E1A17] border-2 border-[#B83B2A] p-4 space-y-3 shadow-2xl max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-[#E5DEC9] pb-2">
                <h3 className="font-mincho font-bold text-base text-[#8C2A1C]">
                  流れてしまったお寿司（復習・{missedPlates.length}語）
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMissedModal(false)}
                  className="w-8 h-8 rounded-lg bg-[#F5F0E6] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto space-y-2 pr-1">
                {missedPlates.map(mp => {
                  const kn = getWordKnowledge(mp.word, allWords);
                  return (
                    <div
                      key={mp.uid}
                      className="p-2.5 rounded-xl bg-[#F5F0E6] dark:bg-[#25201C] border border-[#E5DEC9] text-xs space-y-1"
                    >
                      <div className="font-mincho font-bold text-sm text-[#1F1B18]">
                        {mp.word.word}
                        {mp.word.kanji ? `【${mp.word.kanji}】` : ''}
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
          </div>
        )}

        <div className="relative sushi-wood-frame rounded-2xl border-4 border-[#9C6624] p-3 sm:p-4 shadow-2xl space-y-3">
          {/* Top Wood Bar */}
          <div className="flex items-center justify-between px-1 text-[#2B1B0C] dark:text-[#FEF3C7]">
            <span className="font-mincho text-lg sm:text-xl font-black tabular-nums">
              完食 {eatenPlates.length} 皿
            </span>
            <SushiChefIllustration
              mood={isProfit ? 'celebrate' : isBreakEven ? 'happy' : 'miss'}
              className="w-12 h-12"
            />
          </div>

          {/* Crisp White Paper Settlement Slip (IMG_0084) */}
          <div className="rounded-xl bg-[#FFFDF9] dark:bg-[#221D18] border-2 border-[#A66E2B] overflow-hidden shadow-md">
            <div className="bg-[#2D2823] text-[#FDE68A] px-4 py-2 text-center font-mincho text-base sm:text-lg font-black">
              {course.label}
            </div>

            <div className="p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-center gap-4">
                <div className="-rotate-12 border-2 border-[#B83B2A] rounded-md px-2.5 py-1 font-mincho font-black text-base text-[#B83B2A] shrink-0">
                  成績
                </div>
                <div className="space-y-1 text-left">
                  <div className="font-mincho text-base sm:text-xl font-bold text-[#1F1B18] tabular-nums">
                    <span className="text-2xl sm:text-3xl font-black mr-1">
                      {earnedYen.toLocaleString()}
                    </span>
                    円分のお寿司をゲット！
                  </div>
                  <div className="font-mincho text-sm sm:text-base font-bold text-[#5C544B] tabular-nums">
                    <span className="text-lg sm:text-xl font-black text-[#1F1B18] mr-1">
                      3,000
                    </span>
                    円 払って…
                  </div>
                </div>
              </div>

              {/* Bold Profit / Loss Highlight Box */}
              <div
                className={`rounded-xl border-2 px-4 py-2.5 text-center font-mincho font-black tabular-nums ${
                  isProfit
                    ? 'border-[#6CA336] bg-[#F5FBEF] dark:bg-[#1A2B16] text-[#4E841F] dark:text-[#9BE15D]'
                    : isBreakEven
                      ? 'border-[#1E3F5A] bg-[#F0F4F8] text-[#1E3F5A]'
                      : 'border-[#B83B2A] bg-[#FDF2F0] dark:bg-[#311A18] text-[#B83B2A]'
                }`}
              >
                <span className="text-2xl sm:text-3xl mr-2">
                  {isBreakEven ? '±0' : Math.abs(netProfitYen).toLocaleString()}
                </span>
                <span className="text-lg sm:text-xl">
                  {isProfit
                    ? '円分 お得でした！'
                    : isBreakEven
                      ? '円（元を取った！）'
                      : '円分 損でした…'}
                </span>
              </div>

              {/* 3 Stat Columns */}
              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-dashed border-[#D4CBB8] text-center">
                <div>
                  <div className="text-[11px] font-bold text-[#B83B2A]">正しく打った数</div>
                  <div className="font-mono text-xl sm:text-2xl font-black text-[#1F1B18] tabular-nums">
                    {eatenPlates.length}
                    <span className="text-xs font-normal"> 皿</span>
                  </div>
                </div>
                <div className="border-x border-dashed border-[#D4CBB8]">
                  <div className="text-[11px] font-bold text-[#B83B2A]">最高連続コンボ</div>
                  <div className="font-mono text-xl sm:text-2xl font-black text-[#1F1B18] tabular-nums">
                    {bestCombo}
                    <span className="text-xs font-normal"> 連</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#B83B2A]">流れたお皿</div>
                  <div className="font-mono text-xl sm:text-2xl font-black text-[#1F1B18] tabular-nums">
                    {missedPlates.length}
                    <span className="text-xs font-normal"> 皿</span>
                  </div>
                </div>
              </div>

              {/* 皿ランク内訳バー（並皿・特選皿・極上金皿） */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 border-t border-dashed border-[#D4CBB8] text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FAF2E1] border border-[#D4CBB8] text-[#5C544B]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D6382E]" />
                  並皿 ×{plateTierCounts.regular}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FDF8EC] border border-[#D97706]/50 text-[#92400E]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2A221F] ring-1 ring-[#E5B85C]" />
                  特選（大トロ・ウニ等） ×{plateTierCounts.premium}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gradient-to-r from-[#FEF3C7] via-[#FDE68A] to-[#FEF3C7] border border-[#D97706] text-[#78350F] shadow-2xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] ring-1 ring-[#FEF08A]" />
                  極上金皿 ×{plateTierCounts.gold}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons Bar (IMG_0084 Wooden Cream Buttons) */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => startGame()}
              className="flex-1 min-w-[130px] min-h-[42px] px-4 py-2 rounded-xl bg-[#FAF2E1] hover:bg-white border-2 border-[#8D5A20] text-[#1F1B18] font-mincho text-sm font-black cursor-pointer shadow-sm"
            >
              もう一度
            </button>
            <button
              type="button"
              onClick={() => {
                playCardFlipSound(0.35);
                setPhase('TITLE_MENU');
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAF2E1] hover:bg-white border-2 border-[#8D5A20] text-[#1F1B18] font-mincho text-sm font-bold cursor-pointer shadow-sm"
            >
              コース選択
            </button>
            {missedPlates.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMissedModal(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FDF2F0] hover:bg-[#FCE6E2] border-2 border-[#B83B2A] text-[#B83B2A] text-xs font-bold flex items-center gap-1 cursor-pointer shadow-sm"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>誤答復習({missedPlates.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToDojo}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FAF2E1] hover:bg-white border-2 border-[#8D5A20] text-[#5C544B] font-mincho text-sm font-bold cursor-pointer shadow-sm"
            >
              道場に戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= 3. ACTIVE ONE-SCREEN ZERO-SCROLL SUSHIDA STAGE =================
  const targetCharsLen = liveJudgement?.targetLengthChars || currentOrder?.primaryTarget.length || 3;
  const matchedPrefixLen = liveJudgement?.matchedPrefixChars || 0;
  const comboGaugeSlots = [1, 2, 3, 4, 5];

  return (
    <div className="w-full max-w-4xl h-full max-h-full flex flex-col justify-center animate-wa-rise">
      {/* 全画面フィーバー演出（5コンボ以上で桜の花びら＆金箔が画面全体に舞う） */}
      <SushidaFeverBackdrop active={phase === 'PLAYING'} combo={combo} />

      {/* コンボ節目フィーバー・カットインバナー */}
      {feverCutin && phase === 'PLAYING' && (
        <div
          key={feverCutin.id}
          aria-hidden="true"
          className="fixed top-14 sm:top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none animate-sushi-fever-cutin"
        >
          <div
            className={`px-5 py-1.5 rounded-full border-2 shadow-2xl flex items-center gap-2.5 whitespace-nowrap ${
              feverCutin.tier === 'super'
                ? 'bg-gradient-to-r from-[#7C1D24] via-[#B45309] to-[#7C1D24] border-[#FEF08A] text-[#FEF9C3]'
                : 'bg-gradient-to-r from-[#9D174D] via-[#B83B2A] to-[#B45309] border-[#FDE68A] text-[#FFFDF5]'
            }`}
          >
            <Flame className="w-4 h-4 text-[#FDE047] fill-current shrink-0" />
            <span className="font-mincho text-sm sm:text-base font-black tracking-wide">
              {feverCutin.title}
            </span>
            <span className="hidden sm:inline text-xs font-bold text-[#FEF08A]">
              {feverCutin.subtitle}
            </span>
          </div>
        </div>
      )}

      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

      {/* Outer Authentic Wooden Sushida Cabinet */}
      <div
        className={`sushi-wood-frame w-full max-h-full rounded-2xl border-2 sm:border-4 p-1.5 sm:p-2.5 flex flex-col justify-between gap-1.5 shadow-2xl transition-all ${
          isFever
            ? 'border-[#EAB308] animate-sushi-fever-border'
            : 'border-[#9C6624]'
        }`}
      >
        {/* 1. Wooden Top Header Bar: Remaining Plates + Streak Meter + Audio/Pause */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-1.5 py-0.5 text-[#2B1B0C] dark:text-[#FEF3C7]">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="font-mincho text-sm sm:text-lg font-black tabular-nums">
              残り{String(remainingPlatesCount).padStart(3, '0')}皿
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#FAF2E1] dark:bg-[#2A1F14] border border-[#9C6624] font-mono text-xs font-black text-[#B83B2A] tabular-nums">
              ¥{earnedYen.toLocaleString()}
            </span>
            <span
              className={`hidden sm:inline-block px-2 py-0.5 rounded-md border font-mono text-[11px] font-black tabular-nums ${
                netProfitYen > 0
                  ? 'bg-[#ECFDF5] border-[#2F5D46] text-[#2F5D46]'
                  : netProfitYen === 0
                    ? 'bg-[#F0F4F8] border-[#1E3F5A] text-[#1E3F5A]'
                    : 'bg-[#FFFDF7] border-[#9C6624] text-[#8C2A1C]'
              }`}
            >
              {netProfitYen > 0
                ? `+${netProfitYen.toLocaleString()}円 お得!`
                : netProfitYen === 0
                  ? '±0円 元取!'
                  : `${netProfitYen.toLocaleString()}円`}
            </span>
          </div>

          {/* 連打メーター (IMG_0081 Authentic Combo Streak Meter) */}
          <div className="hidden md:flex items-center gap-2">
            <span className="font-mincho text-xs font-black">連打メーター</span>
            <div className="flex items-center gap-1 bg-[#7C4E19]/25 px-2 py-1 rounded-full border border-[#8D5A20]/50">
              {comboGaugeSlots.map(slot => {
                const active = combo >= slot;
                return (
                  <span
                    key={slot}
                    className={`w-4 h-2 rounded-full transition-all ${
                      active
                        ? isFever
                          ? 'bg-[#DC2626] ring-1 ring-[#FDE68A]'
                          : 'bg-[#B83B2A]'
                        : 'bg-[#FAF2E1]/60'
                    }`}
                  />
                );
              })}
            </div>
            {combo >= 2 && (
              <span className="text-xs font-mono font-black text-[#B83B2A] flex items-center gap-0.5">
                <Flame className="w-3.5 h-3.5 fill-current" />
                {combo}
              </span>
            )}
          </div>

          {/* Right Mini Utility Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBgmEnabled(b => !b)}
              className={`h-7 px-2 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                bgmEnabled && !muted
                  ? 'bg-[#FFF8E6] border-[#9C6624] text-[#92400E]'
                  : 'bg-[#EAD9BC] border-[#A67438] text-[#7A6248]'
              }`}
            >
              <Music className="w-3 h-3" />
              <span className="hidden sm:inline">BGM</span>
            </button>
            <button
              type="button"
              onClick={() => setMuted(m => !m)}
              aria-label={muted ? '音声をオンにする' : '音声をオフにする'}
              className="w-7 h-7 rounded-md border border-[#9C6624] bg-[#FAF2E1] text-[#2B1B0C] flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#B83B2A]" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={handlePauseToggle}
              className="h-7 px-2 rounded-md border border-[#9C6624] bg-[#FAF2E1] text-[#2B1B0C] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              {phase === 'PAUSED' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{phase === 'PAUSED' ? '再開' : '休憩'}</span>
            </button>
          </div>
        </div>

        {/* 2. Authentic Matcha Wall + Oak Wooden Belt + Counter Stage (Sushi always frontmost, zero clipping) */}
        <div
          ref={beltRef}
          className="relative h-[214px] sm:h-[246px] shrink-0 w-full rounded-xl border-2 border-[#8D5A20] overflow-hidden select-none bg-[#AAB96B] dark:bg-[#232A18]"
        >
          {/* Floating +100 yen Coins Popups */}
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center z-40">
            {floatingCoins.map(fc => (
              <div
                key={fc.id}
                className={`animate-sushi-coin px-3.5 py-1 rounded-full font-mono text-sm font-black shadow-lg border-2 ${
                  fc.isBonus
                    ? 'bg-[#EAB308] text-[#1F1B18] border-[#FEF08A]'
                    : 'bg-[#B83B2A] text-[#FCF9F2] border-[#FDE68A]'
                }`}
              >
                {fc.text}
              </div>
            ))}
          </div>

          {/* Top-Left Mini Chef Badge Reaction + Ambient Upper Conveyor */}
          <div className="absolute top-1.5 left-2 z-10 flex items-center gap-1.5 pointer-events-none">
            <SushiChefIllustration mood={chefMood} className="w-10 h-10 sm:w-12 sm:h-12" />
            <div className="px-2 py-0.5 rounded-lg bg-[#FFFDF8]/95 border border-[#A66E2B] text-[10px] sm:text-xs font-mincho font-bold text-[#1F1B18] shadow-xs">
              {chefSpeech}
            </div>
          </div>

          {/* Subtle Rear Sushi Plates Gliding Along Matcha Wall (upgrades to Gold / Luxury on combo/high score) */}
          <div
            aria-hidden="true"
            className={`absolute inset-x-0 top-1.5 h-11 pointer-events-none overflow-hidden z-0 transition-opacity ${
              currentOrder?.sushi.tier === 'gold' || isFever ? 'opacity-40' : 'opacity-25'
            }`}
          >
            <div className="flex items-center gap-28 animate-sushi-bg-glide whitespace-nowrap">
              {(currentOrder?.sushi.tier === 'gold' || earnedYen >= 3000
                ? LUXURY_GOLD_VARIETIES
                : combo >= 3 || earnedYen >= 1500
                  ? [SUSHI_VARIETIES[5], SUSHI_VARIETIES[6], SUSHI_VARIETIES[7]]
                  : [SUSHI_VARIETIES[2], SUSHI_VARIETIES[4], SUSHI_VARIETIES[6]]
              ).map((v, i) => (
                <SushiPlateIllustration key={i} variety={v} className="w-16 h-11 shrink-0" />
              ))}
            </div>
          </div>

          {/* Warm Light-Oak Curved Wooden Conveyor Lane (with Gold Shimmer on Gold/Fever plates) */}
          <div className="absolute inset-x-0 bottom-[48px] sm:bottom-[54px] h-[54px] sm:h-[62px] bg-[#DFB26D] dark:bg-[#7A5324] border-t-2 border-b-2 border-[#B37C3A] shadow-inner overflow-hidden z-0">
            {(currentOrder?.sushi.tier === 'gold' || isFever) && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-36 bg-gradient-to-r from-transparent via-[#FEF08A]/45 to-transparent animate-sushi-gold-sweep z-10"
              />
            )}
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
                  className="w-16 h-full shrink-0 border-r-2 border-[#B67E38]/55 relative"
                >
                  <div className="absolute inset-y-0 right-1 w-3 rounded-l-full border-r border-[#C48C46]/35" />
                </div>
              ))}
            </div>
          </div>

          {/* Foreground Customer Table Counter (Sign + Soy Sauce | Stacked Plates | Steaming Tea) */}
          <div className="absolute inset-x-0 bottom-0 h-[48px] sm:h-[54px] z-10 bg-gradient-to-b from-[#E5B873] to-[#CFA056] dark:from-[#5D3F1E] dark:to-[#482F15] px-2.5 sm:px-5 flex items-end justify-between pb-1">
            {/* Left: Table Plate Counter Sign + Gold Count + Soy Sauce */}
            <div className="flex items-end gap-2">
              <div className="flex flex-col items-center">
                <div className="px-2.5 py-0.5 rounded-md bg-white border-2 border-[#9CA3AF] shadow-xs font-mincho text-xs sm:text-sm font-black text-[#1F1B18] tabular-nums leading-tight flex items-center gap-1">
                  <span>{eatenPlates.length}皿</span>
                  {plateTierCounts.gold > 0 && (
                    <span className="px-1 rounded bg-[#FEF08A] border border-[#D97706] text-[10px] font-sans font-black text-[#92400E]">
                      金{plateTierCounts.gold}
                    </span>
                  )}
                </div>
                <div className="w-1 h-2 bg-[#9CA3AF]" />
                <div className="w-5 h-1 rounded-full bg-[#9CA3AF]" />
              </div>
              <SoySauceDishSvg className="w-12 h-7 sm:w-14 sm:h-8 hidden sm:block" />
            </div>

            {/* Center: Stacked Ceramic Eaten Plates (Gold plates shine metallic gold!) */}
            <div className="flex flex-col-reverse items-center justify-start max-h-[42px] overflow-hidden pb-0.5">
              {eatenPlates.length === 0 ? (
                <div className="w-20 h-2.5 rounded-full bg-white/45 border border-black/10" />
              ) : (
                eatenPlates.slice(-8).map((p, idx) => {
                  const isGoldStack = p.sushi.tier === 'gold';
                  return (
                    <div
                      key={p.uid + idx}
                      className={`w-20 sm:w-24 h-1.5 rounded-full border-x-4 shadow-2xs animate-sushi-plate-drop -mt-0.5 ${
                        isGoldStack
                          ? 'bg-gradient-to-r from-[#B45309] via-[#FEF08A] to-[#B45309]'
                          : 'bg-white'
                      }`}
                      style={{
                        borderColor: isGoldStack ? '#92400E' : p.sushi.plateColor,
                      }}
                    />
                  );
                })
              )}
            </div>

            {/* Right: Steaming Green Tea Cup */}
            <div className="flex items-end">
              <YunomiTeaCupSvg className="w-11 h-12 sm:w-12 sm:h-14" />
            </div>
          </div>

          {/* Active Moving 2-Piece Sushi Plate (FRONTMOST z-30) + Dark Plaque Below (z-20) */}
          {currentOrder && phase !== 'PAUSED' && !plateResolution && (
            <div
              className="absolute bottom-[8px] sm:bottom-[12px] z-30 will-change-transform flex flex-col items-center pointer-events-none"
              style={{
                width: `${carrierWidth}px`,
                transform: `translate3d(${carrierX}px, 0, 0)`,
              }}
            >
              {/* Frontmost Unobstructed 2-Piece Sushi Plate */}
              <div
                className={`relative z-30 ${
                  isTimeUrgent ? 'animate-sushi-wobble' : 'animate-sushi-float'
                }`}
              >
                <SushiPlateIllustration
                  variety={currentOrder.sushi}
                  className="w-36 h-24 sm:w-44 sm:h-28 drop-shadow-md"
                />
              </div>

              {/* Dark-Espresso Meaning Plaque cleanly tucked below plate shadow (z-20, never covers sushi!) */}
              <div
                className={`relative z-20 -mt-3 sm:-mt-3.5 w-full rounded-xl border-2 px-2.5 py-1 shadow-xl transition-colors ${
                  isTimeUrgent
                    ? 'bg-[#5A1814]/95 border-[#FCA5A5]'
                    : currentOrder.sushi.tier === 'gold'
                      ? 'bg-[#2C1B0B]/95 border-[#FACC15] ring-2 ring-[#FEF08A]/45'
                      : currentOrder.sushi.tier === 'premium'
                        ? 'bg-[#261D17]/95 border-[#F59E0B]'
                        : 'bg-[#2E241C]/95 border-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#FDE68A]">
                  <span className="flex items-center gap-1">
                    {currentOrder.sushi.tier === 'gold' && (
                      <span className="px-1 py-px rounded bg-gradient-to-r from-[#F59E0B] to-[#FDE047] text-[#451A03] text-[9px] font-black">
                        金皿
                      </span>
                    )}
                    {currentOrder.sushi.tier === 'premium' && (
                      <span className="px-1 py-px rounded bg-[#78350F] border border-[#F59E0B]/60 text-[#FDE68A] text-[9px] font-black">
                        特選
                      </span>
                    )}
                    <span>{currentOrder.sushi.netaName}（＋100円）</span>
                  </span>
                  <span
                    className={`font-mono font-black tabular-nums ${
                      isTimeUrgent ? 'text-[#FCA5A5] animate-pulse' : 'text-white'
                    }`}
                  >
                    残 {remainingSec.toFixed(1)}s
                  </span>
                </div>
                <div className="font-mincho text-xs sm:text-sm font-bold text-white leading-snug text-center line-clamp-2">
                  {currentOrder.meaningSummary}
                </div>
                <div className="mt-0.5 h-1 w-full rounded-full bg-white/20 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isTimeUrgent
                        ? 'bg-[#F87171]'
                        : currentOrder.sushi.tier === 'gold'
                          ? 'bg-[#FACC15]'
                          : 'bg-[#86EFAC]'
                    }`}
                    style={{ width: `${Math.max(0, (1 - progress) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Resolution Celebration / Miss Overlay */}
          {plateResolution && (
            <div className="absolute inset-0 z-40 flex flex-col items-center justify-center pointer-events-none">
              {plateResolution.type === 'eaten' ? (
                <div className="relative flex flex-col items-center">
                  <div
                    className={`absolute rounded-full animate-sushi-spark-burst ${
                      plateResolution.sushi.tier === 'gold'
                        ? 'w-36 h-36 bg-[#FDE047]/70'
                        : 'w-28 h-28 bg-[#FACC15]/50'
                    }`}
                  />
                  <div className="animate-sushi-eat-fly flex flex-col items-center">
                    <SushiPlateIllustration
                      variety={plateResolution.sushi}
                      className="w-36 h-24 sm:w-44 sm:h-28"
                    />
                    <span
                      className={`px-3.5 py-0.5 rounded-full font-mincho font-bold text-sm shadow-lg ${
                        plateResolution.sushi.tier === 'gold'
                          ? 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#B45309] text-[#FEF08A] border border-[#FEF08A]'
                          : plateResolution.sushi.tier === 'premium'
                            ? 'bg-[#78350F] text-[#FEF3C7] border border-[#F59E0B]'
                            : 'bg-[#2F5D46] text-white'
                      }`}
                    >
                      {plateResolution.sushi.tier === 'gold'
                        ? `極上金皿完食！ ${plateResolution.answerText}`
                        : plateResolution.sushi.tier === 'premium'
                          ? `特選完食！ ${plateResolution.answerText}`
                          : `完食！ ${plateResolution.answerText}`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-5 py-2.5 rounded-xl bg-[#2E241C]/95 text-white border-2 border-[#FCA5A5] shadow-xl text-center animate-wa-rise">
                  <div className="text-[11px] text-[#FCA5A5] font-bold">流れてしまった答え</div>
                  <div className="font-mincho text-lg sm:text-xl font-bold">
                    {plateResolution.answerText}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Paused Overlay */}
          {phase === 'PAUSED' && (
            <div className="absolute inset-0 z-40 bg-[#1F1B18]/80 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-[#FCF9F2]">
              <div className="font-mincho text-xl font-bold">ひと休み中</div>
              <button
                type="button"
                onClick={handlePauseToggle}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <Play className="w-4 h-4" />
                <span>再開する</span>
              </button>
            </div>
          )}
        </div>

        {/* 3. Centered Large Input Display Box (Zero native iPad keyboard!) */}
        <div
          className={`shrink-0 mx-auto w-full max-w-2xl rounded-xl border-2 px-3 py-1.5 bg-[#FFFDF8] dark:bg-[#241C14] shadow-inner flex items-center justify-between gap-2 transition-colors ${
            wrongShake
              ? 'border-[#DC2626] animate-battle-shake'
              : matchedPrefixLen > 0
                ? 'border-[#2F5D46]'
                : 'border-[#9C6624]'
          }`}
        >
          {/* Left: Match Dots */}
          <div className="hidden sm:flex items-center gap-1 shrink-0">
            {currentOrder &&
              Array.from({ length: Math.min(7, targetCharsLen) }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2 h-2 rounded-full transition-all ${
                    i < matchedPrefixLen ? 'bg-[#2F5D46] scale-125' : 'bg-[#D4CBB8]'
                  }`}
                />
              ))}
          </div>

          {/* Center: Extra Large Typed Characters */}
          <div className="flex-1 min-h-[38px] sm:min-h-[44px] flex items-center justify-center text-center overflow-hidden">
            {inputValue.length === 0 ? (
              <span className="text-xs sm:text-sm text-[#8C8378] font-medium">
                下のキーボードで古文単語を入力
              </span>
            ) : (
              <div className="inline-flex items-baseline justify-center gap-0.5">
                <span className="font-mincho text-2xl sm:text-4xl font-black tracking-[0.12em] text-[#1F1B18] leading-none">
                  {liveConverted.kana}
                </span>
                {liveConverted.pendingRomaji && (
                  <span className="font-mono text-xl sm:text-2xl font-bold text-[#B46914] opacity-85 leading-none">
                    {liveConverted.pendingRomaji}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className="inline-block w-0.5 h-6 sm:h-8 bg-[#B83B2A] ml-1 animate-pulse align-middle"
                />
              </div>
            )}
          </div>

          {/* Right: Inline Hint Trigger / Badge */}
          <div className="shrink-0">
            {currentOrder &&
              (showHintBox ? (
                <span className="px-2 py-0.5 rounded-md bg-[#FEF8EC] border border-[#B46914]/45 text-[11px] font-bold text-[#92400E]">
                  {hintText}
                </span>
              ) : (
                hintPolicy !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setManualHintRevealed(true)}
                    className="px-2 py-0.5 rounded-md bg-[#FAF2E1] border border-[#C6A463] text-[11px] font-bold text-[#92400E] hover:bg-[#FEF3C7] flex items-center gap-1 cursor-pointer"
                  >
                    <Lightbulb className="w-3 h-3" />
                    <span>ヒント</span>
                  </button>
                )
              ))}
          </div>
        </div>

        {/* 4. Compact On-Screen Custom Keyboard */}
        <div className="shrink-0">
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
        </div>
      </div>
    </div>
  );
};
