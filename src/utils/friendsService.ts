import { getUserProfile, getTodayKey, updateUserNickname } from './history';
import { getMasteredWords } from './wordbook';
import { getGamificationStats, getJapaneseRank } from './gamification';
import { getThemePreferences, SeasonThemeId } from './theme';

const FRIEND_ACCOUNT_TOKEN_KEY = 'kobuntimer_friend_account_token_v1';
const FRIEND_ACCOUNT_READY_KEY = 'kobuntimer_friend_account_ready_v1';

export interface CloudStudyProfile {
  friendCode: string;
  nickname: string;
  rankTitle: string;
  rankLevel: number;
  rankSeal: string;
  streakDays: number;
  masteredCount: number;
  totalWordsLearned: number;
  totalStudySeconds: number;
  todayStudySeconds: number;
  lastStudyDate: string;
  bestKarutaCombo: number;
  recentActivity: string;
  seasonTheme: SeasonThemeId;
  updatedAt?: number;
}

export interface IncomingFriendAlert {
  fromCode: string;
  fromNickname: string;
  createdAt: number;
}

function generateRandomToken(): string {
  const arr = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

export function getOrCreateFriendAccountToken(): string {
  try {
    const existing = localStorage.getItem(FRIEND_ACCOUNT_TOKEN_KEY);
    if (existing && existing.length >= 16) return existing;
    const created = generateRandomToken();
    localStorage.setItem(FRIEND_ACCOUNT_TOKEN_KEY, created);
    return created;
  } catch {
    return generateRandomToken();
  }
}

export function hasLocalFriendAccount(): boolean {
  try {
    return Boolean(localStorage.getItem(FRIEND_ACCOUNT_READY_KEY) === '1' && localStorage.getItem(FRIEND_ACCOUNT_TOKEN_KEY));
  } catch {
    return false;
  }
}

function markLocalFriendAccountReady(token?: string): void {
  try {
    if (token) {
      localStorage.setItem(FRIEND_ACCOUNT_TOKEN_KEY, token);
    }
    localStorage.setItem(FRIEND_ACCOUNT_READY_KEY, '1');
  } catch {
    // ignore
  }
}

export function clearLocalFriendAccount(): void {
  try {
    localStorage.removeItem(FRIEND_ACCOUNT_READY_KEY);
  } catch {
    // ignore
  }
}

function sanitizeString(input: string, maxLen: number, fallback: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function buildLocalCloudPayload(nicknameOverride?: string, recentActivity?: string) {
  const localProfile = getUserProfile();
  const masteredCount = getMasteredWords().size;
  const gameStats = getGamificationStats();
  const rank = getJapaneseRank(
    masteredCount,
    localProfile.totalStudySeconds,
    localProfile.streakDays,
    gameStats.bestKarutaCombo,
    localProfile.totalWordsLearned
  );
  const themePrefs = getThemePreferences();
  const todayKey = getTodayKey();
  const nickname = sanitizeString(
    nicknameOverride ?? localProfile.nickname ?? '',
    30,
    '学習者'
  );

  return {
    nickname,
    rankTitle: sanitizeString(rank.title, 40, '入門・初伝'),
    rankLevel: clampInt(rank.level, 1, 20),
    rankSeal: sanitizeString(rank.sealText, 4, '初'),
    streakDays: clampInt(localProfile.streakDays, 0, 50000),
    masteredCount: clampInt(masteredCount, 0, 50000),
    totalWordsLearned: clampInt(localProfile.totalWordsLearned, 0, 10000000),
    totalStudySeconds: clampInt(localProfile.totalStudySeconds, 0, 100000000),
    todayStudySeconds: clampInt(
      localProfile.lastStudyDate === todayKey ? localProfile.todayStudySeconds : 0,
      0,
      1000000
    ),
    lastStudyDate: sanitizeString(localProfile.lastStudyDate || todayKey, 16, todayKey),
    bestKarutaCombo: clampInt(gameStats.bestKarutaCombo, 0, 100000),
    recentActivity: sanitizeString(recentActivity ?? 'ことのは時計で学習中', 80, ''),
    seasonTheme: themePrefs.season,
  };
}

export async function syncMyStudyProfileToServer(options?: {
  nickname?: string;
  recentActivity?: string;
  pin?: string;
}): Promise<{ profile: CloudStudyProfile; hasPin: boolean }> {
  const accountToken = getOrCreateFriendAccountToken();
  const payload = buildLocalCloudPayload(options?.nickname, options?.recentActivity);

  const res = await fetch('/api/friends/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      accountToken,
      ...payload,
      ...(options?.pin && options.pin.trim().length >= 4 ? { pin: options.pin.trim() } : {}),
    }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    profile?: CloudStudyProfile;
    hasPin?: boolean;
  };
  if (!res.ok || !data.profile) {
    throw new Error(data.error || 'プロフィールの同期に失敗しました。');
  }
  markLocalFriendAccountReady(accountToken);
  return { profile: data.profile, hasPin: Boolean(data.hasPin) };
}

export async function recoverFriendAccountWithPin(
  friendCode: string,
  pin: string
): Promise<CloudStudyProfile> {
  const res = await fetch('/api/friends/recover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ friendCode, pin }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    accountToken?: string;
    profile?: CloudStudyProfile;
  };
  if (!res.ok || !data.accountToken || !data.profile) {
    throw new Error(data.error || '引き継ぎに失敗しました。');
  }
  markLocalFriendAccountReady(data.accountToken);
  updateUserNickname(data.profile.nickname);
  return data.profile;
}

export async function loadMyProfileAndFriends(): Promise<{
  myProfile: CloudStudyProfile;
  hasPin: boolean;
  friends: CloudStudyProfile[];
  incomingAlerts: IncomingFriendAlert[];
}> {
  const accountToken = getOrCreateFriendAccountToken();
  await syncMyStudyProfileToServer();

  const res = await fetch('/api/friends/overview', {
    method: 'GET',
    headers: { 'x-friend-token': accountToken },
    cache: 'no-store',
  });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    myProfile?: CloudStudyProfile;
    hasPin?: boolean;
    friends?: CloudStudyProfile[];
    incomingAlerts?: IncomingFriendAlert[];
  };
  if (!res.ok || !data.myProfile) {
    throw new Error(data.error || '仲間データの読み込みに失敗しました。');
  }

  return {
    myProfile: data.myProfile,
    hasPin: Boolean(data.hasPin),
    friends: data.friends || [],
    incomingAlerts: data.incomingAlerts || [],
  };
}

export async function addFriendByCode(rawCodeInput: string): Promise<CloudStudyProfile> {
  const accountToken = getOrCreateFriendAccountToken();
  const res = await fetch('/api/friends/add', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-friend-token': accountToken,
    },
    body: JSON.stringify({ friendCode: rawCodeInput }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string; friend?: CloudStudyProfile };
  if (!res.ok || !data.friend) {
    throw new Error(data.error || '友達の追加に失敗しました。');
  }
  return data.friend;
}

export async function removeFriendByCode(friendCode: string): Promise<void> {
  const accountToken = getOrCreateFriendAccountToken();
  const res = await fetch('/api/friends/remove', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-friend-token': accountToken,
    },
    body: JSON.stringify({ friendCode }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || '削除に失敗しました。');
  }
}

export async function dismissFriendAlert(fromCode: string): Promise<void> {
  const accountToken = getOrCreateFriendAccountToken();
  await fetch('/api/friends/dismiss-alert', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-friend-token': accountToken,
    },
    body: JSON.stringify({ fromCode }),
  });
}
