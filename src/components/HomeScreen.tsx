import React, { useMemo, useState, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Play,
  Settings,
  Clock,
  RotateCw,
  Sparkles,
  User,
  Layers,
  Menu,
  X,
  BookOpen,
  Shield,
  Award,
  Zap,
  Grid2x2,
  BarChart3,
  ChevronRight,
  ChevronDown,
  Compass,
  Trophy,
  CalendarCheck,
  Target,
  ArrowLeftRight,
  ListChecks,
  Keyboard,
  Swords,
  ScrollText,
  FileCheck2,
  Utensils,
} from 'lucide-react';
import { TimerSettings, WordItem } from '../types';
import { getUserProfile, getTodayWordsCount } from '../utils/history';
import { isAdminAuthenticated } from '../utils/admin';
import { getSiteLogoSrc, DEFAULT_LOGO_PATH } from '../utils/logo';
import { getMasteredWords, getWordBookmarks } from '../utils/wordbook';
import {
  RANKS,
  getGamificationStats,
  getJapaneseRank,
  getLastCelebratedRankLevel,
  setLastCelebratedRankLevel,
} from '../utils/gamification';
import { getForgettingCurveSummary, getWordMemoryMap } from '../utils/forgettingCurve';
import {
  CODEX_UPDATED_EVENT,
  getCodexCollectionSummary,
  getDiscoveredWordIds,
} from '../utils/codex';
import { buildChapterMasteryMap } from '../utils/masteryMap';
import { hasBoldMeaning } from '../utils/meaning';
import { SEASON_ORDER, SEASON_THEMES, SeasonThemeId, useAppTheme } from '../utils/theme';
import { playDojoFanfareSound, playMilestoneGoldChime } from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';
import { UmeBlossomSvg } from './JapaneseDecorations';
import { RpgCrestDivider, RpgMonSeal } from './RpgDecorations';
import { DojoMode } from './PracticeDojoScreen';
import { SiteLogo } from './SiteLogo';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { WordSetQuickBar } from './WordSetQuickBar';
import { MasteryHeatmapCard } from './MasteryHeatmapCard';
import { CastleGrowthScroll } from './CastleGrowthScroll';
import {
  CountUpNumber,
  ImageMaskReveal,
  KineticMarqueeBand,
  MagneticButton,
  TextReveal,
  useElementParallax,
  useSmoothScrollY,
} from './MotionEffects';
import { SavedWordSet } from '../utils/wordSets';
import { JODOSHI_ENTRIES, JodoshiEntry } from '../data/jodoshiData';
import heroSakuraTreeImg from '../assets/images/sakura_hero_tree_1796640461580.jpg';
import heroAobaTreeImg from '../assets/images/aoba_hero_tree_1796640463903.jpg';
import heroMomijiTreeImg from '../assets/images/momiji_hero_tree_1796640461661.jpg';
import heroUmeTreeImg from '../assets/images/hero_ume_tree_1796548776759.jpg';

