import { LearningSessionRecord, UserLearningProfile, ScreenDisplayMode } from '../types';

const SESSIONS_STORAGE_KEY = 'kobuntimer_sessions_history_v1';
const PROFILE_STORAGE_KEY = 'kobuntimer_user_profile_v1';

export function getTodayKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateNice(timestamp: number): string {
  const d = new Date(timestamp);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${m}月${day}日 ${hours}:${mins}`;
}

/** 秒数を "1時間23分45秒" や "12分34秒" に整形 */
export function formatDurationHuman(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hrs > 0) {
    return `${hrs}時間${mins}分${secs}秒`;
  }
  if (mins > 0) {
    return `${mins}分${secs}秒`;
  }
  return `${secs}秒`;
}

/** 秒数をコンパクト "1h 23m" や "14m" に整形 */
export function formatDurationShort(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

/** ユーザープロファイルの取得 */
export function getUserProfile(): UserLearningProfile {
  const todayKey = getTodayKey();
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const p: UserLearningProfile = JSON.parse(raw);
      if (p.lastStudyDate !== todayKey) {
        return {
          ...p,
          todayStudySeconds: 0,
          todayWordsLearned: 0,
          todayWordsDate: todayKey,
        };
      }
      const sessionsToday = getStoredSessions()
        .filter(s => s.dateKey === todayKey)
        .reduce((acc, s) => acc + s.wordsCount, 0);
      return {
        ...p,
        todayWordsLearned: Math.max(Number(p.todayWordsLearned) || 0, sessionsToday),
        todayWordsDate: todayKey,
      };
    }
  } catch (e) {
    console.warn('Failed to load user profile:', e);
  }

  const newId = 'user_' + Math.random().toString(36).substring(2, 9);
  const defaultProfile: UserLearningProfile = {
    userId: newId,
    nickname: '',
    totalStudySeconds: 0,
    todayStudySeconds: 0,
    totalWordsLearned: 0,
    todayWordsLearned: 0,
    todayWordsDate: todayKey,
    streakDays: 0,
    lastActiveTimestamp: Date.now(),
    lastStudyDate: todayKey,
  };
  saveUserProfile(defaultProfile);
  return defaultProfile;
}

export function getTodayWordsCount(): number {
  const todayKey = getTodayKey();
  const profile = getUserProfile();
  if (profile.lastStudyDate !== todayKey) return 0;
  return profile.todayWordsLearned || 0;
}

/** ユーザープロファイルの保存 */
export function saveUserProfile(profile: UserLearningProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch (e) {
    console.warn('Failed to save user profile:', e);
  }
}

/** ニックネーム更新 */
export function updateUserNickname(nickname: string): UserLearningProfile {
  const profile = getUserProfile();
  const updated = {
    ...profile,
    nickname: nickname.trim(),
  };
  saveUserProfile(updated);
  return updated;
}

/** 履歴全取得（降順） */
export function getStoredSessions(): LearningSessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const list: LearningSessionRecord[] = JSON.parse(raw);
      return list.sort((a, b) => b.timestamp - a.timestamp);
    }
  } catch (e) {
    console.warn('Failed to load sessions:', e);
  }
  return [];
}

/** 学習セッションを記録 */
export function recordLearningSession(data: {
  durationSeconds: number;
  wordsCount: number;
  rangeStart: number;
  rangeEnd: number;
  displayMode: ScreenDisplayMode;
  completed: boolean;
}): { session: LearningSessionRecord; profile: UserLearningProfile } {
  const now = Date.now();
  const todayKey = getTodayKey();
  const duration = Math.max(1, Math.round(data.durationSeconds));

  const session: LearningSessionRecord = {
    id: `sess_${now}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: now,
    dateFormatted: formatDateNice(now),
    dateKey: todayKey,
    durationSeconds: duration,
    wordsCount: data.wordsCount,
    rangeStart: data.rangeStart,
    rangeEnd: data.rangeEnd,
    displayMode: data.displayMode,
    completed: data.completed,
  };

  const existing = getStoredSessions();
  const updatedSessions = [session, ...existing].slice(0, 500);

  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updatedSessions));
  } catch (e) {
    console.warn('Failed to save sessions:', e);
  }

  const profile = getUserProfile();
  const wasDifferentDay = profile.lastStudyDate !== todayKey;
  const prevToday = wasDifferentDay ? 0 : profile.todayStudySeconds;
  const prevTodayWords = wasDifferentDay ? 0 : (profile.todayWordsLearned || 0);
  const streak = calculateStreak(updatedSessions);

  const updatedProfile: UserLearningProfile = {
    ...profile,
    totalStudySeconds: profile.totalStudySeconds + duration,
    todayStudySeconds: prevToday + duration,
    totalWordsLearned: profile.totalWordsLearned + data.wordsCount,
    todayWordsLearned: prevTodayWords + data.wordsCount,
    todayWordsDate: todayKey,
    streakDays: streak,
    lastActiveTimestamp: now,
    lastStudyDate: todayKey,
  };

  saveUserProfile(updatedProfile);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kobuntimer:session-recorded', { detail: { session, profile: updatedProfile } }));
  }
  return { session, profile: updatedProfile };
}

