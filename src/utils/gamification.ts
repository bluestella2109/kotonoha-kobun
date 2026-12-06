import { WordItem } from '../types';
import { getTodayKey } from './history';

const GAMIFICATION_STORAGE_KEY = 'kobuntimer_gamification_v1';

export interface GamificationStats {
  bestKarutaCombo: number;
  totalKarutaCorrect: number;
  karutaSessionsPlayed: number;
  totalFlashcardsReviewed: number;
}

export function getGamificationStats(): GamificationStats {
  try {
    const raw = localStorage.getItem(GAMIFICATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        bestKarutaCombo: Number(parsed.bestKarutaCombo) || 0,
        totalKarutaCorrect: Number(parsed.totalKarutaCorrect) || 0,
        karutaSessionsPlayed: Number(parsed.karutaSessionsPlayed) || 0,
        totalFlashcardsReviewed: Number(parsed.totalFlashcardsReviewed) || 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    bestKarutaCombo: 0,
    totalKarutaCorrect: 0,
    karutaSessionsPlayed: 0,
    totalFlashcardsReviewed: 0,
  };
}

function saveGamificationStats(stats: GamificationStats): void {
  try {
    localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export function recordKarutaResult(correctCount: number, maxCombo: number): GamificationStats {
  const prev = getGamificationStats();
  const next: GamificationStats = {
    ...prev,
    bestKarutaCombo: Math.max(prev.bestKarutaCombo, maxCombo),
    totalKarutaCorrect: prev.totalKarutaCorrect + Math.max(0, correctCount),
    karutaSessionsPlayed: prev.karutaSessionsPlayed + 1,
  };
  saveGamificationStats(next);
  return next;
}

export function recordFlashcardReviewed(count: number): GamificationStats {
  const prev = getGamificationStats();
  const next: GamificationStats = {
    ...prev,
    totalFlashcardsReviewed: prev.totalFlashcardsReviewed + Math.max(0, count),
  };
  saveGamificationStats(next);
  return next;
}

export interface JapaneseRankInfo {
  level: number;
  title: string;
  sealText: string;
  subtitle: string;
  nextRequirement: string;
  progressPct: number;
}

const RANKS: Array<{
  level: number;
  title: string;
  sealText: string;
  subtitle: string;
  minScore: number;
}> = [
  { level: 1, title: '初学・門人', sealText: '門', subtitle: '古文の扉を開いたばかり', minScore: 0 },
  { level: 2, title: '言の葉・詠み手', sealText: '詠', subtitle: '古典の韻律が馴染み始める', minScore: 25 },
  { level: 3, title: '風雅・雅士', sealText: '雅', subtitle: '多義語や品詞も自在に読み解く', minScore: 75 },
  { level: 4, title: '古学・博士', sealText: '博', subtitle: '古典世界の教養を深く身につけた', minScore: 160 },
  { level: 5, title: '伝承・師範', sealText: '師', subtitle: '古文単語を意のままに操る実力者', minScore: 280 },
  { level: 6, title: '奥義・大師範', sealText: '極', subtitle: '古典を究めし最高位の学び手', minScore: 450 },
];

export function getJapaneseRank(
  masteredCount: number,
  totalStudySeconds: number,
  streakDays: number,
  bestKarutaCombo = 0
): JapaneseRankInfo {
  const studyMinutes = Math.floor(totalStudySeconds / 60);
  const score = masteredCount * 2 + studyMinutes + streakDays * 5 + bestKarutaCombo * 2;

  let current = RANKS[0];
  let nextRank = RANKS[1];

  for (let i = 0; i < RANKS.length; i++) {
    if (score >= RANKS[i].minScore) {
      current = RANKS[i];
      nextRank = RANKS[i + 1] || RANKS[i];
    }
  }

  if (current.level === RANKS[RANKS.length - 1].level) {
    return {
      ...current,
      nextRequirement: '最高位「奥義・大師範」に到達しました',
      progressPct: 100,
    };
  }

  const span = Math.max(1, nextRank.minScore - current.minScore);
  const gained = score - current.minScore;
  const progressPct = Math.min(99, Math.max(4, Math.round((gained / span) * 100)));

  return {
    ...current,
    nextRequirement: `次の段位「${nextRank.title}」まであと ${Math.max(1, nextRank.minScore - score)} 精進`,
    progressPct,
  };
}

export interface StampBadge {
  id: string;
  seal: string;
  title: string;
  condition: string;
  unlocked: boolean;
}

export function getStampCollection(params: {
  masteredCount: number;
  totalStudySeconds: number;
  streakDays: number;
  sessionsCount: number;
  bestKarutaCombo: number;
  totalFlashcardsReviewed: number;
}): StampBadge[] {
  const {
    masteredCount,
    totalStudySeconds,
    streakDays,
    sessionsCount,
    bestKarutaCombo,
    totalFlashcardsReviewed,
  } = params;

  return [
    {
      id: 'first_session',
      seal: '初',
      title: '初稽古',
      condition: '初めて学習を完了する',
      unlocked: sessionsCount >= 1 || totalStudySeconds >= 5,
    },
    {
      id: 'streak_3',
      seal: '三',
      title: '三日精進',
      condition: '連続3日間学習する',
      unlocked: streakDays >= 3,
    },
    {
      id: 'master_10',
      seal: '拾',
      title: '十語習得',
      condition: '10語を「習得済み」にする',
      unlocked: masteredCount >= 10,
    },
    {
      id: 'master_50',
      seal: '伍',
      title: '五十語達成',
      condition: '50語を「習得済み」にする',
      unlocked: masteredCount >= 50,
    },
    {
      id: 'master_100',
      seal: '百',
      title: '百語制覇',
      condition: '100語を「習得済み」にする',
      unlocked: masteredCount >= 100,
    },
    {
      id: 'karuta_5',
      seal: '連',
      title: 'かるた五連勝',
      condition: '四択道場で5連続正解',
      unlocked: bestKarutaCombo >= 5,
    },
    {
      id: 'karuta_10',
      seal: '達',
      title: 'かるた達人',
      condition: '四択道場で10連続正解',
      unlocked: bestKarutaCombo >= 10,
    },
    {
      id: 'flashcard_30',
      seal: '札',
      title: 'めくり三十札',
      condition: 'めくり稽古で30枚復習する',
      unlocked: totalFlashcardsReviewed >= 30,
    },
  ];
}

/**
 * 日付ごとに固定で1語選ばれる「今日の一語（おみくじ）」
 */
export function getDailyOmikujiWord(words: WordItem[]): WordItem | null {
  if (!words || words.length === 0) return null;
  const key = getTodayKey();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % 1000003;
  }
  const idx = Math.abs(hash) % words.length;
  return words[idx];
}
