import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  History,
  Clock,
  BookOpen,
  Flame,
  Calendar,
  Trash2,
  Download,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { LearningSessionRecord, UserLearningProfile } from '../types';
import {
  getStoredSessions,
  getUserProfile,
  getLast7DaysSummary,
  deleteStoredSession,
  clearAllStoredSessions,
  formatDurationHuman,
  formatDurationShort,
  getTodayKey
} from '../utils/history';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [sessions, setSessions] = useState<LearningSessionRecord[]>([]);
  const [profile, setProfile] = useState<UserLearningProfile>(getUserProfile());
  const [filter, setFilter] = useState<'all' | 'today'>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSessions(getStoredSessions());
      setProfile(getUserProfile());
      setConfirmClearOpen(false);
      setCopiedSuccess(false);
    }
  }, [isOpen]);

  const dailySummary = useMemo(() => {
    return getLast7DaysSummary(sessions);
  }, [sessions]);

  const maxDailyMinutes = useMemo(() => {
    const maxVal = Math.max(...dailySummary.map(d => d.durationMinutes), 10);
    return Math.ceil(maxVal / 10) * 10;
  }, [dailySummary]);

  const todayKey = getTodayKey();
  const filteredSessions = useMemo(() => {
    if (filter === 'today') {
      return sessions.filter(s => s.dateKey === todayKey);
    }
    return sessions;
  }, [sessions, filter, todayKey]);

  if (!isOpen) return null;

  const handleDeleteSession = (id: string) => {
    const updated = deleteStoredSession(id);
    setSessions(updated);
    setProfile(getUserProfile());
  };

  const handleClearAll = () => {
    clearAllStoredSessions();
    setSessions([]);
    setProfile(getUserProfile());
    setConfirmClearOpen(false);
  };

  const handleExportCsv = () => {
    if (sessions.length === 0) return;
    const header = 'ID,日時,学習時間(秒),単語数,開始No,終了No,表示モード,完走状況\n';
    const rows = sessions
      .map(
        s =>
          `"${s.id}","${s.dateFormatted}",${s.durationSeconds},${s.wordsCount},${s.rangeStart},${s.rangeEnd},"${s.displayMode}","${s.completed ? '完走' : '途中終了'}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `古文単語_学習履歴_${todayKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setCopiedSuccess(true);
    setTimeout(() => setCopiedSuccess(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1A1614]/65 backdrop-blur-xs">
      <div className="w-full max-w-3xl bg-[#FCF9F2] border border-[#D4CBB8] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-[#1F1B18]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5DEC9] bg-[#F5F0E6]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#1F1B18] text-[#FCF9F2] flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mincho text-lg font-bold text-[#1F1B18]">稽古の記録・学習履歴</h2>
                {profile.nickname && (
                  <span className="text-xs text-[#5C544B]">｜ {profile.nickname}</span>
                )}
              </div>
              <p className="text-xs text-[#5C544B]">取り組み時間・単語数の履歴と連続学習記録</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#EAE3D2] text-[#5C544B] hover:text-[#1F1B18] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#F5F0E6] border border-[#E5DEC9] rounded-xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5C544B]">
                <span>累計学習時間</span>
                <Clock className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#1F1B18]">
                  {formatDurationShort(profile.totalStudySeconds)}
                </div>
                <div className="text-[11px] text-[#6B635B] font-mono mt-0.5">
                  {formatDurationHuman(profile.totalStudySeconds)}
                </div>
              </div>
            </div>

            <div className="bg-[#F5F0E6] border border-[#E5DEC9] rounded-xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5C544B]">
                <span>本日の学習時間</span>
                <Calendar className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#1F1B18]">
                  {formatDurationShort(profile.todayStudySeconds)}
                </div>
                <div className="text-[11px] text-[#6B635B] font-mono mt-0.5">
                  {formatDurationHuman(profile.todayStudySeconds)}
                </div>
              </div>
            </div>

            <div className="bg-[#F5F0E6] border border-[#E5DEC9] rounded-xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5C544B]">
                <span>累計練習語数</span>
                <BookOpen className="w-3.5 h-3.5" />
              </div>
              <div className="mt-2">
                <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#1F1B18]">
                  {profile.totalWordsLearned.toLocaleString()}
                  <span className="text-xs font-normal text-[#5C544B] ml-1">語</span>
                </div>
                <div className="text-[11px] text-[#6B635B] mt-0.5">古文単語演習</div>
              </div>
            </div>

            <div className="bg-[#F5F0E6] border border-[#E5DEC9] rounded-xl p-4 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-[#5C544B]">
                <span>連続学習日数</span>
                <Flame className="w-3.5 h-3.5 text-[#B83B2A]" />
              </div>
              <div className="mt-2">
                <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#B83B2A] flex items-baseline gap-1">
                  <span>{profile.streakDays}</span>
                  <span className="text-xs font-normal text-[#5C544B]">日連続</span>
                </div>
                <div className="text-[11px] text-[#6B635B] mt-0.5">
                  {profile.streakDays > 0 ? '継続中' : '今日から始めましょう'}
                </div>
              </div>
            </div>
          </div>

          {/* 7-day chart */}
          <div className="bg-[#F5F0E6] border border-[#E5DEC9] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1B18] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#5C544B]" />
                <span>直近7日間の学習時間（分）</span>
              </span>
              <span className="text-[#6B635B] font-mono tabular-nums">最大 {maxDailyMinutes}分基準</span>
            </div>

            <div className="grid grid-cols-7 gap-2 pt-3 items-end h-32 border-b border-[#E5DEC9] pb-2">
              {dailySummary.map(d => {
                const heightPct = Math.min(100, Math.max(6, (d.durationMinutes / maxDailyMinutes) * 100));
                return (
                  <div key={d.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-mono tabular-nums text-[#5C544B]">
                      {d.durationMinutes > 0 ? `${Math.round(d.durationMinutes)}m` : '-'}
                    </span>
                    <div className="w-full max-w-[28px] bg-[#E5DEC9] rounded-t-md overflow-hidden flex items-end h-20">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full transition-all duration-300 rounded-t-md ${
                          d.isToday
                            ? 'bg-[#B83B2A]'
                            : d.durationMinutes > 0
                            ? 'bg-[#1E3F5A]'
                            : 'bg-transparent'
                        }`}
                      />
                    </div>
                    <span className={`text-[10px] truncate max-w-full font-mono ${
                      d.isToday ? 'text-[#1F1B18] font-bold' : 'text-[#6B635B]'
                    }`}>
                      {d.dayLabel.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Session list */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold text-[#1F1B18]">
                  学習履歴ログ ({sessions.length}件)
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0] text-xs">
                  <button
                    onClick={() => setFilter('all')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      filter === 'all' ? 'bg-[#FCF9F2] text-[#1F1B18] font-semibold' : 'text-[#5C544B]'
                    }`}
                  >
                    すべて
                  </button>
                  <button
                    onClick={() => setFilter('today')}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      filter === 'today' ? 'bg-[#FCF9F2] text-[#1F1B18] font-semibold' : 'text-[#5C544B]'
                    }`}
                  >
                    今日のみ
                  </button>
                </div>
              </div>

              {sessions.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportCsv}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs text-[#1F1B18] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{copiedSuccess ? '出力完了' : 'CSV出力'}</span>
                  </button>
                  <button
                    onClick={() => setConfirmClearOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] hover:border-[#B83B2A] text-xs text-[#5C544B] hover:text-[#B83B2A] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>全消去</span>
                  </button>
                </div>
              )}
            </div>

            {confirmClearOpen && (
              <div className="p-4 rounded-xl bg-[#FDF2F0] border border-[#B83B2A]/40 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-[#8C2A1C]">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#B83B2A]" />
                  <span>すべての学習履歴と累計学習時間を初期化しますか？</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setConfirmClearOpen(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#FCF9F2] border border-[#CFC5B0] text-[#1F1B18] font-medium cursor-pointer"
                  >
                    キャンセル
                  </button>
                  <button
                    onClick={handleClearAll}
                    className="px-3 py-1.5 rounded-lg bg-[#B83B2A] text-[#FCF9F2] font-bold cursor-pointer"
                  >
                    消去する
                  </button>
                </div>
              </div>
            )}

            {filteredSessions.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-xl border border-dashed border-[#CFC5B0] bg-[#F5F0E6]/50">
                <Clock className="w-8 h-8 text-[#9E9382] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#5C544B]">学習履歴がまだありません</p>
                <p className="text-xs text-[#6B635B] mt-1">
                  タイマーを開始して学習すると、ここに記録が保存されます。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSessions.map(sess => (
                  <div
                    key={sess.id}
                    className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] flex items-center justify-center shrink-0">
                        {sess.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-[#2F5D46]" />
                        ) : (
                          <RotateCcw className="w-4 h-4 text-[#6B635B]" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-[#1F1B18] font-mono tabular-nums">
                            {formatDurationHuman(sess.durationSeconds)}
                          </span>
                          <span className="text-[#5C544B]">
                            ｜ No. {sess.rangeStart}〜{sess.rangeEnd}（{sess.wordsCount}語）
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#6B635B] mt-0.5 font-mono">
                          <span>{sess.dateFormatted}</span>
                          <span>｜</span>
                          <span>{sess.displayMode === 'timer_only' ? 'タイマーのみ' : '単語付き'}</span>
                          <span>｜</span>
                          <span className={sess.completed ? 'text-[#2F5D46]' : 'text-[#6B635B]'}>
                            {sess.completed ? '完走' : '途中終了'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteSession(sess.id)}
                      className="p-1.5 rounded-lg text-[#6B635B] hover:text-[#B83B2A] hover:bg-[#EAE3D2] transition-colors cursor-pointer"
                      title="削除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#E5DEC9] bg-[#F5F0E6]">
          <div className="text-xs text-[#5C544B]">
            {profile.nickname ? (
              <span>学習者名: <strong className="text-[#1F1B18]">{profile.nickname}</strong></span>
            ) : (
              <span>学習者名未登録</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#1F1B18] hover:bg-[#322C27] text-[#FCF9F2] text-xs font-bold cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
