import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Pause,
  Play,
  Volume2,
  VolumeX,
  Music,
  Flame,
  Lightbulb,
  BookOpen,
  ArrowRight,
  AlertCircle,
  Clock,
  Sparkles,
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
  judgeSushidaInput,
  getSushidaTargetCandidates,
  stepRomajiBuffer,
  backspaceRomajiBuffer,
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
import { SushidaKeyboard } from './SushidaKeyboard';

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
type MissReason = 'wrong' | 'timeout' | 'skip';

interface CourseConfig {
  id: CourseId;
  label: string;
  shortLabel: string;
  entryFeeYen: number;
  totalSeconds: number;
  secondsPerPlate: number;
  platePrices: {
    regular: number;
    premium: number;
    gold: number;
  };
  showcaseSushi: SushiVariety;
  accentColor: string;
  desc: string;
}

const COURSES: Record<CourseId, CourseConfig> = {
  easy: {
    id: 'easy',
    label: 'お手軽 3,000円コース',
    shortLabel: 'お手軽',
    entryFeeYen: 3000,
    totalSeconds: 60,
    secondsPerPlate: 10.0,
    platePrices: {
      regular: 200,
      premium: 300,
      gold: 450,
    },
    showcaseSushi: SUSHI_VARIETIES[0], // 玉子
    accentColor: '#A67C46',
    desc: '制限時間：60秒 ／ 目標 3,000円以上',
  },
  normal: {
    id: 'normal',
    label: 'お勧め 5,000円コース',
    shortLabel: 'お勧め',
    entryFeeYen: 5000,
    totalSeconds: 90,
    secondsPerPlate: 8.0,
    platePrices: {
      regular: 240,
      premium: 380,
      gold: 550,
    },
    showcaseSushi: SUSHI_VARIETIES[1], // まぐろ
    accentColor: '#9E4B54',
    desc: '制限時間：90秒 ／ 目標 5,000円以上',
  },
  hard: {
    id: 'hard',
    label: '高級 10,000円コース',
    shortLabel: '高級',
    entryFeeYen: 10000,
    totalSeconds: 120,
    secondsPerPlate: 6.5,
    platePrices: {
      regular: 380,
      premium: 520,
      gold: 800,
    },
    showcaseSushi: SUSHI_VARIETIES[6], // うに
    accentColor: '#72323A',
    desc: '制限時間：120秒 ／ 目標 10,000円以上',
  },
};

interface PlateOrder {
  uid: string;
  word: WordItem;
  meaningSummary: string;
  sushi: SushiVariety;
  priceYen: number;
  primaryTarget: string;
}

interface FloatingCoin {
  id: number;
  text: string;
  isBonus?: boolean;
}

interface WrongDetailModalData {
  order: PlateOrder;
  reason: MissReason;
  userTyped: string;
}

