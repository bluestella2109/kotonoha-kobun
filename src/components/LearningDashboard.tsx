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
  Volume2,
  Award,
  Sparkles,
  CalendarCheck,
  Clock,
} from 'lucide-react';
import { WordItem, KOBUN_CHAPTERS } from '../types';
import { getStoredSessions, getUserProfile, formatDurationShort } from '../utils/history';
import { getWordBookmarks, getMasteredWords } from '../utils/wordbook';
import { getGamificationStats } from '../utils/gamification';
import { getForgettingCurveSummary } from '../utils/forgettingCurve';
import { POS_LEGEND_ITEMS, getPartOfSpeechInfo } from '../utils/pos';
import { speakWord } from '../utils/audio';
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

  const profile = useMemo(() => getUserProfile(), [words]);
  const bookmarks = useMemo(() => getWordBookmarks(), [words]);
  const mastered = useMemo(() => getMasteredWords(), [words]);
  const gameStats = useMemo(() => getGamificationStats(), [words]);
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

  return (
    <section
      id="learning-dashboard"
      className="wa-card rounded-2xl p-4 sm:p-7 space-y-5 animate-wa-rise"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9]">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-mincho text-[#8C2A1C] tracking-widest">
            <UmeBlossomSvg className="w-4 h-4" />
            <span>日々の精進を可視化する</span>
          </div>
          <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18] mt-0.5">
            学習分析ダッシュボード
          </h2>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {weakWordsList.length > 0 && (
            <button
              type="button"
              onClick={() => onStartFocusWords(weakWordsList.map(w => w.item.id))}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>苦手 {weakWordsList.length}語を集中稽古</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onStartDojo('timeattack')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#B46914]" />
            <span>60秒チャレンジ</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 sm:p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#5C544B]">
            <span>習得済み単語</span>
            <BookOpen className="w-3.5 h-3.5 text-[#2F5D46]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#2F5D46] tabular-nums">
            {mastered.size}
            <span className="text-xs font-normal text-[#6B635B] ml-1">/ {words.length}語</span>
          </div>
          <div className="w-full h-1.5 bg-[#E5DEC9] rounded-full overflow-hidden">
            <div style={{ width: `${masteredPct}%` }} className="h-full bg-[#2F5D46]" />
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#5C544B]">
            <span>累計学習語数</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#1E3F5A]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#1E3F5A] tabular-nums">
            {profile.totalWordsLearned}
            <span className="text-xs font-normal text-[#6B635B] ml-1">語</span>
          </div>
          <div className="text-[11px] text-[#6B635B] font-mono tabular-nums">
            累計時間 {formatDurationShort(profile.totalStudySeconds)}
          </div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#5C544B]">
            <span>要復習・苦手語</span>
            <AlertCircle className="w-3.5 h-3.5 text-[#B83B2A]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#B83B2A] tabular-nums">
            {weakWordsList.length}
            <span className="text-xs font-normal text-[#6B635B] ml-1">語</span>
          </div>
          <div className="text-[11px] text-[#6B635B]">要復習★＋ゲーム誤答を集計</div>
        </div>

        <div className="p-3.5 sm:p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#5C544B]">
            <span>連続学習 / 最高記録</span>
            <Flame className="w-3.5 h-3.5 text-[#B46914]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#1F1B18] tabular-nums">
            {profile.streakDays}
            <span className="text-xs font-normal text-[#6B635B] ml-1">日連続</span>
          </div>
          <div className="text-[11px] text-[#6B635B] font-mono tabular-nums flex items-center gap-1">
            <Award className="w-3 h-3 text-[#B46914]" />
            <span>疾風 {gameStats.bestTimeAttackScore}点</span>
          </div>
        </div>
      </div>

      {/* Forgetting Curve / Today's Review 10 Card */}
      <div className="p-4 sm:p-5 rounded-xl bg-gradient-to-br from-[#F0F4F8] via-[#F7F3EA] to-[#FCF9F2] border border-[#1E3F5A]/30 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <CalendarCheck className="w-4 h-4 text-[#1E3F5A]" />
              <h3 className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18]">
                忘却曲線リマインド・今日の復習タイミング
              </h3>
              <span className="px-2 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-mono font-bold">
                要復習 {memorySummary.dueWords.length}語
              </span>
            </div>
            <p className="text-[11px] text-[#5C544B]">
              誤答した語や前回学習から復習期日（1日→3日→7日→14日→30日）を迎えた語を自動で優先選出します（期日到来 {memorySummary.overdueCount}語 ／ 学習履歴あり {memorySummary.studiedCount}語）。
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => onStartTodayReview10('timer')}
              disabled={memorySummary.todayReview10.length === 0}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1E3F5A] hover:bg-[#173248] disabled:opacity-45 text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>今日の復習10語（タイマー）</span>
            </button>
            <button
              type="button"
              onClick={() => onStartTodayReview10('select')}
              disabled={memorySummary.todayReview10.length < 4}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#1E3F5A]/40 bg-[#FCF9F2] hover:bg-[#EFE8D8] disabled:opacity-45 text-[#1E3F5A] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>今日の復習10語（道場）</span>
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
                  className={`px-2.5 py-1 rounded-lg border text-[11px] flex items-center gap-1.5 ${
                    prio?.isDue
                      ? 'bg-[#FDF2F0] border-[#B83B2A]/35 text-[#8C2A1C]'
                      : 'bg-[#FCF9F2] border-[#DDD4C0] text-[#1F1B18]'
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
        {/* Chart 1: Daily Learned Words Trend */}
        <div className="p-4 sm:p-5 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18]">
                学習した単語数・時間の推移
              </h3>
              <p className="text-[11px] text-[#6B635B] font-mono tabular-nums">
                期間合計 {totalLearnedInWindow}語
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0] text-xs">
              <button
                type="button"
                onClick={() => setTrendRange(7)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  trendRange === 7 ? 'bg-[#FCF9F2] font-bold text-[#1F1B18] shadow-xs' : 'text-[#5C544B]'
                }`}
              >
                7日間
              </button>
              <button
                type="button"
                onClick={() => setTrendRange(14)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  trendRange === 14 ? 'bg-[#FCF9F2] font-bold text-[#1F1B18] shadow-xs' : 'text-[#5C544B]'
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
                  <linearGradient id="waCrimsonGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#B83B2A" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#B83B2A" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: '#6B635B' }}
                  axisLine={{ stroke: '#D4CBB8' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6B635B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FCF9F2',
                    borderColor: '#D4CBB8',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#1F1B18',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="wordsCount"
                  name="学習語数(語)"
                  stroke="#B83B2A"
                  strokeWidth={2.2}
                  fillOpacity={1}
                  fill="url(#waCrimsonGrad)"
                />
                <Bar
                  dataKey="minutes"
                  name="学習時間(分)"
                  fill="#1E3F5A"
                  radius={[4, 4, 0, 0]}
                  barSize={trendRange === 7 ? 18 : 10}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {totalLearnedInWindow === 0 && (
            <p className="text-[11px] text-[#6B635B] text-center">
              タイマーやゲーム道場で学習すると、日々の推移がグラフで可視化されます。
            </p>
          )}
        </div>

        {/* Chart 2: Weakness & Mastery Breakdown */}
        <div className="p-4 sm:p-5 rounded-xl bg-[#FCF9F2] border border-[#E5DEC9] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3 className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18]">
                苦手単語・習得状況の傾向
              </h3>
              <p className="text-[11px] text-[#6B635B]">
                {weakBreakdownMode === 'chapter' ? '第1章〜第7章の分布' : '品詞別の分布'}
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0] text-xs">
              <button
                type="button"
                onClick={() => setWeakBreakdownMode('chapter')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  weakBreakdownMode === 'chapter'
                    ? 'bg-[#FCF9F2] font-bold text-[#1F1B18] shadow-xs'
                    : 'text-[#5C544B]'
                }`}
              >
                章別
              </button>
              <button
                type="button"
                onClick={() => setWeakBreakdownMode('pos')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  weakBreakdownMode === 'pos'
                    ? 'bg-[#FCF9F2] font-bold text-[#1F1B18] shadow-xs'
                    : 'text-[#5C544B]'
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
                <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#6B635B' }}
                  axisLine={{ stroke: '#D4CBB8' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6B635B' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FCF9F2',
                    borderColor: '#D4CBB8',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: '#1F1B18',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="習得済み" stackId="a" fill="#2F5D46" />
                <Bar dataKey="要復習・苦手" stackId="a" fill="#B83B2A" />
                <Bar dataKey="未着手" stackId="a" fill="#D4CBB8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Weak Words Pickup Strip */}
      <div className="p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#B83B2A]" />
            <h3 className="font-mincho text-sm font-bold text-[#1F1B18]">
              苦手単語ピックアップ（上位6語）
            </h3>
          </div>
          {weakWordsList.length > 0 && (
            <button
              type="button"
              onClick={() => onStartFocusWords(weakWordsList.map(w => w.item.id))}
              className="text-xs font-semibold text-[#B83B2A] hover:underline cursor-pointer"
            >
              すべてをタイマー稽古 →
            </button>
          )}
        </div>

        {weakWordsList.length === 0 ? (
          <div className="text-xs text-[#6B635B] py-2">
            まだ苦手単語はありません。「要復習★」を付けた単語やゲームで間違えた単語がここに自動で集約されます。
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {weakWordsList.slice(0, 6).map(({ item, missCount, isBookmarked, shortMeaning }) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[#FCF9F2] border border-[#DDD4C0] flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[11px] text-[#6B635B]">No.{item.id}</span>
                    <span className="font-mincho font-bold text-sm text-[#1F1B18]">
                      {item.word}
                    </span>
                    <PartOfSpeechBadge partOfSpeech={item.partOfSpeech} size="sm" />
                  </div>
                  <p className="text-xs text-[#5C544B] truncate">{shortMeaning}</p>
                  <div className="text-[10px] font-mono text-[#B83B2A] font-semibold">
                    {missCount > 0 ? `誤答 ${missCount}回` : ''}
                    {missCount > 0 && isBookmarked ? ' ｜ ' : ''}
                    {isBookmarked ? '★ 要復習' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => speakWord(item.word, item.reading)}
                  className="min-h-[34px] min-w-[34px] p-1.5 rounded-lg bg-[#F5F0E6] border border-[#CFC5B0] text-[#1E3F5A] hover:bg-[#EFE8D8] cursor-pointer shrink-0"
                  title="音声再生"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
