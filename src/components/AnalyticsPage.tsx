import React, { useState, useEffect } from 'react';
import { ArrowLeft, Award, BookOpen, Clock, Menu } from 'lucide-react';
import { WordItem } from '../types';
import { getSiteLogoSrc, DEFAULT_LOGO_PATH } from '../utils/logo';
import { LearningDashboard } from './LearningDashboard';
import { DojoMode } from './PracticeDojoScreen';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';

interface AnalyticsPageProps {
  words: WordItem[];
  onBackToHome: () => void;
  onStartFocusWords: (wordIds: number[]) => void;
  onStartTodayReview10: (target?: 'timer' | DojoMode) => void;
  onStartDojo: (mode: DojoMode) => void;
  onOpenConsole: () => void;
  onOpenHistory: () => void;
  onOpenWordbook: () => void;
  onToggleMenu?: () => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  words,
  onBackToHome,
  onStartFocusWords,
  onStartTodayReview10,
  onStartDojo,
  onOpenConsole,
  onOpenHistory,
  onOpenWordbook,
  onToggleMenu,
}) => {
  const [logoSrc, setLogoSrc] = useState<string>(() => getSiteLogoSrc());

  useEffect(() => {
    const updateLogo = () => setLogoSrc(getSiteLogoSrc());
    window.addEventListener('kobuntimer:logo-updated', updateLogo);
    return () => window.removeEventListener('kobuntimer:logo-updated', updateLogo);
  }, []);

  return (
    <div className="min-h-screen washi-canvas text-[var(--wa-ink)] flex flex-col select-none relative z-10">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/92 backdrop-blur-md px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onToggleMenu && (
              <button
                type="button"
                onClick={onToggleMenu}
                aria-label="メニューを開く"
                title="学習メニュー"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#211918] hover:bg-[#322624] text-[#F4EAE2] border border-[#C9AE82]/35 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <Menu className="w-4 h-4 text-[#D6B489]" />
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">ホーム</span>
            </button>
            <img
              src={logoSrc || DEFAULT_LOGO_PATH}
              alt="ことのは時計ロゴ"
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain bg-transparent shrink-0 drop-shadow-xs"
            />
            <div className="min-w-0">
              <div className="text-[10px] font-mincho tracking-[0.18em] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] hidden sm:block">
                学習記録と分析
              </div>
              <h1 className="font-mincho text-base sm:text-xl font-bold text-[var(--wa-ink)] truncate">
                学習記録・グラフ
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>
            <button
              type="button"
              onClick={onOpenHistory}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Award className="w-4 h-4 text-[var(--wa-season-accent)]" />
              <span className="hidden sm:inline">学習履歴</span>
            </button>
            <button
              type="button"
              onClick={onOpenWordbook}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[var(--wa-season-accent)]" />
              <span className="hidden sm:inline">単語帳</span>
            </button>
            <button
              type="button"
              onClick={onOpenConsole}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Clock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">タイマーへ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 pb-24 md:py-8 md:pb-8">
        <LearningDashboard
          words={words}
          onStartFocusWords={onStartFocusWords}
          onStartTodayReview10={onStartTodayReview10}
          onStartDojo={onStartDojo}
        />
      </main>
    </div>
  );
};