/** 連続学習日数（ストリーク）を計算 */
export function calculateStreak(sessions: LearningSessionRecord[]): number {
  if (sessions.length === 0) return 0;

  const uniqueDates = Array.from(new Set(sessions.map(s => s.dateKey))).sort().reverse();
  const today = getTodayKey();

  let streak = 0;
  const checkDate = new Date();

  const todayIncluded = uniqueDates.includes(today);
  if (!todayIncluded) {
    checkDate.setDate(checkDate.getDate() - 1);
    const yesterdayStr = `${checkDate.getFullYear()}-${String(checkDate.getMonth() + 1).padStart(2, '0')}-${String(checkDate.getDate()).padStart(2, '0')}`;
    if (!uniqueDates.includes(yesterdayStr)) {
      return 0;
    }
  }

  for (let i = 0; i < 365; i++) {
    const cur = new Date();
    cur.setDate(cur.getDate() - (todayIncluded ? i : i + 1));
    const curKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (uniqueDates.includes(curKey)) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

export interface DailySummary {
  dateKey: string;
  dayLabel: string;
  durationSeconds: number;
  durationMinutes: number;
  wordsCount: number;
  isToday: boolean;
}

export function getLast7DaysSummary(sessions: LearningSessionRecord[]): DailySummary[] {
  const result: DailySummary[] = [];
  const todayKey = getTodayKey();

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `${year}-${month}-${day}`;

    const daysOfWeek = ['日', '月', '火', '水', '木', '金', '土'];
    const dayOfWeek = daysOfWeek[d.getDay()];
    const label = `${Number(month)}/${Number(day)} (${dayOfWeek})`;

    const daysSessions = sessions.filter(s => s.dateKey === key);
    const durationSeconds = daysSessions.reduce((acc, cur) => acc + cur.durationSeconds, 0);
    const wordsCount = daysSessions.reduce((acc, cur) => acc + cur.wordsCount, 0);

    result.push({
      dateKey: key,
      dayLabel: label,
      durationSeconds,
      durationMinutes: Math.round((durationSeconds / 60) * 10) / 10,
      wordsCount,
      isToday: key === todayKey,
    });
  }

  return result;
}

export function deleteStoredSession(id: string): LearningSessionRecord[] {
  const existing = getStoredSessions();
  const updated = existing.filter(s => s.id !== id);
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.warn(e);
  }
  return updated;
}

export function clearAllStoredSessions(): void {
  try {
    localStorage.removeItem(SESSIONS_STORAGE_KEY);
    const profile = getUserProfile();
    saveUserProfile({
      ...profile,
      totalStudySeconds: 0,
      todayStudySeconds: 0,
      totalWordsLearned: 0,
      streakDays: 0,
    });
  } catch (e) {
    console.warn(e);
  }
}