const SEASON_HERO_IMAGES: Record<SeasonThemeId, string> = {
  sakura: heroSakuraTreeImg,
  aoba: heroAobaTreeImg,
  momiji: heroMomijiTreeImg,
  yukiume: heroUmeTreeImg,
};

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  activeWordSetId?: string | null;
  onApplyWordSet?: (set: SavedWordSet, target?: 'apply_only' | 'timer' | 'test' | 'dojo') => void;
  onOpenConsole: () => void;
  onOpenTest: () => void;
  onOpenAnalytics: () => void;
  onStartDojo: (mode: DojoMode) => void;
  onStartExamTimer: () => void;
  onStartTodayReview10: (target?: 'timer' | DojoMode) => void;
  onStartFocusWords?: (wordIds: number[]) => void;
  onStartDojoWithWords?: (wordIds: number[], mode: DojoMode) => void;
  onUpdateDailyGoal?: (goal: number) => void;
  onToggleReminderNotification?: () => Promise<void> | void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio') => void;
  onOpenHistory: () => void;
  onOpenNickname: () => void;
  onOpenWordbook: () => void;
  onOpenJodoshi: () => void;
  onOpenHyakunin?: () => void;
  onOpenKanbun?: () => void;
  jodoshiEntries?: JodoshiEntry[];
  onStartJodoshiTimer?: (entries: JodoshiEntry[], label: string) => void;
  onOpenAdmin: () => void;
  isSyncingSheet?: boolean;
  hasCustomSheetUrl?: boolean;
  onSyncSheet?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  words,
  activeWordSetId = null,
  onApplyWordSet,
  onOpenConsole,
  onOpenTest,
  onOpenAnalytics,
  onStartDojo,
  onStartExamTimer,
  onStartTodayReview10,
  onStartFocusWords,
  onStartDojoWithWords,
  onUpdateDailyGoal,
  onToggleReminderNotification,
  onOpenSettings,
  onOpenHistory,
  onOpenNickname,
  onOpenWordbook,
  onOpenJodoshi,
  onOpenHyakunin,
  onOpenKanbun,
  jodoshiEntries = JODOSHI_ENTRIES,
  onStartJodoshiTimer,
  onOpenAdmin,
  isSyncingSheet,
  hasCustomSheetUrl,
  onSyncSheet,
}) => {
  const { theme, seasonMeta, activeTimeMood, timeMoodMeta, isDark, setSeason } = useAppTheme();
  const [logoSrc, setLogoSrc] = useState<string>(() => getSiteLogoSrc());
  const [logoError, setLogoError] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isKeikoMenuOpen, setIsKeikoMenuOpen] = useState(false);
  const [isDojoMenuOpen, setIsDojoMenuOpen] = useState(false);
  const [showRankUpCelebration, setShowRankUpCelebration] = useState(false);
  const [stampAnimSeed, setStampAnimSeed] = useState(1);
  const [sessionTick, setSessionTick] = useState(0);
  const [todayWordsCount, setTodayWordsCount] = useState<number>(() => getTodayWordsCount());
  const scrollY = useSmoothScrollY();
  const rankSectionRef = React.useRef<HTMLElement | null>(null);
  const rankParallaxY = useElementParallax(rankSectionRef, 36);
  const heroParallaxY = Math.min(72, scrollY * 0.24);
  const kineticShiftY = Math.max(-72, Math.min(72, scrollY * -0.22));
  const kineticTrackingEm = 0.08 + Math.min(0.18, scrollY * 0.00038);

  useEffect(() => {
    setHeroImgError(false);
  }, [theme.season]);

  const closeMenuDrawer = useCallback(() => {
    setIsMenuOpen(false);
    setIsKeikoMenuOpen(false);
    setIsDojoMenuOpen(false);
  }, []);

  useEffect(() => {
    const handleLogoUpdated = () => {
      setLogoError(false);
      setLogoSrc(getSiteLogoSrc());
    };
    window.addEventListener('kobuntimer:logo-updated', handleLogoUpdated);
    return () => window.removeEventListener('kobuntimer:logo-updated', handleLogoUpdated);
  }, []);

  useEffect(() => {
    const syncDaily = () => {
      setTodayWordsCount(getTodayWordsCount());
      setSessionTick(t => t + 1);
    };
    window.addEventListener('kobuntimer:session-recorded', syncDaily);
    window.addEventListener(CODEX_UPDATED_EVENT, syncDaily);
    return () => {
      window.removeEventListener('kobuntimer:session-recorded', syncDaily);
      window.removeEventListener(CODEX_UPDATED_EVENT, syncDaily);
    };
  }, []);

  const totalWords = words.length;
  const profile = useMemo(() => getUserProfile(), [sessionTick]);
  const masteredSet = useMemo(() => getMasteredWords(), [words, sessionTick]);
  const masteredCount = masteredSet.size;
  const gameStats = useMemo(() => getGamificationStats(), [words, sessionTick]);
  const boldWordsCount = useMemo(() => words.filter(hasBoldMeaning).length, [words]);
  const memorySummary = useMemo(
    () =>
      getForgettingCurveSummary({
        words,
        bookmarks: getWordBookmarks(),
        mastered: masteredSet,
        missCounts: gameStats.wordMissCounts,
      }),
    [words, masteredSet, gameStats.wordMissCounts]
  );
  const chapterSummaries = useMemo(
    () =>
      buildChapterMasteryMap({
        words,
        bookmarks: getWordBookmarks(),
        mastered: masteredSet,
        missCounts: gameStats.wordMissCounts,
      }),
    [words, masteredSet, gameStats.wordMissCounts]
  );
  const codexSummary = useMemo(
    () =>
      getCodexCollectionSummary({
        words,
        discoveredIds: getDiscoveredWordIds(),
        mastered: masteredSet,
        bookmarks: getWordBookmarks(),
        memoryMap: getWordMemoryMap(),
        missCounts: gameStats.wordMissCounts,
      }),
    [words, masteredSet, gameStats.wordMissCounts, sessionTick]
  );
  const rankInfo = useMemo(
    () =>
      getJapaneseRank(
        masteredCount,
        profile.totalStudySeconds,
        profile.streakDays,
        gameStats.bestKarutaCombo,
        profile.totalWordsLearned
      ),
    [
      masteredCount,
      profile.totalStudySeconds,
      profile.streakDays,
      gameStats.bestKarutaCombo,
      profile.totalWordsLearned,
    ]
  );

  const fireCelebrationEffect = useCallback(() => {
    setStampAnimSeed(s => s + 1);
    setShowRankUpCelebration(true);
    if (settings.soundEnabled) {
      playDojoFanfareSound(settings.soundVolume);
      playMilestoneGoldChime(settings.soundVolume * 0.85);
    }
    if (theme.effectsIntensity === 'lively') {
      try {
        confetti({
          particleCount: 64,
          spread: 76,
          origin: { y: 0.52 },
          colors: seasonMeta.petalColors.concat(['#F5E6B8', '#C6A463', '#E5B85C']),
        });
      } catch {
        // ignore if reduced motion or canvas unavailable
      }
    }
  }, [settings.soundEnabled, settings.soundVolume, seasonMeta.petalColors, theme.effectsIntensity]);

  useEffect(() => {
    const lastCelebrated = getLastCelebratedRankLevel();
    if (rankInfo.level > lastCelebrated) {
      setLastCelebratedRankLevel(rankInfo.level);
      const timer = window.setTimeout(() => {
        fireCelebrationEffect();
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [rankInfo.level, fireCelebrationEffect]);

  const adminUnlocked = isAdminAuthenticated();

  return (
    <div className="min-h-screen washi-canvas text-[var(--wa-ink)] flex flex-col justify-between select-none relative z-10">
      {/* Top Bar — Cream & Soft Enji Editorial Header */}
      <header className="sticky top-0 z-30 w-full rpg-header-bar backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Brand Logo & Wordmark */}
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            {!logoError ? (
              <img
                src={logoSrc || DEFAULT_LOGO_PATH}
                alt="ことのは時計ロゴ"
                onError={() => setLogoError(true)}
                className="w-9 h-9 sm:w-10 sm:h-10 object-contain bg-transparent shrink-0 drop-shadow-xs"
              />
            ) : (
              <span
                className="w-8 h-8 rounded-xs bg-[#9E4B54] text-[#FDFBF6] font-mincho font-bold text-sm flex items-center justify-center border border-[#72323A]"
                aria-hidden="true"
              >
                古
              </span>
            )}
            <span className="font-mincho text-base sm:text-xl font-bold tracking-[0.12em] text-[var(--wa-ink)]">
              ことのは時計
            </span>
          </div>

          {/* Right Controls: Theme + Nickname + Menu Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:block">
              <ThemeSwitcherBar compact />
            </div>

            <button
              type="button"
              onClick={onOpenNickname}
              className="rpg-btn-wood min-h-[40px] px-2.5 sm:px-3.5 py-1.5 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="名前の登録・変更 (N)"
            >
              <User className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#D79199]" />
              <span className="max-w-[96px] truncate">
                {profile.nickname || '名前を登録'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="rpg-btn-wood min-h-[42px] min-w-[42px] px-2.5 sm:px-3 py-1.5 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              aria-label="メニューを開く"
              title="学習メニュー"
            >
              <Menu className="w-5 h-5 text-[#9E4B54] dark:text-[#D79199]" />
              <span className="hidden sm:inline text-xs font-semibold">メニュー</span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-Over Hamburger Menu Drawer (Cream & Soft Enji) */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1B1515]/55 backdrop-blur-xs animate-wa-backdrop-fade">
          <div className="flex-1" onClick={closeMenuDrawer} aria-hidden="true" />
          <nav
            className="w-80 max-w-[88vw] h-full bg-[var(--wa-surface)] border-l border-[var(--wa-border)] shadow-2xl flex flex-col justify-between p-5 animate-wa-drawer-slide overflow-y-auto"
            aria-label="メインメニュー"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--wa-border)]">
                <div className="flex items-center gap-2">
                  <SiteLogo className="w-7 h-7" />
                  <span className="font-mincho font-bold text-base text-[var(--wa-ink)]">学習メニュー</span>
                </div>
                <button
                  type="button"
                  onClick={closeMenuDrawer}
                  className="min-h-[40px] min-w-[40px] rounded-xs hover:bg-[var(--wa-season-soft)] flex items-center justify-center cursor-pointer"
                  aria-label="メニューを閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5">
                {/* Level 1 Parent: 単語を学ぶ */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    aria-expanded={isKeikoMenuOpen}
                    onClick={() => {
                      setIsKeikoMenuOpen(prev => {
                        const next = !prev;
                        if (!next) setIsDojoMenuOpen(false);
                        return next;
                      });
                    }}
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xs text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer border transition-colors ${
                      isKeikoMenuOpen
                        ? 'bg-[var(--wa-season-soft)] border-[#9E4B54]/45 text-[#873E46] dark:text-[#EBB5BB]'
                        : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:bg-[var(--wa-season-soft)]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Play className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                      <span className="font-mincho text-sm">単語を学ぶ</span>
                    </span>
                    {isKeikoMenuOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-[var(--wa-ink-muted)]" />
                    )}
                  </button>

                  {isKeikoMenuOpen && (
                    <div className="pl-3 space-y-1.5 animate-wa-rise">
                      {[
                        { label: '単語タイマー', icon: Clock, onClick: onOpenConsole },
                        ...(onStartJodoshiTimer
                          ? [
                              {
                                label: `助動詞タイマー（全${jodoshiEntries.length}語）`,
                                icon: ScrollText,
                                onClick: () =>
                                  onStartJodoshiTimer(
                                    jodoshiEntries,
                                    `全${jodoshiEntries.length}語（1〜${jodoshiEntries.length}）`
                                  ),
                              },
                            ]
                          : []),
                        { label: '確認テスト（古文と現代語）', icon: FileCheck2, onClick: onOpenTest },
                        {
                          label: `今日の復習10語（要復習 ${memorySummary.dueWords.length}語）`,
                          icon: CalendarCheck,
                          onClick: () => onStartTodayReview10('timer'),
                        },
                        {
                          label: `試験直前（太字のみ ${boldWordsCount}語）`,
                          icon: Target,
                          onClick: onStartExamTimer,
                        },
                      ].map(sub => {
                        const SubIcon = sub.icon;
                        return (
                          <button
                            key={sub.label}
                            type="button"
                            onClick={() => {
                              closeMenuDrawer();
                              sub.onClick();
                            }}
                            className="w-full min-h-[42px] px-3 py-2 rounded-xs text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer border bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:bg-[var(--wa-season-soft)] transition-colors"
                          >
                            <SubIcon className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                            <span>{sub.label}</span>
                          </button>
                        );
                      })}

                      {/* Level 2 Nested Parent: ゲームで暗記 */}
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          aria-expanded={isDojoMenuOpen}
                          onClick={() => setIsDojoMenuOpen(prev => !prev)}
                          className={`w-full min-h-[42px] px-3 py-2 rounded-xs text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer border transition-colors ${
                            isDojoMenuOpen
                              ? 'bg-[var(--wa-season-soft)] border-[#9E4B54]/45 text-[#873E46] dark:text-[#EBB5BB]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:bg-[var(--wa-season-soft)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Trophy className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                            <span>ゲームで暗記</span>
                          </span>
                          {isDojoMenuOpen ? (
                            <ChevronDown className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                          ) : (
                            <ChevronRight className="w-4 h-4 shrink-0 text-[var(--wa-ink-muted)]" />
                          )}
                        </button>

                        {isDojoMenuOpen && (
                          <div className="pl-3 space-y-1.5 animate-wa-rise">
                            {[
                              { label: 'ゲーム一覧', icon: Trophy, mode: 'select' as DojoMode },
                              { label: '古文寿司打（タイピング）', icon: Utensils, mode: 'sushida' as DojoMode },
                              { label: '連続バトルに挑戦', icon: Swords, mode: 'boss_battle' as DojoMode },
                              { label: '記述・タイピング練習', icon: Keyboard, mode: 'typing' as DojoMode },
                              { label: '例文・文脈クイズ', icon: ScrollText, mode: 'context_quiz' as DojoMode },
                              { label: '四択クイズ', icon: Sparkles, mode: 'quiz' as DojoMode },
                              { label: '太字のみ四択クイズ', icon: Target, mode: 'bold_quiz' as DojoMode },
                              { label: '現代語から古語クイズ', icon: ArrowLeftRight, mode: 'reverse_quiz' as DojoMode },
                              { label: '複数の意味を全回答', icon: ListChecks, mode: 'polysemy_quiz' as DojoMode },
                              { label: '60秒スピード挑戦', icon: Zap, mode: 'timeattack' as DojoMode },
                              { label: '神経衰弱カード', icon: Grid2x2, mode: 'memory' as DojoMode },
                              { label: 'めくり暗記カード', icon: Layers, mode: 'flashcard' as DojoMode },
                            ].map(game => {
                              const GameIcon = game.icon;
                              return (
                                <button
                                  key={game.mode}
                                  type="button"
                                  onClick={() => {
                                    closeMenuDrawer();
                                    onStartDojo(game.mode);
                                  }}
                                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xs text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer border bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:bg-[var(--wa-season-soft)] transition-colors"
                                >
                                  <GameIcon className="w-3.5 h-3.5 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                                  <span>{game.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Other Top-Level Menu Items */}
                {[
                  { label: '古文単語帳', icon: BookOpen, onClick: onOpenWordbook },
                  ...(onOpenHyakunin
                    ? [
                        {
                          label: '百人一首（全100首・対戦）',
                          icon: Sparkles,
                          onClick: onOpenHyakunin,
                        },
                      ]
                    : []),
                  ...(onOpenKanbun
                    ? [
                        {
                          label: '漢文（句法・置き字）',
                          icon: Compass,
                          onClick: onOpenKanbun,
                        },
                      ]
                    : []),
                  { label: '助動詞（活用表・練習）', icon: ScrollText, onClick: onOpenJodoshi },
                  { label: '学習グラフ・分析', icon: BarChart3, onClick: onOpenAnalytics },
                  { label: '学習履歴', icon: Award, onClick: onOpenHistory },
                  { label: '設定（時間・表示・音）', icon: Settings, onClick: () => onOpenSettings('display') },
                  { label: '名前の変更', icon: User, onClick: onOpenNickname },
                  {
                    label: adminUnlocked ? '編集ページを開く' : '管理者ログイン',
                    icon: Shield,
                    highlight: true,
                    onClick: onOpenAdmin,
                  },
                ].map(item => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        closeMenuDrawer();
                        item.onClick();
                      }}
                      className={`w-full min-h-[44px] px-3.5 py-2 rounded-xs text-left text-xs font-semibold flex items-center gap-3 cursor-pointer border transition-colors ${
                        item.highlight
                          ? 'bg-[var(--wa-season-soft)] border-[#9E4B54]/45 text-[#873E46] dark:text-[#EBB5BB]'
                          : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:bg-[var(--wa-season-soft)]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199]" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <ThemeSwitcherBar showEffectsToggle />

              <div className="pt-2">
                <PWAInstallButton />
              </div>
            </div>

            <div className="pt-3 mt-4 border-t border-[var(--wa-border)] flex items-center justify-between text-[11px] text-[var(--wa-ink-muted)] font-mincho">
              <span>ランク：{rankInfo.title}</span>
              <span>{totalWords}語収録</span>
            </div>
          </nav>
        </div>
      )}

      {/* Celebratory Rank-Up Modal (Cream & Soft Enji) */}
      {showRankUpCelebration && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B1515]/65 backdrop-blur-xs"
          onClick={() => setShowRankUpCelebration(false)}
        >
          <div
            className="w-full max-w-md bg-[var(--wa-surface)] wa-crop-frame rounded-xs p-6 sm:p-8 text-center space-y-4 border border-[var(--wa-border-strong)] shadow-2xl relative overflow-hidden animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-center gap-2 items-center text-xs font-mincho font-bold tracking-[0.22em] text-[#9E4B54] dark:text-[#EBB5BB]">
              <UmeBlossomSvg className="w-5 h-5 animate-wa-ume" petalColor="#B47B7E" centerColor="#F4E7E6" />
              <span>ランクアップ</span>
              <UmeBlossomSvg className="w-5 h-5 animate-wa-ume" petalColor="#B47B7E" centerColor="#F4E7E6" />
            </div>

            <div className="flex justify-center py-2">
              <div
                key={stampAnimSeed}
                className="relative w-24 h-24 rounded-xs bg-[#9E4B54] border-2 border-[#C2A477] text-[#FDFBF6] font-mincho font-bold text-4xl flex items-center justify-center shadow-lg animate-wa-stamp"
              >
                {rankInfo.sealText}
                <UmeBlossomSvg
                  className="w-7 h-7 absolute -top-3 -right-3 animate-wa-ume"
                  petalColor="#D79199"
                  centerColor="#FDFBF6"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-[var(--wa-ink-muted)] font-mincho">現在のランク（第{rankInfo.level}位）</div>
              <h2 className="font-mincho text-3xl font-bold text-[var(--wa-ink)] tracking-wider">
                {rankInfo.title}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--wa-ink-muted)] leading-relaxed">
                {rankInfo.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
              <div className="p-2.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                <div className="text-[10px] text-[var(--wa-ink-muted)]">累計学習</div>
                <div className="font-num font-bold text-[var(--wa-ink)]">{profile.totalWordsLearned}語</div>
              </div>
              <div className="p-2.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                <div className="text-[10px] text-[var(--wa-ink-muted)]">覚えた単語</div>
                <div className="font-num font-bold text-[#9E4B54] dark:text-[#D79199]">{masteredCount}語</div>
              </div>
              <div className="p-2.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                <div className="text-[10px] text-[var(--wa-ink-muted)]">最高連続</div>
                <div className="font-num font-bold text-[#9E4B54] dark:text-[#D79199]">{gameStats.bestKarutaCombo}回</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRankUpCelebration(false)}
              className="w-full min-h-[44px] py-2.5 rounded-xs bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-bold cursor-pointer"
            >
              学習を続ける
            </button>
          </div>
        </div>
      )}

      {/* Main Home Content */}
      <main className="flex-1 w-full flex flex-col gap-0">
        {/* Optional System Notice Banner */}
        {settings.systemNotice && (
          <div className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-4">
            <div className="w-full bg-[var(--wa-surface)] border border-[var(--wa-border)] rounded-xs px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#873E46] dark:text-[#EBB5BB] animate-wa-rise">
              <Sparkles className="w-3.5 h-3.5 text-[#9E4B54] shrink-0" />
              <span className="font-medium">{settings.systemNotice}</span>
            </div>
          </div>
        )}

        {/* ==================== 1. CREAM & SOFT ENJI EDITORIAL HERO (IMG_0139 / IMG_0132 / IMG_0129 統合) ==================== */}
        <section
          aria-label="ことのは時計のご案内"
          className="w-full border-b border-[var(--wa-border)] bg-[var(--wa-surface)] animate-wa-rise relative overflow-hidden"
        >
          <div className="max-w-7xl mx-auto grid grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:grid-cols-[76px_minmax(0,1.14fr)_minmax(0,0.88fr)_84px] min-h-[400px] sm:min-h-[490px] lg:min-h-[560px] relative">
            {/* Desktop Left Slender Margin & Scroll Cue */}
            <div className="hidden lg:flex flex-col items-center justify-end pb-10 border-r border-[var(--wa-border-subtle)] select-none">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('site-features');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="flex flex-col items-center gap-3 text-[10px] font-num tracking-[0.24em] text-[var(--wa-ink-muted)] hover:text-[#9E4B54] transition-colors cursor-pointer"
              >
                <span className="wa-vertical-latin uppercase">Scroll Down</span>
                <span className="w-[1px] h-16 bg-[#9E4B54]/45" aria-hidden="true" />
              </button>
            </div>

            {/* Center / Mobile-Left Tall Framed Seasonal Photograph (Image Mask + Parallax + Kinetic Typography) */}
            <div className="relative overflow-hidden bg-[#2A2020]/10 min-h-[400px] sm:min-h-[490px] lg:min-h-[560px]">
              <ImageMaskReveal
                maskKey={theme.season}
                direction="up"
                immediate
                className="absolute inset-0 w-full h-full"
              >
                <div
                  className="absolute -inset-y-12 inset-x-0 will-change-transform"
                  style={{
                    transform: `translate3d(0, ${heroParallaxY.toFixed(2)}px, 0) scale(1.12)`,
                  }}
                >
                  {!heroImgError ? (
                    <img
                      key={theme.season}
                      src={SEASON_HERO_IMAGES[theme.season]}
                      alt={seasonMeta.heroAlt}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgError(true)}
                      className="w-full h-full object-cover object-center transition-opacity duration-500"
                    />
                  ) : (
                    <img
                      src="/assets/aistudio/IMG_0133_0c31dfc2.jpeg"
                      alt="紅白梅と金雲の扇面画"
                      className="w-full h-full object-cover object-center"
                    />
                  )}
                </div>
              </ImageMaskReveal>

              {/* Soft cream & plum atmospheric veil for serene cohesion */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: isDark
                    ? 'linear-gradient(180deg, rgba(27,21,21,0.22) 0%, rgba(27,21,21,0.46) 100%)'
                    : 'linear-gradient(180deg, rgba(250,245,236,0.14) 0%, rgba(74,42,46,0.24) 100%)',
                }}
                aria-hidden="true"
              />

              {/* Giant Vertical Kinetic Typography moving smoothly with scroll */}
              <div
                className="pointer-events-none select-none absolute inset-y-0 left-1 sm:left-3 lg:-left-2 flex items-center will-change-transform"
                style={{
                  transform: `translate3d(0, ${kineticShiftY.toFixed(2)}px, 0)`,
                }}
                aria-hidden="true"
              >
                <span
                  className="wa-vertical-latin font-mincho text-[2.25rem] sm:text-[3.8rem] lg:text-[4.6rem] leading-[0.88] font-medium text-[#FDFBF6]/78 uppercase drop-shadow-[0_2px_12px_rgba(27,21,21,0.26)] transition-[letter-spacing] duration-150 ease-out"
                  style={{ letterSpacing: `${kineticTrackingEm.toFixed(4)}em` }}
                >
                  KOTONOHA
                </span>
              </div>

              {/* Season Photo Pagination Overlay */}
              <div
                className="absolute bottom-4 inset-x-0 lg:left-auto lg:right-4 lg:bottom-6 flex items-center justify-center lg:flex-col gap-2 z-10"
                role="group"
                aria-label="季節の風景を切り替え"
              >
                {SEASON_ORDER.map((sId, idx) => {
                  const active = theme.season === sId;
                  const meta = SEASON_THEMES[sId];
                  return (
                    <button
                      key={sId}
                      type="button"
                      onClick={() => setSeason(sId)}
                      title={`${meta.name}へ切替`}
                      aria-label={`${meta.name}へ切替`}
                      aria-pressed={active}
                      className={`min-h-[34px] min-w-[34px] sm:min-h-[30px] sm:min-w-[30px] rounded-full flex items-center justify-center text-[10px] font-num font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#FDFBF6] text-[#873E46] shadow-sm scale-110'
                          : 'bg-[#2A2020]/45 text-[#FDFBF6]/90 hover:bg-[#9E4B54]/80'
                      }`}
                    >
                      {active ? `0${idx + 1}` : meta.sealChar}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Serene Vertical Typography Panel (Cream & Soft Enji) */}
            <div className="relative flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-9 lg:px-10 lg:py-11 bg-[var(--wa-surface)] wa-crop-frame">
              {/* Soft Enji Review Tag */}
              <button
                type="button"
                onClick={() => onStartTodayReview10('timer')}
                disabled={totalWords === 0}
                className="hidden sm:inline-flex absolute top-7 right-6 lg:right-8 -rotate-3 border border-[#9E4B54]/65 bg-[var(--wa-season-soft)] px-2 py-2 text-[10px] font-mincho font-bold text-[#873E46] dark:text-[#EBB5BB] tracking-widest cursor-pointer hover:bg-[#EEDDDD] transition-colors disabled:opacity-45"
                title="今日の復習10語を始める"
              >
                <span className="writing-vertical leading-tight">
                  {memorySummary.dueWords.length > 0
                    ? `復習${memorySummary.dueWords.length}語`
                    : '今日の復習'}
                </span>
              </button>

              {/* Vertical Headline + Poetic Subcopy with Character-by-Character Text Reveal */}
              <div className="flex-1 flex items-center justify-center py-4 lg:py-2">
                <div className="flex flex-row-reverse items-start gap-4 sm:gap-7">
                  <div className="space-y-1">
                    <h1 className="writing-vertical font-mincho text-[clamp(1.75rem,3.4vw,2.75rem)] font-bold tracking-[0.22em] text-[var(--wa-ink)] leading-none select-text">
                      <TextReveal
                        text="ことのは時計"
                        immediate
                        revealKey={theme.season}
                        baseDelayMs={100}
                        staggerMs={80}
                        direction="right"
                      />
                    </h1>
                  </div>

                  <div className="flex flex-row-reverse gap-2.5 sm:gap-3.5 text-[11px] sm:text-xs font-mincho text-[var(--wa-ink-muted)] tracking-[0.2em] leading-relaxed pt-2">
                    <p className="writing-vertical">
                      <TextReveal
                        text={`${seasonMeta.heroBadge}の刻に`}
                        immediate
                        revealKey={theme.season}
                        baseDelayMs={260}
                        staggerMs={44}
                        direction="right"
                      />
                    </p>
                    <p className="writing-vertical">
                      <TextReveal
                        text="古文と漢文を静かに学ぶ"
                        immediate
                        revealKey={theme.season}
                        baseDelayMs={420}
                        staggerMs={40}
                        direction="right"
                      />
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom Editorial Index & Quick Season Mood */}
              <div className="flex items-end justify-between gap-2 pt-3 border-t border-[var(--wa-border-subtle)] text-[11px] text-[var(--wa-ink-muted)]">
                <div className="min-w-0">
                  <div className="font-num font-bold text-[var(--wa-ink)] flex items-center gap-1.5">
                    <span>0{SEASON_ORDER.indexOf(theme.season) + 1}</span>
                    <span aria-hidden="true" className="w-px h-2.5 bg-[#9E4B54]/45" />
                    <span>{seasonMeta.name}</span>
                  </div>
                  <div className="font-mincho text-[10px] truncate mt-0.5">
                    {timeMoodMeta.poeticLabel}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('site-features');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="lg:hidden text-[10px] font-num tracking-wider text-[#9E4B54] dark:text-[#D79199] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  一覧へ
                </button>
              </div>
            </div>

            {/* Desktop Right Vertical Navigation Rail (IMG_0139 参考) */}
            <div className="hidden lg:flex flex-col items-center justify-between py-9 border-l border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]">
              <div className="flex flex-col items-center gap-2">
                <SiteLogo className="w-9 h-9" />
                <span className="writing-vertical font-mincho text-[11px] font-bold tracking-[0.22em] text-[var(--wa-ink)]">
                  ことのは時計
                </span>
              </div>

              <div className="flex flex-col items-center gap-6 text-[11px] font-mincho tracking-[0.2em] text-[var(--wa-ink-muted)]">
                <button
                  type="button"
                  onClick={onOpenConsole}
                  className="writing-vertical py-1 hover:text-[#9E4B54] dark:hover:text-[#EBB5BB] cursor-pointer transition-colors"
                >
                  単語タイマー
                </button>
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="writing-vertical py-1 hover:text-[#9E4B54] dark:hover:text-[#EBB5BB] cursor-pointer transition-colors"
                >
                  古文単語帳
                </button>
                <button
                  type="button"
                  onClick={onOpenHyakunin || onOpenWordbook}
                  className="writing-vertical py-1 hover:text-[#9E4B54] dark:hover:text-[#EBB5BB] cursor-pointer transition-colors"
                >
                  百人一首
                </button>
              </div>
            </div>
          </div>

          {/* Calm Cream & Soft Enji Action Strip Beneath Hero */}
          <div className="border-t border-[var(--wa-border)] bg-[var(--wa-surface-alt)]">
            <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Primary CTA + Secondary Entry (Responsive Magnetic Buttons) */}
              <div className="flex flex-wrap items-center gap-2.5">
                <MagneticButton
                  type="button"
                  onClick={onOpenConsole}
                  strength={0.28}
                  maxOffset={9}
                  className="min-h-[46px] px-6 py-2.5 rounded-xs bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-sm font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span className="font-mincho tracking-wider">単語タイマーを始める</span>
                </MagneticButton>

                <MagneticButton
                  type="button"
                  onClick={() => onStartTodayReview10('timer')}
                  disabled={totalWords === 0}
                  strength={0.24}
                  maxOffset={7}
                  className="min-h-[46px] px-4 py-2.5 rounded-xs border border-[#9E4B54]/45 bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] disabled:opacity-45 text-[#873E46] dark:text-[#EBB5BB] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <CalendarCheck className="w-4 h-4 shrink-0" />
                  <span>
                    今日の復習10語
                    {memorySummary.dueWords.length > 0 && (
                      <CountUpNumber
                        value={memorySummary.dueWords.length}
                        prefix=" ("
                        suffix=")"
                        className="ml-0.5 text-[11px] opacity-85"
                      />
                    )}
                  </span>
                </MagneticButton>

                <MagneticButton
                  type="button"
                  onClick={() => onStartDojo('select')}
                  strength={0.24}
                  maxOffset={7}
                  className="min-h-[46px] px-4 py-2.5 rounded-xs border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] text-[var(--wa-ink)] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Zap className="w-4 h-4 text-[#9E4B54] dark:text-[#D79199]" />
                  <span>ゲームで暗記</span>
                </MagneticButton>
              </div>

              {/* Quiet Tabular Status Summary with Count-up Numbers */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-num text-[var(--wa-ink-muted)]">
                <button
                  type="button"
                  onClick={onOpenNickname}
                  className="font-mincho font-bold text-[var(--wa-ink)] hover:text-[#9E4B54] cursor-pointer"
                >
                  {profile.nickname || 'ゲスト学習者'}（{rankInfo.title}）
                </button>
                <span aria-hidden="true" className="w-px h-3 bg-[#9E4B54]/35" />
                <span>
                  連続 <CountUpNumber value={profile.streakDays} suffix="日" />
                </span>
                <span aria-hidden="true" className="w-px h-3 bg-[#9E4B54]/35" />
                <span>
                  本日 <CountUpNumber value={todayWordsCount} />/{settings.dailyWordGoal || 20}語
                </span>
                <span aria-hidden="true" className="w-px h-3 bg-[#9E4B54]/35" />
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="font-bold text-[#9E4B54] dark:text-[#D79199] hover:opacity-80 underline underline-offset-4 decoration-[#9E4B54]/45 cursor-pointer"
                >
                  達成率 <CountUpNumber value={codexSummary.completionPct} suffix="%" />
                </button>
                <div className="md:hidden pl-1">
                  <ThemeSwitcherBar compact />
                </div>
              </div>
            </div>

            {onApplyWordSet && (
              <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pb-4">
                <WordSetQuickBar
                  allWords={words}
                  currentRangeStart={settings.rangeStart}
                  currentRangeEnd={settings.rangeEnd}
                  activeWordSetId={activeWordSetId}
                  onApplyWordSet={onApplyWordSet}
                  compact
                  allowCreate
                  showLaunchActions
                  title="マイ単語セット"
                />
              </div>
            )}
          </div>
        </section>

        {/* Scroll-linked Kinetic Typography Band (Cream & Soft Enji) */}
        <KineticMarqueeBand
          phrases={[
            'KOTONOHA',
            'CLASSIC JAPANESE',
            'ことのは時計',
            'WAKA & KANBUN',
            '静かに言葉を覚える',
          ]}
        />

        {/* Rest of Home Sections inside Balanced Max Width Container */}
        <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col gap-8 sm:gap-11">
          {/* ==================== 2. EDITORIAL CLASSICAL ART GALLERY (提供写真3点 + Image Mask) ==================== */}
          <section aria-label="古典の世界" className="space-y-4">
            <div className="flex items-end justify-between gap-2 px-0.5">
              <div>
                <p className="text-[10px] font-num tracking-[0.26em] uppercase text-[#9E4B54] dark:text-[#D79199]">
                  Gallery
                </p>
                <h2 className="font-mincho text-lg sm:text-xl font-bold text-[var(--wa-ink)] mt-0.5">
                  <TextReveal text="写真でめぐる古典の世界" baseDelayMs={60} staggerMs={45} />
                </h2>
              </div>
              <span className="hidden sm:block text-xs font-mincho text-[var(--wa-ink-muted)]">
                気になる分野をタップしてすぐ学習
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {[
                {
                  index: '01',
                  title: '古文単語・助動詞',
                  caption: '金箔散らしの色紙に息づくことば',
                  img: '/assets/aistudio/IMG_0138_f83c135c.jpeg',
                  alt: '金箔散らしの平安和歌色紙',
                  onClick: onOpenWordbook,
                },
                {
                  index: '02',
                  title: '百人一首・漢文',
                  caption: '紅白の梅と金雲が彩る名歌と句法',
                  img: '/assets/aistudio/IMG_0133_0c31dfc2.jpeg',
                  alt: '紅白梅の扇面日本画',
                  onClick: onOpenHyakunin || onOpenKanbun || onOpenWordbook,
                },
                {
                  index: '03',
                  title: 'テスト・ゲームで暗記',
                  caption: '古写本をめくるように楽しく確認',
                  img: '/assets/aistudio/IMG_0137_a1997883.jpeg',
                  alt: '金銀箔を散らした古典和歌の写本',
                  onClick: () => onStartDojo('select'),
                },
              ].map((plate, idx) => (
                <button
                  key={plate.index}
                  type="button"
                  onClick={plate.onClick}
                  className="group text-left bg-[var(--wa-surface)] border border-[var(--wa-border)] hover:border-[#9E4B54] rounded-xs p-2.5 sm:p-3 transition-colors cursor-pointer wa-crop-frame flex flex-col gap-3"
                >
                  <ImageMaskReveal
                    direction="up"
                    delayMs={idx * 110}
                    className="w-full aspect-[4/3] rounded-xs bg-[var(--wa-surface-alt)]"
                  >
                    <img
                      src={plate.img}
                      alt={plate.alt}
                      className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-105"
                    />
                  </ImageMaskReveal>
                  <div className="flex items-end justify-between gap-2 px-0.5 pb-0.5">
                    <div className="min-w-0">
                      <div className="text-[10px] font-num tracking-[0.2em] text-[#9E4B54] dark:text-[#D79199]">
                        {plate.index}
                      </div>
                      <h3 className="font-mincho font-bold text-sm sm:text-base text-[var(--wa-ink)] truncate">
                        {plate.title}
                      </h3>
                      <p className="text-[11px] text-[var(--wa-ink-muted)] mt-0.5 truncate">
                        {plate.caption}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[#9E4B54] dark:text-[#D79199] transition-transform group-hover:translate-x-1 mb-1" />
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* ==================== 3. UNIFIED CREAM & SOFT ENJI MENU DIRECTORY ==================== */}
          <section
            id="site-features"
            className="bg-[var(--wa-surface)] border border-[var(--wa-border)] shadow-[var(--wa-shadow-card)] overflow-hidden wa-crop-frame"
          >
            <div className="wa-scroll-rod" aria-hidden="true" />
            <div className="p-4 sm:p-7 space-y-6">
              <div className="space-y-3">
                <RpgCrestDivider label="学習メニュー" />
                <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
                  <h2 className="font-mincho text-lg sm:text-xl font-bold text-[var(--wa-ink)]">
                    <TextReveal text="学ぶ場所をえらぶ" baseDelayMs={60} staggerMs={50} />
                  </h2>
                  <div className="flex items-center gap-3 text-xs">
                    {hasCustomSheetUrl && onSyncSheet && (
                      <button
                        type="button"
                        onClick={onSyncSheet}
                        disabled={isSyncingSheet}
                        className="min-h-[38px] flex items-center gap-1.5 text-[#9E4B54] dark:text-[#D79199] hover:underline cursor-pointer"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                        <span className="font-num">
                          {isSyncingSheet ? '同期中' : `最新同期（${totalWords}語）`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenSettings('display')}
                      className="min-h-[38px] flex items-center gap-1 text-[var(--wa-ink-muted)] hover:text-[#9E4B54] cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>設定</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 1: 古文単語の学習・テスト */}
              <div className="space-y-2.5">
                <div className="text-xs font-mincho font-bold text-[#9E4B54] dark:text-[#D79199] tracking-[0.14em]">
                  一、古文単語を覚える・試す
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      num: '01',
                      title: '単語タイマー',
                      desc: '範囲と時間を決めてテンポよく暗記。太字の意味だけ出題もできます。',
                      action: 'ひらく',
                      onClick: onOpenConsole,
                    },
                    {
                      num: '02',
                      title: '確認テスト',
                      desc: '古文と現代語の双方向。記述や四択で落ち着いて実力を確かめます。',
                      action: 'テストする',
                      onClick: onOpenTest,
                    },
                    {
                      num: '03',
                      title: 'ゲームで暗記',
                      desc: '古文寿司打・文脈クイズ・神経衰弱など、遊びながら楽しく定着。',
                      action: 'あそぶ',
                      onClick: () => onStartDojo('select'),
                    },
                    {
                      num: '04',
                      title: '古文単語帳',
                      desc: '全単語の検索・赤シート暗記・全画面でのくわしい解説に対応。',
                      action: 'さがす',
                      onClick: onOpenWordbook,
                    },
                  ].map(card => (
                    <button
                      key={card.num}
                      type="button"
                      onClick={card.onClick}
                      className="group bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-season-soft)] border border-[var(--wa-border)] hover:border-[#9E4B54] rounded-xs p-4 text-left flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-xs bg-[#9E4B54] text-[#FDFBF6] font-num text-[11px] font-bold flex items-center justify-center shrink-0">
                            {card.num}
                          </span>
                          <h3 className="font-mincho font-bold text-sm text-[var(--wa-ink)]">
                            {card.title}
                          </h3>
                        </div>
                        <p className="text-xs text-[var(--wa-ink-muted)] leading-relaxed">{card.desc}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--wa-border-subtle)]">
                        <span className="text-xs font-mincho font-bold text-[#873E46] dark:text-[#EBB5BB] inline-flex items-center gap-1">
                          {card.action}
                          <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="wa-enji-hairline" aria-hidden="true" />

              {/* Group 2: 百人一首・漢文・助動詞・学習記録 */}
              <div className="space-y-2.5">
                <div className="text-xs font-mincho font-bold text-[#9E4B54] dark:text-[#D79199] tracking-[0.14em]">
                  二、百人一首・漢文・助動詞・記録
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      num: '05',
                      title: '百人一首',
                      desc: '全100首の単語分解・作者名クイズ・競技かるた対戦に対応。',
                      action: 'ひらく',
                      onClick: onOpenHyakunin || onOpenWordbook,
                    },
                    {
                      num: '06',
                      title: '漢文（句法・置き字）',
                      desc: '縦書き訓点付きの句法一覧と置き字表で見やすく整理。',
                      action: 'みる',
                      onClick: onOpenKanbun || onOpenJodoshi,
                    },
                    {
                      num: '07',
                      title: '助動詞（活用表）',
                      desc: '全28種の助動詞を赤シート対応の縦書き表と練習で確認。',
                      action: 'まなぶ',
                      onClick: onOpenJodoshi,
                    },
                    {
                      num: '08',
                      title: '学習グラフ・分析',
                      desc: '過去7日間の学習時間と正答率、復習のタイミングを確認。',
                      action: 'みる',
                      onClick: onOpenAnalytics,
                    },
                  ].map(card => (
                    <button
                      key={card.num}
                      type="button"
                      onClick={card.onClick}
                      className="group bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-season-soft)] border border-[var(--wa-border)] hover:border-[#9E4B54] rounded-xs p-4 text-left flex flex-col justify-between gap-4 cursor-pointer transition-colors"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-xs bg-[var(--wa-surface)] border border-[#9E4B54]/60 text-[#9E4B54] dark:text-[#EBB5BB] font-num text-[11px] font-bold flex items-center justify-center shrink-0">
                            {card.num}
                          </span>
                          <h3 className="font-mincho font-bold text-sm text-[var(--wa-ink)]">
                            {card.title}
                          </h3>
                        </div>
                        <p className="text-xs text-[var(--wa-ink-muted)] leading-relaxed">{card.desc}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--wa-border-subtle)]">
                        <span className="text-xs font-mincho font-bold text-[#873E46] dark:text-[#EBB5BB] inline-flex items-center gap-1">
                          {card.action}
                          <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="wa-scroll-rod" aria-hidden="true" />
          </section>

          {/* ==================== 4. TODAY REMINDER & MASTERY HEATMAP ==================== */}
          <MasteryHeatmapCard
            chapters={chapterSummaries}
            dueCount={memorySummary.dueWords.length}
            todayWordsCount={todayWordsCount}
            dailyGoal={settings.dailyWordGoal || 20}
            streakDays={profile.streakDays}
            reminderNotificationEnabled={Boolean(settings.reminderNotificationEnabled)}
            onChangeDailyGoal={goal => onUpdateDailyGoal?.(goal)}
            onToggleReminderNotification={() => onToggleReminderNotification?.()}
            onStartTodayReview10={onStartTodayReview10}
            onStartFocusWords={ids =>
              onStartFocusWords ? onStartFocusWords(ids) : onStartTodayReview10('timer')
            }
            onStartDojoWithWords={(ids, m) =>
              onStartDojoWithWords ? onStartDojoWithWords(ids, m) : onStartDojo(m)
            }
          />

          {/* ==================== 5. MAKI-E LACQUER RANK BANNER (IMG_0131 + Parallax + Image Mask) ==================== */}
          <section
            ref={rankSectionRef}
            aria-label="現在のランク"
            className="rounded-xs border border-[#C2A477]/55 overflow-hidden relative shadow-[var(--wa-shadow-elevated)] text-[#FDFBF6]"
          >
            {/* User-supplied gold maki-e flock of birds on dark lacquer with mask reveal & parallax */}
            <ImageMaskReveal direction="inset" className="absolute inset-0 w-full h-full pointer-events-none select-none">
              <div
                className="w-full h-[132%] -top-[16%] relative will-change-transform"
                style={{
                  transform: `translate3d(0, ${rankParallaxY.toFixed(2)}px, 0)`,
                }}
              >
                <img
                  src="/assets/aistudio/IMG_0131_42bc9a70.jpeg"
                  alt="金蒔絵の千鳥が描かれた漆の背景"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </ImageMaskReveal>
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(98deg, rgba(46,24,28,0.82) 0%, rgba(36,20,23,0.68) 54%, rgba(36,20,23,0.48) 100%)',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 p-5 sm:p-8 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                {/* Seal + Current Rank Title */}
                <div className="flex items-start sm:items-center gap-4 sm:gap-5">
                  <button
                    type="button"
                    onClick={fireCelebrationEffect}
                    title="お祝い演出を再生"
                    className="group relative shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                  >
                    <span key={stampAnimSeed} className="animate-wa-stamp inline-block">
                      <RpgMonSeal kanji={rankInfo.sealText} tier="gold" size="lg" />
                    </span>
                    <UmeBlossomSvg
                      className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume"
                      petalColor="#F5ECE4"
                      centerColor="#9E4B54"
                    />
                  </button>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-xs font-num text-[#EED9D6]">
                      <span className="font-mincho font-bold tracking-wider">現在のランク</span>
                      <span aria-hidden="true" className="w-px h-3 bg-[#EED9D6]/45" />
                      <span className="font-mincho font-bold tracking-wider">第{rankInfo.level}位</span>
                      <span aria-hidden="true" className="w-px h-3 bg-[#EED9D6]/45" />
                      <span className="opacity-95">
                        学習スコア <CountUpNumber value={rankInfo.score} />
                      </span>
                    </div>
                    <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[#FDFBF6] tracking-wider">
                      <TextReveal text={rankInfo.title} baseDelayMs={100} staggerMs={58} />
                    </h2>
                    <p className="text-xs sm:text-sm text-[#EFE5DE]">{rankInfo.subtitle}</p>
                  </div>
                </div>

                {/* Next Rank Progress */}
                <div className="w-full min-w-0 lg:w-[390px] space-y-2 bg-[#231517]/65 backdrop-blur-xs border border-[#E2C2BA]/35 rounded-xs p-4">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-[#F5ECE4] font-medium">{rankInfo.nextRequirement}</span>
                    <CountUpNumber
                      value={rankInfo.progressPct}
                      suffix="%"
                      className="font-bold text-[#EED9D6] shrink-0"
                    />
                  </div>
                  <div className="w-full h-2.5 bg-[#120A0B]/65 border border-[#E2C2BA]/35 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${rankInfo.progressPct}%` }}
                      className="h-full bg-gradient-to-r from-[#9E4B54] via-[#C8848C] to-[#F3DDD8] transition-all duration-700"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#E3D3CE] font-num pt-0.5">
                    <span>
                      累計学習 <CountUpNumber value={profile.totalWordsLearned} suffix="語" />
                    </span>
                    <span>次のランクまであともう少し</span>
                  </div>
                </div>
              </div>

              {/* Rank Ladder Strip + Action Row */}
              <div className="pt-4 border-t border-[#E2C2BA]/28 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {RANKS.map(r => {
                    const reached = rankInfo.level >= r.level;
                    const current = rankInfo.level === r.level;
                    return (
                      <div
                        key={r.level}
                        className={`px-2.5 py-1 rounded-xs border text-[11px] font-mincho flex items-center gap-1 whitespace-nowrap shrink-0 transition-all ${
                          current
                            ? 'bg-[#FDFBF6] text-[#72323A] border-[#F3DDD8] font-bold'
                            : reached
                            ? 'bg-[#FDFBF6]/16 text-[#FDFBF6] border-[#E2C2BA]/55 font-semibold'
                            : 'bg-[#140B0C]/45 text-[#D8C5C2]/70 border-[#FDFBF6]/15'
                        }`}
                      >
                        <span>{r.sealText}</span>
                        <span>{r.title}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <MagneticButton
                    type="button"
                    onClick={fireCelebrationEffect}
                    strength={0.22}
                    maxOffset={5}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xs bg-[#FDFBF6] hover:bg-[#F3E6E4] text-[#72323A] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>お祝い演出</span>
                  </MagneticButton>
                  <MagneticButton
                    type="button"
                    onClick={onOpenHistory}
                    strength={0.22}
                    maxOffset={5}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xs border border-[#E2C2BA]/60 bg-[#231517]/65 hover:bg-[#3A2226]/85 text-[#FDFBF6] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Award className="w-3.5 h-3.5 text-[#E2C2BA]" />
                    <span>学習履歴</span>
                  </MagneticButton>
                </div>
              </div>
            </div>
          </section>

          {/* ==================== 6. CHAPTER PROGRESS SCROLL ==================== */}
          <CastleGrowthScroll
            chapters={chapterSummaries}
            streakDays={profile.streakDays}
            timeMood={activeTimeMood}
            onStartWordsTimer={ids =>
              onStartFocusWords ? onStartFocusWords(ids) : onStartTodayReview10('timer')
            }
            onStartWordsDojo={(ids, m) =>
              onStartDojoWithWords ? onStartDojoWithWords(ids, m) : onStartDojo(m)
            }
            onOpenWordbook={onOpenWordbook}
          />

          {/* Quick Secondary Action Links (Cream & Soft Enji) */}
          <section className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <MagneticButton
              type="button"
              onClick={onStartExamTimer}
              disabled={boldWordsCount === 0}
              strength={0.2}
              maxOffset={5}
              className="min-h-[44px] px-4 py-2 rounded-xs border border-[#9E4B54]/45 bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] disabled:opacity-45 text-xs font-semibold text-[#873E46] dark:text-[#EBB5BB] flex items-center gap-2 cursor-pointer"
            >
              <Target className="w-4 h-4 text-[#9E4B54] dark:text-[#D79199]" />
              <span>試験直前（太字のみ {boldWordsCount}語）</span>
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={onOpenHistory}
              strength={0.2}
              maxOffset={5}
              className="min-h-[44px] px-4 py-2 rounded-xs border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-2 cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#9E4B54] dark:text-[#D79199]" />
              <span>学習履歴を見る</span>
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={() => onOpenSettings('display')}
              strength={0.2}
              maxOffset={5}
              className="min-h-[44px] px-4 py-2 rounded-xs border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-2 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-[var(--wa-ink-muted)]" />
              <span>表示・音の設定</span>
            </MagneticButton>

            <MagneticButton
              type="button"
              onClick={onOpenAdmin}
              strength={0.2}
              maxOffset={5}
              className={`min-h-[44px] px-4 py-2 rounded-xs border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-season-soft)] text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                adminUnlocked
                  ? 'text-[#873E46] dark:text-[#EBB5BB]'
                  : 'text-[var(--wa-ink-muted)]'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>{adminUnlocked ? '編集ページ' : '管理者ログイン'}</span>
            </MagneticButton>
          </section>
        </div>
      </main>

      {/* Quiet Cream & Soft Enji Footer */}
      <footer className="w-full border-t border-[var(--wa-border)] bg-[var(--wa-surface)]/92 mt-4 pb-20 md:pb-0">
        <div className="wa-enji-hairline" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--wa-ink-muted)]">
          <div className="hidden sm:flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-num">Space</kbd>
              <span>タイマー開始</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-num">W</kbd>
              <span>単語帳</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-num">H</kbd>
              <span>履歴</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded-xs bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-num">S</kbd>
              <span>設定</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <SiteLogo className="w-5 h-5" />
            <span className="text-[11px] font-mincho">第1〜7章（No.1〜380）ことのは時計</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
