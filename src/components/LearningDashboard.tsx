import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  AlertCircle,
  BookOpen,
  Flame,
  Play,
  Award,
  Sparkles,
  CalendarCheck,
  Clock,
  CalendarDays,
  Target,
} from 'lucide-react';
import { WordItem, KOBUN_CHAPTERS } from '../types';
import {
  getStoredSessions,
  getUserProfile,
  formatDurationShort,
  formatDurationHuman,
  getLast7DaysHeatmapData,
  DailyHeatmapDay,
} from '../utils/history';
import { getWordBookmarks, getMasteredWords } from '../utils/wordbook';
import { getGamificationStats } from '../utils/gamification';
import { getForgettingCurveSummary } from '../utils/forgettingCurve';
import { POS_LEGEND_ITEMS, getPartOfSpeechInfo } from '../utils/pos';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { UmeBlossomSvg } from './JapaneseDecorations';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../utils/meaning';
import { DojoMode } from './PracticeDojoScreen';

interface LearningDashboardProps {
  words: WordItem[];
  onStartFocusWords: (wordIds: number[]) => void;
  onStartTodayReview10: (target?: 'timer' | DojoMode) => void;
  onStartDojo: (mode: DojoMode) => void;
}

function buildDailyTrendData(daysCount: 7 | 14) {
  const sessions = getStoredSessions();
  const data: Array<{
    dateLabel: string;
    wordsCount: number;
    minutes: number;
  }> = [];

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${year}-${month}-${day}`;
    const label = `${Number(month)}/${Number(day)}`;

    const daySessions = sessions.filter(s => s.dateKey === key);
    const wordsCount = daySessions.reduce((acc, s) => acc + s.wordsCount, 0);
    const sec = daySessions.reduce((acc, s) => acc + s.durationSeconds, 0);

    data.push({
      dateLabel: label,
      wordsCount,
      minutes: Math.round((sec / 60) * 10) / 10,
    });
  }

  return data;
}

export const LearningDashboard: React.FC<LearningDashboardProps> = ({
  words,
  onStartFocusWords,
  onStartTodayReview10,
  onStartDojo,
}) => {
  const [trendRange, setTrendRange] = useState<7 | 14>(7);
  const [weakBreakdownMode, setWeakBreakdownMode] = useState<'chapter' | 'pos'>('chapter');
  const [heatmapFocusMode, setHeatmapFocusMode] = useState<'combined' | 'duration' | 'accuracy'>('combined');

  const sessions = useMemo(() => getStoredSessions(), [words]);
  const profile = useMemo(() => getUserProfile(), [words]);
  const bookmarks = useMemo(() => getWordBookmarks(), [words]);
  const mastered = useMemo(() => getMasteredWords(), [words]);
  const gameStats = useMemo(() => getGamificationStats(), [words]);
  const sevenDayHeatmap = useMemo(() => getLast7DaysHeatmapData(sessions), [sessions]);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(
    () => sevenDayHeatmap.days[sevenDayHeatmap.days.length - 1]?.dateKey || ''
  );

  const selectedHeatmapDay: DailyHeatmapDay | null = useMemo(
    () =>
      sevenDayHeatmap.days.find(d => d.dateKey === selectedDayKey) ||
      sevenDayHeatmap.days[sevenDayHeatmap.days.length - 1] ||
      null,
    [sevenDayHeatmap, selectedDayKey]
  );

  const memorySummary = useMemo(
    () =>
      getForgettingCurveSummary({
        words,
        bookmarks,
        mastered,
        missCounts: gameStats.wordMissCounts,
      }),
    [words, bookmarks, mastered, gameStats.wordMissCounts]
  );

  const trendData = useMemo(() => buildDailyTrendData(trendRange), [trendRange]);

  const totalLearnedInWindow = useMemo(
    () => trendData.reduce((acc, d) => acc + d.wordsCount, 0),
    [trendData]
  );

  const weakWordsList = useMemo(() => {
    const missMap = gameStats.wordMissCounts || {};
    const weakItems: Array<{
      item: WordItem;
      missCount: number;
      isBookmarked: boolean;
      score: number;
      shortMeaning: string;
    }> = [];

    for (const item of words) {
      const missCount = missMap[item.id] || 0;
      const isBookmarked = bookmarks.has(item.id);
      if (missCount > 0 || isBookmarked) {
        const entries =
          item.meanings && item.meanings.length > 0
            ? item.meanings
            : parseMeaningEntries(item.meaning || '');
        const shortMeaning = formatMeaningsPlain(entries) || stripMeaningMarkers(item.meaning || '');
        weakItems.push({
          item,
          missCount,
          isBookmarked,
          score: missCount * 3 + (isBookmarked ? 2 : 0),
          shortMeaning,
        });
      }
    }

    return weakItems.sort((a, b) => b.score - a.score || a.item.id - b.item.id);
  }, [words, gameStats.wordMissCounts, bookmarks]);

  const chapterBreakdownData = useMemo(() => {
    const missMap = gameStats.wordMissCounts || {};
    return KOBUN_CHAPTERS.map(ch => {
      const slice = words.filter(w => w.id >= ch.start && w.id <= ch.end);
      let masteredCount = 0;
      let weakCount = 0;
      let untouchedCount = 0;

      for (const w of slice) {
        if (mastered.has(w.id)) {
          masteredCount += 1;
        } else if (bookmarks.has(w.id) || (missMap[w.id] || 0) > 0) {
          weakCount += 1;
        } else {
          untouchedCount += 1;
        }
      }

      return {
        name: ch.shortName,
        習得済み: masteredCount,
        要復習・苦手: weakCount,
        未着手: untouchedCount,
      };
    });
  }, [words, mastered, bookmarks, gameStats.wordMissCounts]);

  const posBreakdownData = useMemo(() => {
    const missMap = gameStats.wordMissCounts || {};
    return POS_LEGEND_ITEMS.map(pos => {
      const slice = words.filter(
        w => getPartOfSpeechInfo(w.partOfSpeech, w.conjugation).id === pos.id
      );
      let masteredCount = 0;
      let weakCount = 0;
      let untouchedCount = 0;

      for (const w of slice) {
        if (mastered.has(w.id)) {
          masteredCount += 1;
        } else if (bookmarks.has(w.id) || (missMap[w.id] || 0) > 0) {
          weakCount += 1;
        } else {
          untouchedCount += 1;
        }
      }

      return {
        name: pos.fullLabel,
        習得済み: masteredCount,
        要復習・苦手: weakCount,
        未着手: untouchedCount,
      };
    }).filter(d => d.習得済み + d.要復習・苦手 + d.未着手 > 0);
  }, [words, mastered, bookmarks, gameStats.wordMissCounts]);

  const activeBreakdownData =
    weakBreakdownMode === 'chapter' ? chapterBreakdownData : posBreakdownData;

  const masteredPct =
    words.length > 0 ? Math.round((mastered.size / words.length) * 100) : 0;

  const getLatticeCellStyle = (day: DailyHeatmapDay): {
    container: string;
    seal: string;
    accentText: string;
    label: string;
  } => {
    let level: 0 | 1 | 2 | 3 | 4 = day.intensityLevel;
    if (heatmapFocusMode === 'accuracy') {
      if (day.totalQuestions === 0 || day.accuracyPct === null) {
        level = 0;
      } else if (day.accuracyPct >= 90) {
        level = 4;
      } else if (day.accuracyPct >= 75) {
        level = 3;
      } else if (day.accuracyPct >= 55) {
        level = 2;
      } else {
        level = 1;
      }
    }

    switch (level) {
      case 4:
        return {
          container:
            'bg-[var(--wa-season-soft)] dark:bg-[#3A2023] border-[var(--wa-season-accent)] dark:border-[#D79199]',
          seal: 'bg-[var(--wa-season-accent)] text-[#FDFBF6] border border-[#FDFBF6]/40',
          accentText: 'text-[var(--wa-season-accent-deep)] dark:text-[#F8C4C9]',
          label: 'とてもよく学習',
        };
      case 3:
        return {
          container:
            'bg-[#FAF2E6] dark:bg-[#2F2519] border-[#C2A477] dark:border-[#E8BA78]/75',
          seal: 'bg-[#A86D3A] text-[#FDFBF6] border border-[#FAF2E6]/50',
          accentText: 'text-[#8C5B32] dark:text-[#E8BA78]',
          label: 'しっかり学習',
        };
      case 2:
        return {
          container:
            'bg-[#EEF3EF] dark:bg-[#192D1A] border-[#3F6351]/70 dark:border-[#86CE9F]/55',
          seal: 'bg-[#3F6351] text-[#FDFBF6] border border-[#EEF3EF]/40',
          accentText: 'text-[#3F6351] dark:text-[#86CE9F]',
          label: 'しっかり継続',
        };
      case 1:
        return {
          container:
            'bg-[#F1F3F6] dark:bg-[#1D252E] border-[#5D6B7A]/55 dark:border-[#B5C4D4]/45',
          seal: 'bg-[#5D6B7A] text-[#FDFBF6] border border-[#F1F3F6]/40',
          accentText: 'text-[#4C5C6C] dark:text-[#B5C4D4]',
          label: '着手の日',
        };
      default:
        return {
          container:
            'bg-[var(--wa-surface-alt)] border-[var(--wa-border)]',
          seal: 'bg-[var(--wa-surface-elevated)] text-[var(--wa-ink-muted)]',
          accentText: 'text-[var(--wa-ink-muted)]',
          label: 'お休み',
        };
    }
  };

  return (
    <section
      id="learning-dashboard"
      className="rounded-3xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] p-4 sm:p-7 space-y-6 animate-wa-rise relative overflow-hidden shadow-sm"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--wa-border-subtle)] relative z-10">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-mincho font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] tracking-[0.18em]">
            <UmeBlossomSvg className="w-4 h-4" />
            <span>毎日の学習記録</span>
          </div>
          <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)] mt-0.5">
            学習分析ダッシュボード
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {weakWordsList.length > 0 && (
            <button
              type="button"
              onClick={() => onStartFocusWords(weakWordsList.map(w => w.item.id))}
              className="wa-tactile-cta wa-tactile-cta--enji min-h-[40px] px-4 py-2 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>苦手 {weakWordsList.length}語をまとめて練習</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onStartDojo('timeattack')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#A86D3A]" />
            <span>60秒チャレンジ</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 relative z-10">
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--wa-ink-muted)]">
            <span>習得済み単語</span>
            <BookOpen className="w-3.5 h-3.5 text-[#3F6351] dark:text-[#86CE9F]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#3F6351] dark:text-[#86CE9F] tabular-nums">
            {mastered.size}
            <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-1">/ {words.length}語</span>
          </div>
          <div className="w-full h-1.5 bg-[var(--wa-surface-elevated)] rounded-full overflow-hidden">
            <div style={{ width: `${masteredPct}%` }} className="h-full bg-[#3F6351] dark:bg-[#86CE9F]" />
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--wa-ink-muted)]">
            <span>累計学習語数</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#5D6B7A] dark:text-[#B5C4D4]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--wa-ink)] tabular-nums">
            {profile.totalWordsLearned}
            <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-1">語</span>
          </div>
          <div className="text-[11px] text-[var(--wa-ink-muted)] font-mono tabular-nums">
            累計時間 {formatDurationShort(profile.totalStudySeconds)}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--wa-ink-muted)]">
            <span>要復習・苦手語</span>
            <AlertCircle className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] tabular-nums">
            {weakWordsList.length}
            <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-1">語</span>
          </div>
          <div className="text-[11px] text-[var(--wa-ink-muted)]">要復習マーク＋クイズ誤答</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--wa-ink-muted)]">
            <span>連続学習 / 最高記録</span>
            <Flame className="w-3.5 h-3.5 text-[#A86D3A] dark:text-[#E8BA78]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[var(--wa-ink)] tabular-nums">
            {profile.streakDays}
            <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-1">日連続</span>
          </div>
          <div className="text-[11px] text-[var(--wa-ink-muted)] font-mono tabular-nums flex items-center gap-1">
            <Award className="w-3 h-3 text-[#A86D3A]" />
            <span>60秒チャレンジ {gameStats.bestTimeAttackScore}点</span>
          </div>
        </div>
      </div>

      {/* 過去7日間カレンダー */}
      <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] p-4 sm:p-5 space-y-4 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-7 h-7 rounded-lg bg-[var(--wa-season-accent)] text-[#FDFBF6] flex items-center justify-center shrink-0">
                <CalendarDays className="w-4 h-4" />
              </span>
              <h3 className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)]">
                過去7日間の学習記録カレンダー
              </h3>
            </div>
            <p className="text-[11px] text-[var(--wa-ink-muted)]">
              直近7日間の学習日数・学習時間・問題正答率を確認できます（各日をタップで詳細表示）。
            </p>
          </div>

          <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs self-start lg:self-auto shrink-0">
            {[
              { id: 'combined' as const, label: '総合（時間＋正答率）' },
              { id: 'duration' as const, label: '学習時間' },
              { id: 'accuracy' as const, label: '正答率' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHeatmapFocusMode(tab.id)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                  heatmapFocusMode === tab.id
                    ? 'bg-[var(--wa-season-accent)] font-bold text-[#FDFBF6]'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Weekly Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="px-3 py-2.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] text-[var(--wa-ink-muted)]">7日間の学習日数</div>
              <div className="font-mono text-lg font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] tabular-nums">
                {sevenDayHeatmap.activeDaysCount}
                <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-0.5">/ 7日</span>
              </div>
            </div>
            <Flame className="w-4 h-4 text-[var(--wa-season-accent)] shrink-0" />
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] text-[var(--wa-ink-muted)]">7日間 合計時間</div>
              <div className="font-mono text-lg font-bold text-[var(--wa-ink)] tabular-nums">
                {sevenDayHeatmap.totalMinutes}
                <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-0.5">分</span>
              </div>
            </div>
            <Clock className="w-4 h-4 text-[#5D6B7A] dark:text-[#B5C4D4] shrink-0" />
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] text-[var(--wa-ink-muted)]">7日間 平均正答率</div>
              <div className="font-mono text-lg font-bold text-[#3F6351] dark:text-[#86CE9F] tabular-nums">
                {sevenDayHeatmap.overallAccuracyPct !== null ? `${sevenDayHeatmap.overallAccuracyPct}%` : '—'}
              </div>
            </div>
            <Target className="w-4 h-4 text-[#3F6351] dark:text-[#86CE9F] shrink-0" />
          </div>

          <div className="px-3 py-2.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] text-[var(--wa-ink-muted)]">7日間 学習語数</div>
              <div className="font-mono text-lg font-bold text-[#A86D3A] dark:text-[#E8BA78] tabular-nums">
                {sevenDayHeatmap.totalWords}
                <span className="text-xs font-normal text-[var(--wa-ink-muted)] ml-0.5">語</span>
              </div>
            </div>
            <Award className="w-4 h-4 text-[#A86D3A] dark:text-[#E8BA78] shrink-0" />
          </div>
        </div>

        {/* 7-Day Lattice Calendar Grid */}
        <div className="p-2.5 sm:p-3 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)]">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            {sevenDayHeatmap.days.map(day => {
              const visual = getLatticeCellStyle(day);
              const isSelected = selectedHeatmapDay?.dateKey === day.dateKey;
              const durationFillPct = Math.min(100, Math.round((day.durationMinutes / 30) * 100));
              const accFillPct = day.accuracyPct ?? 0;

              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setSelectedDayKey(day.dateKey)}
                  aria-pressed={isSelected}
                  className={`relative rounded-xl border p-2.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[128px] ${
                    visual.container
                  } ${
                    isSelected
                      ? 'ring-2 ring-[var(--wa-season-accent)] shadow-md'
                      : 'hover:brightness-[0.98]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs font-bold text-[var(--wa-ink)] tabular-nums">
                          {day.shortDate}
                        </span>
                        <span className="text-[10px] font-mincho text-[var(--wa-ink-muted)]">
                          ({day.weekdayLabel})
                        </span>
                      </div>
                      {day.isToday && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[var(--wa-season-accent)] text-[#FDFBF6] text-[9px] font-bold">
                          本日
                        </span>
                      )}
                    </div>

                    <span
                      className={`w-6 h-6 rounded-md font-mincho text-xs font-bold flex items-center justify-center shrink-0 ${visual.seal}`}
                      title={visual.label}
                    >
                      {day.sealGrade}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {(heatmapFocusMode === 'combined' || heatmapFocusMode === 'duration') && (
                      <div className="space-y-0.5">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[10px] text-[var(--wa-ink-muted)]">時間</span>
                          <span className={`font-mono text-xs font-bold tabular-nums ${visual.accentText}`}>
                            {day.durationMinutes > 0 ? `${day.durationMinutes}分` : '0分'}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${durationFillPct}%` }}
                            className="h-full bg-[#5D6B7A] dark:bg-[#B5C4D4] transition-all duration-300"
                          />
                        </div>
                      </div>
                    )}

                    {(heatmapFocusMode === 'combined' || heatmapFocusMode === 'accuracy') && (
                      <div className="space-y-0.5">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[10px] text-[var(--wa-ink-muted)]">正答率</span>
                          <span className={`font-mono text-xs font-bold tabular-nums ${visual.accentText}`}>
                            {day.accuracyPct !== null ? `${day.accuracyPct}%` : '—'}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            style={{ width: `${accFillPct}%` }}
                            className="h-full bg-[var(--wa-season-accent)] transition-all duration-300"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--wa-ink-muted)] pt-1 border-t border-black/10 dark:border-white/10 tabular-nums">
                    <span>{day.wordsCount}語</span>
                    <span>
                      {day.totalQuestions > 0 ? `${day.hits}/${day.totalQuestions}問` : '記録なし'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Detail */}
        {selectedHeatmapDay && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs flex flex-wrap items-center gap-2.5">
            <span className="font-mincho font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
              {selectedHeatmapDay.shortDate}({selectedHeatmapDay.weekdayLabel})の記録:
            </span>
            <span className="font-mono text-[var(--wa-ink)] font-semibold tabular-nums">
              {formatDurationHuman(selectedHeatmapDay.durationSeconds)}
            </span>
            <span className="text-[var(--wa-border-strong)]">｜</span>
            <span className="font-mono text-[var(--wa-ink)] tabular-nums">
              {selectedHeatmapDay.wordsCount}語・{selectedHeatmapDay.sessionsCount}回
            </span>
            <span className="text-[var(--wa-border-strong)]">｜</span>
            <span className="font-mono font-bold text-[#3F6351] dark:text-[#86CE9F] tabular-nums">
              {selectedHeatmapDay.totalQuestions > 0
                ? `正答率 ${selectedHeatmapDay.accuracyPct}% (${selectedHeatmapDay.hits}/${selectedHeatmapDay.totalQuestions})`
                : '正誤記録なし'}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 text-xs font-mincho text-[var(--wa-ink-muted)]">
        <div className="h-px flex-1 bg-[var(--wa-border-subtle)]" />
        <span>復習の目安・推移グラフ</span>
        <div className="h-px flex-1 bg-[var(--wa-border-subtle)]" />
      </div>

      {/* Today's Review 10 Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <CalendarCheck className="w-4 h-4 text-[var(--wa-season-accent)]" />
              <h3 className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                忘却曲線にもとづく今日の復習タイミング
              </h3>
              <span className="text-xs font-mono font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                要復習 {memorySummary.dueWords.length}語
              </span>
            </div>
            <p className="text-[11px] text-[var(--wa-ink-muted)]">
              間違えた単語や復習期日（1日・3日・7日・14日・30日）を迎えた単語を優先して選びます（期日到来 {memorySummary.overdueCount}語 ／ 学習履歴あり {memorySummary.studiedCount}語）。
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => onStartTodayReview10('timer')}
              disabled={memorySummary.todayReview10.length === 0}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] disabled:opacity-45 text-[#FDFBF6] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>今日の復習10語（タイマー）</span>
            </button>
            <button
              type="button"
              onClick={() => onStartTodayReview10('select')}
              disabled={memorySummary.todayReview10.length < 4}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] disabled:opacity-45 text-[var(--wa-ink)] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
              <span>今日の復習10語（クイズ）</span>
            </button>
          </div>
        </div>

        {memorySummary.todayReview10.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {memorySummary.todayReview10.map(w => {
              const prio = memorySummary.prioritiesById[w.id];
              return (
                <div
                  key={w.id}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] flex items-center gap-1.5 ${
                    prio?.isDue
                      ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)]/35 text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                      : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-75">No.{w.id}</span>
                  <span className="font-mincho font-bold">{w.word}</span>
                  {prio?.reasonLabel && (
                    <span className="text-[10px] opacity-80">({prio.reasonLabel})</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Two Recharts Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Chart 1 */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                学習した単語数・時間の推移
              </h3>
              <p className="text-[11px] text-[var(--wa-ink-muted)] font-mono tabular-nums">
                期間合計 {totalLearnedInWindow}語
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs">
              <button
                type="button"
                onClick={() => setTrendRange(7)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  trendRange === 7 ? 'bg-[var(--wa-season-accent)] font-bold text-[#FDFBF6]' : 'text-[var(--wa-ink-muted)]'
                }`}
              >
                7日間
              </button>
              <button
                type="button"
                onClick={() => setTrendRange(14)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  trendRange === 14 ? 'bg-[var(--wa-season-accent)] font-bold text-[#FDFBF6]' : 'text-[var(--wa-ink-muted)]'
                }`}
              >
                14日間
              </button>
            </div>
          </div>

          <div className="w-full h-[230px] min-h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="waEnjiGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#9E4B54" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#9E4B54" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCCFC5" vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: '#665553' }}
                  axisLine={{ stroke: '#CBB8AF' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#665553' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FDFBF6',
                    borderColor: '#DCCFC5',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#2A2020',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="wordsCount"
                  name="学習語数(語)"
                  stroke="#9E4B54"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill="url(#waEnjiGrad)"
                />
                <Bar
                  dataKey="minutes"
                  name="学習時間(分)"
                  fill="#5D6B7A"
                  radius={[4, 4, 0, 0]}
                  barSize={trendRange === 7 ? 18 : 10}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {totalLearnedInWindow === 0 && (
            <p className="text-[11px] text-[var(--wa-ink-muted)] text-center">
              タイマーやクイズ・ゲームで学習すると、日々の推移がグラフで表示されます。
            </p>
          )}
        </div>

        {/* Chart 2 */}
        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                苦手単語・習得状況の傾向
              </h3>
              <p className="text-[11px] text-[var(--wa-ink-muted)]">
                {weakBreakdownMode === 'chapter' ? '第1章〜第7章の分布' : '品詞別の分布'}
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs">
              <button
                type="button"
                onClick={() => setWeakBreakdownMode('chapter')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  weakBreakdownMode === 'chapter' ? 'bg-[var(--wa-season-accent)] font-bold text-[#FDFBF6]' : 'text-[var(--wa-ink-muted)]'
                }`}
              >
                章別
              </button>
              <button
                type="button"
                onClick={() => setWeakBreakdownMode('pos')}
                className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                  weakBreakdownMode === 'pos' ? 'bg-[var(--wa-season-accent)] font-bold text-[#FDFBF6]' : 'text-[var(--wa-ink-muted)]'
                }`}
              >
                品詞別
              </button>
            </div>
          </div>

          <div className="w-full h-[230px] min-h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={activeBreakdownData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#DCCFC5" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#665553' }}
                  axisLine={{ stroke: '#CBB8AF' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#665553' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FDFBF6',
                    borderColor: '#DCCFC5',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#2A2020',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="習得済み" stackId="a" fill="#3F6351" />
                <Bar dataKey="要復習・苦手" stackId="a" fill="#9E4B54" />
                <Bar dataKey="未着手" stackId="a" fill="#DCCFC5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Weak Words Pickup Strip */}
      <div className="p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--wa-season-accent)]" />
            <h3 className="font-mincho text-sm font-bold text-[var(--wa-ink)]">
              苦手単語ピックアップ（上位6語）
            </h3>
          </div>
          {weakWordsList.length > 0 && (
            <button
              type="button"
              onClick={() => onStartFocusWords(weakWordsList.map(w => w.item.id))}
              className="text-xs font-semibold text-[var(--wa-season-accent)] hover:underline cursor-pointer"
            >
              すべてをタイマーで練習
            </button>
          )}
        </div>

        {weakWordsList.length === 0 ? (
          <div className="text-xs text-[var(--wa-ink-muted)] py-2">
            まだ苦手単語はありません。「要復習マーク」を付けた単語やクイズで間違えた単語がここに自動でまとまります。
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {weakWordsList.slice(0, 6).map(({ item, missCount, isBookmarked, shortMeaning }) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[11px] text-[var(--wa-ink-muted)]">No.{item.id}</span>
                    <span className="font-mincho font-bold text-sm text-[var(--wa-ink)]">
                      {item.word}
                    </span>
                    <PartOfSpeechBadge partOfSpeech={item.partOfSpeech} size="sm" />
                  </div>
                  <p className="text-xs text-[var(--wa-ink-muted)] truncate">{shortMeaning}</p>
                  <div className="text-[10px] font-mono text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] font-semibold">
                    {missCount > 0 ? `誤答 ${missCount}回` : ''}
                    {missCount > 0 && isBookmarked ? ' ｜ ' : ''}
                    {isBookmarked ? '要復習' : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
