import { getUserProfile, getTodayKey, updateUserNickname } from './history';
import { getMasteredWords } from './wordbook';
import { getGamificationStats, getJapaneseRank } from './gamification';
import { getThemePreferences, SeasonThemeId } from './theme';

const FRIEND_ACCOUNT_TOKEN_KEY = 'kobuntimer_friend_account_token_v1';
const FRIEND_ACCOUNT_READY_KEY = 'kobuntimer_friend_account_ready_v1';
const FRIEND_LOCAL_CODE_KEY = 'kobuntimer_friend_local_code_v1';
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let memoryAccountToken = '';
let memoryAccountReady = false;
let memoryLocalCode = '';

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

function generateLocalFriendCodeFromToken(token: string): string {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let code = '';
  let seed = hash >>> 0;
  for (let i = 0; i < 8; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    code += FRIEND_CODE_ALPHABET[seed % FRIEND_CODE_ALPHABET.length];
  }
  return code;
}

export function getOrCreateFriendAccountToken(): string {
  if (memoryAccountToken && memoryAccountToken.length >= 16) {
    return memoryAccountToken;
  }
  try {
    const existing = localStorage.getItem(FRIEND_ACCOUNT_TOKEN_KEY);
    if (existing && existing.length >= 16) {
      memoryAccountToken = existing;
      return existing;
    }
    const created = generateRandomToken();
    memoryAccountToken = created;
    localStorage.setItem(FRIEND_ACCOUNT_TOKEN_KEY, created);
    return created;
  } catch {
    const created = generateRandomToken();
    memoryAccountToken = created;
    return created;
  }
}

function getOrCreateLocalFriendCode(token: string): string {
  if (memoryLocalCode && /^[A-Z0-9]{6,12}$/.test(memoryLocalCode)) {
    return memoryLocalCode;
  }
  try {
    const saved = localStorage.getItem(FRIEND_LOCAL_CODE_KEY);
    if (saved && /^[A-Z0-9]{6,12}$/.test(saved)) {
      memoryLocalCode = saved;
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  const generated = generateLocalFriendCodeFromToken(token);
  saveLocalFriendCode(generated);
  return generated;
}

function saveLocalFriendCode(code: string): void {
  if (!code) return;
  memoryLocalCode = code;
  try {
    localStorage.setItem(FRIEND_LOCAL_CODE_KEY, code);
  } catch {
    // ignore storage errors
  }
}

export function hasLocalFriendAccount(): boolean {
  if (memoryAccountReady) return true;
  try {
    return Boolean(
      localStorage.getItem(FRIEND_ACCOUNT_READY_KEY) === '1' &&
        localStorage.getItem(FRIEND_ACCOUNT_TOKEN_KEY)
    );
  } catch {
    return false;
  }
}

function markLocalFriendAccountReady(token?: string, friendCode?: string): void {
  memoryAccountReady = true;
  if (token) {
    memoryAccountToken = token;
  }
  if (friendCode) {
    saveLocalFriendCode(friendCode);
  }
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
  memoryAccountReady = false;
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

function buildLocalFallbackProfile(
  token: string,
  nicknameOverride?: string,
  recentActivity?: string
): CloudStudyProfile {
  const payload = buildLocalCloudPayload(nicknameOverride, recentActivity);
  const friendCode = getOrCreateLocalFriendCode(token);
  return {
    friendCode,
    ...payload,
    updatedAt: Date.now(),
  };
}

async function parseJsonSafe<T>(res: Response): Promise<{ ok: boolean; status: number; data: T | null }> {
  let raw = '';
  try {
    raw = await res.text();
  } catch {
    return { ok: res.ok, status: res.status, data: null };
  }
  if (!raw) {
    return { ok: res.ok, status: res.status, data: null };
  }
  try {
    return { ok: res.ok, status: res.status, data: JSON.parse(raw) as T };
  } catch {
    return { ok: false, status: res.status, data: null };
  }
}

export async function syncMyStudyProfileToServer(options?: {
  nickname?: string;
  recentActivity?: string;
  pin?: string;
  allowLocalFallback?: boolean;
}): Promise<{ profile: CloudStudyProfile; hasPin: boolean; syncedToServer: boolean }> {
  const accountToken = getOrCreateFriendAccountToken();
  const payload = buildLocalCloudPayload(options?.nickname, options?.recentActivity);
  const preferredCode = getOrCreateLocalFriendCode(accountToken);

  try {
    const res = await fetch('/api/friends/sync', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'x-friend-token': accountToken,
      },
      body: JSON.stringify({
        accountToken,
        preferredCode,
        ...payload,
        ...(options?.pin && options.pin.trim().length >= 4 ? { pin: options.pin.trim() } : {}),
      }),
    });

    const parsed = await parseJsonSafe<{
      ok?: boolean;
      error?: string;
      profile?: CloudStudyProfile;
      hasPin?: boolean;
    }>(res);

    if (res.ok && parsed.data?.profile) {
      markLocalFriendAccountReady(accountToken, parsed.data.profile.friendCode);
      return {
        profile: parsed.data.profile,
        hasPin: Boolean(parsed.data.hasPin),
        syncedToServer: true,
      };
    }

    if (parsed.data?.error && res.status === 400 && !options?.allowLocalFallback) {
      throw new Error(parsed.data.error);
    }
  } catch (err) {
    if (options?.allowLocalFallback === false) {
      throw err instanceof Error ? err : new Error('プロフィールの同期に失敗しました。');
    }
  }

  // Graceful local fallback so issuing a friend code never fails in offline / static environments
  const fallbackProfile = buildLocalFallbackProfile(
    accountToken,
    options?.nickname,
    options?.recentActivity
  );
  markLocalFriendAccountReady(accountToken, fallbackProfile.friendCode);
  return {
    profile: fallbackProfile,
    hasPin: false,
    syncedToServer: false,
  };
}

export async function recoverFriendAccountWithPin(
  friendCode: string,
  pin: string
): Promise<CloudStudyProfile> {
  const res = await fetch('/api/friends/recover', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ friendCode, pin }),
  });

  const parsed = await parseJsonSafe<{
    ok?: boolean;
    error?: string;
    accountToken?: string;
    profile?: CloudStudyProfile;
  }>(res);

  if (!res.ok || !parsed.data?.accountToken || !parsed.data?.profile) {
    throw new Error(
      parsed.data?.error || 'サーバーに接続できないか、コード・合い言葉が一致しませんでした。'
    );
  }
  markLocalFriendAccountReady(parsed.data.accountToken, parsed.data.profile.friendCode);
  updateUserNickname(parsed.data.profile.nickname);
  return parsed.data.profile;
}

