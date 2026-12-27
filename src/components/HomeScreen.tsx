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
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col justify-between select-none relative z-10">
      {/* Top Bar — Lacquer & Gold RPG Header */}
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
                className="w-8 h-8 rounded-md bg-[#B83B2A] text-[#FCF9F2] font-mincho font-bold text-sm flex items-center justify-center border border-[#C6A463] shadow-xs"
                aria-hidden="true"
              >
                古
              </span>
            )}
            <span className="font-mincho text-base sm:text-xl font-bold tracking-wider text-[#1F1B18]">
              ことのは時計
            </span>
          </div>

          {/* Right Controls: Theme + Nickname + Hamburger Menu Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:block">
              <ThemeSwitcherBar compact />
            </div>

            <button
              type="button"
              onClick={onOpenNickname}
              className="rpg-btn-wood min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="雅号の登録・変更 (N)"
            >
              <User className="w-3.5 h-3.5 text-[#8C2A1C] dark:text-[#E5B85C]" />
              <span className="max-w-[96px] truncate">
                {profile.nickname || '雅号登録'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="rpg-btn-wood min-h-[42px] min-w-[42px] px-2.5 sm:px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              aria-label="メニューを開く"
              title="お品書き（メニュー）"
            >
              <Menu className="w-5 h-5" />
              <span className="hidden sm:inline text-xs font-semibold">メニュー</span>
            </button>
          </div>
        </div>
      </header>

      {/* Slide-Over Hamburger Menu Drawer (Available on ALL Screen Sizes) */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1A1614]/55 backdrop-blur-xs animate-wa-backdrop-fade">
          <div className="flex-1" onClick={closeMenuDrawer} aria-hidden="true" />
          <nav
            className="w-80 max-w-[88vw] h-full bg-[#FCF9F2] border-l border-[#D4CBB8] shadow-2xl flex flex-col justify-between p-5 animate-wa-drawer-slide overflow-y-auto"
            aria-label="メインメニュー"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
                <div className="flex items-center gap-2">
                  <SiteLogo className="w-7 h-7" />
                  <span className="font-mincho font-bold text-base text-[#1F1B18]">お品書き</span>
                </div>
                <button
                  type="button"
                  onClick={closeMenuDrawer}
                  className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-[#EFE8D8] flex items-center justify-center cursor-pointer"
                  aria-label="メニューを閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5">
                {/* Level 1 Parent: 稽古 */}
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
                    className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer border transition-colors ${
                      isKeikoMenuOpen
                        ? 'bg-[#FDF2F0] border-[#B83B2A]/45 text-[#8C2A1C]'
                        : 'bg-[#F5F0E6] border-[#E5DEC9] text-[#1F1B18] hover:bg-[#EFE8D8]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Play className="w-4 h-4 shrink-0 text-[#B83B2A]" />
                      <span className="font-mincho text-sm">稽古</span>
                    </span>
                    {isKeikoMenuOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-[#8C2A1C]" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-[#6B635B]" />
                    )}
                  </button>

                  {isKeikoMenuOpen && (
                    <div className="pl-3 space-y-1.5 animate-wa-rise">
                      {[
                        { label: 'タイマー稽古台へ', icon: Clock, onClick: onOpenConsole },
                        ...(onStartJodoshiTimer
                          ? [
                              {
                                label: `助動詞タイマー稽古（全${jodoshiEntries.length}語）`,
                                icon: ScrollText,
                                onClick: () =>
                                  onStartJodoshiTimer(
                                    jodoshiEntries,
                                    `全${jodoshiEntries.length}語（1〜${jodoshiEntries.length}）`
                                  ),
                              },
                            ]
                          : []),
                        { label: '本格確認テスト（古文と現代語の双方向）', icon: FileCheck2, onClick: onOpenTest },
                        {
                          label: `今日の復習10語（要復習 ${memorySummary.dueWords.length}語）`,
                          icon: CalendarCheck,
                          onClick: () => onStartTodayReview10('timer'),
                        },
                        {
                          label: `試験直前モード（太字限定 ${boldWordsCount}語）`,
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
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer border bg-[#FCF9F2] border-[#E5DEC9] text-[#1F1B18] hover:bg-[#EFE8D8] transition-colors"
                          >
                            <SubIcon className="w-4 h-4 shrink-0 text-[#5C544B]" />
                            <span>{sub.label}</span>
                          </button>
                        );
                      })}

                      {/* Level 2 Nested Parent: ゲーム道場 */}
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          aria-expanded={isDojoMenuOpen}
                          onClick={() => setIsDojoMenuOpen(prev => !prev)}
                          className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer border transition-colors ${
                            isDojoMenuOpen
                              ? 'bg-[#FEF8EC] border-[#B46914]/45 text-[#92400E]'
                              : 'bg-[#FCF9F2] border-[#E5DEC9] text-[#1F1B18] hover:bg-[#EFE8D8]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Trophy className="w-4 h-4 shrink-0 text-[#B46914]" />
                            <span>ゲーム道場</span>
                          </span>
                          {isDojoMenuOpen ? (
                            <ChevronDown className="w-4 h-4 shrink-0 text-[#92400E]" />
                          ) : (
                            <ChevronRight className="w-4 h-4 shrink-0 text-[#6B635B]" />
                          )}
                        </button>

                        {isDojoMenuOpen && (
                          <div className="pl-3 space-y-1.5 animate-wa-rise">
                            {[
                              { label: '道場トップ（種目選択）', icon: Trophy, mode: 'select' as DojoMode },
                              { label: '古文寿司打（回転寿司タイピング）', icon: Utensils, mode: 'sushida' as DojoMode },
                              { label: '道場バトル（ボス戦）', icon: Swords, mode: 'boss_battle' as DojoMode },
                              { label: '記述・タイピング道場', icon: Keyboard, mode: 'typing' as DojoMode },
                              { label: '古文一節・文脈クイズ', icon: ScrollText, mode: 'context_quiz' as DojoMode },
                              { label: 'かるた四択道場', icon: Sparkles, mode: 'quiz' as DojoMode },
                              { label: '太字意味限定かるた', icon: Target, mode: 'bold_quiz' as DojoMode },
                              { label: '現代語から古語 逆引き', icon: ArrowLeftRight, mode: 'reverse_quiz' as DojoMode },
                              { label: '多義語 全意味当て切り', icon: ListChecks, mode: 'polysemy_quiz' as DojoMode },
                              { label: '60秒疾風アタック', icon: Zap, mode: 'timeattack' as DojoMode },
                              { label: '古文神経衰弱（札合）', icon: Grid2x2, mode: 'memory' as DojoMode },
                              { label: 'めくり札暗記', icon: Layers, mode: 'flashcard' as DojoMode },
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
                                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 cursor-pointer border bg-[#FCF9F2] border-[#E5DEC9] text-[#1F1B18] hover:bg-[#EFE8D8] transition-colors"
                                >
                                  <GameIcon className="w-3.5 h-3.5 shrink-0 text-[#8C2A1C]" />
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
                  { label: '古文単語帳・秘録図鑑', icon: BookOpen, onClick: onOpenWordbook },
                  ...(onOpenHyakunin
                    ? [
                        {
                          label: '百人一首（全100首・品詞分解）',
                          icon: Sparkles,
                          onClick: onOpenHyakunin,
                        },
                      ]
                    : []),
                  ...(onOpenKanbun
                    ? [
                        {
                          label: '漢文（句法・置き字 縦書き表）',
                          icon: Compass,
                          onClick: onOpenKanbun,
                        },
                      ]
                    : []),
                  { label: '助動詞・縦書き活用表＆道場', icon: ScrollText, onClick: onOpenJodoshi },
                  { label: '学習分析・忘却曲線', icon: BarChart3, onClick: onOpenAnalytics },
                  { label: '学習履歴・朱印帳', icon: Award, onClick: onOpenHistory },
                  { label: '詳細設定（時間・表示・効果音）', icon: Settings, onClick: () => onOpenSettings('display') },
                  { label: '雅号（ユーザー名）変更', icon: User, onClick: onOpenNickname },
                  {
                    label: adminUnlocked ? '編集者専用ページを開く' : '管理者・編集者ログイン',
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
                      className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-3 cursor-pointer border transition-colors ${
                        item.highlight
                          ? 'bg-[#FDF2F0] border-[#B83B2A]/40 text-[#B83B2A]'
                          : 'bg-[#F5F0E6] border-[#E5DEC9] text-[#1F1B18] hover:bg-[#EFE8D8]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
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

            <div className="pt-3 mt-4 border-t border-[#E5DEC9] flex items-center justify-between text-[11px] text-[#6B635B] font-mincho">
              <span>段位：{rankInfo.title}</span>
              <span>{totalWords}語収録</span>
            </div>
          </nav>
        </div>
      )}

      {/* Celebratory Rank-Up Modal */}
      {showRankUpCelebration && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1614]/65 backdrop-blur-xs"
          onClick={() => setShowRankUpCelebration(false)}
        >
          <div
            className="w-full max-w-md wa-card rounded-3xl p-6 sm:p-8 text-center space-y-4 border-2 border-[#C6A463] shadow-2xl relative overflow-hidden animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-center gap-2 items-center text-xs font-mincho font-bold tracking-[0.25em] text-[#B83B2A]">
              <UmeBlossomSvg className="w-5 h-5 animate-wa-ume" petalColor="#B83B2A" />
              <span>昇段・称号授与</span>
              <UmeBlossomSvg className="w-5 h-5 animate-wa-ume" petalColor="#B83B2A" />
            </div>

            <div className="flex justify-center py-2">
              <div
                key={stampAnimSeed}
                className="relative w-24 h-24 rounded-2xl bg-[#B83B2A] border-4 border-[#8C2A1C] text-[#FCF9F2] font-mincho font-bold text-4xl flex items-center justify-center shadow-xl animate-wa-stamp"
              >
                {rankInfo.sealText}
                <UmeBlossomSvg
                  className="w-7 h-7 absolute -top-3 -right-3 animate-wa-ume"
                  petalColor="#D96B78"
                  centerColor="#FDE68A"
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-xs text-[#6B635B] font-mincho">現在の段位（第{rankInfo.level}位）</div>
              <h2 className="font-mincho text-3xl font-bold text-[#1F1B18] tracking-wider">
                {rankInfo.title}
              </h2>
              <p className="text-xs sm:text-sm text-[#5C544B] leading-relaxed">
                {rankInfo.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                <div className="text-[10px] text-[#6B635B]">累計学習</div>
                <div className="font-mono font-bold text-[#1E3F5A]">{profile.totalWordsLearned}語</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                <div className="text-[10px] text-[#6B635B]">習得済み</div>
                <div className="font-mono font-bold text-[#2F5D46]">{masteredCount}語</div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                <div className="text-[10px] text-[#6B635B]">最高連勝</div>
                <div className="font-mono font-bold text-[#B83B2A]">{gameStats.bestKarutaCombo}連鎖</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowRankUpCelebration(false)}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#1F1B18] hover:bg-[#322C27] text-[#FCF9F2] text-xs font-bold cursor-pointer"
            >
              精進を続ける
            </button>
          </div>
        </div>
      )}

      {/* Main Home Content */}
      <main className="flex-1 w-full flex flex-col gap-8 sm:gap-10">
        {/* Optional System Notice Banner */}
        {settings.systemNotice && (
          <div className="max-w-6xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-4">
            <div className="w-full bg-[var(--wa-surface)] border border-[var(--wa-border)] rounded-md px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#8C2A1C] dark:text-[#F5948A] animate-wa-rise">
              <Sparkles className="w-3.5 h-3.5 text-[#B32E3C] shrink-0" />
              <span className="font-medium">{settings.systemNotice}</span>
            </div>
          </div>
        )}

        {/* ==================== 1. EDITORIAL VERTICAL JAPANESE HERO (鹿猿狐ビルヂング参考) ==================== */}
        <section
          aria-label="ことのは時計のご案内"
          className="w-full border-b border-[var(--wa-border)] bg-[var(--wa-surface)] animate-wa-rise relative overflow-hidden"
        >
          {/* Full-bleed calm paper grid mimicking architectural Japanese exhibition layout */}
          <div className="max-w-7xl mx-auto grid grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] lg:grid-cols-[76px_minmax(0,1.14fr)_minmax(0,0.88fr)_84px] min-h-[390px] sm:min-h-[480px] lg:min-h-[540px] relative">
            {/* Desktop Left Slender Margin & Scroll Down Cue */}
            <div className="hidden lg:flex flex-col items-center justify-end pb-9 border-r border-[var(--wa-border-subtle)] select-none">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('site-features');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="flex flex-col items-center gap-3 text-[10px] font-num tracking-[0.22em] text-[#564E45] dark:text-[#C6BCAD] hover:text-[#B32E3C] transition-colors cursor-pointer"
              >
                <span className="wa-vertical-latin uppercase">Scroll Down</span>
                <span className="w-[1px] h-14 bg-[#C6A463]/75" aria-hidden="true" />
              </button>
            </div>

            {/* Center / Mobile-Left Tall Framed Seasonal Photograph + Layered Vertical Watermark */}
            <div className="relative overflow-hidden bg-[#1F1B18]/10 min-h-[390px] sm:min-h-[480px] lg:min-h-[540px]">
              {!heroImgError ? (
                <img
                  key={theme.season}
                  src={SEASON_HERO_IMAGES[theme.season]}
                  alt={seasonMeta.heroAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
                />
              ) : (
                <img
                  src="/assets/aistudio/IMG_0127_a1a95169.png"
                  alt="月と霞雲の和柄背景"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
              )}

              {/* Subtle serene scrim so translucent watermark lettering stays poetic */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: isDark
                    ? 'linear-gradient(180deg, rgba(20,16,14,0.22) 0%, rgba(20,16,14,0.42) 100%)'
                    : 'linear-gradient(180deg, rgba(248,244,234,0.12) 0%, rgba(31,27,24,0.18) 100%)',
                }}
                aria-hidden="true"
              />

              {/* Giant Layered Vertical Display Lettering crossing the left edge */}
              <div
                className="pointer-events-none select-none absolute inset-y-0 left-1 sm:left-3 lg:-left-3 flex items-center"
                aria-hidden="true"
              >
                <span className="wa-vertical-latin font-mincho text-[2.3rem] sm:text-[3.8rem] lg:text-[4.6rem] leading-[0.88] tracking-[0.06em] font-medium text-[#FCF9F2]/70 uppercase drop-shadow-[0_1px_10px_rgba(0,0,0,0.2)]">
                  KOTONOHA
                </span>
              </div>

              {/* Season Photo Pagination Overlay (Mobile bottom-center, Desktop bottom-right edge) */}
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
                          ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-sm scale-110'
                          : 'bg-[#1F1B18]/45 text-[#FCF9F2]/85 hover:bg-[#1F1B18]/70'
                      }`}
                    >
                      {active ? `0${idx + 1}` : meta.sealChar}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right Serene Vertical Typography Panel */}
            <div className="relative flex flex-col justify-between px-4 py-6 sm:px-8 sm:py-9 lg:px-10 lg:py-11 bg-[var(--wa-surface)]">
              {/* Angled Vermilion Accent Stamp (鳥獣戯画参考・さりげない朱印札) */}
              <button
                type="button"
                onClick={() => onStartTodayReview10('timer')}
                disabled={totalWords === 0}
                className="hidden sm:inline-flex absolute top-7 right-5 lg:right-7 -rotate-6 border border-[#B32E3C] bg-[#FCF9F2] dark:bg-[#231919] px-2 py-1.5 text-[10px] font-mincho font-bold text-[#B32E3C] dark:text-[#F5948A] tracking-widest cursor-pointer hover:bg-[#FDF2F0] transition-colors disabled:opacity-45"
                title="今日の復習10語を始める"
              >
                <span className="writing-vertical leading-tight">
                  {memorySummary.dueWords.length > 0
                    ? `要復習${memorySummary.dueWords.length}語`
                    : '本日の稽古'}
                </span>
              </button>

              {/* Centerpiece Vertical Headline + Poetic Sub-copy */}
              <div className="flex-1 flex items-center justify-center py-4 lg:py-2">
                <div className="flex flex-row-reverse items-start gap-4 sm:gap-7">
                  <div className="space-y-1">
                    <h1 className="writing-vertical font-mincho text-[clamp(1.75rem,3.4vw,2.75rem)] font-bold tracking-[0.2em] text-[#1F1B18] dark:text-[#F4EFE6] leading-none select-text">
                      ことのは時計
                    </h1>
                  </div>

                  <div className="flex flex-row-reverse gap-2.5 sm:gap-3.5 text-[11px] sm:text-xs font-mincho text-[#564E45] dark:text-[#C6BCAD] tracking-[0.18em] leading-relaxed pt-2">
                    <p className="writing-vertical">{seasonMeta.heroBadge}の刻に</p>
                    <p className="writing-vertical">古文と漢文を静かに学ぶ</p>
                  </div>
                </div>
              </div>

              {/* Bottom Editorial Index & Quick Season Mood */}
              <div className="flex items-end justify-between gap-2 pt-3 border-t border-[var(--wa-border-subtle)] text-[11px] text-[#564E45] dark:text-[#C6BCAD]">
                <div className="min-w-0">
                  <div className="font-num font-bold text-[#1F1B18] dark:text-[#F4EFE6] flex items-center gap-1.5">
                    <span>0{SEASON_ORDER.indexOf(theme.season) + 1}</span>
                    <span aria-hidden="true" className="w-px h-2.5 bg-current opacity-35" />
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
                  className="lg:hidden text-[10px] font-num tracking-wider text-[#8C2A1C] dark:text-[#E5B85C] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  一覧へ
                </button>
              </div>
            </div>

            {/* Desktop Right Vertical Navigation Rail (鹿猿狐ビルヂング右端ナビ参考) */}
            <div className="hidden lg:flex flex-col items-center justify-between py-9 border-l border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]">
              <div className="flex flex-col items-center gap-2">
                <SiteLogo className="w-9 h-9" />
                <span className="writing-vertical font-mincho text-[11px] font-bold tracking-[0.22em] text-[#1F1B18] dark:text-[#F4EFE6]">
                  ことのは時計
                </span>
              </div>

              <div className="flex flex-col items-center gap-6 text-[11px] font-mincho tracking-[0.18em] text-[#564E45] dark:text-[#C6BCAD]">
                <button
                  type="button"
                  onClick={onOpenConsole}
                  className="writing-vertical hover:text-[#B32E3C] cursor-pointer transition-colors"
                >
                  韻律稽古台
                </button>
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="writing-vertical hover:text-[#B32E3C] cursor-pointer transition-colors"
                >
                  古文単語帳
                </button>
                <button
                  type="button"
                  onClick={onOpenHyakunin || onOpenWordbook}
                  className="writing-vertical hover:text-[#B32E3C] cursor-pointer transition-colors"
                >
                  百人一首
                </button>
              </div>
            </div>
          </div>

          {/* Calm Action & Progress Strip Beneath Hero Artwork */}
          <div className="border-t border-[var(--wa-border)] bg-[var(--wa-surface-alt)]">
            <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Primary CTA + Secondary Entry */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenConsole}
                  className="min-h-[46px] px-6 py-2.5 rounded-sm bg-[#9E6833] hover:bg-[#845526] text-[#FCF9F2] text-sm font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap wa-btn-spring"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span className="font-mincho tracking-wider">タイマー稽古台へ</span>
                </button>

                <button
                  type="button"
                  onClick={() => onStartTodayReview10('timer')}
                  disabled={totalWords === 0}
                  className="min-h-[46px] px-4 py-2.5 rounded-sm border border-[#1E4463]/45 bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] disabled:opacity-45 text-[#1E4463] dark:text-[#89C2EE] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap wa-btn-spring"
                >
                  <CalendarCheck className="w-4 h-4 shrink-0" />
                  <span>
                    今日の復習10語
                    {memorySummary.dueWords.length > 0 && (
                      <span className="font-num ml-1 text-[11px] opacity-85">
                        ({memorySummary.dueWords.length})
                      </span>
                    )}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onStartDojo('select')}
                  className="min-h-[46px] px-4 py-2.5 rounded-sm border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-ink)] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap wa-btn-spring"
                >
                  <Zap className="w-4 h-4 text-[#9E6833] dark:text-[#F2C86D]" />
                  <span>ゲーム道場・寿司打</span>
                </button>
              </div>

              {/* Quiet Tabular Status Summary */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-num text-[#564E45] dark:text-[#C6BCAD]">
                <button
                  type="button"
                  onClick={onOpenNickname}
                  className="font-mincho font-bold text-[#1F1B18] dark:text-[#F4EFE6] hover:text-[#B32E3C] cursor-pointer"
                >
                  {profile.nickname || '名もなき旅人'}（{rankInfo.title}）
                </button>
                <span aria-hidden="true" className="w-px h-3 bg-current opacity-30" />
                <span>連続 {profile.streakDays}日</span>
                <span aria-hidden="true" className="w-px h-3 bg-current opacity-30" />
                <span>本日 {todayWordsCount}/{settings.dailyWordGoal || 20}語</span>
                <span aria-hidden="true" className="w-px h-3 bg-current opacity-30" />
                <button
                  type="button"
                  onClick={onOpenWordbook}
                  className="font-bold text-[#1E4463] dark:text-[#89C2EE] hover:text-[#B32E3C] underline underline-offset-2 decoration-[#C6A463]/70 cursor-pointer"
                >
                  図鑑 {codexSummary.completionPct}%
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
                  title="マイ単語セット（ボタンひとつで開始）"
                />
              </div>
            )}
          </div>
        </section>

        {/* Rest of Home Sections inside Balanced Max Width Container */}
        <div className="w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 flex flex-col gap-7 sm:gap-9">
          {/* ==================== 2. EMAKIMONO SCROLL DESTINATION DIRECTORY (鳥獣戯画巻物フレーム参考) ==================== */}
          <section
            id="site-features"
            className="bg-[var(--wa-surface)] border-x border-[var(--wa-border)] shadow-[var(--wa-shadow-card)] overflow-hidden animate-wa-rise"
            style={{ animationDelay: '60ms' }}
          >
            <div className="wa-scroll-rod" aria-hidden="true" />
            <div className="p-4 sm:p-7 space-y-5">
              <div className="space-y-2.5">
                <RpgCrestDivider label="稽古と図鑑のお品書き" />
                <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
                  <h2 className="font-mincho text-lg sm:text-xl font-bold text-[#1F1B18] dark:text-[#F4EFE6]">
                    どこで学ぶ？
                  </h2>
                  <div className="flex items-center gap-3 text-xs">
                    {hasCustomSheetUrl && onSyncSheet && (
                      <button
                        type="button"
                        onClick={onSyncSheet}
                        disabled={isSyncingSheet}
                        className="min-h-[38px] flex items-center gap-1.5 text-[#2A5C44] dark:text-[#79D4A5] hover:underline cursor-pointer"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                        <span className="font-num">{isSyncingSheet ? '同期中' : `最新同期（${totalWords}語）`}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenSettings('display')}
                      className="min-h-[38px] flex items-center gap-1 text-[#564E45] dark:text-[#C6BCAD] hover:text-[#1F1B18] dark:hover:text-[#F4EFE6] cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>詳細設定</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 1: 古文単語の稽古・テスト */}
              <div className="space-y-2.5">
                <div className="text-xs font-mincho font-bold text-[#8C2A1C] dark:text-[#E5B85C] tracking-wider">
                  一、古文単語を覚える・試す
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      num: '壱',
                      title: '韻律タイマー稽古台',
                      desc: '範囲と持ち時間を決めて反復暗記。太字意味限定モードも搭載。',
                      action: '稽古台へ',
                      badge: 'bg-[#B32E3C] text-[#FCF9F2]',
                      btnTone: 'bg-[#9E6833] text-[#FCF9F2]',
                      onClick: onOpenConsole,
                    },
                    {
                      num: '弐',
                      title: '本格確認テスト',
                      desc: '古文と現代語の双方向。記述や四択で落ち着いて実力を測定。',
                      action: 'テストへ',
                      badge: 'bg-[#1E4463] text-[#FCF9F2]',
                      btnTone: 'bg-[#1E4463] text-[#FCF9F2]',
                      onClick: onOpenTest,
                    },
                    {
                      num: '参',
                      title: 'ゲーム道場・寿司打',
                      desc: '古文寿司打・ボス戦・文脈クイズ・かるた等で楽しく定着。',
                      action: '道場へ',
                      badge: 'bg-[#9E6833] text-[#FCF9F2]',
                      btnTone: 'bg-[#9E6833] text-[#FCF9F2]',
                      onClick: () => onStartDojo('select'),
                    },
                    {
                      num: '肆',
                      title: '古文単語帳（全語図鑑）',
                      desc: '全単語をカード・一覧で検索・赤シート暗記・全画面で詳細確認。',
                      action: '単語帳へ',
                      badge: 'bg-[#1E4463] text-[#FCF9F2]',
                      btnTone: 'bg-[#1E4463] text-[#FCF9F2]',
                      onClick: onOpenWordbook,
                    },
                  ].map(card => (
                    <button
                      key={card.num}
                      type="button"
                      onClick={card.onClick}
                      className="group bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] border border-[var(--wa-border)] hover:border-[#9E6833] rounded-sm p-4 text-left flex flex-col justify-between gap-3.5 cursor-pointer transition-colors wa-btn-spring"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`w-6 h-6 rounded-xs font-mincho text-xs font-bold flex items-center justify-center shrink-0 ${card.badge}`}>
                            {card.num}
                          </span>
                          <h3 className="font-mincho font-bold text-sm text-[#1F1B18] dark:text-[#F4EFE6]">
                            {card.title}
                          </h3>
                        </div>
                        <p className="text-xs text-[#564E45] dark:text-[#C6BCAD] leading-relaxed">{card.desc}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--wa-border-subtle)]">
                        <span className={`px-2.5 py-1 rounded-xs text-[11px] font-bold inline-flex items-center gap-1 ${card.btnTone}`}>
                          {card.action}
                          <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Group 2: 百人一首・漢文・助動詞・学習分析 */}
              <div className="space-y-2.5">
                <div className="text-xs font-mincho font-bold text-[#1E4463] dark:text-[#89C2EE] tracking-wider">
                  二、百人一首・漢文・助動詞・学習記録
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      num: '伍',
                      title: '百人一首（全100首・対戦）',
                      desc: '全首の品詞分解・作者名クイズ・競技かるた対戦・シート管理。',
                      action: '百人一首へ',
                      badge: 'bg-[#B32E3C] text-[#FCF9F2]',
                      btnTone: 'bg-[#B32E3C] text-[#FCF9F2]',
                      onClick: onOpenHyakunin || onOpenWordbook,
                    },
                    {
                      num: '陸',
                      title: '漢文（句法・置き字）',
                      desc: '縦書き訓点付き「注意したい句法一覧」と置き字表・シート同期。',
                      action: '漢文表へ',
                      badge: 'bg-[#2A5C44] text-[#FCF9F2]',
                      btnTone: 'bg-[#2A5C44] text-[#FCF9F2]',
                      onClick: onOpenKanbun || onOpenJodoshi,
                    },
                    {
                      num: '漆',
                      title: '助動詞（縦書き・道場）',
                      desc: '全28種の助動詞を赤シート対応の縦書き活用表と識別道場で攻略。',
                      action: '助動詞へ',
                      badge: 'bg-[#8F4F58] text-[#FCF9F2]',
                      btnTone: 'bg-[#8F4F58] text-[#FCF9F2]',
                      onClick: onOpenJodoshi,
                    },
                    {
                      num: '捌',
                      title: '学習分析・7日格子暦',
                      desc: '過去7日間の学習時間と正答率、忘却曲線の復習傾向を確認。',
                      action: '分析室へ',
                      badge: 'bg-[#2A5C44] text-[#FCF9F2]',
                      btnTone: 'bg-[#2A5C44] text-[#FCF9F2]',
                      onClick: onOpenAnalytics,
                    },
                  ].map(card => (
                    <button
                      key={card.num}
                      type="button"
                      onClick={card.onClick}
                      className="group bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] border border-[var(--wa-border)] hover:border-[#9E6833] rounded-sm p-4 text-left flex flex-col justify-between gap-3.5 cursor-pointer transition-colors wa-btn-spring"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`w-6 h-6 rounded-xs font-mincho text-xs font-bold flex items-center justify-center shrink-0 ${card.badge}`}>
                            {card.num}
                          </span>
                          <h3 className="font-mincho font-bold text-sm text-[#1F1B18] dark:text-[#F4EFE6]">
                            {card.title}
                          </h3>
                        </div>
                        <p className="text-xs text-[#564E45] dark:text-[#C6BCAD] leading-relaxed">{card.desc}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--wa-border-subtle)]">
                        <span className={`px-2.5 py-1 rounded-xs text-[11px] font-bold inline-flex items-center gap-1 ${card.btnTone}`}>
                          {card.action}
                          <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="wa-scroll-rod" aria-hidden="true" />
          </section>

          {/* ==================== 3. TODAY REMINDER & MASTERY HEATMAP ==================== */}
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

          {/* ==================== 4. MOON & CLOUD RANK SHOWCASE (提供和柄背景を直接活用) ==================== */}
          <section
            aria-label="現在の段位と称号"
            className="rounded-sm border border-[#C6A463]/55 overflow-hidden relative animate-wa-rise shadow-[var(--wa-shadow-elevated)] text-[#FCF9F2]"
            style={{ animationDelay: '100ms' }}
          >
            {/* User-supplied Japanese golden moon, shippo, uroko & kasumi cloud artwork */}
            <img
              src="/assets/aistudio/IMG_0127_a1a95169.png"
              alt="金色の満月と霞雲・七宝紋の夜空"
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
            />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(95deg, rgba(35,23,27,0.72) 0%, rgba(35,23,27,0.62) 52%, rgba(35,23,27,0.46) 100%)',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 p-5 sm:p-8 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                {/* Seal + Current Title */}
                <div className="flex items-start sm:items-center gap-4 sm:gap-5">
                  <button
                    type="button"
                    onClick={fireCelebrationEffect}
                    title="称号祝賀アニメーションを再生"
                    className="group relative shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
                  >
                    <span key={stampAnimSeed} className="animate-wa-stamp inline-block">
                      <RpgMonSeal kanji={rankInfo.sealText} tier="gold" size="lg" />
                    </span>
                    <UmeBlossomSvg
                      className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume"
                      petalColor="#F5E6B8"
                      centerColor="#B32E3C"
                    />
                  </button>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-xs font-num text-[#F5E6B8]">
                      <span className="font-mincho font-bold tracking-wider">現在の称号</span>
                      <span aria-hidden="true" className="w-px h-3 bg-[#F5E6B8]/45" />
                      <span className="font-mincho font-bold tracking-wider">第{rankInfo.level}位</span>
                      <span aria-hidden="true" className="w-px h-3 bg-[#F5E6B8]/45" />
                      <span className="opacity-90">精進値 {rankInfo.score}</span>
                    </div>
                    <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[#FCF9F2] tracking-wider">
                      {rankInfo.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#EDE5D8]">{rankInfo.subtitle}</p>
                  </div>
                </div>

                {/* Next Rank Progress */}
                <div className="w-full min-w-0 lg:w-[390px] space-y-2 bg-[#1B1316]/55 backdrop-blur-xs border border-[#E5B85C]/35 rounded-sm p-4">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="text-[#EDE5D8] font-medium">{rankInfo.nextRequirement}</span>
                    <span className="font-num font-bold text-[#F5E6B8] shrink-0">
                      {rankInfo.progressPct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#0F0A0C]/65 border border-[#E5B85C]/40 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${rankInfo.progressPct}%` }}
                      className="h-full bg-gradient-to-r from-[#C6945A] via-[#E5B85C] to-[#F5E6B8] transition-all duration-700"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#D8CFC0] font-num pt-0.5">
                    <span>累計学習 {profile.totalWordsLearned}語</span>
                    <span>昇段まで継続精進</span>
                  </div>
                </div>
              </div>

              {/* Rank Ladder Strip + Action Row */}
              <div className="pt-4 border-t border-[#E5B85C]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {RANKS.map(r => {
                    const reached = rankInfo.level >= r.level;
                    const current = rankInfo.level === r.level;
                    return (
                      <div
                        key={r.level}
                        className={`px-2.5 py-1 rounded-xs border text-[11px] font-mincho flex items-center gap-1 whitespace-nowrap shrink-0 transition-all ${
                          current
                            ? 'bg-[#E5B85C] text-[#1F150B] border-[#FEF3C7] font-bold'
                            : reached
                            ? 'bg-[#FCF9F2]/16 text-[#FCF9F2] border-[#E5B85C]/55 font-semibold'
                            : 'bg-[#140E10]/45 text-[#C6BCAD]/70 border-[#FCF9F2]/15'
                        }`}
                      >
                        <span>{r.sealText}</span>
                        <span>{r.title}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={fireCelebrationEffect}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-sm bg-[#E5B85C] hover:bg-[#D4A448] text-[#1F150B] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap wa-btn-spring"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>昇段演出</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenHistory}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-sm border border-[#E5B85C]/60 bg-[#1B1316]/60 hover:bg-[#2E2025]/80 text-[#FCF9F2] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap wa-btn-spring"
                  >
                    <Award className="w-3.5 h-3.5 text-[#E5B85C]" />
                    <span>朱印帳・履歴</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

        {/* ==================== 5. SEVEN-CHAPTER CASTLE SCROLL DIORAMA ==================== */}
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

          {/* Quick Secondary Action Links (Exam Mode, History, Settings, Admin Editor) */}
          <section
            className="flex flex-wrap items-center justify-center gap-2.5 pt-1 animate-wa-rise"
            style={{ animationDelay: '160ms' }}
          >
            <button
              type="button"
              onClick={onStartExamTimer}
              disabled={boldWordsCount === 0}
              className="min-h-[44px] px-4 py-2 rounded-sm border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] disabled:opacity-45 text-xs font-semibold text-[#8C2A1C] dark:text-[#F5948A] flex items-center gap-2 cursor-pointer transition-colors wa-btn-spring"
            >
              <Target className="w-4 h-4 text-[#B32E3C] dark:text-[#F5948A]" />
              <span>試験直前（太字限定 {boldWordsCount}語）</span>
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[44px] px-4 py-2 rounded-sm border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-2 cursor-pointer transition-colors wa-btn-spring"
            >
              <Award className="w-4 h-4 text-[#9E6833] dark:text-[#F2C86D]" />
              <span>朱印帳・学習履歴を見る</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings('display')}
              className="min-h-[44px] px-4 py-2 rounded-sm border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-2 cursor-pointer transition-colors wa-btn-spring"
            >
              <Settings className="w-4 h-4 text-[#564E45] dark:text-[#C6BCAD]" />
              <span>タイマー・表示設定</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdmin}
              className={`min-h-[44px] px-4 py-2 rounded-sm border border-[var(--wa-border-strong)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors wa-btn-spring ${
                adminUnlocked
                  ? 'text-[#B32E3C] dark:text-[#F5948A]'
                  : 'text-[#564E45] dark:text-[#C6BCAD]'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>{adminUnlocked ? '編集者専用ページ' : '管理者・編集者'}</span>
            </button>
          </section>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-[var(--wa-border)] bg-[var(--wa-surface)]/85 mt-6 pb-20 md:pb-0">
        <div className="w-full wagara-divider" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#564E45] dark:text-[#C6BCAD]">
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
            <span className="text-[11px] font-mincho">第1〜7章（No.1〜380）ことのは時計 古文単語学習</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
