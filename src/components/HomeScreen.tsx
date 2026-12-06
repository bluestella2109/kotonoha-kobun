import React, { useMemo, useState, useEffect } from 'react';
import {
  Play,
  Settings,
  Clock,
  Eye,
  Volume2,
  VolumeX,
  RotateCw,
  Sparkles,
  User,
  AlertTriangle,
  ArrowRightLeft,
  Layers,
  Hash,
  Menu,
  X,
  BookOpen,
  History,
  Shield,
  Award,
  Zap,
  Grid2x2,
  BarChart3,
  ChevronRight,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, KOBUN_CHAPTERS } from '../types';
import { getUserProfile, formatDurationShort } from '../utils/history';
import { isAdminAuthenticated } from '../utils/admin';
import { getSiteLogoSrc, DEFAULT_LOGO_PATH } from '../utils/logo';
import { getMasteredWords } from '../utils/wordbook';
import {
  getDailyOmikujiWord,
  getGamificationStats,
  getJapaneseRank,
} from '../utils/gamification';
import { speakWord } from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { UmeBlossomSvg, KumoCloudSvg } from './JapaneseDecorations';
import { LearningDashboard } from './LearningDashboard';
import { DojoMode } from './PracticeDojoScreen';
import heroUmeTreeImg from '../assets/images/hero_ume_tree_1796548776759.jpg';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  onStart: () => void;
  onStartDojo: (mode: DojoMode) => void;
  onStartSelectedWords: (wordIds: number[]) => void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio') => void;
  onOpenHistory: () => void;
  onOpenNickname: () => void;
  onOpenWordbook: () => void;
  onOpenAdmin: () => void;
  onQuickIntervalChange: (sec: number) => void;
  onQuickRangeChange: (start: number, end: number) => void;
  onDisplayModeChange: (mode: ScreenDisplayMode) => void;
  onToggleSpeech: () => void;
  isSyncingSheet?: boolean;
  hasCustomSheetUrl?: boolean;
  onSyncSheet?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  words,
  onStart,
  onStartDojo,
  onStartSelectedWords,
  onOpenSettings,
  onOpenHistory,
  onOpenNickname,
  onOpenWordbook,
  onOpenAdmin,
  onQuickIntervalChange,
  onQuickRangeChange,
  onDisplayModeChange,
  onToggleSpeech,
  isSyncingSheet,
  hasCustomSheetUrl,
  onSyncSheet,
}) => {
  const [logoSrc, setLogoSrc] = useState<string>(() => getSiteLogoSrc());
  const [logoError, setLogoError] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [omikujiRevealed, setOmikujiRevealed] = useState(false);

  const [rangeStartInput, setRangeStartInput] = useState<string>(String(settings.rangeStart));
  const [rangeEndInput, setRangeEndInput] = useState<string>(String(settings.rangeEnd));
  const [rangePickerTab, setRangePickerTab] = useState<'chapter' | 'slice'>('chapter');

  useEffect(() => {
    setRangeStartInput(String(settings.rangeStart));
    setRangeEndInput(String(settings.rangeEnd));
  }, [settings.rangeStart, settings.rangeEnd]);

  useEffect(() => {
    const handleLogoUpdated = () => {
      setLogoError(false);
      setLogoSrc(getSiteLogoSrc());
    };
    window.addEventListener('kobuntimer:logo-updated', handleLogoUpdated);
    return () => window.removeEventListener('kobuntimer:logo-updated', handleLogoUpdated);
  }, []);

  const totalWords = words.length;
  const maxWordId = words.length > 0 ? Math.max(...words.map(w => w.id)) : 0;
  const maxAllowedId = Math.max(380, maxWordId);

  const rangeValidation = useMemo(() => {
    const rawStart = rangeStartInput.trim();
    const rawEnd = rangeEndInput.trim();

    if (!rawStart || !rawEnd) {
      return {
        isValid: false,
        error: '開始番号と終了番号の両方を入力してください。',
      };
    }

    const start = Number(rawStart);
    const end = Number(rawEnd);

    if (
      !Number.isFinite(start) ||
      !Number.isInteger(start) ||
      !Number.isFinite(end) ||
      !Number.isInteger(end)
    ) {
      return {
        isValid: false,
        error: '番号は半角の整数値で入力してください。',
      };
    }

    if (start < 1) {
      return {
        isValid: false,
        error: `開始番号（${start}）は 1 以上を指定してください。`,
        canClamp: true,
      };
    }

    if (end > maxAllowedId) {
      return {
        isValid: false,
        error: `終了番号（${end}）が最大番号（${maxAllowedId}）を超えています。1〜${maxAllowedId}の範囲で指定してください。`,
        canClamp: true,
      };
    }

    if (start > end) {
      return {
        isValid: false,
        error: `開始番号（No.${start}）が終了番号（No.${end}）より大きくなっています。`,
        canSwap: true,
      };
    }

    return {
      isValid: true,
      error: null,
      startNum: start,
      endNum: end,
    };
  }, [rangeStartInput, rangeEndInput, maxAllowedId]);

  const matchedWordsInRange = useMemo(() => {
    if (
      !rangeValidation.isValid ||
      rangeValidation.startNum === undefined ||
      rangeValidation.endNum === undefined
    ) {
      return 0;
    }
    return words.filter(
      w => w.id >= rangeValidation.startNum! && w.id <= rangeValidation.endNum!
    ).length;
  }, [words, rangeValidation]);

  const totalSec = matchedWordsInRange * (settings.intervalSeconds + settings.cooldownSeconds);
  const estMin = Math.floor(totalSec / 60);
  const estSec = Math.round(totalSec % 60);

  const profile = useMemo(() => getUserProfile(), []);
  const masteredCount = useMemo(() => getMasteredWords().size, []);
  const gameStats = useMemo(() => getGamificationStats(), []);
  const rankInfo = useMemo(
    () =>
      getJapaneseRank(
        masteredCount,
        profile.totalStudySeconds,
        profile.streakDays,
        gameStats.bestKarutaCombo
      ),
    [masteredCount, profile.totalStudySeconds, profile.streakDays, gameStats.bestKarutaCombo]
  );

  const dailyWord = useMemo(() => getDailyOmikujiWord(words), [words]);
  const adminUnlocked = isAdminAuthenticated();

  const chapterCounts = useMemo(() => {
    return KOBUN_CHAPTERS.map(ch => ({
      ...ch,
      count: words.filter(w => w.id >= ch.start && w.id <= ch.end).length,
    }));
  }, [words]);

  const quickSlices = useMemo(() => {
    const slices: Array<{ label: string; s: number; e: number }> = [
      { label: '1〜20', s: 1, e: 20 },
      { label: '1〜46', s: 1, e: 46 },
      { label: '1〜100', s: 1, e: 100 },
      { label: '1〜200', s: 1, e: 200 },
      { label: '全380語', s: 1, e: maxAllowedId },
    ];
    if (maxWordId > 0) {
      slices.unshift({ label: `収録(${maxWordId}迄)`, s: 1, e: maxWordId });
    }
    return slices;
  }, [maxWordId, maxAllowedId]);

  const handleStartInputChange = (val: string) => {
    setRangeStartInput(val);
    const parsedStart = Number(val.trim());
    const parsedEnd = Number(rangeEndInput.trim());
    if (
      val.trim() !== '' &&
      Number.isInteger(parsedStart) &&
      Number.isInteger(parsedEnd) &&
      parsedStart >= 1 &&
      parsedEnd <= maxAllowedId &&
      parsedStart <= parsedEnd
    ) {
      onQuickRangeChange(parsedStart, parsedEnd);
    }
  };

  const handleEndInputChange = (val: string) => {
    setRangeEndInput(val);
    const parsedStart = Number(rangeStartInput.trim());
    const parsedEnd = Number(val.trim());
    if (
      val.trim() !== '' &&
      Number.isInteger(parsedStart) &&
      Number.isInteger(parsedEnd) &&
      parsedStart >= 1 &&
      parsedEnd <= maxAllowedId &&
      parsedStart <= parsedEnd
    ) {
      onQuickRangeChange(parsedStart, parsedEnd);
    }
  };

  const handleSwapRange = () => {
    const s = rangeEndInput.trim();
    const e = rangeStartInput.trim();
    setRangeStartInput(s);
    setRangeEndInput(e);
    const ns = parseInt(s, 10);
    const ne = parseInt(e, 10);
    if (Number.isFinite(ns) && Number.isFinite(ne) && ns >= 1 && ne <= maxAllowedId && ns <= ne) {
      onQuickRangeChange(ns, ne);
    }
  };

  const handleClampRange = () => {
    const rawS = parseInt(rangeStartInput, 10);
    const rawE = parseInt(rangeEndInput, 10);
    const s = Math.max(1, Math.min(maxAllowedId, Number.isFinite(rawS) ? rawS : 1));
    const e = Math.max(s, Math.min(maxAllowedId, Number.isFinite(rawE) ? rawE : maxAllowedId));
    setRangeStartInput(String(s));
    setRangeEndInput(String(e));
    onQuickRangeChange(s, e);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const canStartStudy = rangeValidation.isValid && matchedWordsInRange > 0;

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col justify-between select-none relative z-10">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-[#D4CBB8] bg-[#FCF9F2]/92 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
          {/* Zone 1: Logo & Wordmark */}
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            {!logoError ? (
              <img
                src={logoSrc || DEFAULT_LOGO_PATH}
                alt="ことのは時計ロゴ"
                onError={() => setLogoError(true)}
                className="w-8 h-8 rounded-md object-cover border border-[#D4CBB8] shadow-xs bg-[#F5F0E6]"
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

          {/* Zone 2: Desktop Navigation (lg+) */}
          <nav className="hidden lg:flex items-center gap-4 text-sm font-medium text-[#5C544B]">
            <button
              onClick={() => scrollToSection('study-console')}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
            >
              <Clock className="w-3.5 h-3.5 text-[#1E3F5A]" />
              <span>稽古台</span>
            </button>
            <button
              onClick={onOpenWordbook}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
              title="古文単語帳一覧・単語選択 (W)"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>単語帳</span>
            </button>
            <button
              onClick={() => onStartDojo('quiz')}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
              title="4種の単語ゲーム道場"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#B83B2A]" />
              <span>ゲーム道場</span>
            </button>
            <button
              onClick={() => scrollToSection('learning-dashboard')}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#2F5D46]" />
              <span>学習分析</span>
            </button>
            <button
              onClick={onOpenHistory}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
              title="学習履歴・朱印帳 (H)"
            >
              <History className="w-3.5 h-3.5" />
              <span>朱印帳</span>
            </button>
            <button
              onClick={() => onOpenSettings('display')}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1"
              title="詳細設定 (S)"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>設定</span>
            </button>
            <button
              onClick={onOpenAdmin}
              className={`hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 ${
                adminUnlocked ? 'text-[#B83B2A] font-semibold' : 'hover:text-[#1F1B18]'
              }`}
              title="編集者ページ (A)"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{adminUnlocked ? '編集ページ' : '管理者'}</span>
            </button>
          </nav>

          {/* Zone 3: Compact Mobile Icons + Hamburger */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>

            <button
              onClick={onOpenWordbook}
              className="lg:hidden min-h-[40px] min-w-[40px] p-2 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center justify-center cursor-pointer"
              title="単語帳一覧"
              aria-label="単語帳一覧"
            >
              <BookOpen className="w-4 h-4 text-[#1E3F5A]" />
            </button>

            <button
              onClick={onOpenHistory}
              className="lg:hidden min-h-[40px] min-w-[40px] p-2 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center justify-center cursor-pointer"
              title="履歴・朱印帳"
              aria-label="履歴・朱印帳"
            >
              <Award className="w-4 h-4 text-[#B83B2A]" />
            </button>

            <button
              onClick={onOpenNickname}
              className="min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-medium text-[#1F1B18] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="雅号の登録・変更 (N)"
            >
              <User className="w-3.5 h-3.5 text-[#5C544B]" />
              <span className="hidden sm:inline max-w-[84px] truncate">
                {profile.nickname || '雅号登録'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] p-2 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center justify-center cursor-pointer"
              aria-label="メニューを開く"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile / iPad Slide-Over Hamburger Menu Drawer */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end bg-[#1A1614]/55 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setIsMobileMenuOpen(false)} aria-hidden="true" />
          <nav
            className="w-72 max-w-[85vw] h-full bg-[#FCF9F2] border-l border-[#D4CBB8] shadow-2xl flex flex-col justify-between p-5 animate-wa-rise overflow-y-auto"
            aria-label="モバイルメニュー"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
                <div className="flex items-center gap-2">
                  <UmeBlossomSvg className="w-5 h-5 animate-wa-ume" />
                  <span className="font-mincho font-bold text-base text-[#1F1B18]">お品書き</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="min-h-[40px] min-w-[40px] rounded-lg hover:bg-[#EFE8D8] flex items-center justify-center cursor-pointer"
                  aria-label="メニューを閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5">
                {[
                  { label: 'タイマー稽古台へ', icon: Clock, onClick: () => scrollToSection('study-console') },
                  { label: '古文単語帳一覧', icon: BookOpen, onClick: onOpenWordbook },
                  { label: 'かるた四択道場', icon: Sparkles, onClick: () => onStartDojo('quiz') },
                  { label: '60秒疾風アタック', icon: Zap, onClick: () => onStartDojo('timeattack') },
                  { label: '古文神経衰弱（札合）', icon: Grid2x2, onClick: () => onStartDojo('memory') },
                  { label: 'めくり札暗記', icon: Layers, onClick: () => onStartDojo('flashcard') },
                  { label: '学習分析ダッシュボード', icon: BarChart3, onClick: () => scrollToSection('learning-dashboard') },
                  { label: '学習履歴・朱印帳', icon: Award, onClick: onOpenHistory },
                  { label: '詳細設定（時間・表示・音声）', icon: Settings, onClick: () => onOpenSettings('display') },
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
                        setIsMobileMenuOpen(false);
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

              <div className="pt-2">
                <PWAInstallButton />
              </div>
            </div>

            <div className="pt-3 mt-4 border-t border-[#E5DEC9] text-[11px] text-[#6B635B] font-mincho text-center">
              段位：{rankInfo.title}
            </div>
          </nav>
        </div>
      )}

      {/* Main Editorial Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7 flex flex-col gap-6 sm:gap-8">
        {/* Optional System Notice Banner */}
        {settings.systemNotice && (
          <div className="w-full bg-[#FCF9F2] border border-[#B83B2A]/35 rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#8C2A1C] animate-wa-rise">
            <Sparkles className="w-3.5 h-3.5 text-[#B83B2A] shrink-0" />
            <span className="font-medium">{settings.systemNotice}</span>
          </div>
        )}

        {/* ==================== 1. LUXURIOUS GIANT UME TREE HERO ==================== */}
        <section
          aria-label="ことのは時計のご案内"
          className="relative rounded-3xl overflow-hidden border border-[#C6A463]/55 bg-gradient-to-br from-[#FCF9F2] via-[#F7EFE0] to-[#EFE2CA] shadow-[0_14px_40px_-14px_rgba(31,27,24,0.16)] animate-wa-rise"
        >
          {/* Giant Ume Tree Artwork Backdrop */}
          {!heroImgError && (
            <img
              src={heroUmeTreeImg}
              alt="満開の紅梅の大木と金箔の雲が描かれた和風背景"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="absolute inset-0 w-full h-full object-cover object-right opacity-95 select-none pointer-events-none"
            />
          )}

          {/* Readability Scrim (Left opaque Ivory fading gently so giant Ume tree glows cleanly on right) */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#FCF9F2]/96 via-[#FCF9F2]/86 sm:via-[#FCF9F2]/78 to-[#FCF9F2]/18 pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#FCF9F2]/85 via-transparent to-transparent sm:hidden pointer-events-none"
            aria-hidden="true"
          />

          {/* Animated Swaying Ume Blossoms & Gold Clouds Overlay on the Tree Side */}
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden="true"
          >
            <div className="animate-ume-tree-sway absolute top-5 right-6 sm:top-8 sm:right-14 opacity-90">
              <UmeBlossomSvg className="w-9 h-9 sm:w-12 sm:h-12" petalColor="#B83B2A" centerColor="#FDE68A" />
            </div>
            <div
              className="animate-ume-tree-sway absolute top-24 right-20 sm:top-28 sm:right-36 opacity-80"
              style={{ animationDelay: '1.2s' }}
            >
              <UmeBlossomSvg className="w-6 h-6 sm:w-8 sm:h-8" petalColor="#D96B78" centerColor="#FEF3C7" />
            </div>
            <div
              className="hidden sm:block animate-ume-tree-sway absolute bottom-10 right-12 opacity-85"
              style={{ animationDelay: '2.4s' }}
            >
              <UmeBlossomSvg className="w-10 h-10" petalColor="#E38D98" centerColor="#FDE68A" />
            </div>
            <div className="hidden md:block absolute bottom-4 right-32 opacity-65 animate-wa-cloud">
              <KumoCloudSvg className="w-44 h-16" color="#B46914" />
            </div>
          </div>

          {/* Editorial Inner Gold Hairline Frame */}
          <div
            className="pointer-events-none absolute inset-2.5 sm:inset-3.5 rounded-2xl border border-[#C6A463]/35"
            aria-hidden="true"
          />

          {/* Hero Foreground Copy & Actions */}
          <div className="relative z-10 px-6 py-8 sm:px-10 sm:py-12 lg:px-12 lg:py-14 max-w-2xl space-y-5">
            <div className="flex items-center gap-2 text-xs font-mincho font-bold tracking-[0.22em] text-[#8C2A1C]">
              <UmeBlossomSvg className="w-5 h-5 animate-wa-ume" petalColor="#B83B2A" />
              <span>古文単語三百八十語 ｜ 韻律と遊学の庭園</span>
            </div>

            <h1 className="font-mincho text-[clamp(1.9rem,3.8vw,3.1rem)] font-bold text-[#1F1B18] leading-[1.18] tracking-tight [text-wrap:balance]">
              梅香る、
              <br className="sm:hidden" />
              古文単語の稽古場。
            </h1>

            <p className="text-xs sm:text-sm lg:text-[15px] text-[#3F3831] leading-relaxed font-medium max-w-xl">
              「ことのは時計」は、1/100秒単位のリズムタイマーと4種の和風ゲームで古文単語全380語を楽しく極める学習サイトです。スプレッドシートと常時連動する単語帳や、学習推移と苦手傾向を映す分析ボードから今すぐ稽古を始められます。
            </p>

            {/* Primary + Quick Destination Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => scrollToSection('study-console')}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-sm font-bold flex items-center gap-2 shadow-md cursor-pointer transition-transform active:scale-[0.98]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span className="font-mincho tracking-wider">稽古を始める</span>
              </button>

              <button
                type="button"
                onClick={onOpenWordbook}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#F5F0E6] border border-[#C6A463]/70 text-[#1F1B18] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <BookOpen className="w-4 h-4 text-[#1E3F5A]" />
                <span>単語帳を見る</span>
              </button>

              <button
                type="button"
                onClick={() => onStartDojo('timeattack')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#F5F0E6] border border-[#C6A463]/70 text-[#1F1B18] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Zap className="w-4 h-4 text-[#B46914]" />
                <span>ゲーム道場</span>
              </button>

              <button
                type="button"
                onClick={() => scrollToSection('learning-dashboard')}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FCF9F2]/95 hover:bg-[#F5F0E6] border border-[#C6A463]/70 text-[#1F1B18] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <BarChart3 className="w-4 h-4 text-[#2F5D46]" />
                <span>学習分析</span>
              </button>
            </div>

            {/* Quiet Status Summary Line inside Hero */}
            <div className="pt-2 border-t border-[#D4CBB8]/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C544B]">
              <button
                type="button"
                onClick={onOpenHistory}
                className="inline-flex items-center gap-1.5 font-mincho font-bold text-[#8C2A1C] hover:underline cursor-pointer"
              >
                <span className="w-5 h-5 rounded bg-[#B83B2A] text-[#FCF9F2] text-[10px] flex items-center justify-center">
                  {rankInfo.sealText}
                </span>
                <span>{rankInfo.title}</span>
              </button>
              <span aria-hidden="true" className="text-[#B8AFA0]">｜</span>
              <span>
                収録 <strong className="font-mono text-[#1F1B18] tabular-nums">{totalWords}</strong>語
              </span>
              <span aria-hidden="true" className="text-[#B8AFA0]">｜</span>
              <span>
                習得 <strong className="font-mono text-[#2F5D46] tabular-nums">{masteredCount}</strong>語
              </span>
              <span aria-hidden="true" className="text-[#B8AFA0]">｜</span>
              <span>
                連続 <strong className="font-mono text-[#B83B2A] tabular-nums">{profile.streakDays}</strong>日
              </span>
            </div>
          </div>
        </section>

        {/* ==================== 2. SITE FEATURES EXPLANATION BENTO ==================== */}
        <section id="site-features" className="space-y-3 animate-wa-rise" style={{ animationDelay: '70ms' }}>
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-5 rounded-full bg-[#B83B2A]" aria-hidden="true" />
              <h2 className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18]">
                このサイトでできること（四つの柱）
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <button
                onClick={onToggleSpeech}
                className="flex items-center gap-1 text-[#1E3F5A] hover:underline cursor-pointer"
              >
                {settings.speechEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-[#8C8378]" />
                )}
                <span>音声: {settings.speechEnabled ? '入' : '切'}</span>
              </button>
              {hasCustomSheetUrl && onSyncSheet && (
                <button
                  onClick={onSyncSheet}
                  disabled={isSyncingSheet}
                  className="flex items-center gap-1 text-[#2F5D46] hover:underline cursor-pointer"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                  <span>{isSyncingSheet ? '同期中' : '最新同期'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                num: '壱',
                title: '1/100秒 韻律タイマー',
                desc: '制限時間バーと自動音声でテンポ良く暗記。単語付き・番号のみの切替にも対応。',
                action: '稽古台へ',
                accent: 'border-[#B83B2A]/35 hover:border-[#B83B2A]',
                badge: 'bg-[#B83B2A] text-[#FCF9F2]',
                onClick: () => scrollToSection('study-console'),
              },
              {
                num: '弐',
                title: '四種の和風単語ゲーム',
                desc: 'かるた四択・60秒疾風タイムアタック・古文神経衰弱・めくり札で楽しく定着。',
                action: '道場を開く',
                accent: 'border-[#B46914]/35 hover:border-[#B46914]',
                badge: 'bg-[#B46914] text-[#FCF9F2]',
                onClick: () => onStartDojo('quiz'),
              },
              {
                num: '参',
                title: '情報量を選べる単語帳',
                desc: '詳細・簡潔・帳面一望の3段階表示切替。品詞色分けと赤シートで自在に復習。',
                action: '単語帳へ',
                accent: 'border-[#1E3F5A]/35 hover:border-[#1E3F5A]',
                badge: 'bg-[#1E3F5A] text-[#FCF9F2]',
                onClick: onOpenWordbook,
              },
              {
                num: '肆',
                title: '自動同期＆学習分析',
                desc: 'Googleシートとリアルタイム連動。学習語数の推移や苦手語をグラフで即把握。',
                action: '分析を見る',
                accent: 'border-[#2F5D46]/35 hover:border-[#2F5D46]',
                badge: 'bg-[#2F5D46] text-[#FCF9F2]',
                onClick: () => scrollToSection('learning-dashboard'),
              },
            ].map(card => (
              <button
                key={card.num}
                type="button"
                onClick={card.onClick}
                className={`wa-card rounded-2xl p-4 text-left flex flex-col justify-between gap-3 border transition-all hover:-translate-y-0.5 cursor-pointer ${card.accent}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className={`w-6 h-6 rounded-md font-mincho text-xs font-bold flex items-center justify-center shrink-0 ${card.badge}`}>
                      {card.num}
                    </span>
                    <h3 className="font-mincho font-bold text-sm text-[#1F1B18]">{card.title}</h3>
                  </div>
                  <p className="text-[11px] sm:text-xs text-[#5C544B] leading-relaxed">{card.desc}</p>
                </div>
                <div className="flex items-center justify-end text-[11px] font-bold text-[#8C2A1C] gap-0.5">
                  <span>{card.action}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ==================== 3. INTERACTIVE STUDY CONSOLE ==================== */}
        <div
          id="study-console"
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-stretch scroll-mt-20"
        >
          {/* Left Zone: Urushi & Washi Timepiece + 4 Game Modes */}
          <section className="lg:col-span-7 wa-card rounded-2xl p-4 sm:p-7 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-mincho text-[#8C2A1C] tracking-widest mb-1">
                  <UmeBlossomSvg className="w-4 h-4 animate-wa-ume" />
                  <span>古典の響きと韻律を刻む</span>
                </div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18] tracking-tight">
                  古文単語 韻律時計
                </h2>
                <p className="text-xs sm:text-sm text-[#5C544B] mt-1 leading-relaxed">
                  持ち時間と表示形式を整えてタイマー稽古、または4種の道場へ。
                </p>
              </div>
              <div
                className="hidden sm:flex writing-vertical text-[11px] font-mincho tracking-[0.35em] text-[#8C8378] border-l border-[#E5DEC9] pl-3 py-1 select-none"
                aria-hidden="true"
              >
                和敬清寂
              </div>
            </div>

            {/* Display Mode Segmented Control */}
            <div className="space-y-2">
              <div className="flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-xl border border-[#DDD4C0]">
                <button
                  onClick={() => onDisplayModeChange('word_and_timer')}
                  className={`flex-1 min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    settings.displayMode === 'word_and_timer'
                      ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs border border-[#D4CBB8]'
                      : 'text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  <Eye className="w-4 h-4 shrink-0" />
                  <span>単語付き表示</span>
                </button>
                <button
                  onClick={() => onDisplayModeChange('timer_only')}
                  className={`flex-1 min-h-[42px] flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    settings.displayMode === 'timer_only'
                      ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs border border-[#D4CBB8]'
                      : 'text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>番号タイマー</span>
                </button>
              </div>
              <p className="text-[11px] sm:text-xs text-[#6B635B]">
                {settings.displayMode === 'word_and_timer'
                  ? '画面に「単語・漢字・品詞・活用・番号付き意味・派生語」とタイマーを表示し、日本語で発声します。'
                  : '画面にはタイマーと単語番号のみを表示します（お手元の紙の単語帳を使う学習向け）。'}
              </p>
            </div>

            {/* Urushi Digital Timepiece Window */}
            <div className="urushi-surface border border-[#2F2824] rounded-xl p-5 sm:p-7 flex flex-col items-center justify-center shadow-inner relative">
              <div className="text-[11px] font-mincho text-[#C2B8A3] tracking-[0.25em] mb-1.5">
                一語あたりの持ち時間
              </div>
              <div className="relative inline-flex items-center justify-center font-7seg select-none my-1 px-3 py-1">
                <span className="text-[#2D2622] font-bold text-5xl sm:text-6xl lg:text-7xl italic tracking-wider select-none pointer-events-none">
                  88.88
                </span>
                <span className="absolute inset-0 flex items-center justify-center font-bold text-5xl sm:text-6xl lg:text-7xl italic tracking-wider text-[#FCF9F2] digital-glow-white">
                  {settings.intervalSeconds < 10
                    ? `0${settings.intervalSeconds.toFixed(2)}`
                    : settings.intervalSeconds.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#B5AA96] mt-2 font-mono tabular-nums">
                <span>切替間合い {settings.cooldownSeconds.toFixed(1)}秒</span>
                <span aria-hidden="true">｜</span>
                <span>自動送り</span>
              </div>
            </div>

            {/* Quick Interval Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#5C544B]">
                <span>持ち時間の選択（{settings.unrestrictedTimeRange ? '0.5秒〜60秒' : '5秒〜20秒'}）</span>
                <span className="font-mono tabular-nums text-[#1F1B18] font-semibold">
                  {settings.intervalSeconds}秒
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {[5, 7, 10, 12, 15, 20].map(sec => (
                  <button
                    key={sec}
                    onClick={() => onQuickIntervalChange(sec)}
                    className={`min-h-[42px] py-2 px-2.5 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer border whitespace-nowrap ${
                      settings.intervalSeconds === sec
                        ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18] font-semibold'
                        : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B] hover:text-[#1F1B18] hover:border-[#B8AFA0]'
                    }`}
                  >
                    {sec}.0秒
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Interactive Game Launchers + Daily Omikuji */}
            <div className="pt-3 border-t border-[#E5DEC9] space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartDojo('quiz')}
                  disabled={words.length < 4}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#FDF2F0] hover:bg-[#FCE6E2] disabled:opacity-45 border border-[#B83B2A]/35 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#B83B2A] text-[#FCF9F2] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B18] truncate">かるた四択道場</div>
                    <div className="text-[10px] text-[#8C2A1C] truncate">連勝を狙って10問勝負</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onStartDojo('timeattack')}
                  disabled={words.length < 4}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#FEF8EC] hover:bg-[#FDEFD2] disabled:opacity-45 border border-[#B46914]/35 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#B46914] text-[#FCF9F2] flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B18] truncate">60秒疾風アタック</div>
                    <div className="text-[10px] text-[#92400E] truncate">連続ボーナスで高得点</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onStartDojo('memory')}
                  disabled={words.length < 2}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#EEF6F1] hover:bg-[#DFEEE5] disabled:opacity-45 border border-[#2F5D46]/35 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#2F5D46] text-[#FCF9F2] flex items-center justify-center shrink-0">
                    <Grid2x2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B18] truncate">古文神経衰弱（札合）</div>
                    <div className="text-[10px] text-[#2F5D46] truncate">古語と現代語訳を揃える</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onStartDojo('flashcard')}
                  disabled={words.length === 0}
                  className="min-h-[48px] px-3 py-2.5 rounded-xl bg-[#F0F4F8] hover:bg-[#E2EAF2] disabled:opacity-45 border border-[#1E3F5A]/30 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B18] truncate">めくり札暗記</div>
                    <div className="text-[10px] text-[#1E3F5A] truncate">札を裏返して記憶仕分け</div>
                  </div>
                </button>
              </div>

              {dailyWord && (
                <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-mincho font-bold text-[#8C2A1C]">
                      <span>今日の一語</span>
                      <span className="font-mono text-[#6B635B]">No.{dailyWord.id}</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      <span className="font-mincho font-bold text-sm text-[#1F1B18]">
                        {dailyWord.word}
                      </span>
                      {dailyWord.kanji && (
                        <span className="text-[11px] text-[#5C544B]">【{dailyWord.kanji}】</span>
                      )}
                      {(dailyWord.partOfSpeech || dailyWord.conjugation) && (
                        <PartOfSpeechBadge
                          partOfSpeech={dailyWord.partOfSpeech}
                          conjugation={dailyWord.conjugation}
                          size="sm"
                        />
                      )}
                    </div>
                    {omikujiRevealed && (
                      <div className="mt-1.5 pt-1.5 border-t border-[#E5DEC9]">
                        <MeaningDisplay
                          meaning={dailyWord.meaning}
                          meanings={dailyWord.meanings}
                          compact
                        />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakWord(dailyWord.word, dailyWord.reading || dailyWord.word)}
                      className="min-h-[36px] min-w-[36px] rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] text-[#1E3F5A] flex items-center justify-center cursor-pointer"
                      title="音声再生"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOmikujiRevealed(r => !r)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[11px] font-semibold text-[#1F1B18] cursor-pointer whitespace-nowrap"
                    >
                      {omikujiRevealed ? '隠す' : '意味を見る'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Right Zone: Direct Range Input (with Contradiction Validation) + 7 Chapters */}
          <section className="lg:col-span-5 wa-card rounded-2xl p-4 sm:p-7 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              {/* Direct Number Input Bar */}
              <div className="pb-4 border-b border-[#E5DEC9] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-mincho font-semibold text-[#5C544B]">
                    出題範囲（番号直接入力）
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#5C544B]">
                    {rangeValidation.isValid
                      ? `${matchedWordsInRange}語 · 約${estMin}分${estSec}秒`
                      : '入力要確認'}
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div
                    className={`flex items-center gap-1.5 bg-[#F5F0E6] border rounded-lg px-2.5 h-11 transition-colors ${
                      !rangeValidation.isValid
                        ? 'border-[#B83B2A] ring-1 ring-[#B83B2A]/25'
                        : 'border-[#CFC5B0] focus-within:border-[#1E3F5A]'
                    }`}
                  >
                    <span className="text-[11px] font-mono text-[#6B635B] shrink-0">No.</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="開始番号"
                      value={rangeStartInput}
                      onChange={e => handleStartInputChange(e.target.value)}
                      className="w-full bg-transparent text-[#1F1B18] font-mono font-bold text-sm outline-none tabular-nums"
                    />
                  </div>

                  <span className="text-xs font-bold text-[#6B635B]">〜</span>

                  <div
                    className={`flex items-center gap-1.5 bg-[#F5F0E6] border rounded-lg px-2.5 h-11 transition-colors ${
                      !rangeValidation.isValid
                        ? 'border-[#B83B2A] ring-1 ring-[#B83B2A]/25'
                        : 'border-[#CFC5B0] focus-within:border-[#1E3F5A]'
                    }`}
                  >
                    <span className="text-[11px] font-mono text-[#6B635B] shrink-0">No.</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="終了番号"
                      value={rangeEndInput}
                      onChange={e => handleEndInputChange(e.target.value)}
                      className="w-full bg-transparent text-[#1F1B18] font-mono font-bold text-sm outline-none tabular-nums"
                    />
                  </div>
                </div>

                {/* Contradiction Alert */}
                {!rangeValidation.isValid && (
                  <div className="p-3 rounded-lg bg-[#FDF2F0] border border-[#B83B2A]/40 text-[#8C2A1C] text-[11px] space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-[#B83B2A] shrink-0 mt-0.5" />
                      <span className="leading-snug">{rangeValidation.error}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {rangeValidation.canSwap && (
                        <button
                          type="button"
                          onClick={handleSwapRange}
                          className="min-h-[34px] px-2.5 py-1 rounded bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          <span>開始と終了を入替</span>
                        </button>
                      )}
                      {rangeValidation.canClamp && (
                        <button
                          type="button"
                          onClick={handleClampRange}
                          className="min-h-[34px] px-2.5 py-1 rounded bg-[#1F1B18] text-[#FCF9F2] font-semibold cursor-pointer"
                        >
                          1〜{maxAllowedId}の範囲に補正
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {rangeValidation.isValid && matchedWordsInRange === 0 && (
                  <div className="p-2.5 rounded-lg bg-[#F5F0E6] border border-[#DDD4C0] text-[11px] text-[#5C544B]">
                    この範囲には現在まだ単語が登録されていません（収録: {totalWords > 0 ? `No.1〜${maxWordId}` : '0語'}）。
                  </div>
                )}
              </div>

              {/* Chapters vs Slices */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0]">
                    <button
                      type="button"
                      onClick={() => setRangePickerTab('chapter')}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                        rangePickerTab === 'chapter'
                          ? 'bg-[#FCF9F2] text-[#1F1B18] font-semibold shadow-xs'
                          : 'text-[#5C544B] hover:text-[#1F1B18]'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>章別（全7章）</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRangePickerTab('slice')}
                      className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                        rangePickerTab === 'slice'
                          ? 'bg-[#FCF9F2] text-[#1F1B18] font-semibold shadow-xs'
                          : 'text-[#5C544B] hover:text-[#1F1B18]'
                      }`}
                    >
                      <Hash className="w-3.5 h-3.5" />
                      <span>区切り</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSettings('range')}
                    className="text-[11px] text-[#1E3F5A] hover:underline cursor-pointer font-medium"
                  >
                    詳細設定へ →
                  </button>
                </div>

                {rangePickerTab === 'chapter' ? (
                  <div className="grid grid-cols-2 gap-2">
                    {chapterCounts.map(ch => {
                      const isSelected = settings.rangeStart === ch.start && settings.rangeEnd === ch.end;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            setRangeStartInput(String(ch.start));
                            setRangeEndInput(String(ch.end));
                            onQuickRangeChange(ch.start, ch.end);
                          }}
                          className={`min-h-[44px] px-3 py-2 rounded-lg text-left transition-colors border cursor-pointer flex items-center justify-between gap-1.5 ${
                            ch.id === 'ch7' ? 'col-span-2' : ''
                          } ${
                            isSelected
                              ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                              : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#1F1B18] hover:border-[#B8AFA0]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mincho text-xs font-bold shrink-0">{ch.shortName}</span>
                            <span className={`text-[10px] font-mono tabular-nums ${isSelected ? 'text-[#CBD5E1]' : 'text-[#6B635B]'}`}>
                              {ch.start}〜{ch.end}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-mono tabular-nums shrink-0 ${
                              isSelected
                                ? 'text-[#E2E8F0]'
                                : ch.count > 0
                                ? 'text-[#2F5D46] font-semibold'
                                : 'text-[#9E9382]'
                            }`}
                          >
                            {ch.count}語
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {quickSlices.map(sec => {
                      const isSelected = settings.rangeStart === sec.s && settings.rangeEnd === sec.e;
                      return (
                        <button
                          key={sec.label}
                          type="button"
                          onClick={() => {
                            setRangeStartInput(String(sec.s));
                            setRangeEndInput(String(sec.e));
                            onQuickRangeChange(sec.s, sec.e);
                          }}
                          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors border whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18] font-semibold'
                              : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B] hover:text-[#1F1B18] hover:border-[#B8AFA0]'
                          }`}
                        >
                          {sec.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Primary Actions */}
            <div className="pt-4 border-t border-[#E5DEC9] space-y-2.5">
              <button
                onClick={onStart}
                disabled={!canStartStudy}
                className="w-full min-h-[52px] py-3.5 px-6 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 disabled:pointer-events-none text-[#FCF9F2] font-bold text-base flex items-center justify-center gap-3 transition-colors shadow-sm cursor-pointer active:scale-[0.99]"
              >
                <Play className="w-5 h-5 fill-current" />
                <span className="font-mincho tracking-wider text-lg">
                  {!rangeValidation.isValid
                    ? '範囲を確認してください'
                    : matchedWordsInRange === 0
                    ? isSyncingSheet
                      ? 'シート読込中...'
                      : '該当範囲に単語なし'
                    : 'タイマー稽古を始める'}
                </span>
                <kbd className="hidden sm:inline-block text-[11px] bg-[#9E3021] text-[#FCF9F2] px-2 py-0.5 rounded font-mono font-normal">
                  Space
                </kbd>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={onOpenWordbook}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  単語帳・個別選択
                </button>
                <button
                  onClick={() => onOpenSettings('display')}
                  className="min-h-[44px] py-2.5 px-3 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Settings className="w-3.5 h-3.5 text-[#5C544B]" />
                  <span>詳細設定</span>
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* ==================== 4. RECHARTS LEARNING ANALYTICS DASHBOARD ==================== */}
        <LearningDashboard
          words={words}
          onStartFocusWords={onStartSelectedWords}
          onStartDojo={onStartDojo}
        />
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-[#D4CBB8] bg-[#FCF9F2]/80 mt-4">
        <div className="w-full wagara-divider" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6B635B]">
          <div className="hidden sm:flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">Space</kbd>
              <span>開始</span>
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
          <span className="text-[11px]">第1〜7章（No.1〜380）｜ ことのは時計 古文単語学習</span>
        </div>
      </footer>
    </div>
  );
};