export async function loadMyProfileAndFriends(options?: {
  skipSync?: boolean;
}): Promise<{
  myProfile: CloudStudyProfile;
  hasPin: boolean;
  friends: CloudStudyProfile[];
  incomingAlerts: IncomingFriendAlert[];
  syncedToServer: boolean;
}> {
  const accountToken = getOrCreateFriendAccountToken();
  let syncResult: { profile: CloudStudyProfile; hasPin: boolean; syncedToServer: boolean } | null = null;

  if (!options?.skipSync) {
    syncResult = await syncMyStudyProfileToServer({ allowLocalFallback: true });
  }

  try {
    const res = await fetch('/api/friends/overview', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { 'x-friend-token': accountToken },
      cache: 'no-store',
    });
    const parsed = await parseJsonSafe<{
      ok?: boolean;
      error?: string;
      myProfile?: CloudStudyProfile;
      hasPin?: boolean;
      friends?: CloudStudyProfile[];
      incomingAlerts?: IncomingFriendAlert[];
    }>(res);

    if (res.ok && parsed.data?.myProfile) {
      markLocalFriendAccountReady(accountToken, parsed.data.myProfile.friendCode);
      return {
        myProfile: parsed.data.myProfile,
        hasPin: Boolean(parsed.data.hasPin),
        friends: parsed.data.friends || [],
        incomingAlerts: parsed.data.incomingAlerts || [],
        syncedToServer: true,
      };
    }
  } catch {
    // Fall back gracefully below
  }

  const fallbackProfile = syncResult?.profile ?? buildLocalFallbackProfile(accountToken);
  markLocalFriendAccountReady(accountToken, fallbackProfile.friendCode);
  return {
    myProfile: fallbackProfile,
    hasPin: syncResult?.hasPin ?? false,
    friends: [],
    incomingAlerts: [],
    syncedToServer: false,
  };
}

export async function addFriendByCode(rawCodeInput: string): Promise<CloudStudyProfile> {
  const accountToken = getOrCreateFriendAccountToken();
  // Ensure our profile is registered on the server before adding a friend
  await syncMyStudyProfileToServer({ allowLocalFallback: true });

  const res = await fetch('/api/friends/add', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'x-friend-token': accountToken,
    },
    body: JSON.stringify({ friendCode: rawCodeInput, accountToken }),
  });
  const parsed = await parseJsonSafe<{ ok?: boolean; error?: string; friend?: CloudStudyProfile }>(
    res
  );
  if (!res.ok || !parsed.data?.friend) {
    throw new Error(
      parsed.data?.error || '友達の追加に失敗しました。通信状況を確認してください。'
    );
  }
  return parsed.data.friend;
}

export async function removeFriendByCode(friendCode: string): Promise<void> {
  const accountToken = getOrCreateFriendAccountToken();
  const res = await fetch('/api/friends/remove', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'x-friend-token': accountToken,
    },
    body: JSON.stringify({ friendCode, accountToken }),
  });
  if (!res.ok) {
    const parsed = await parseJsonSafe<{ error?: string }>(res);
    throw new Error(parsed.data?.error || '削除に失敗しました。');
  }
}

export async function dismissFriendAlert(fromCode: string): Promise<void> {
  const accountToken = getOrCreateFriendAccountToken();
  await fetch('/api/friends/dismiss-alert', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'x-friend-token': accountToken,
    },
    body: JSON.stringify({ fromCode, accountToken }),
  });
}
