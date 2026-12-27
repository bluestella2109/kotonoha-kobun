import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Swords,
  ShieldAlert,
  Flame,
  Trophy,
  RotateCcw,
  Heart,
  Clock,
  Sparkles,
  ArrowLeft,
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
import { recordKarutaResult, recordWordHit, recordWordMiss } from '../../utils/gamification';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../../utils/meaning';
import { WordWithRelatedDisplay } from '../WordWithRelatedDisplay';
import { StampCelebrationOverlay, StampCelebrationData } from '../StampCelebrationOverlay';
import { triggerWaCutin } from '../../utils/cutin';

interface BossStage {
  id: number;
  name: string;
  title: string;
  seal: string;
  quote: string;
  bossHp: number;
  playerHp: number;
  turnSeconds: number;
  attackPower: number;
  accentColor: string;
}

const BOSS_STAGES: BossStage[] = [
  {
    id: 1,
    name: '初級・入門',
    title: 'ステージ1・基本の古語',
    seal: '一',
    quote: '基本の古語から、まずは力試し！',
    bossHp: 100,
    playerHp: 100,
    turnSeconds: 15,
    attackPower: 25,
    accentColor: '#9E4B54',
  },
  {
    id: 2,
    name: '和歌の達人',
    title: 'ステージ2・連続正解',
    seal: '二',
    quote: '連勝を重ねると大きなダメージになります。',
    bossHp: 140,
    playerHp: 100,
    turnSeconds: 13,
    attackPower: 25,
    accentColor: '#92444D',
  },
  {
    id: 3,
    name: '紫式部',
    title: 'ステージ3・源氏物語',
    seal: '紫',
    quote: '「あはれ」の意味、正しく読み解けますか。',
    bossHp: 180,
    playerHp: 100,
    turnSeconds: 12,
    attackPower: 30,
    accentColor: '#873E46',
  },
  {
    id: 4,
    name: '清少納言',
    title: 'ステージ4・枕草子',
    seal: '清',
    quote: 'いみじうをかしき言葉、素早く答えてみよう！',
    bossHp: 220,
    playerHp: 100,
    turnSeconds: 10,
    attackPower: 30,
    accentColor: '#7B373F',
  },
  {
    id: 5,
    name: '古語マスター',
    title: '最終ステージ・総仕上げ',
    seal: '極',
    quote: 'ここまでの実力をすべて出し切ろう！',
    bossHp: 280,
    playerHp: 100,
    turnSeconds: 9,
    attackPower: 34,
    accentColor: '#6E2F36',
  },
];

const BOSS_PROGRESS_KEY = 'kobuntimer_boss_progress_v1';

interface BossProgress {
  clearedStageIds: number[];
  highestCleared: number;
}

function getBossProgress(): BossProgress {
  try {
    const raw = localStorage.getItem(BOSS_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        clearedStageIds: Array.isArray(parsed.clearedStageIds) ? parsed.clearedStageIds : [],
        highestCleared: Number(parsed.highestCleared) || 0,
      };
    }
  } catch {
    // ignore
  }
  return { clearedStageIds: [], highestCleared: 0 };
}