function getReadableMeaning(word: WordItem): string {
  const entries =
    word.meanings && word.meanings.length > 0
      ? word.meanings
      : parseMeaningEntries(word.meaning || '');
  if (entries.length > 0) {
    return entries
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
  sourceMode: DeckSourceMode,
  regularPrice: number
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
    while (chosenWords.length < count && cycleBase.length > 0 && safety < 40) {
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

  const regularPool = SUSHI_VARIETIES.slice(0, 5);
  return chosenWords.map((word, idx) => {
    const sushi = regularPool[(idx + Math.floor(Math.random() * 2)) % regularPool.length];
    const { primaryDisplay } = getSushidaTargetCandidates(word);
    return {
      uid: `plate-${idx}-${word.id}-${Math.random().toString(36).slice(2, 6)}`,
      word,
      meaningSummary: getReadableMeaning(word),
      sushi,
      priceYen: regularPrice,
      primaryTarget: primaryDisplay,
    };
  });
}

export const SushidaDojoMode: React.FC<SushidaDojoModeProps> = ({
  words,
  allWords,
  settings,
  onBackToDojo,
}) => {
  const [phase, setPhase] = useState<SushidaPhase>('TITLE_MENU');
  const [courseId, setCourseId] = useState<CourseId>('easy');
  const [hintPolicy, setHintPolicy] = useState<HintPolicy>('auto');
  const [sourceMode, setSourceMode] = useState<DeckSourceMode>('supplement');
  const [muted, setMuted] = useState<boolean>(!settings.soundEnabled);
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(settings.soundEnabled);

  const [orders, setOrders] = useState<PlateOrder[]>([]);
  const [plateIndex, setPlateIndex] = useState(0);
  const [courseRemainingMs, setCourseRemainingMs] = useState(60000);
  const [plateElapsedMs, setPlateElapsedMs] = useState(0);

  // ③ ローマ字入力専用：確定済みひらがな(confirmedKana)と未確定ローマ字(pendingRomaji)を分離保持
  const [confirmedKana, setConfirmedKana] = useState('');
  const [pendingRomaji, setPendingRomaji] = useState('');
  const [activeFlashKey, setActiveFlashKey] = useState<string | null>(null);

  const [eatenPlates, setEatenPlates] = useState<PlateOrder[]>([]);
  const [missedPlates, setMissedPlates] = useState<PlateOrder[]>([]);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [chefMood, setChefMood] = useState<'idle' | 'happy' | 'miss' | 'celebrate'>('idle');
  const [chefSpeech, setChefSpeech] = useState('へいお待ち！');
  const [floatingCoins, setFloatingCoins] = useState<FloatingCoin[]>([]);

  // ④ 正解・誤答エフェクト & 誤答時の単語詳細ウィンドウ
  const [correctFlash, setCorrectFlash] = useState(false);
  const [wrongEffectPulse, setWrongEffectPulse] = useState(false);
  const [wrongShake, setWrongShake] = useState(false);
  const [plateResolution, setPlateResolution] = useState<{
    type: 'eaten' | 'missed';
    answerText: string;
    sushi: SushiVariety;
    priceYen: number;
    reason?: MissReason;
  } | null>(null);
  const [wrongDetail, setWrongDetail] = useState<WrongDetailModalData | null>(null);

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
  const courseRemainingMsRef = useRef<number>(60000);
  const plateElapsedMsRef = useRef<number>(0);
  const resolvingRef = useRef<boolean>(false);
  const eatenRef = useRef<PlateOrder[]>([]);
  const bestComboRef = useRef<number>(0);
  const profitCrossedRef = useRef<boolean>(false);
  const lastUrgentTickSecRef = useRef<number>(-1);
  const flashTimerRef = useRef<number | null>(null);

  const course = COURSES[courseId];
  const plateLimitMs = course.secondsPerPlate * 1000;
  const earnedYen = useMemo(
    () => eatenPlates.reduce((sum, p) => sum + p.priceYen, 0),
    [eatenPlates]
  );
  const netProfitYen = earnedYen - course.entryFeeYen;
  const isFever = combo >= 5;

  const rawOrder = orders.length > 0 ? orders[plateIndex % orders.length] : null;
  const currentOrder = useMemo<PlateOrder | null>(() => {
    if (!rawOrder) return null;
    const dynamicSushi = selectDynamicSushiVariety(
      rawOrder.sushi,
      combo,
      earnedYen,
      plateIndex
    );
    const priceYen =
      dynamicSushi.tier === 'gold'
        ? course.platePrices.gold
        : dynamicSushi.tier === 'premium' || dynamicSushi.isPremium
          ? course.platePrices.premium
          : course.platePrices.regular;
    return {
      ...rawOrder,
      sushi: dynamicSushi,
      priceYen,
    };
  }, [rawOrder, combo, earnedYen, plateIndex, course]);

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
    (finalEaten: PlateOrder[], finalBestCombo: number, activeCourse: CourseConfig) => {
      stopSushiBgm();
      setShowMissedModal(false);
      setWrongDetail(null);
      setPlateResolution(null);
      setFeverCutin(null);
      setPhase('ROUND_SUMMARY');

      const finalEarned = finalEaten.reduce((sum, p) => sum + p.priceYen, 0);
      const finalNet = finalEarned - activeCourse.entryFeeYen;

      const updatedStats = recordSushidaResult(finalEaten.length, finalNet, finalBestCombo);
      setBestRecord({
        plates: updatedStats.bestSushidaPlates,
        profit: updatedStats.bestSushidaProfit,
      });

      const elapsedSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000));
      recordLearningSession({
        durationSeconds: elapsedSec,
        wordsCount: Math.max(1, finalEaten.length),
        rangeStart: settings.rangeStart,
        rangeEnd: settings.rangeEnd,
        displayMode: settings.displayMode,
        completed: true,
      });

      if (finalNet > 0) {
        setChefMood('celebrate');
        triggerFeverSideShower(true);
        if (!muted) playDojoFanfareSound(settings.soundVolume);
      } else if (finalNet === 0) {
        setChefMood('happy');
        if (!muted) playHyoshigiSound(settings.soundVolume, 2);
      } else {
        setChefMood('miss');
        if (!muted) playSushiMissSound(settings.soundVolume);
      }
    },
    [settings.rangeStart, settings.rangeEnd, settings.displayMode, settings.soundVolume, muted, triggerFeverSideShower]
  );

  const advanceToPlate = useCallback(
    (nextIndex: number) => {
      if (courseRemainingMsRef.current <= 0) {
        finishRound(eatenRef.current, bestComboRef.current, course);
        return;
      }
      resolvingRef.current = false;
      lastUrgentTickSecRef.current = -1;
      setPlateResolution(null);
      setWrongDetail(null);
      setPlateIndex(nextIndex);
      setConfirmedKana('');
      setPendingRomaji('');
      setManualHintRevealed(false);
      plateElapsedMsRef.current = 0;
      setPlateElapsedMs(0);
      if (!muted) playSushiServeSound(settings.soundVolume);
    },
    [course, finishRound, muted, settings.soundVolume]
  );

  const startGame = (overrideCourseId?: CourseId) => {
    const activeCourseId = overrideCourseId || courseId;
    if (overrideCourseId) setCourseId(overrideCourseId);
    const activeCourse = COURSES[activeCourseId];

    const built = buildSushidaOrders(
      words,
      allWords,
      120,
      sourceMode,
      activeCourse.platePrices.regular
    );
    if (built.length === 0) return;

    if (!muted) playHyoshigiSound(settings.soundVolume, 2);
    setOrders(built);
    setPlateIndex(0);
    setConfirmedKana('');
    setPendingRomaji('');
    setEatenPlates([]);
    eatenRef.current = [];
    setMissedPlates([]);
    setCombo(0);
    setBestCombo(0);
    bestComboRef.current = 0;
    profitCrossedRef.current = false;
    setChefMood('idle');
    setChefSpeech('へいお待ち！');
    setPlateResolution(null);
    setWrongDetail(null);
    setCorrectFlash(false);
    setWrongEffectPulse(false);
    setWrongShake(false);
    setManualHintRevealed(false);
    setShowMissedModal(false);
    setFeverCutin(null);

    const totalMs = activeCourse.totalSeconds * 1000;
    courseRemainingMsRef.current = totalMs;
    setCourseRemainingMs(totalMs);
    plateElapsedMsRef.current = 0;
    setPlateElapsedMs(0);

    lastUrgentTickSecRef.current = -1;
    resolvingRef.current = false;
    sessionStartRef.current = Date.now();
    setPhase('PLAYING');
  };

  const handlePauseToggle = useCallback(() => {
    if (wrongDetail) return;
    if (phase === 'PLAYING') {
      setPhase('PAUSED');
    } else if (phase === 'PAUSED') {
      setPhase('PLAYING');
    }
  }, [phase, wrongDetail]);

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
      const nextEarnedYen = nextEaten.reduce((sum, p) => sum + p.priceYen, 0);

      setCombo(nextCombo);
      setBestCombo(nextBestCombo);
      setEatenPlates(nextEaten);

      // 正解フラッシュエフェクト
      setCorrectFlash(true);
      window.setTimeout(() => setCorrectFlash(false), 420);

      // 連打メーターの節目（5, 10, 15...）でコース制限時間にボーナス秒加算
      let bonusSec = 0;
      if (nextCombo > 0 && nextCombo % 5 === 0) {
        bonusSec = nextCombo >= 15 ? 3 : nextCombo >= 10 ? 2 : 1;
        const nextRemaining = courseRemainingMsRef.current + bonusSec * 1000;
        courseRemainingMsRef.current = nextRemaining;
        setCourseRemainingMs(nextRemaining);
      }

      const isGoldPlate = solvedOrder.sushi.tier === 'gold';
      const isPremiumPlate = solvedOrder.sushi.tier === 'premium' || solvedOrder.sushi.isPremium;
      setChefMood(isGoldPlate || nextCombo >= 5 ? 'celebrate' : 'happy');
      setChefSpeech(
        bonusSec > 0
          ? `${nextCombo}連コンボ！＋${bonusSec}秒追加！`
          : isGoldPlate
            ? `極上金皿！${solvedOrder.sushi.netaName}一丁！`
            : isPremiumPlate
              ? `特選${solvedOrder.sushi.netaName}！見事！`
              : nextCombo === 3
                ? '3連続！特選ネタ解禁！'
                : `あいよ ＋${solvedOrder.priceYen}円！`
      );

      if (!muted) {
        playSushiCashSound(settings.soundVolume, nextCombo);
        if (bonusSec > 0 || (isGoldPlate && nextCombo >= 5)) {
          playSushiComboFeverSound(settings.soundVolume);
        }
      }

      spawnCoin(
        bonusSec > 0
          ? `+¥${solvedOrder.priceYen} (+${bonusSec}秒!)`
          : isGoldPlate
            ? `+¥${solvedOrder.priceYen} 金皿ボーナス`
            : `+¥${solvedOrder.priceYen}`,
        isGoldPlate || bonusSec > 0 || nextEarnedYen >= course.entryFeeYen
      );

      if (!profitCrossedRef.current && nextEarnedYen >= course.entryFeeYen) {
        profitCrossedRef.current = true;
        triggerFeverSideShower(true);
        setStamp({
          id: Date.now(),
          sealText: '黒字',
          label: `${course.entryFeeYen.toLocaleString()}円突破！ここからお得！`,
          tone: 'gold',
        });
      } else if (bonusSec > 0) {
        const isSuper = nextCombo >= 10;
        triggerFeverSideShower(isSuper);
        const cutinId = Date.now();
        setFeverCutin({
          id: cutinId,
          title: isSuper ? `神業 ${nextCombo}連続コンボ！` : `${nextCombo}連続フィーバー突入！`,
          subtitle: isSuper ? `金箔・花吹雪 乱舞＆＋${bonusSec}秒！` : `桜と金箔が舞い踊る！＋${bonusSec}秒！`,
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
        priceYen: solvedOrder.priceYen,
      });

      window.setTimeout(() => {
        advanceToPlate(plateIndex + 1);
      }, 360);
    },
    [
      combo,
      course,
      muted,
      settings.soundVolume,
      spawnCoin,
      triggerSmallConfetti,
      triggerFeverSideShower,
      advanceToPlate,
      plateIndex,
    ]
  );

  const handlePlateMissed = useCallback(
    (missedOrder: PlateOrder, reason: MissReason, userTyped = '') => {
      if (resolvingRef.current) return;
      resolvingRef.current = true;

      recordWordMiss(missedOrder.word.id);
      setCombo(0);
      setMissedPlates(prev => [...prev, missedOrder]);
      setChefMood('miss');
      setChefSpeech(
        reason === 'wrong'
          ? 'おっと不正解！単語を確認しよう！'
          : reason === 'skip'
            ? '見送り！意味と語句を確認！'
            : '時間切れ！単語を確認しよう！'
      );

      if (!muted) {
        if (reason === 'wrong') playSushiErrorTapSound(settings.soundVolume);
        playSushiMissSound(settings.soundVolume);
      }

      // 誤答エフェクト強化：赤フラッシュ＋揺れ＋一時バナー後に詳細ウィンドウ表示
      setWrongEffectPulse(true);
      setWrongShake(true);
      window.setTimeout(() => setWrongShake(false), 380);
      window.setTimeout(() => setWrongEffectPulse(false), 500);

      setPlateResolution({
        type: 'missed',
        answerText: missedOrder.word.kanji
          ? `${missedOrder.word.word}（${missedOrder.word.kanji}）`
          : missedOrder.word.word,
        sushi: missedOrder.sushi,
        priceYen: missedOrder.priceYen,
        reason,
      });

      window.setTimeout(() => {
        if (courseRemainingMsRef.current <= 0) {
          finishRound(eatenRef.current, bestComboRef.current, course);
          return;
        }
        setPlateResolution(null);
        setWrongDetail({
          order: missedOrder,
          reason,
          userTyped,
        });
      }, 360);
    },
    [muted, settings.soundVolume, finishRound, course]
  );

  const handleProceedFromWrongDetail = useCallback(() => {
    if (!wrongDetail) return;
    playCardFlipSound(0.35);
    advanceToPlate(plateIndex + 1);
  }, [wrongDetail, advanceToPlate, plateIndex]);

  // グローバル制限時間（60/90/120秒）＆各お皿のコンベア移動タイマー
  // ※詳細モーダル表示中・ポーズ中・完食アニメ中は制限時間を減らさない
  useEffect(() => {
    if (phase !== 'PLAYING' || !currentOrder || wrongDetail || plateResolution) return;

    let rafId = 0;
    let lastTickAt = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTickAt));
      lastTickAt = now;

      if (!resolvingRef.current) {
        const nextCourseMs = Math.max(0, courseRemainingMsRef.current - dt);
        courseRemainingMsRef.current = nextCourseMs;
        setCourseRemainingMs(nextCourseMs);

        if (nextCourseMs <= 0) {
          finishRound(eatenRef.current, bestComboRef.current, course);
          return;
        }

        const nextPlateMs = plateElapsedMsRef.current + dt;
        plateElapsedMsRef.current = nextPlateMs;

        if (nextPlateMs >= plateLimitMs) {
          setPlateElapsedMs(plateLimitMs);
          handlePlateMissed(currentOrder, 'timeout', confirmedKana + pendingRomaji);
          return;
        }
        setPlateElapsedMs(nextPlateMs);

        const remPlateMs = plateLimitMs - nextPlateMs;
        if (remPlateMs <= 2400) {
          const secTickBucket = Math.ceil(remPlateMs / 600);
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
  }, [
    phase,
    currentOrder,
    wrongDetail,
    plateResolution,
    plateLimitMs,
    course,
    finishRound,
    handlePlateMissed,
    confirmedKana,
    pendingRomaji,
    muted,
    settings.soundVolume,
  ]);

  const handleCharInput = useCallback(
    (ch: string) => {
      if (phase !== 'PLAYING' || resolvingRef.current || wrongDetail || !currentOrder) return;
      flashKeyVisual(ch);

      const { confirmedKana: nextKana, pendingRomaji: nextPending } = stepRomajiBuffer(
        confirmedKana,
        pendingRomaji,
        ch
      );
      setConfirmedKana(nextKana);
      setPendingRomaji(nextPending);

      if (!muted) {
        playSushiKeyClickSound(settings.soundVolume, nextKana.length + nextPending.length);
      }

      const result = judgeSushidaInput(nextKana + nextPending, currentOrder.word, false);
      if (result.isMatch) {
        handlePlateSolved(currentOrder);
      }
    },
    [
      phase,
      wrongDetail,
      currentOrder,
      flashKeyVisual,
      confirmedKana,
      pendingRomaji,
      muted,
      settings.soundVolume,
      handlePlateSolved,
    ]
  );

  // ③ 消去：未確定ローマ字があれば1文字消し、なければ確定済みひらがなを直接1文字ずつ消去
  const handleBackspace = useCallback(() => {
    if (
      phase !== 'PLAYING' ||
      resolvingRef.current ||
      wrongDetail ||
      !currentOrder ||
      (!confirmedKana && !pendingRomaji)
    ) {
      return;
    }
    flashKeyVisual('backspace');
    const next = backspaceRomajiBuffer(confirmedKana, pendingRomaji);
    setConfirmedKana(next.confirmedKana);
    setPendingRomaji(next.pendingRomaji);

    if (!muted) {
      playSushiBackspaceSound(settings.soundVolume);
    }
  }, [
    phase,
    wrongDetail,
    currentOrder,
    confirmedKana,
    pendingRomaji,
    flashKeyVisual,
    muted,
    settings.soundVolume,
  ]);

  const handleClearAll = useCallback(() => {
    if (
      phase !== 'PLAYING' ||
      resolvingRef.current ||
      wrongDetail ||
      !currentOrder ||
      (!confirmedKana && !pendingRomaji)
    ) {
      return;
    }
    flashKeyVisual('clear');
    setConfirmedKana('');
    setPendingRomaji('');
    if (!muted) {
      playSushiBackspaceSound(settings.soundVolume);
    }
  }, [
    phase,
    wrongDetail,
    currentOrder,
    confirmedKana,
    pendingRomaji,
    flashKeyVisual,
    muted,
    settings.soundVolume,
  ]);

  const handleSubmit = useCallback(() => {
    if (phase !== 'PLAYING' || resolvingRef.current || wrongDetail || !currentOrder) return;
    const rawCombined = (confirmedKana + pendingRomaji).trim();
    if (!rawCombined) {
      if (!muted) playSushiErrorTapSound(settings.soundVolume);
      setWrongShake(true);
      window.setTimeout(() => setWrongShake(false), 320);
      return;
    }

    flashKeyVisual('submit');
    const result = judgeSushidaInput(rawCombined, currentOrder.word, true);
    if (result.isMatch) {
      handlePlateSolved(currentOrder);
    } else {
      handlePlateMissed(currentOrder, 'wrong', rawCombined);
    }
  }, [
    phase,
    wrongDetail,
    currentOrder,
    confirmedKana,
    pendingRomaji,
    flashKeyVisual,
    handlePlateSolved,
    handlePlateMissed,
    muted,
    settings.soundVolume,
  ]);

  // ハードウェアキーボード入力（ローマ字専用＋詳細モーダル時はEnter/Spaceで次へ）
  useEffect(() => {
    if (phase !== 'PLAYING' && phase !== 'PAUSED') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (wrongDetail) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleProceedFromWrongDetail();
        }
        return;
      }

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
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    wrongDetail,
    currentOrder,
    handleBackspace,
    handleSubmit,
    handleCharInput,
    handlePauseToggle,
    handleProceedFromWrongDetail,
  ]);

  const liveJudgement = useMemo(() => {
    if (!currentOrder) return null;
    return judgeSushidaInput(confirmedKana + pendingRomaji, currentOrder.word, true);
  }, [confirmedKana, pendingRomaji, currentOrder]);

  const progress = Math.min(1, Math.max(0, plateElapsedMs / Math.max(1, plateLimitMs)));
  const remainingPlateSec = Math.max(0, (plateLimitMs - plateElapsedMs) / 1000);
  const courseRemainingSec = Math.max(0, Math.ceil(courseRemainingMs / 1000));
  const isTimeUrgent = progress >= 0.72;
  const isCourseUrgent = courseRemainingSec <= 10;

  // ⑤ 意味の文字数に応じてお皿の横幅を柔軟に広げて途中切れをゼロに
  const meaningLen = currentOrder?.meaningSummary.length || 0;
  const maxSafeWidth = Math.max(220, beltWidthPx - 16);
  const targetCarrierWidth =
    beltWidthPx < 520
      ? meaningLen > 30
        ? Math.min(286, maxSafeWidth)
        : 244
      : meaningLen > 36
        ? Math.min(392, maxSafeWidth)
        : meaningLen > 20
          ? Math.min(336, maxSafeWidth)
          : 292;
  const carrierWidth = Math.min(targetCarrierWidth, maxSafeWidth);
  const usableTravel = Math.max(20, beltWidthPx - carrierWidth - 16);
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
      return `頭「${target.slice(0, 1)}…」全${target.length}文字`;
    }
    return `頭「${target.slice(0, Math.min(2, target.length))}…」全${target.length}字`;
  }, [currentOrder, hintPolicy, manualHintRevealed, progress]);

  const validSourceCount = useMemo(
    () => words.filter(w => Boolean(w.word?.trim()) && Boolean(getReadableMeaning(w))).length,
    [words]
  );

  // ================= 1. TITLE & COURSE SELECTION (3,000円/60秒 → 5,000円/90秒 → 10,000円/120秒) =================
  if (phase === 'TITLE_MENU') {
    return (
      <div className="w-full max-w-3xl my-auto animate-wa-rise">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        <div className="relative sushi-wood-frame rounded-2xl border-2 border-[var(--wa-border-strong)] p-3.5 sm:p-5 shadow-xl">
          <div className="space-y-3.5 sm:space-y-4">
            {/* Title Header */}
            <div className="text-center space-y-1">
              <div className="text-xs font-bold text-[var(--wa-season-accent)]">
                ローマ字入力専用 · 60秒 / 90秒 / 120秒
              </div>
              <h2 className="font-mincho text-lg sm:text-2xl font-bold text-[var(--wa-ink)]">
                設定を決めた後、コースを選んでください。
              </h2>
            </div>

            {/* Settings Cream Strip */}
            <div className="rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[var(--wa-ink-muted)]">
                  出題({validSourceCount}語):
                </span>
                <button
                  type="button"
                  onClick={() => setSourceMode('supplement')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors whitespace-nowrap ${
                    sourceMode === 'supplement'
                      ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] border-[var(--wa-season-accent-deep)]'
                      : 'bg-[var(--wa-surface)] text-[var(--wa-ink-muted)] border-[var(--wa-border)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  範囲＋補充
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('range_only')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors whitespace-nowrap ${
                    sourceMode === 'range_only'
                      ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] border-[var(--wa-season-accent-deep)]'
                      : 'bg-[var(--wa-surface)] text-[var(--wa-ink-muted)] border-[var(--wa-border)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  選択範囲のみ
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[var(--wa-ink-muted)]">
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
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors whitespace-nowrap ${
                      hintPolicy === h.id
                        ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] border-[var(--wa-season-accent-deep)]'
                        : 'bg-[var(--wa-surface)] text-[var(--wa-ink-muted)] border-[var(--wa-border)] hover:text-[var(--wa-ink)]'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 Horizontal Sushi Course Banners */}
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
                    className={`w-full group px-3 sm:px-4 py-3 rounded-xl border-2 text-left transition-all cursor-pointer flex items-center justify-between gap-3 bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)]/45 hover:-translate-y-0.5 active:scale-[0.99] shadow-xs ${
                      selected
                        ? 'border-[var(--wa-season-accent)] ring-2 ring-[var(--wa-season-accent)]/25'
                        : 'border-[var(--wa-border-strong)] hover:border-[var(--wa-season-accent)]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="shrink-0 group-hover:scale-105 transition-transform">
                        <SushiPlateIllustration
                          variety={c.showcaseSushi}
                          className="w-16 h-12 sm:w-24 sm:h-16"
                        />
                      </div>

                      <div className="min-w-0">
                        <div
                          className="font-mincho text-xs sm:text-sm font-bold"
                          style={{ color: c.accentColor }}
                        >
                          {c.shortLabel}
                        </div>
                        <div className="font-mincho text-base sm:text-xl font-bold text-[var(--wa-ink)]">
                          {c.entryFeeYen.toLocaleString()}円コース
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      <div className="text-[11px] sm:text-xs font-semibold text-[var(--wa-ink-muted)]">
                        {c.desc}
                      </div>
                      <div className="text-[11px] font-bold text-[var(--wa-season-accent)]">
                        タップして開始
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Footer Record & Note */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[var(--wa-ink-muted)] px-1 pt-1">
              <span>
                {bestRecord.plates > 0
                  ? `自己ベスト：${bestRecord.plates}皿（${
                      bestRecord.profit !== null
                        ? `${bestRecord.profit >= 0 ? '+' : ''}${bestRecord.profit.toLocaleString()}円`
                        : ''
                    }）`
                  : '画面上のローマ字キーボードで入力できます（PCキーボードもOK）'}
              </span>
              <button
                type="button"
                onClick={onBackToDojo}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] hover:border-[var(--wa-season-accent)] text-[var(--wa-ink)] cursor-pointer whitespace-nowrap transition-colors"
              >
                練習一覧へ戻る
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

    return (
      <div className="w-full max-w-2xl my-auto animate-wa-rise">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        {/* Missed Words Review Modal */}
        {showMissedModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="w-full max-w-lg rounded-2xl bg-[var(--wa-surface)] border-2 border-[var(--wa-season-accent)] p-4 space-y-3 shadow-2xl max-h-[80vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-[var(--wa-border)] pb-2">
                <h3 className="font-mincho font-bold text-base text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE]">
                  間違えた・流れたお寿司（復習・{missedPlates.length}語）
                </h3>
                <button
                  type="button"
                  onClick={() => setShowMissedModal(false)}
                  className="w-8 h-8 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] flex items-center justify-center cursor-pointer"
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
                      className="p-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs space-y-1"
                    >
                      <div className="font-mincho font-bold text-sm text-[var(--wa-ink)]">
                        {mp.word.word}
                        {mp.word.kanji ? `【${mp.word.kanji}】` : ''}
                      </div>
                      <div className="text-[var(--wa-ink-muted)]">{mp.meaningSummary}</div>
                      {kn?.mnemonic && (
                        <div className="text-[11px] text-[var(--wa-warning)]">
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

        <div className="relative sushi-wood-frame rounded-2xl border-2 border-[var(--wa-border-strong)] p-3.5 sm:p-4 shadow-xl space-y-3">
          {/* Top Bar */}
          <div className="flex items-center justify-between px-1 text-[var(--wa-ink)]">
            <span className="font-mincho text-lg sm:text-xl font-bold tabular-nums">
              完食 {eatenPlates.length} 皿（{course.totalSeconds}秒コース）
            </span>
            <SushiChefIllustration
              mood={isProfit ? 'celebrate' : isBreakEven ? 'happy' : 'miss'}
              className="w-12 h-12"
            />
          </div>

          {/* Crisp Cream Settlement Slip */}
          <div className="rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border-strong)] overflow-hidden shadow-sm">
            <div className="bg-[#2B1F21] text-[#F4EAE2] px-4 py-2 text-center font-mincho text-base sm:text-lg font-bold">
              {course.label}（{course.totalSeconds}秒）
            </div>

            <div className="p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-center gap-4">
                <div className="-rotate-12 border-2 border-[var(--wa-season-accent)] rounded-md px-2.5 py-1 font-mincho font-bold text-base text-[var(--wa-season-accent)] shrink-0">
                  成績
                </div>
                <div className="space-y-1 text-left">
                  <div className="font-mincho text-base sm:text-xl font-bold text-[var(--wa-ink)] tabular-nums">
                    <span className="text-2xl sm:text-3xl font-bold mr-1">
                      {earnedYen.toLocaleString()}
                    </span>
                    円分のお寿司をゲット！
                  </div>
                  <div className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink-muted)] tabular-nums">
                    <span className="text-lg sm:text-xl font-bold text-[var(--wa-ink)] mr-1">
                      {course.entryFeeYen.toLocaleString()}
                    </span>
                    円 払って…
                  </div>
                </div>
              </div>

              {/* Profit / Loss Box */}
              <div
                className={`rounded-xl border-2 px-4 py-2.5 text-center font-mincho font-bold tabular-nums ${
                  isProfit
                    ? 'border-[var(--wa-success)] bg-[var(--wa-success-bg)] text-[var(--wa-success)]'
                    : isBreakEven
                      ? 'border-[var(--wa-info)] bg-[var(--wa-info-bg)] text-[var(--wa-info)]'
                      : 'border-[var(--wa-season-accent)] bg-[var(--wa-season-soft)] dark:bg-[#361D22] text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE]'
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
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-dashed border-[var(--wa-border)] text-center">
                <div>
                  <div className="text-[11px] font-bold text-[var(--wa-season-accent)]">正しく打った数</div>
                  <div className="font-mono text-xl sm:text-2xl font-bold text-[var(--wa-ink)] tabular-nums">
                    {eatenPlates.length}
                    <span className="text-xs font-normal"> 皿</span>
                  </div>
                </div>
                <div className="border-x border-dashed border-[var(--wa-border)]">
                  <div className="text-[11px] font-bold text-[var(--wa-season-accent)]">最高連続コンボ</div>
                  <div className="font-mono text-xl sm:text-2xl font-bold text-[var(--wa-ink)] tabular-nums">
                    {bestCombo}
                    <span className="text-xs font-normal"> 連</span>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[var(--wa-season-accent)]">ミス・流れ皿</div>
                  <div className="font-mono text-xl sm:text-2xl font-bold text-[var(--wa-ink)] tabular-nums">
                    {missedPlates.length}
                    <span className="text-xs font-normal"> 皿</span>
                  </div>
                </div>
              </div>

              {/* 皿ランク内訳バー */}
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2 border-t border-dashed border-[var(--wa-border)] text-[11px] font-bold font-num">
                <span className="inline-flex items-center gap-1.5 text-[var(--wa-ink-muted)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B8525B]" />
                  並皿 {plateTierCounts.regular}皿
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--wa-warning)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2B1F21] ring-1 ring-[#C2A477]" />
                  特選（大トロ・ウニ等） {plateTierCounts.premium}皿
                </span>
                <span className="inline-flex items-center gap-1.5 text-[var(--wa-warning)]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D99B26] ring-1 ring-[#FEF08A]" />
                  極上金皿 {plateTierCounts.gold}皿
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => startGame()}
              className="flex-1 min-w-[130px] min-h-[42px] px-4 py-2 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] border border-[var(--wa-season-accent-deep)] text-[#FDFBF6] font-mincho text-sm font-bold cursor-pointer shadow-xs"
            >
              もう一度
            </button>
            <button
              type="button"
              onClick={() => {
                playCardFlipSound(0.35);
                setPhase('TITLE_MENU');
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-alt)] border border-[var(--wa-border-strong)] text-[var(--wa-ink)] font-mincho text-sm font-bold cursor-pointer shadow-2xs"
            >
              コース選択
            </button>
            {missedPlates.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMissedModal(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--wa-season-soft)] dark:bg-[#3A2226] hover:bg-[var(--wa-season-soft-hover)] border border-[var(--wa-season-accent)]/40 text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] text-xs font-bold flex items-center gap-1 cursor-pointer shadow-2xs"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>誤答復習({missedPlates.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToDojo}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink-muted)] font-mincho text-sm font-bold cursor-pointer shadow-2xs"
            >
              練習一覧に戻る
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

  const wrongDetailKnowledge = wrongDetail
    ? getWordKnowledge(wrongDetail.order.word, allWords)
    : null;
  const wrongDetailMeanings = wrongDetail
    ? wrongDetail.order.word.meanings && wrongDetail.order.word.meanings.length > 0
      ? wrongDetail.order.word.meanings
      : parseMeaningEntries(wrongDetail.order.word.meaning || '')
    : [];

  return (
    <div className="w-full max-w-4xl my-auto flex flex-col animate-wa-rise">
      {/* ④ 誤答・時間切れ時の単語詳細モーダル（確認中は制限時間停止、「次へ」で次の問題へ） */}
      {wrongDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="間違えた単語の詳細"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[var(--wa-surface)] border-2 border-[var(--wa-season-accent)] shadow-2xl overflow-hidden animate-wa-rise">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[var(--wa-season-accent-deep)] to-[var(--wa-season-accent)] px-4 py-2.5 flex items-center justify-between gap-2 text-[#FDFBF6]">
              <div className="flex items-center gap-2 font-mincho font-bold text-sm sm:text-base">
                {wrongDetail.reason === 'wrong' ? (
                  <>
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>不正解！ 正しい古文単語を確認しよう</span>
                  </>
                ) : wrongDetail.reason === 'timeout' ? (
                  <>
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>時間切れ！ お皿が流れてしまいました</span>
                  </>
                ) : (
                  <>
                    <BookOpen className="w-4 h-4 shrink-0" />
                    <span>見送り（単語の確認）</span>
                  </>
                )}
              </div>
              <span className="px-2 py-0.5 rounded bg-black/25 text-[10px] font-bold whitespace-nowrap">
                制限時間停止中
              </span>
            </div>

            {/* Word Detail Body */}
            <div className="p-4 sm:p-5 space-y-3 max-h-[70vh] overflow-y-auto">
              {wrongDetail.userTyped && (
                <div className="px-3 py-1.5 rounded-lg bg-[var(--wa-danger-bg)] border border-[var(--wa-danger-border)] text-xs text-[var(--wa-danger)] font-bold">
                  あなたの入力：「{wrongDetail.userTyped}」
                </div>
              )}

              {/* Correct Word Card */}
              <div className="rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] p-3.5 text-center space-y-1">
                <div className="text-[11px] font-bold text-[var(--wa-ink-muted)]">
                  正解の古文単語
                </div>
                <div className="font-mincho text-2xl sm:text-3xl font-bold text-[var(--wa-ink)] leading-snug">
                  {wrongDetail.order.word.word}
                  {wrongDetail.order.word.kanji && (
                    <span className="text-lg sm:text-xl text-[var(--wa-season-accent)] ml-1.5">
                      【{wrongDetail.order.word.kanji}】
                    </span>
                  )}
                </div>
                {(wrongDetail.order.word.partOfSpeech || wrongDetail.order.word.conjugation) && (
                  <div className="text-[11px] font-bold text-[var(--wa-ink-muted)]">
                    {[wrongDetail.order.word.partOfSpeech, wrongDetail.order.word.conjugation]
                      .filter(Boolean)
                      .join(' ／ ')}
                  </div>
                )}
                {wrongDetail.order.word.relatedForms &&
                  wrongDetail.order.word.relatedForms.length > 0 && (
                    <div className="text-xs text-[var(--wa-ink-muted)] font-medium">
                      関連語：
                      {wrongDetail.order.word.relatedForms
                        .map(rf => (rf.kanji ? `${rf.word}（${rf.kanji}）` : rf.word))
                        .join('・')}
                    </div>
                  )}
              </div>

              {/* Meanings */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[var(--wa-ink-muted)] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
                  <span>意味</span>
                </div>
                <div className="rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] p-3 space-y-1">
                  {wrongDetailMeanings.length > 0 ? (
                    wrongDetailMeanings.map((m, idx) => (
                      <div
                        key={idx}
                        className={`text-sm leading-relaxed ${
                          m.isBold
                            ? 'font-bold text-[var(--wa-season-accent)]'
                            : 'text-[var(--wa-ink)]'
                        }`}
                      >
                        {wrongDetailMeanings.length > 1 && (
                          <span className="inline-block mr-1.5 text-xs font-mono text-[var(--wa-ink-muted)]">
                            ({idx + 1})
                          </span>
                        )}
                        {stripMeaningMarkers(m.text)}
                      </div>
                    ))
                  ) : (
                    <div className="text-sm text-[var(--wa-ink)]">
                      {wrongDetail.order.meaningSummary}
                    </div>
                  )}
                </div>
              </div>

              {/* Mnemonic / Core Image / Notes / Example */}
              {(wrongDetailKnowledge?.mnemonic ||
                wrongDetailKnowledge?.coreImage ||
                wrongDetail.order.word.notes ||
                (wrongDetailKnowledge?.examples && wrongDetailKnowledge.examples.length > 0)) && (
                <div className="rounded-xl bg-[var(--wa-warning-bg)] border border-[var(--wa-warning-border)] p-3 space-y-2 text-xs">
                  {wrongDetailKnowledge?.coreImage && (
                    <div>
                      <span className="font-bold text-[var(--wa-warning)]">
                        コアイメージ：
                      </span>
                      <span className="text-[var(--wa-ink)]">
                        {wrongDetailKnowledge.coreImage}
                      </span>
                    </div>
                  )}
                  {wrongDetailKnowledge?.mnemonic && (
                    <div>
                      <span className="font-bold text-[var(--wa-warning)]">
                        覚え方：
                      </span>
                      <span className="text-[var(--wa-ink)]">
                        {wrongDetailKnowledge.mnemonic}
                      </span>
                    </div>
                  )}
                  {wrongDetail.order.word.notes && (
                    <div>
                      <span className="font-bold text-[var(--wa-warning)]">
                        解説・ポイント：
                      </span>
                      <span className="text-[var(--wa-ink)]">
                        {wrongDetail.order.word.notes}
                      </span>
                    </div>
                  )}
                  {wrongDetailKnowledge?.examples && wrongDetailKnowledge.examples[0] && (
                    <div className="pt-1 border-t border-[var(--wa-warning-border)] space-y-0.5">
                      <div className="font-mincho text-sm text-[var(--wa-ink)]">
                        「{wrongDetailKnowledge.examples[0].excerpt}」
                        {wrongDetailKnowledge.examples[0].source && (
                          <span className="text-[11px] text-[var(--wa-ink-muted)] ml-1.5">
                            （{wrongDetailKnowledge.examples[0].source}）
                          </span>
                        )}
                      </div>
                      {wrongDetailKnowledge.examples[0].fullTranslation && (
                        <div className="text-[var(--wa-ink-muted)]">
                          訳：{wrongDetailKnowledge.examples[0].fullTranslation}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer Next CTA */}
            <div className="px-4 py-3 bg-[var(--wa-surface-alt)] border-t border-[var(--wa-border)] flex justify-end">
              <button
                type="button"
                onClick={handleProceedFromWrongDetail}
                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] font-mincho text-sm sm:text-base font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <span>次の問題へ進む</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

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
                ? 'bg-gradient-to-r from-[#72323A] via-[#9E4B54] to-[#72323A] border-[#E6C78A] text-[#FEF9C3]'
                : 'bg-gradient-to-r from-[#873E46] via-[#9E4B54] to-[#A67C46] border-[#FDE68A] text-[#FFFDF5]'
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

      {/* Outer Refined Cream & Enji Sushida Cabinet */}
      <div
        className={`sushi-wood-frame w-full rounded-2xl border-2 p-2 sm:p-3 flex flex-col justify-between gap-2 shadow-xl transition-all ${
          wrongShake
            ? 'animate-battle-shake border-[var(--wa-danger)]'
            : isFever
              ? 'border-[#C49A45] animate-sushi-fever-border'
              : 'border-[var(--wa-border-strong)]'
        }`}
      >
        {/* 1. Cream & Enji Top Header Bar: Remaining Global Seconds + Earned Yen + Streak Meter + Controls */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-1.5 py-0.5 text-[var(--wa-ink)]">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <span
              className={`font-mincho text-sm sm:text-lg font-bold tabular-nums ${
                isCourseUrgent ? 'text-[var(--wa-danger)] animate-pulse' : ''
              }`}
            >
              残り{String(courseRemainingSec).padStart(3, '0')}秒
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] font-mono text-xs font-bold text-[var(--wa-season-accent)] tabular-nums">
              ¥{earnedYen.toLocaleString()} / ¥{course.entryFeeYen.toLocaleString()}
            </span>
            <span
              className={`hidden sm:inline-block px-2 py-0.5 rounded-lg border font-mono text-[11px] font-bold tabular-nums ${
                netProfitYen > 0
                  ? 'bg-[var(--wa-success-bg)] border-[var(--wa-success-border)] text-[var(--wa-success)]'
                  : netProfitYen === 0
                    ? 'bg-[var(--wa-info-bg)] border-[var(--wa-info-border)] text-[var(--wa-info)]'
                    : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-season-accent)]'
              }`}
            >
              {netProfitYen > 0
                ? `+${netProfitYen.toLocaleString()}円 お得!`
                : netProfitYen === 0
                  ? '±0円 元取!'
                  : `${netProfitYen.toLocaleString()}円`}
            </span>
          </div>

          {/* 連打メーター（5連ごとに秒数ボーナス！） */}
          <div className="hidden md:flex items-center gap-2">
            <span className="font-mincho text-xs font-bold text-[var(--wa-ink-muted)]">連打メーター</span>
            <div className="flex items-center gap-1 bg-[var(--wa-surface-alt)] px-2 py-1 rounded-lg border border-[var(--wa-border)]">
              {comboGaugeSlots.map(slot => {
                const active = combo >= slot;
                return (
                  <span
                    key={slot}
                    className={`w-4 h-2 rounded-full transition-all ${
                      active
                        ? isFever
                          ? 'bg-[#C49A45] ring-1 ring-[#FDE68A]'
                          : 'bg-[var(--wa-season-accent)]'
                        : 'bg-[var(--wa-border)]'
                    }`}
                  />
                );
              })}
            </div>
            {combo >= 2 && (
              <span className="text-xs font-mono font-bold text-[var(--wa-season-accent)] flex items-center gap-0.5">
                <Flame className="w-3.5 h-3.5 fill-current" />
                {combo}
              </span>
            )}
          </div>

          {/* Utility Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBgmEnabled(b => !b)}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                bgmEnabled && !muted
                  ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] border-[var(--wa-season-accent)]/45 text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE]'
                  : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
              }`}
            >
              <Music className="w-3 h-3" />
              <span className="hidden sm:inline">BGM</span>
            </button>
            <button
              type="button"
              onClick={() => setMuted(m => !m)}
              aria-label={muted ? '音声をオンにする' : '音声をオフにする'}
              className="w-8 h-8 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:border-[var(--wa-season-accent)] text-[var(--wa-ink)] flex items-center justify-center cursor-pointer transition-colors"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handlePauseToggle}
              className="h-8 px-2.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:border-[var(--wa-season-accent)] text-[var(--wa-ink)] text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
            >
              {phase === 'PAUSED' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{phase === 'PAUSED' ? '再開' : '休憩'}</span>
            </button>
          </div>
        </div>

        {/* 2. Authentic Matcha Wall + Oak Wooden Belt + Counter Stage */}
        <div
          ref={beltRef}
          className="relative h-[230px] sm:h-[264px] shrink-0 w-full rounded-xl border-2 border-[#8D5A20] overflow-hidden select-none bg-[#AAB96B] dark:bg-[#232A18]"
        >
          {/* ④ 誤答時ステージ赤フラッシュ演出 */}
          {wrongEffectPulse && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-40 bg-radial from-transparent via-[#EF4444]/25 to-[#DC2626]/65 animate-sushi-wrong-flash"
            />
          )}

          {/* Floating +Yen / +Bonus Seconds Popups */}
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

          {/* Top-Left Mini Chef Badge */}
          <div className="absolute top-1.5 left-2 z-10 flex items-center gap-1.5 pointer-events-none">
            <SushiChefIllustration mood={chefMood} className="w-10 h-10 sm:w-12 sm:h-12" />
            <div className="px-2 py-0.5 rounded-lg bg-[#FFFDF8]/95 border border-[#A66E2B] text-[10px] sm:text-xs font-mincho font-bold text-[#1F1B18] shadow-xs">
              {chefSpeech}
            </div>
          </div>

          {/* Subtle Rear Sushi Plates Gliding Along Matcha Wall */}
          <div
            aria-hidden="true"
            className={`absolute inset-x-0 top-1.5 h-11 pointer-events-none overflow-hidden z-0 transition-opacity ${
              currentOrder?.sushi.tier === 'gold' || isFever ? 'opacity-40' : 'opacity-25'
            }`}
          >
            <div className="flex items-center gap-28 animate-sushi-bg-glide whitespace-nowrap">
              {(currentOrder?.sushi.tier === 'gold' || earnedYen >= course.entryFeeYen
                ? LUXURY_GOLD_VARIETIES
                : combo >= 3 || earnedYen >= course.entryFeeYen * 0.5
                  ? [SUSHI_VARIETIES[5], SUSHI_VARIETIES[6], SUSHI_VARIETIES[7]]
                  : [SUSHI_VARIETIES[2], SUSHI_VARIETIES[4], SUSHI_VARIETIES[6]]
              ).map((v, i) => (
                <SushiPlateIllustration key={i} variety={v} className="w-16 h-11 shrink-0" />
              ))}
            </div>
          </div>

          {/* Warm Light-Oak Curved Wooden Conveyor Lane */}
          <div className="absolute inset-x-0 bottom-[48px] sm:bottom-[54px] h-[54px] sm:h-[62px] bg-[#DFB26D] dark:bg-[#7A5324] border-t-2 border-b-2 border-[#B37C3A] shadow-inner overflow-hidden z-0">
            {(currentOrder?.sushi.tier === 'gold' || isFever) && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-36 bg-gradient-to-r from-transparent via-[#FEF08A]/45 to-transparent animate-sushi-gold-sweep z-10"
              />
            )}
            <div
              className={`flex h-full ${
                phase === 'PLAYING' && !wrongDetail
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

          {/* Foreground Customer Table Counter */}
          <div className="absolute inset-x-0 bottom-0 h-[48px] sm:h-[54px] z-10 bg-gradient-to-b from-[#E5B873] to-[#CFA056] dark:from-[#5D3F1E] dark:to-[#482F15] px-2.5 sm:px-5 flex items-end justify-between pb-1">
            {/* Left: Plate Counter Sign + Gold Count + Soy Sauce */}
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

            {/* Center: Stacked Eaten Plates */}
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

          {/* Active Moving 2-Piece Sushi Plate (FRONTMOST z-30) + Non-Truncated Dark Plaque Below (z-20) */}
          {currentOrder && phase !== 'PAUSED' && !plateResolution && !wrongDetail && (
            <div
              className="absolute bottom-[6px] sm:bottom-[10px] z-30 will-change-transform flex flex-col items-center pointer-events-none"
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

              {/* Meaning Plaque: 途中切れなし（全表示・自動幅・自動改行） */}
              <div
                className={`relative z-20 -mt-3 sm:-mt-3.5 w-full rounded-xl border-2 px-2.5 py-1.5 shadow-xl transition-colors ${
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
                    <span>
                      {currentOrder.sushi.netaName}（＋{currentOrder.priceYen}円）
                    </span>
                  </span>
                  <span
                    className={`font-mono font-black tabular-nums ${
                      isTimeUrgent ? 'text-[#FCA5A5] animate-pulse' : 'text-white'
                    }`}
                  >
                    皿 {remainingPlateSec.toFixed(1)}s
                  </span>
                </div>
                {/* ⑤ 途中で途切れない全文意味表示 */}
                <div
                  className={`font-mincho font-bold text-white text-center whitespace-normal break-words ${
                    meaningLen > 42
                      ? 'text-[11px] sm:text-xs leading-tight'
                      : meaningLen > 24
                        ? 'text-xs sm:text-[13px] leading-snug'
                        : 'text-xs sm:text-sm leading-snug'
                  }`}
                >
                  {currentOrder.meaningSummary}
                </div>
                <div className="mt-1 h-1 w-full rounded-full bg-white/20 overflow-hidden">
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
                        ? 'w-40 h-40 bg-[#FDE047]/80'
                        : 'w-32 h-32 bg-[#FACC15]/60'
                    }`}
                  />
                  <div className="animate-sushi-eat-fly flex flex-col items-center">
                    <SushiPlateIllustration
                      variety={plateResolution.sushi}
                      className="w-36 h-24 sm:w-44 sm:h-28"
                    />
                    <span
                      className={`px-4 py-1 rounded-full font-mincho font-black text-sm shadow-lg ${
                        plateResolution.sushi.tier === 'gold'
                          ? 'bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#B45309] text-[#FEF08A] border-2 border-[#FEF08A]'
                          : plateResolution.sushi.tier === 'premium'
                            ? 'bg-[#78350F] text-[#FEF3C7] border border-[#F59E0B]'
                            : 'bg-[#2F5D46] text-white border border-[#86EFAC]'
                      }`}
                    >
                      {plateResolution.sushi.tier === 'gold'
                        ? `極上金皿完食！ ＋¥${plateResolution.priceYen}`
                        : plateResolution.sushi.tier === 'premium'
                          ? `特選完食！ ${plateResolution.answerText}`
                          : `正解！ ${plateResolution.answerText}`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="px-6 py-3 rounded-2xl bg-[#7F1D1D]/95 text-white border-2 border-[#FCA5A5] shadow-2xl text-center animate-wa-rise">
                  <div className="text-xs text-[#FCA5A5] font-black tracking-wider">
                    {plateResolution.reason === 'wrong'
                      ? '不正解！'
                      : plateResolution.reason === 'skip'
                        ? '見送り'
                        : '時間切れ！'}
                  </div>
                  <div className="font-mincho text-lg sm:text-xl font-black mt-0.5">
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

        {/* 3. Centered Large Input Display Box (Zero native iPad keyboard, direct Romaji-to-Kana!) */}
        <div
          className={`shrink-0 mx-auto w-full max-w-2xl rounded-xl border-2 px-3 py-1.5 bg-[var(--wa-surface)] shadow-inner flex items-center justify-between gap-2 transition-all ${
            correctFlash
              ? 'border-[var(--wa-success)] animate-sushi-correct-box'
              : wrongShake
                ? 'border-[var(--wa-danger)] bg-[var(--wa-danger-bg)] animate-battle-shake'
                : matchedPrefixLen > 0
                  ? 'border-[var(--wa-success)]'
                  : 'border-[var(--wa-border-strong)]'
          }`}
        >
          {/* Left: Match Dots */}
          <div className="hidden sm:flex items-center gap-1 shrink-0">
            {currentOrder &&
              Array.from({ length: Math.min(7, targetCharsLen) }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2 h-2 rounded-full transition-all ${
                    i < matchedPrefixLen ? 'bg-[var(--wa-success)] scale-125' : 'bg-[var(--wa-border)]'
                  }`}
                />
              ))}
          </div>

          {/* Center: Extra Large Typed Characters */}
          <div className="flex-1 min-h-[36px] sm:min-h-[42px] flex items-center justify-center text-center overflow-hidden">
            {!confirmedKana && !pendingRomaji ? (
              <span className="text-xs sm:text-sm text-[var(--wa-ink-muted)] font-medium">
                ローマ字で古文単語を入力（1文字ずつ消去できます）
              </span>
            ) : (
              <div className="inline-flex items-baseline justify-center gap-0.5">
                <span className="font-mincho text-2xl sm:text-4xl font-bold tracking-[0.12em] text-[var(--wa-ink)] leading-none">
                  {confirmedKana}
                </span>
                {pendingRomaji && (
                  <span className="font-mono text-xl sm:text-2xl font-bold text-[var(--wa-season-accent)] opacity-90 leading-none">
                    {pendingRomaji}
                  </span>
                )}
                <span
                  aria-hidden="true"
                  className="inline-block w-0.5 h-6 sm:h-8 bg-[var(--wa-season-accent)] ml-1 animate-pulse align-middle"
                />
              </div>
            )}
          </div>

          {/* Right: Inline Hint Trigger / Badge */}
          <div className="shrink-0">
            {currentOrder &&
              (showHintBox ? (
                <span className="px-2 py-0.5 rounded-md bg-[var(--wa-warning-bg)] border border-[var(--wa-warning-border)] text-[11px] font-bold text-[var(--wa-warning)]">
                  {hintText}
                </span>
              ) : (
                hintPolicy !== 'none' && (
                  <button
                    type="button"
                    onClick={() => setManualHintRevealed(true)}
                    className="px-2.5 py-1 rounded-md bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] hover:border-[var(--wa-season-accent)] text-[11px] font-bold text-[var(--wa-warning)] flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Lightbulb className="w-3 h-3" />
                    <span>ヒント</span>
                  </button>
                )
              ))}
          </div>
        </div>

        {/* 4. Tactile Romaji-Only On-Screen Keyboard */}
        <div className="shrink-0">
          <SushidaKeyboard
            disabled={phase !== 'PLAYING' || Boolean(plateResolution) || Boolean(wrongDetail)}
            activeFlashKey={activeFlashKey}
            onCharInput={handleCharInput}
            onBackspace={handleBackspace}
            onClearAll={handleClearAll}
            onSubmit={handleSubmit}
            onSkip={() =>
              currentOrder && handlePlateMissed(currentOrder, 'skip', confirmedKana + pendingRomaji)
            }
          />
        </div>
      </div>
    </div>
  );
};
