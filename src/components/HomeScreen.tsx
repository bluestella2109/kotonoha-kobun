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
  Flame,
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
import { getForgettingCurveSummary } from '../utils/forgettingCurve';
import { buildChapterMasteryMap } from '../utils/masteryMap';
import { hasBoldMeaning } from '../utils/meaning';
import { SeasonThemeId, useAppTheme } from '../utils/theme';
import { playDojoFanfareSound } from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';
import {
  UmeBlossomSvg,
  KumoCloudSvg,
  SeasonalMotifSvg,
  DynamicSkyAccentSvg,
} from './JapaneseDecorations';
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
  jodoshiEntries = JODOSHI_ENTRIES,
  onStartJodoshiTimer,
  onOpenAdmin,
  isSyncingSheet,
  hasCustomSheetUrl,
  onSyncSheet,
}) => {
  const { theme, seasonMeta, activeTimeMood, timeMoodMeta, isDark } = useAppTheme();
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
    return () => window.removeEventListener('kobuntimer:session-recorded', syncDaily);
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
    }
    try {
      confetti({
        particleCount: 70,
        spread: 75,
        origin: { y: 0.55 },
        colors: seasonMeta.petalColors.concat(['#F5E6B8', '#C6A463']),
      });
    } catch {
      // ignore if reduced motion or canvas unavailable
    }
  }, [settings.soundEnabled, settings.soundVolume, seasonMeta.petalColors]);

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
      {/* Top Bar — Clean Brand + Always-Collapsed Hamburger Menu */}
      <header className="sticky top-0 z-30 w-full border-b border-[#D4CBB8] bg-[#FCF9F2]/92 backdrop-blur-md">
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
                className="w-8 h-8 rounded-md bg-[#B83B2A] text-[#FCF9F2] font-mincho font-bold text-sm flex items-center justify-center border border-[#8C2A1C] shadow-xs"
                aria-hidden="true"
              >
                古
              </span>
            )}
            <span className="font-mincho text-base sm:text-xl font-bold tracking-wider text-[#1F1B18]">
              ことのは時計
            </span>
          </div>

          {/* Right Controls: Theme + Nickname + Always-Hidden Hamburger Menu Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden md:block">
              <ThemeSwitcherBar compact />
            </div>

            <button
              type="button"
              onClick={onOpenNickname}
              className="min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-medium text-[#1F1B18] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="雅号の登録・変更 (N)"
            >
              <User className="w-3.5 h-3.5 text-[#5C544B]" />
              <span className="max-w-[96px] truncate">
                {profile.nickname || '雅号登録'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="min-h-[42px] min-w-[42px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1A1614]/55 backdrop-blur-xs">
          <div className="flex-1" onClick={closeMenuDrawer} aria-hidden="true" />
          <nav
            className="w-80 max-w-[88vw] h-full bg-[#FCF9F2] border-l border-[#D4CBB8] shadow-2xl flex flex-col justify-between p-5 animate-wa-rise overflow-y-auto"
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
                    <div className="ml-3 pl-2.5 border-l-2 border-[#C6A463]/65 space-y-1.5 animate-wa-rise">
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
                        { label: '本格確認テスト（古→現・現→古）', icon: FileCheck2, onClick: onOpenTest },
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
                          <div className="ml-2.5 pl-2.5 border-l-2 border-[#B46914]/45 space-y-1.5 animate-wa-rise">
                            {[
                              { label: '道場トップ（種目選択）', icon: Trophy, mode: 'select' as DojoMode },
                              { label: '古文寿司打（回転寿司タイピング）', icon: Utensils, mode: 'sushida' as DojoMode },
                              { label: '道場バトル（ボス戦）', icon: Swords, mode: 'boss_battle' as DojoMode },
                              { label: '記述・タイピング道場', icon: Keyboard, mode: 'typing' as DojoMode },
                              { label: '古文一節・文脈クイズ', icon: ScrollText, mode: 'context_quiz' as DojoMode },
                              { label: 'かるた四択道場', icon: Sparkles, mode: 'quiz' as DojoMode },
                              { label: '太字意味限定かるた', icon: Target, mode: 'bold_quiz' as DojoMode },
                              { label: '現代語→古語 逆引き', icon: ArrowLeftRight, mode: 'reverse_quiz' as DojoMode },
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
                  { label: '古文単語帳一覧', icon: BookOpen, onClick: onOpenWordbook },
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

      {/* Main Home Content: Explanation + Rank Showcase + Destination Buttons ONLY */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 flex flex-col gap-6 sm:gap-8">
        {/* Optional System Notice Banner */}
        {settings.systemNotice && (
          <div className="w-full bg-[#FCF9F2] border border-[#B83B2A]/35 rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#8C2A1C] animate-wa-rise">
            <Sparkles className="w-3.5 h-3.5 text-[#B83B2A] shrink-0" />
            <span className="font-medium">{settings.systemNotice}</span>
          </div>
        )}

        {/* ==================== 1. LUXURIOUS SEASONAL HERO ==================== */}
        <section
          aria-label="ことのは時計のご案内"
          className="relative rounded-3xl overflow-hidden border wa-season-hero shadow-[0_14px_40px_-14px_rgba(31,27,24,0.16)] animate-wa-rise"
        >
          {!heroImgError && (
            <img
              key={theme.season}
              src={SEASON_HERO_IMAGES[theme.season]}
              alt={seasonMeta.heroAlt}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-right opacity-95 dark:opacity-38 select-none pointer-events-none transition-opacity duration-500"
            />
          )}

          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: isDark
                ? 'linear-gradient(90deg, var(--wa-hero-from) 0%, color-mix(in srgb, var(--wa-hero-via) 88%, transparent) 55%, color-mix(in srgb, var(--wa-hero-to) 32%, transparent) 100%)'
                : 'linear-gradient(90deg, var(--wa-hero-from) 0%, color-mix(in srgb, var(--wa-hero-via) 86%, transparent) 52%, color-mix(in srgb, var(--wa-hero-to) 16%, transparent) 100%)',
            }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 sm:hidden pointer-events-none"
            style={{
              background:
                'linear-gradient(0deg, color-mix(in srgb, var(--wa-hero-from) 88%, transparent) 0%, transparent 65%)',
            }}
            aria-hidden="true"
          />

          {/* Animated Swaying Seasonal Motifs, Time-of-Day Celestial Sky & Lanterns */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="absolute top-2 right-2 sm:top-4 sm:right-6 opacity-85">
              <DynamicSkyAccentSvg
                timeMood={activeTimeMood}
                streakDays={profile.streakDays}
                className="w-40 sm:w-52 h-20 sm:h-24"
              />
            </div>
            <div className="animate-ume-tree-sway absolute top-5 right-6 sm:top-8 sm:right-14 opacity-90">
              <SeasonalMotifSvg
                season={theme.season}
                kind="blossom"
                className="w-9 h-9 sm:w-12 sm:h-12"
                color={isDark ? seasonMeta.accentDark : seasonMeta.accentLight}
              />
            </div>
            <div
              className="animate-ume-tree-sway absolute top-24 right-20 sm:top-28 sm:right-36 opacity-80"
              style={{ animationDelay: '1.2s' }}
            >
              <SeasonalMotifSvg
                season={theme.season}
                kind="petal"
                className="w-6 h-6 sm:w-8 sm:h-8"
                color={isDark ? seasonMeta.darkPetalColors[0] : seasonMeta.petalColors[0]}
              />
            </div>
            <div
              className="hidden sm:block animate-ume-tree-sway absolute bottom-10 right-12 opacity-85"
              style={{ animationDelay: '2.4s' }}
            >
              <SeasonalMotifSvg
                season={theme.season}
                kind="blossom"
                className="w-10 h-10"
                color={isDark ? seasonMeta.darkPetalColors[1] : seasonMeta.petalColors[1]}
              />
            </div>
            <div className="hidden md:block absolute bottom-4 right-32 opacity-65 animate-wa-cloud">
              <KumoCloudSvg className="w-44 h-16" color={isDark ? '#E5B85C' : '#B46914'} />
            </div>
          </div>

          <div
            className="pointer-events-none absolute inset-2.5 sm:inset-3.5 rounded-2xl border border-[#C6A463]/35"
            aria-hidden="true"
          />

          <div className="relative z-10 px-6 py-8 sm:px-10 sm:py-12 lg:px-12 lg:py-14 max-w-2xl space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-mincho font-bold tracking-[0.22em] text-[#8C2A1C]">
                <SeasonalMotifSvg
                  season={theme.season}
                  kind="blossom"
                  className="w-5 h-5 animate-wa-ume"
                  color={isDark ? seasonMeta.accentDark : seasonMeta.accentLight}
                />
                <span>{seasonMeta.heroBadge}</span>
              </div>
              <div className="md:hidden">
                <ThemeSwitcherBar compact />
              </div>
            </div>

            <div className="text-[11px] font-mincho text-[#5C544B] dark:text-[#C2B8AA]">
              {timeMoodMeta.poeticLabel} · {timeMoodMeta.greeting}
            </div>

            <h1 className="font-mincho text-[clamp(1.9rem,3.8vw,3.1rem)] font-bold text-[#1F1B18] leading-[1.18] tracking-tight [text-wrap:balance]">
              {seasonMeta.heroTitlePrefix}
              <br className="sm:hidden" />
              古文単語の稽古場。
            </h1>

            <p className="text-xs sm:text-sm lg:text-[15px] text-[#3F3831] leading-relaxed font-medium max-w-xl">
              「ことのは時計」は、1/100秒単位のリズムタイマーと道場バトル・記述タイピング・文脈クイズ・かるた等で古文単語を極める和風学習サイトです。四季や墨色夜モードに装いを変え、師範代の段位を目指しましょう。
            </p>

            {/* Navigation Buttons ONLY */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onOpenConsole}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-sm font-bold flex items-center gap-2 shadow-md cursor-pointer wa-btn-spring"
              >
                <Play className="w-4 h-4 fill-current" />
                <span className="font-mincho tracking-wider">タイマー稽古台へ</span>
              </button>

              <button
                type="button"
                onClick={() => onStartTodayReview10('timer')}
                disabled={totalWords === 0}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1E3F5A] hover:bg-[#173248] disabled:opacity-45 text-[#FCF9F2] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-sm wa-btn-spring"
              >
                <CalendarCheck className="w-4 h-4 shrink-0" />
                <span>今日の復習10語</span>
                {memorySummary.dueWords.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#FCF9F2]/20 text-[10px] font-mono">
                    要復習 {memorySummary.dueWords.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onStartExamTimer}
                disabled={boldWordsCount === 0}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#FDF2F0] disabled:opacity-45 border border-[#B83B2A]/50 text-[#8C2A1C] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs wa-btn-spring"
                title={boldWordsCount > 0 ? 'スプレッドシートで太字に設定された最重要意味だけを出題' : '太字（**）に設定された意味がまだありません'}
              >
                <Target className="w-4 h-4 text-[#B83B2A]" />
                <span>試験直前（太字限定）</span>
              </button>

              <button
                type="button"
                onClick={onOpenWordbook}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#F5F0E6] border border-[#C6A463]/70 text-[#1F1B18] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs wa-btn-spring"
              >
                <BookOpen className="w-4 h-4 text-[#1E3F5A]" />
                <span>古文単語帳</span>
              </button>

              <button
                type="button"
                onClick={onOpenJodoshi}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FDF2F0]/95 hover:bg-[#FCE6E2] border border-[#9E5B63]/60 text-[#7A3540] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-xs wa-btn-spring"
                title="28種の古典助動詞を縦書き活用表と専用練習道場で攻略"
              >
                <ScrollText className="w-4 h-4 text-[#9E5B63]" />
                <span>助動詞（縦書き＆道場）</span>
              </button>

              <button
                type="button"
                onClick={() => onStartDojo('select')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#F5F0E6] border border-[#C6A463]/70 text-[#1F1B18] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs wa-btn-spring"
              >
                <Zap className="w-4 h-4 text-[#B46914]" />
                <span>ゲーム道場</span>
              </button>

              <button
                type="button"
                onClick={onOpenTest}
                disabled={totalWords === 0}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#EFE8D8] disabled:opacity-45 border border-[#1E3F5A]/50 text-[#1E3F5A] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer shadow-xs wa-btn-spring"
                title="ゲーム演出なしの真剣な実力テスト（語→意味／意味→語）"
              >
                <FileCheck2 className="w-4 h-4 shrink-0" />
                <span>本格テスト（古→現・現→古）</span>
              </button>

              <button
                type="button"
                onClick={onOpenAnalytics}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#F5F0E6] border border-[#C6A463]/70 text-[#1F1B18] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs wa-btn-spring"
              >
                <BarChart3 className="w-4 h-4 text-[#2F5D46]" />
                <span>学習分析</span>
              </button>
            </div>

            {onApplyWordSet && (
              <div className="pt-1">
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

        {/* ==================== 2. TODAY REMINDER & MASTERY HEATMAP ==================== */}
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

        {/* ==================== 3. RANK / TITLE SHOWCASE (段位・称号) ==================== */}
        <section
          aria-label="現在の段位と称号"
          className="wa-card wa-season-rank-card rounded-3xl p-5 sm:p-7 border border-[#C6A463]/65 relative overflow-hidden animate-wa-rise"
          style={{ animationDelay: '60ms' }}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            {/* Seal + Current Title */}
            <div className="flex items-start sm:items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={fireCelebrationEffect}
                title="称号祝賀アニメーションを再生"
                className="group relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#B83B2A] border-2 border-[#8C2A1C] text-[#FCF9F2] font-mincho font-bold text-3xl sm:text-4xl flex items-center justify-center shadow-lg shrink-0 cursor-pointer transition-transform hover:scale-105 active:scale-95"
              >
                <span key={stampAnimSeed} className="animate-wa-stamp inline-block">
                  {rankInfo.sealText}
                </span>
                <UmeBlossomSvg
                  className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume"
                  petalColor="#D96B78"
                  centerColor="#FDE68A"
                />
              </button>

              <div className="space-y-1.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded bg-[#B83B2A] text-[#FCF9F2] text-[10px] font-bold tracking-wider">
                    現在の称号・第{rankInfo.level}位
                  </span>
                  <span className="text-[11px] font-mono text-[#6B635B]">
                    精進値 {rankInfo.score}
                  </span>
                </div>
                <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1F1B18] tracking-tight">
                  {rankInfo.title}
                </h2>
                <p className="text-xs sm:text-sm text-[#5C544B]">{rankInfo.subtitle}</p>
              </div>
            </div>

            {/* Learned Words + Combo Stats & Next Rank Progress */}
            <div className="w-full min-w-0 lg:w-[420px] space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#6B635B]">学習した語数</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-[#1E3F5A] tabular-nums">
                    {profile.totalWordsLearned}
                    <span className="text-[10px] font-normal ml-0.5">語</span>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#6B635B]">習得済み</div>
                  <div className="font-mono text-base sm:text-lg font-bold text-[#2F5D46] tabular-nums">
                    {masteredCount}
                    <span className="text-[10px] font-normal ml-0.5">語</span>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9]">
                  <div className="text-[10px] text-[#6B635B] flex items-center gap-1">
                    <Flame className="w-3 h-3 text-[#B83B2A]" />
                    <span>最高連鎖</span>
                  </div>
                  <div className="font-mono text-base sm:text-lg font-bold text-[#B83B2A] tabular-nums">
                    {gameStats.bestKarutaCombo}
                    <span className="text-[10px] font-normal ml-0.5">連勝</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5C544B] font-medium">{rankInfo.nextRequirement}</span>
                  <span className="font-mono font-bold text-[#B83B2A] tabular-nums">
                    {rankInfo.progressPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-[#E5DEC9] rounded-full overflow-hidden">
                  <div
                    style={{ width: `${rankInfo.progressPct}%` }}
                    className="h-full wa-season-progress-bar transition-all duration-700"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Rank Ladder Strip + Action Row */}
          <div className="mt-5 pt-4 border-t border-[#E5DEC9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {RANKS.map(r => {
                const reached = rankInfo.level >= r.level;
                const current = rankInfo.level === r.level;
                return (
                  <div
                    key={r.level}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-mincho flex items-center gap-1 whitespace-nowrap shrink-0 transition-all ${
                      current
                        ? 'bg-[#B83B2A] text-[#FCF9F2] border-[#8C2A1C] font-bold shadow-xs scale-105'
                        : reached
                        ? 'bg-[#FCF9F2] text-[#1F1B18] border-[#C6A463] font-semibold'
                        : 'bg-[#EFE8D8]/60 text-[#8C8378] border-[#DDD4C0]'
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
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FDF2F0] hover:bg-[#FCE6E2] border border-[#B83B2A]/40 text-xs font-semibold text-[#8C2A1C] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5 text-[#B83B2A]" />
                <span>昇段演出</span>
              </button>
              <button
                type="button"
                onClick={onOpenHistory}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#FCF9F2] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-xs font-semibold text-[#1F1B18] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-[#B46914]" />
                <span>朱印帳・履歴</span>
              </button>
            </div>
          </div>
        </section>

        {/* ==================== 4. SEVEN-CHAPTER CASTLE SCROLL DIORAMA ==================== */}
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

        {/* ==================== 5. SIX FEATURE DESTINATIONS ==================== */}
        <section id="site-features" className="space-y-3 animate-wa-rise" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-[#B83B2A]" aria-hidden="true" />
              <h2 className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18]">
                各機能の案内（六つの稽古場）
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs">
              {hasCustomSheetUrl && onSyncSheet && (
                <button
                  type="button"
                  onClick={onSyncSheet}
                  disabled={isSyncingSheet}
                  className="flex items-center gap-1 text-[#2F5D46] hover:underline cursor-pointer"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                  <span>{isSyncingSheet ? '同期中' : `最新同期（${totalWords}語）`}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenSettings('display')}
                className="flex items-center gap-1 text-[#5C544B] hover:text-[#1F1B18] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>詳細設定</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[
              {
                num: '壱',
                title: '1/100秒 韻律タイマー',
                desc: '出題番号（No.）と秒数を設定して、制限時間バーと段階的な意味表示でテンポよく反復暗記する専用稽古台です。',
                action: '稽古台ページへ',
                accent: 'border-[#B83B2A]/35 hover:border-[#B83B2A]',
                badge: 'bg-[#B83B2A] text-[#FCF9F2]',
                onClick: onOpenConsole,
              },
              {
                num: '弐',
                title: '本格テスト（古→現・現→古）',
                desc: 'ゲーム演出なしの集中試験。古→現／現→古・四択マーク・記述筆記・一括採点答案で実力を測れます。',
                action: '確認テストを受ける',
                accent: 'border-[#1E3F5A]/35 hover:border-[#1E3F5A]',
                badge: 'bg-[#1E3F5A] text-[#FCF9F2]',
                onClick: onOpenTest,
              },
              {
                num: '参',
                title: '道場バトル・和風ゲーム',
                desc: '道場バトル・記述タイピング・古文文脈クイズ・かるた・60秒疾風・神経衰弱など10種の稽古から選べます。',
                action: 'ゲーム道場を開く',
                accent: 'border-[#B46914]/35 hover:border-[#B46914]',
                badge: 'bg-[#B46914] text-[#FCF9F2]',
                onClick: () => onStartDojo('select'),
              },
              {
                num: '肆',
                title: '情報量を選べる単語帳',
                desc: '詳細・標準・一覧の3段階表示切替、第1〜7章絞り込み、品詞色分け、赤シート暗記に対応。',
                action: '単語帳ページへ',
                accent: 'border-[#1E3F5A]/35 hover:border-[#1E3F5A]',
                badge: 'bg-[#1E3F5A] text-[#FCF9F2]',
                onClick: onOpenWordbook,
              },
              {
                num: '伍',
                title: '学習分析ダッシュボード',
                desc: '日々の学習語数推移や章別・品詞別の習得バランス、ゲームで間違えた苦手語をグラフで確認できます。',
                action: '学習分析ページへ',
                accent: 'border-[#2F5D46]/35 hover:border-[#2F5D46]',
                badge: 'bg-[#2F5D46] text-[#FCF9F2]',
                onClick: onOpenAnalytics,
              },
              {
                num: '陸',
                title: '助動詞 縦書き活用表＆道場',
                desc: '教科書風の縦書き活用一覧表（赤シート対応）で全28種の助動詞を一覧でき、意味・接続・活用・識別テストで定着できます。',
                action: '助動詞専用ページへ',
                accent: 'border-[#9E5B63]/45 hover:border-[#9E5B63]',
                badge: 'bg-[#9E5B63] text-[#FCF9F2]',
                onClick: onOpenJodoshi,
              },
            ].map(card => (
              <button
                key={card.num}
                type="button"
                onClick={card.onClick}
                className={`wa-card wa-card-interactive rounded-2xl p-5 text-left flex flex-col justify-between gap-4 border cursor-pointer ${card.accent}`}
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={`w-6 h-6 rounded-md font-mincho text-xs font-bold flex items-center justify-center shrink-0 ${card.badge}`}>
                      {card.num}
                    </span>
                    <h3 className="font-mincho font-bold text-sm sm:text-base text-[#1F1B18]">
                      {card.title}
                    </h3>
                  </div>
                  <p className="text-xs text-[#5C544B] leading-relaxed">{card.desc}</p>
                </div>
                <div className="flex items-center justify-end text-xs font-bold text-[#8C2A1C] gap-0.5 pt-2 border-t border-[#E5DEC9]/70">
                  <span>{card.action}</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Quick Secondary Action Links (History, Settings, Admin Editor) */}
        <section className="flex flex-wrap items-center justify-center gap-2.5 pt-1 animate-wa-rise" style={{ animationDelay: '160ms' }}>
          <button
            type="button"
            onClick={onOpenHistory}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1F1B18] flex items-center gap-2 cursor-pointer"
          >
            <Award className="w-4 h-4 text-[#B83B2A]" />
            <span>朱印帳・学習履歴を見る</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings('display')}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1F1B18] flex items-center gap-2 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-[#5C544B]" />
            <span>タイマー・表示設定</span>
          </button>

          <button
            type="button"
            onClick={onOpenAdmin}
            className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
              adminUnlocked
                ? 'border-[#B83B2A]/45 bg-[#FDF2F0] text-[#B83B2A]'
                : 'border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#5C544B]'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>{adminUnlocked ? '編集者専用ページ' : '管理者・編集者'}</span>
          </button>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-[#D4CBB8] bg-[#FCF9F2]/80 mt-4">
        <div className="w-full wagara-divider" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B635B]">
          <div className="hidden sm:flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">Space</kbd>
              <span>タイマー開始</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">W</kbd>
              <span>単語帳</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">H</kbd>
              <span>履歴</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">S</kbd>
              <span>設定</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <SiteLogo className="w-5 h-5" />
            <span className="text-[11px]">第1〜7章（No.1〜380）｜ ことのは時計 古文単語学習</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
