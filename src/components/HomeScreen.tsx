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
  FileSpreadsheet,
} from 'lucide-react';
import { TimerSettings, WordItem, ScreenDisplayMode, KOBUN_CHAPTERS } from '../types';
import { getUserProfile, formatDurationShort } from '../utils/history';
import { isAdminAuthenticated } from '../utils/admin';
import { getSiteLogoSrc, DEFAULT_LOGO_PATH } from '../utils/logo';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeScreenProps {
  settings: TimerSettings;
  words: WordItem[];
  onStart: () => void;
  onOpenSettings: (tab?: 'display' | 'time' | 'range' | 'audio' | 'data') => void;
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
  isGoogleAuthenticated?: boolean;
  hasEditSheetUrl?: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  settings,
  words,
  onStart,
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
  isGoogleAuthenticated,
  hasEditSheetUrl,
}) => {
  const [logoSrc, setLogoSrc] = useState<string>(() => getSiteLogoSrc());
  const [logoError, setLogoError] = useState(false);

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

  // Range contradiction check matching SettingsModal rules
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
    if (!rangeValidation.isValid || rangeValidation.startNum === undefined || rangeValidation.endNum === undefined) {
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

  const canStartStudy = rangeValidation.isValid && matchedWordsInRange > 0;

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col justify-between select-none">
      {/* Top Navigation Bar — clean 3-zone header with Site Logo & compact icon tools */}
      <header className="w-full border-b border-[#D4CBB8] bg-[#FCF9F2]/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Site Logo & Wordmark */}
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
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
            <span className="font-mincho text-lg sm:text-xl font-bold tracking-wider text-[#1F1B18] whitespace-nowrap shrink-0">
              ことのは時計
            </span>
          </div>

          {/* Zone 2: Clean Single-Line Text Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C544B]">
            <button
              onClick={onOpenWordbook}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="古文単語帳一覧・単語選択 (W)"
            >
              単語帳一覧
            </button>
            <button
              onClick={onOpenHistory}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="学習履歴・記録 (H)"
            >
              学習履歴
            </button>
            <button
              onClick={() => onOpenSettings('display')}
              className="hover:text-[#1F1B18] hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="設定 (S)"
            >
              詳細設定
            </button>
            <button
              onClick={onOpenAdmin}
              className={`hover:underline underline-offset-4 decoration-[#B83B2A] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                adminUnlocked ? 'text-[#B83B2A] font-semibold' : 'hover:text-[#1F1B18]'
              }`}
              title="管理者コンソール (A)"
            >
              {adminUnlocked ? '管理者 (解除中)' : '管理者'}
            </button>
          </nav>

          {/* Zone 3: Tidy Icon Toolbar + Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => onOpenSettings('data')}
              className={`p-2 rounded-lg border transition-colors cursor-pointer relative ${
                isGoogleAuthenticated && hasEditSheetUrl
                  ? 'border-[#2F5D46]/50 bg-[#ECFDF5] text-[#2F5D46]'
                  : 'border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#5C544B] hover:text-[#1F1B18]'
              }`}
              title={
                isGoogleAuthenticated && hasEditSheetUrl
                  ? 'Googleスプレッドシート双方向連携済み（クリックで設定）'
                  : 'Googleスプレッドシート連携・ロゴ設定'
              }
            >
              <FileSpreadsheet className="w-4 h-4" />
              {isGoogleAuthenticated && hasEditSheetUrl && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#2F5D46]" />
              )}
            </button>
            <button
              onClick={onOpenNickname}
              className="px-3.5 py-2 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-medium text-[#1F1B18] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="学習者名の登録・変更 (N)"
            >
              <User className="w-3.5 h-3.5 text-[#5C544B]" />
              <span className="max-w-[84px] truncate">
                {profile.nickname || '雅号登録'}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Quick Nav Row */}
        <div className="md:hidden border-t border-[#E5DEC9] px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto text-xs font-medium text-[#5C544B]">
          <button onClick={onOpenWordbook} className="py-1 px-2 hover:text-[#1F1B18] whitespace-nowrap shrink-0">
            単語帳一覧
          </button>
          <button onClick={onOpenHistory} className="py-1 px-2 hover:text-[#1F1B18] whitespace-nowrap shrink-0">
            学習履歴
          </button>
          <button onClick={() => onOpenSettings('display')} className="py-1 px-2 hover:text-[#1F1B18] whitespace-nowrap shrink-0">
            設定
          </button>
          <button onClick={onOpenAdmin} className="py-1 px-2 hover:text-[#1F1B18] whitespace-nowrap shrink-0">
            管理者
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-col justify-center gap-5">
        {/* Optional System Notice Banner */}
        {settings.systemNotice && (
          <div className="w-full bg-[#FCF9F2] border border-[#B83B2A]/35 rounded-xl px-4 py-2.5 flex items-center justify-center gap-2 text-xs text-[#8C2A1C]">
            <Sparkles className="w-3.5 h-3.5 text-[#B83B2A] shrink-0" />
            <span className="font-medium">{settings.systemNotice}</span>
          </div>
        )}

        {/* Quiet Inline Study Metadata Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b-2 border-double border-[#D4CBB8] text-xs text-[#5C544B]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              収録語数 <strong className="text-[#1F1B18] font-mono tabular-nums">{totalWords}</strong> 語
            </span>
            <span aria-hidden="true" className="text-[#B8AFA0]">｜</span>
            <button onClick={onOpenHistory} className="hover:text-[#1F1B18] transition-colors cursor-pointer">
              連続学習 <strong className="text-[#B83B2A] font-mono tabular-nums">{profile.streakDays}</strong> 日
            </button>
            <span aria-hidden="true" className="text-[#B8AFA0]">｜</span>
            <button onClick={onOpenHistory} className="hover:text-[#1F1B18] transition-colors cursor-pointer">
              本日の稽古 <strong className="text-[#1F1B18] font-mono tabular-nums">{formatDurationShort(profile.todayStudySeconds)}</strong>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onToggleSpeech}
              className="flex items-center gap-1.5 text-xs font-medium text-[#1E3F5A] hover:text-[#1F1B18] transition-colors cursor-pointer whitespace-nowrap"
              title="日本語読み上げ音声の切り替え"
            >
              {settings.speechEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#1E3F5A]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-[#8C8378]" />
              )}
              <span>読み上げ: {settings.speechEnabled ? '入' : '切'}</span>
            </button>

            {hasCustomSheetUrl && onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="flex items-center gap-1.5 text-xs font-medium text-[#2F5D46] hover:text-[#1F1B18] transition-colors cursor-pointer whitespace-nowrap"
                title="スプレッドシート最新読込"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span>{isSyncingSheet ? '同期中...' : '同期'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Two-Zone Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
          {/* Left Zone: Urushi & Washi Timepiece */}
          <section className="lg:col-span-7 wa-card rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mincho text-[#8C2A1C] tracking-widest mb-1">
                  古典の響きと韻律を刻む
                </div>
                <h1 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1F1B18] tracking-tight text-balance">
                  古文単語 韻律時計
                </h1>
                <p className="text-xs sm:text-sm text-[#5C544B] mt-1.5">
                  丸付き番号の意味・派生語や同音異義語・日本語音声で、スプレッドシートと双方向連携しながら学習。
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
              <div className="flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-lg border border-[#DDD4C0]">
                <button
                  onClick={() => onDisplayModeChange('word_and_timer')}
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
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
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    settings.displayMode === 'timer_only'
                      ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs border border-[#D4CBB8]'
                      : 'text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>タイマーのみ（番号）</span>
                </button>
              </div>
              <p className="text-xs text-[#6B635B]">
                {settings.displayMode === 'word_and_timer'
                  ? '画面に「単語・漢字・品詞・活用・番号付き意味・派生語」とタイマーを表示し、日本語で発声します。'
                  : '画面にはタイマーと単語番号のみを表示します（お手元の紙の単語帳を使う学習向け）。'}
              </p>
            </div>

            {/* Urushi Digital Timepiece Window */}
            <div className="urushi-surface border border-[#2F2824] rounded-xl p-6 sm:p-8 flex flex-col items-center justify-center shadow-inner relative">
              <div className="flex items-center gap-2 text-[11px] font-mincho text-[#C2B8A3] tracking-[0.25em] mb-2">
                <span>一語あたりの持ち時間</span>
              </div>
              <div className="relative inline-flex items-center justify-center font-7seg select-none my-1 px-4 py-1">
                <span className="text-[#2D2622] font-bold text-6xl sm:text-7xl italic tracking-wider select-none pointer-events-none">
                  88.88
                </span>
                <span className="absolute inset-0 flex items-center justify-center font-bold text-6xl sm:text-7xl italic tracking-wider text-[#FCF9F2] digital-glow-white">
                  {settings.intervalSeconds < 10 ? `0${settings.intervalSeconds.toFixed(2)}` : settings.intervalSeconds.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#B5AA96] mt-3 font-mono tabular-nums">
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
                    className={`py-2 px-3 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer border whitespace-nowrap ${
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
          </section>

          {/* Right Zone: Direct Range Input (with Contradiction Validation) + 7 Chapters */}
          <section className="lg:col-span-5 wa-card rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-5">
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
                    className={`flex items-center gap-1.5 bg-[#F5F0E6] border rounded-lg px-2.5 h-10 transition-colors ${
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
                    className={`flex items-center gap-1.5 bg-[#F5F0E6] border rounded-lg px-2.5 h-10 transition-colors ${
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

                {/* Contradiction Alert inside Home Range Card */}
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
                          className="px-2.5 py-1 rounded bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          <span>開始と終了を入替</span>
                        </button>
                      )}
                      {rangeValidation.canClamp && (
                        <button
                          type="button"
                          onClick={handleClampRange}
                          className="px-2.5 py-1 rounded bg-[#1F1B18] text-[#FCF9F2] font-semibold cursor-pointer"
                        >
                          1〜{maxAllowedId}の範囲に補正
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {rangeValidation.isValid && matchedWordsInRange === 0 && (
                  <div className="p-2.5 rounded-lg bg-[#F5F0E6] border border-[#DDD4C0] text-[11px] text-[#5C544B]">
                    この範囲には現在まだ単語が登録されていません（現在の収録: {totalWords > 0 ? `No.1〜${maxWordId}` : '0語'}）。
                  </div>
                )}
              </div>

              {/* Clean Segmented Switcher: Chapters (7 Chapters) vs Slices */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0]">
                    <button
                      type="button"
                      onClick={() => setRangePickerTab('chapter')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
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
                      className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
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
                          className={`px-3 py-2 rounded-lg text-left transition-colors border cursor-pointer flex items-center justify-between gap-1.5 ${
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
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums transition-colors border whitespace-nowrap cursor-pointer ${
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
                className="w-full py-3.5 px-6 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 disabled:pointer-events-none text-[#FCF9F2] font-bold text-base flex items-center justify-center gap-3 transition-colors shadow-sm cursor-pointer active:scale-[0.99]"
              >
                <Play className="w-5 h-5 fill-current" />
                <span className="font-mincho tracking-wider text-lg">
                  {!rangeValidation.isValid
                    ? '範囲を確認してください'
                    : matchedWordsInRange === 0
                    ? isSyncingSheet
                      ? 'シート読込中...'
                      : '該当範囲に単語なし'
                    : '稽古を始める'}
                </span>
                <kbd className="hidden sm:inline-block text-[11px] bg-[#9E3021] text-[#FCF9F2] px-2 py-0.5 rounded font-mono font-normal">
                  Space
                </kbd>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={onOpenWordbook}
                  className="py-2.5 px-3 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  単語帳・個別選択
                </button>
                <button
                  onClick={() => onOpenSettings('display')}
                  className="py-2.5 px-3 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Settings className="w-3.5 h-3.5 text-[#5C544B]" />
                  <span>設定を開く</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="w-full border-t border-[#D4CBB8] bg-[#FCF9F2]/75">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B635B]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">Space</kbd>
              <span>開始</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">W</kbd>
              <span>単語帳</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">H</kbd>
              <span>履歴</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">S</kbd>
              <span>設定</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 rounded bg-[#EFE8D8] border border-[#CFC5B0] text-[#1F1B18] font-mono">A</kbd>
              <span>管理者</span>
            </span>
          </div>
          <span>1/100秒精密タイマー ｜ 第1〜7章（No.1〜380）対応</span>
        </div>
      </footer>
    </div>
  );
};