function saveBossStageCleared(stageId: number): BossProgress {
  const prev = getBossProgress();
  const nextSet = Array.from(new Set([...prev.clearedStageIds, stageId]));
  const next: BossProgress = {
    clearedStageIds: nextSet,
    highestCleared: Math.max(prev.highestCleared, stageId),
  };
  try {
    localStorage.setItem(BOSS_PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function getShortPlainMeaning(w: WordItem): string {
  const entries =
    w.meanings && w.meanings.length > 0 ? w.meanings : parseMeaningEntries(w.meaning || '');
  const plain = formatMeaningsPlain(entries);
  return plain || stripMeaningMarkers(w.meaning || '');
}

interface BossBattleModeProps {
  words: WordItem[];
  allWords: WordItem[];
  settings: TimerSettings;
  onExitToHome: () => void;
  onBackToSelect?: () => void;
}

type BattleState = 'STAGE_SELECT' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export const BossBattleMode: React.FC<BossBattleModeProps> = ({
  words,
  allWords,
  settings,
  onExitToHome,
  onBackToSelect,
}) => {
  const [battleState, setBattleState] = useState<BattleState>('STAGE_SELECT');
  const [progress, setProgress] = useState<BossProgress>(() => getBossProgress());
  const [activeStage, setActiveStage] = useState<BossStage>(BOSS_STAGES[0]);

  const [bossHp, setBossHp] = useState(100);
  const [playerHp, setPlayerHp] = useState(100);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [turnIndex, setTurnIndex] = useState(0);
  const [turnTimeLeft, setTurnTimeLeft] = useState(15);
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState<number | null>(null);
  const [battleLog, setBattleLog] = useState<string>('連続正解で相手に大きなダメージを与えよう！');
  const [shakeTarget, setShakeTarget] = useState<'none' | 'boss' | 'player'>('none');
  const [stamp, setStamp] = useState<StampCelebrationData | null>(null);

  const sessionStartRef = useRef<number>(Date.now());

  const validPool = useMemo(
    () => words.filter(w => w.word && getShortPlainMeaning(w).length > 0),
    [words]
  );
  const distractorPool = useMemo(
    () => allWords.filter(w => w.word && getShortPlainMeaning(w).length > 0),
    [allWords]
  );

  const currentQuestion = useMemo(() => {
    if (validPool.length === 0 || distractorPool.length < 4) return null;
    const target = validPool[Math.floor(Math.random() * validPool.length)];
    const targetMeaning = getShortPlainMeaning(target);
    const others = distractorPool
      .filter(w => w.id !== target.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const choices = [
      { wordId: target.id, text: targetMeaning, isCorrect: true },
      ...others.map(o => ({
        wordId: o.id,
        text: getShortPlainMeaning(o),
        isCorrect: false,
      })),
    ].sort(() => Math.random() - 0.5);
    return { target, choices };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnIndex, activeStage.id, battleState, validPool, distractorPool]);

  const startBattle = (stage: BossStage) => {
    playHyoshigiSound(settings.soundVolume, 2);
    setActiveStage(stage);
    setBossHp(stage.bossHp);
    setPlayerHp(stage.playerHp);
    setCombo(0);
    setMaxCombo(0);
    setCorrectCount(0);
    setTurnIndex(t => t + 1);
    setTurnTimeLeft(stage.turnSeconds);
    setSelectedChoiceIdx(null);
    setBattleLog(`「${stage.name}」に挑戦！ ${stage.quote}`);
    setShakeTarget('none');
    setBattleState('PLAYING');
    sessionStartRef.current = Date.now();
  };

  useEffect(() => {
    if (battleState !== 'PLAYING' || selectedChoiceIdx !== null) return;
    const timer = window.setInterval(() => {
      setTurnTimeLeft(prev => {
        if (prev <= 0.1) return 0;
        return Math.max(0, Number((prev - 0.1).toFixed(1)));
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [battleState, selectedChoiceIdx, turnIndex]);

  useEffect(() => {
    if (battleState !== 'PLAYING' || selectedChoiceIdx !== null || turnTimeLeft > 0 || !currentQuestion) {
      return;
    }
    handleJudge(-1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnTimeLeft, battleState, selectedChoiceIdx]);

  const finishBattle = (won: boolean, finalCorrect: number, finalMaxCombo: number) => {
    recordKarutaResult(finalCorrect, finalMaxCombo);
    const elapsedSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000));
    recordLearningSession({
      durationSeconds: elapsedSec,
      wordsCount: Math.max(1, finalCorrect),
      rangeStart: settings.rangeStart,
      rangeEnd: settings.rangeEnd,
      displayMode: settings.displayMode,
      completed: won,
    });
    if (won) {
      const updated = saveBossStageCleared(activeStage.id);
      setProgress(updated);
      playDojoFanfareSound(settings.soundVolume);
      setStamp({
        id: Date.now(),
        sealText: activeStage.id === 5 ? '皆伝' : 'クリア',
        label: `${activeStage.name}に勝利！`,
        subLabel: `最大 ${finalMaxCombo} 連勝`,
        tone: 'gold',
      });
      triggerWaCutin({
        sealText: activeStage.id === 5 ? '皆伝' : '突破',
        title: `${activeStage.name} クリア！`,
        subtitle: `最大 ${finalMaxCombo} 連勝で見事勝利しました`,
        tone: 'gold',
      });
      setBattleState('VICTORY');
    } else {
      playQuizBubuuSound(settings.soundVolume);
      setBattleState('DEFEAT');
    }
  };

  const handleJudge = (choiceIdx: number) => {
    if (selectedChoiceIdx !== null || !currentQuestion || battleState !== 'PLAYING') return;
    setSelectedChoiceIdx(choiceIdx);

    const isTimeout = choiceIdx < 0;
    const picked = !isTimeout ? currentQuestion.choices[choiceIdx] : null;
    const isCorrect = Boolean(picked?.isCorrect);

    if (isCorrect) {
      const nextCombo = combo + 1;
      const nextMax = Math.max(maxCombo, nextCombo);
      const nextCorrect = correctCount + 1;
      const multiplier = nextCombo >= 5 ? 2.0 : nextCombo >= 3 ? 1.5 : nextCombo >= 2 ? 1.2 : 1.0;
      const damage = Math.round(28 * multiplier);
      const nextBossHp = Math.max(0, bossHp - damage);

      setCombo(nextCombo);
      setMaxCombo(nextMax);
      setCorrectCount(nextCorrect);
      setBossHp(nextBossHp);
      setShakeTarget('boss');
      recordWordHit(currentQuestion.target.id);
      playQuizPinponSound(settings.soundVolume);

      if (nextCombo >= 3) {
        playHyoshigiSound(settings.soundVolume, 1);
      }
      if (nextCombo === 3 || nextCombo === 5) {
        triggerWaCutin({
          sealText: nextCombo >= 5 ? '連続' : '連勝',
          title: `大ダメージ！（${nextCombo}連勝）`,
          subtitle: `倍率 ${multiplier}倍 で ${damage} ダメージ`,
          tone: nextCombo >= 5 ? 'gold' : 'crimson',
          playSound: false,
        });
      }
      setBattleLog(
        nextCombo >= 3
          ? `連続正解！ ${nextCombo}連勝倍率（${multiplier}倍）で ${damage} ダメージ！`
          : `正解！ 相手に ${damage} ダメージ！`
      );

      window.setTimeout(() => {
        setShakeTarget('none');
        if (nextBossHp <= 0) {
          finishBattle(true, nextCorrect, nextMax);
        } else {
          setSelectedChoiceIdx(null);
          setTurnIndex(i => i + 1);
          setTurnTimeLeft(activeStage.turnSeconds);
        }
      }, 650);
    } else {
      const nextPlayerHp = Math.max(0, playerHp - activeStage.attackPower);
      setCombo(0);
      setPlayerHp(nextPlayerHp);
      setShakeTarget('player');
      recordWordMiss(currentQuestion.target.id);
      playQuizBubuuSound(settings.soundVolume);

      const correctChoice = currentQuestion.choices.find(c => c.isCorrect);
      setBattleLog(
        isTimeout
          ? `時間切れ！ ${activeStage.attackPower} ダメージ（正解：${correctChoice?.text || ''}）`
          : `不正解！ ${activeStage.attackPower} ダメージ（正解：${correctChoice?.text || ''}）`
      );

      window.setTimeout(() => {
        setShakeTarget('none');
        if (nextPlayerHp <= 0) {
          finishBattle(false, correctCount, maxCombo);
        } else {
          setSelectedChoiceIdx(null);
          setTurnIndex(i => i + 1);
          setTurnTimeLeft(activeStage.turnSeconds);
        }
      }, 1150);
    }
  };

  if (validPool.length === 0 || distractorPool.length < 4) {
    return (
      <div className="w-full max-w-md wa-deck-card rounded-2xl p-7 text-center space-y-4">
        <Swords className="w-10 h-10 text-[var(--wa-ink-muted)] mx-auto" />
        <h2 className="font-mincho text-lg font-bold text-[var(--wa-ink)]">
          単語が不足しています（4語以上必要）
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

  if (battleState === 'STAGE_SELECT') {
    return (
      <div className="w-full max-w-3xl space-y-5 animate-tanzaku-unfold">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        <div className="border-b border-[var(--wa-border)] pb-3.5 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--wa-season-accent)]">
              <Swords className="w-3.5 h-3.5" />
              <span>連勝でステージ突破</span>
            </div>
            <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">
              ボス戦クイズ（対戦相手を選ぶ）
            </h2>
            <p className="text-xs text-[var(--wa-ink-muted)]">
              連続正解でダメージ倍率（最大2.0倍）が上がります。制限時間内に挑戦しよう！
            </p>
          </div>

          {onBackToSelect && (
            <button
              type="button"
              onClick={onBackToSelect}
              className="self-start sm:self-auto min-h-[36px] px-3 py-1.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
              <span>一覧へ戻る</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {BOSS_STAGES.map(stage => {
            const isCleared = progress.clearedStageIds.includes(stage.id);
            const isUnlocked = stage.id === 1 || progress.highestCleared >= stage.id - 1;
            return (
              <button
                key={stage.id}
                type="button"
                disabled={!isUnlocked}
                onClick={() => startBattle(stage)}
                className={`wa-tactile-choice p-4 text-left flex flex-col justify-between gap-3 ${
                  isUnlocked
                    ? 'cursor-pointer hover:-translate-y-0.5'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-9 h-9 rounded-xl text-[#FDFBF6] font-mincho font-bold text-base flex items-center justify-center shadow-xs"
                      style={{ backgroundColor: stage.accentColor }}
                    >
                      {stage.seal}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        isCleared
                          ? 'bg-[var(--wa-success-bg)] text-[var(--wa-success)] border-[var(--wa-success-border)]'
                          : isUnlocked
                          ? 'bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)] dark:text-[#EBB5BB] border-[var(--wa-season-accent)]/30'
                          : 'bg-[var(--wa-surface-alt)] text-[var(--wa-ink-muted)] border-[var(--wa-border-subtle)]'
                      }`}
                    >
                      {isCleared ? 'クリア済' : isUnlocked ? '挑戦可能' : '未開放'}
                    </span>
                  </div>

                  <div>
                    <div className="text-[10px] text-[var(--wa-ink-muted)] font-medium">{stage.title}</div>
                    <h3 className="font-mincho text-lg font-bold text-[var(--wa-ink)]">{stage.name}</h3>
                  </div>

                  <p className="text-[11px] text-[var(--wa-ink-muted)] leading-snug">{stage.quote}</p>
                </div>

                <div className="pt-2 border-t border-[var(--wa-border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--wa-ink-muted)]">
                  <span>相手HP: {stage.bossHp}</span>
                  <span>制限: {stage.turnSeconds}秒</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (battleState === 'VICTORY' || battleState === 'DEFEAT') {
    const won = battleState === 'VICTORY';
    return (
      <div className="w-full max-w-md wa-deck-card rounded-2xl p-6 sm:p-8 text-center space-y-5 animate-tanzaku-unfold">
        <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

        <div
          className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl text-[#FDFBF6] shadow-sm ${
            won ? 'bg-[#B6925C]' : 'bg-[var(--wa-season-accent)]'
          }`}
        >
          {won ? <Trophy className="w-8 h-8" /> : <ShieldAlert className="w-8 h-8" />}
        </div>

        <div>
          <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">
            {won ? `${activeStage.name} クリア！` : `${activeStage.name} に惜敗…`}
          </h2>
          <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
            {won
              ? '見事にクリアしました！次のステージにも挑戦できます。'
              : 'あと少し！意味を確認してもう一度挑戦しましょう。'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
            <div className="text-[var(--wa-ink-muted)]">正解数</div>
            <div className="font-mono text-xl font-bold text-[var(--wa-success)]">
              {correctCount} 問
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
            <div className="text-[var(--wa-ink-muted)]">最高連勝</div>
            <div className="font-mono text-xl font-bold text-[var(--wa-season-accent)]">
              {maxCombo} 連勝
            </div>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => startBattle(activeStage)}
            className="flex-1 wa-tactile-cta wa-tactile-cta--enji min-h-[46px] text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>もう一度</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playCardFlipSound(0.35);
              setBattleState('STAGE_SELECT');
            }}
            className="flex-1 wa-tactile-choice min-h-[46px] text-xs font-bold cursor-pointer"
          >
            相手を選ぶ
          </button>
        </div>
      </div>
    );
  }

  // PLAYING STATE
  const bossHpPct = Math.round((bossHp / activeStage.bossHp) * 100);
  const playerHpPct = Math.round((playerHp / activeStage.playerHp) * 100);
  const timePct = Math.round((turnTimeLeft / activeStage.turnSeconds) * 100);
  const isAnswered = selectedChoiceIdx !== null;
  const isPickedCorrect = isAnswered && selectedChoiceIdx >= 0 && currentQuestion?.choices[selectedChoiceIdx]?.isCorrect;

  return (
    <div className="w-full max-w-2xl space-y-3.5 animate-tanzaku-unfold">
      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

      {/* Top Stage Control Bar (Cream × Soft Enji) */}
      <div className="rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)]/95 px-3 py-2 flex items-center gap-2.5 shadow-xs">
        <button
          type="button"
          onClick={() => setBattleState('STAGE_SELECT')}
          aria-label="対戦選択へ戻る"
          className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-season-soft)] hover:border-[var(--wa-season-accent)] text-[11px] font-semibold text-[var(--wa-ink)] flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
          <span className="hidden sm:inline">相手選択</span>
        </button>

        <div className="flex-1 wa-stage-progress-track">
          <div
            className={`wa-stage-progress-fill ${
              turnTimeLeft > 4 ? 'wa-stage-progress-fill--active' : ''
            }`}
            style={{ width: `${timePct}%` }}
          />
        </div>

        <span
          className={`font-mono font-bold text-xs tabular-nums flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] whitespace-nowrap ${
            turnTimeLeft <= 4 ? 'text-[var(--wa-season-accent)]' : 'text-[var(--wa-ink)]'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          {turnTimeLeft.toFixed(1)}s
        </span>
      </div>

      {/* Dual HUD: Boss HP + Player HP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          className={`wa-deck-card rounded-2xl p-3.5 space-y-2 ${
            shakeTarget === 'boss' ? 'animate-battle-shake border-[var(--wa-season-accent)]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-8 h-8 rounded-lg text-[#FDFBF6] font-mincho font-bold text-sm flex items-center justify-center shrink-0"
                style={{ backgroundColor: activeStage.accentColor }}
              >
                {activeStage.seal}
              </span>
              <div className="min-w-0">
                <div className="text-[10px] text-[var(--wa-ink-muted)] truncate">{activeStage.title}</div>
                <div className="font-mincho font-bold text-sm text-[var(--wa-ink)] truncate">
                  {activeStage.name}
                </div>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[var(--wa-season-accent)] tabular-nums shrink-0">
              相手HP: {bossHp}/{activeStage.bossHp}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--wa-season-accent)] transition-all duration-300"
              style={{ width: `${bossHpPct}%` }}
            />
          </div>
        </div>

        <div
          className={`wa-deck-card rounded-2xl p-3.5 space-y-2 ${
            shakeTarget === 'player' ? 'animate-battle-shake border-[var(--wa-season-accent)]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-[var(--wa-success)] fill-current" />
              <div>
                <div className="text-[10px] text-[var(--wa-ink-muted)]">挑戦者</div>
                <div className="font-mincho font-bold text-sm text-[var(--wa-ink)] flex items-center gap-1.5">
                  <span>あなたの体力</span>
                  {combo >= 2 && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--wa-season-accent)] text-[#FDFBF6] text-[10px] font-mono flex items-center gap-0.5">
                      <Flame className="w-3 h-3" />
                      {combo}連勝
                    </span>
                  )}
                </div>
              </div>
            </div>
            <span className="font-mono text-xs font-bold text-[var(--wa-success)] tabular-nums">
              残り: {playerHp}/{activeStage.playerHp}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                playerHpPct <= 35 ? 'bg-[var(--wa-season-accent)]' : 'bg-[var(--wa-success)]'
              }`}
              style={{ width: `${playerHpPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Battle Log */}
      <div className="px-3.5 py-2 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] flex items-center gap-2 text-xs text-[var(--wa-ink)]">
        <Sparkles className="w-3.5 h-3.5 text-[var(--wa-season-accent)] shrink-0" />
        <span className="truncate font-medium">{battleLog}</span>
      </div>

      {/* Stacked Card Deck + 2x2 Tactile Choices */}
      {currentQuestion && (
        <div className="space-y-4">
          <div className="wa-deck-stack">
            <div
              key={`${currentQuestion.target.id}-${turnIndex}`}
              className={`wa-deck-card p-5 sm:p-6 space-y-2 ${
                isAnswered
                  ? isPickedCorrect
                    ? 'wa-deck-card--correct'
                    : 'wa-deck-card--wrong'
                  : 'wa-deck-card--enter'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[var(--wa-ink-muted)] font-mono">
                <span>
                  No.{currentQuestion.target.id} ・ {getKobunPart(currentQuestion.target.id)?.shortName}
                </span>
              </div>

              <div className="py-1">
                <WordWithRelatedDisplay
                  word={currentQuestion.target}
                  includeMeaningArea={false}
                  size="lg"
                  centered
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                  key={`${choice.wordId}-${idx}`}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => handleJudge(idx)}
                  className={`min-h-[60px] px-4 py-3 wa-tactile-choice text-left text-xs sm:text-sm leading-snug cursor-pointer disabled:cursor-default ${stateCls}`}
                >
                  <span>{choice.text}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
