import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from './firebaseClient';
import { getUserProfile, getTodayKey, updateUserNickname } from './history';
import { getMasteredWords } from './wordbook';
import { getGamificationStats, getJapaneseRank } from './gamification';
import { getThemePreferences, SeasonThemeId } from './theme';

const FRIEND_ACCOUNT_TOKEN_KEY = 'kobuntimer_friend_account_token_v1';
const FRIEND_ACCOUNT_READY_KEY = 'kobuntimer_friend_account_ready_v1';
const FRIEND_CODE_STORAGE_KEY = 'kobuntimer_friend_firestore_code_v1';
const FRIEND_PROFILE_CACHE_KEY = 'kobuntimer_friend_profile_cache_v1';
const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let memoryAccountToken = '';
let memoryAccountReady = false;
let memoryFriendCode = '';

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
  hasPin?: boolean;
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

// Pure JS SHA-256 fallback in case crypto.subtle is unavailable in older WebViews
function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return Array.from(H, v => v.toString(16).padStart(8, '0')).join('');
}

async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  return sha256FallbackHex(input);
}

async function computePinVerifierHash(friendCode: string, pin: string): Promise<string> {
  const cleanPin = (pin || '').trim();
  if (cleanPin.length < 4) return '';
  return sha256Hex(`kobuntimer_pin_v1:${normalizeFriendCode(friendCode)}:${cleanPin}`);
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

export function getStoredFriendCode(): string {
  if (memoryFriendCode && /^[A-Z0-9]{6,12}$/.test(memoryFriendCode)) {
    return memoryFriendCode;
  }
  try {
    const saved = localStorage.getItem(FRIEND_CODE_STORAGE_KEY);
    if (saved && /^[A-Z0-9]{6,12}$/.test(saved)) {
      memoryFriendCode = saved;
      return saved;
    }
  } catch {
    // ignore
  }
  return '';
}

function saveStoredFriendCode(code: string): void {
  const clean = normalizeFriendCode(code);
  if (!/^[A-Z0-9]{6,12}$/.test(clean)) return;
  memoryFriendCode = clean;
  try {
    localStorage.setItem(FRIEND_CODE_STORAGE_KEY, clean);
  } catch {
    // ignore
  }
}

export function hasLocalFriendAccount(): boolean {
  if (memoryAccountReady && memoryFriendCode) return true;
  try {
    return Boolean(
      localStorage.getItem(FRIEND_ACCOUNT_READY_KEY) === '1' &&
        localStorage.getItem(FRIEND_ACCOUNT_TOKEN_KEY) &&
        localStorage.getItem(FRIEND_CODE_STORAGE_KEY)
    );
  } catch {
    return false;
  }
}

function markLocalFriendAccountReady(token: string, friendCode: string): void {
  memoryAccountReady = true;
  memoryAccountToken = token;
  saveStoredFriendCode(friendCode);
  try {
    localStorage.setItem(FRIEND_ACCOUNT_TOKEN_KEY, token);
    localStorage.setItem(FRIEND_ACCOUNT_READY_KEY, '1');
  } catch {
    // ignore
  }
}

export function clearLocalFriendAccount(): void {
  memoryAccountReady = false;
  memoryFriendCode = '';
  try {
    localStorage.removeItem(FRIEND_ACCOUNT_READY_KEY);
    localStorage.removeItem(FRIEND_CODE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function normalizeFriendCode(raw: string): string {
  return (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12);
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

function toTimestampMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'seconds' in val) {
    const sec = Number((val as { seconds: unknown }).seconds);
    if (Number.isFinite(sec)) return sec * 1000;
  }
  return Date.now();
}

function isTransientNetworkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('unavailable') ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('deadline-exceeded') ||
    msg.includes('aborted') ||
    msg.includes('resource-exhausted')
  );
}

function isPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('permission-denied') || msg.includes('missing or insufficient permissions');
}

async function withFirestoreRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await operation();
    } catch (err) {
      lastErr = err;
      if (!isTransientNetworkError(err) || i === maxAttempts - 1) {
        throw err;
      }
      await new Promise(resolve => setTimeout(resolve, 350 * (i + 1)));
    }
  }
  throw lastErr;
}

/**
 * Generates an 8-10 character friend code backed by Firebase Firestore's own
 * globally unique document ID generator (`doc(collection(db, 'friendCodes')).id`)
 * combined with randomness to eliminate collisions.
 */
function buildCandidateCodeFromFirestoreId(firestoreUniqueId: string, attempt: number): string {
  const cleanId = firestoreUniqueId.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (attempt >= 7 && cleanId.length >= 8) {
    // High-entropy fallback directly from Firestore's unique auto-ID
    return cleanId.slice(0, 10);
  }
  let hash = 2166136261 ^ attempt;
  const seedStr = `${firestoreUniqueId}:${attempt}:${Date.now()}:${Math.random()}`;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let code = '';
  let state = hash >>> 0;
  for (let i = 0; i < 8; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const chByte = cleanId.charCodeAt(i % Math.max(1, cleanId.length)) || i;
    code += FRIEND_CODE_ALPHABET[(state ^ chByte) % FRIEND_CODE_ALPHABET.length];
  }
  return code;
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
    seasonTheme: (['sakura', 'aoba', 'momiji', 'yukiume'] as const).includes(themePrefs.season)
      ? themePrefs.season
      : 'yukiume',
  };
}

function mapFirestoreProfile(docId: string, data: Record<string, unknown>): CloudStudyProfile {
  const validSeasons: SeasonThemeId[] = ['sakura', 'aoba', 'momiji', 'yukiume'];
  const rawSeason = data.seasonTheme as SeasonThemeId;
  return {
    friendCode: normalizeFriendCode(String(data.friendCode || docId)),
    nickname: sanitizeString(String(data.nickname || ''), 30, '学習者'),
    rankTitle: sanitizeString(String(data.rankTitle || ''), 40, '入門・初伝'),
    rankLevel: clampInt(Number(data.rankLevel), 1, 20),
    rankSeal: sanitizeString(String(data.rankSeal || ''), 4, '初'),
    streakDays: clampInt(Number(data.streakDays), 0, 50000),
    masteredCount: clampInt(Number(data.masteredCount), 0, 50000),
    totalWordsLearned: clampInt(Number(data.totalWordsLearned), 0, 10000000),
    totalStudySeconds: clampInt(Number(data.totalStudySeconds), 0, 100000000),
    todayStudySeconds: clampInt(Number(data.todayStudySeconds), 0, 1000000),
    lastStudyDate: sanitizeString(String(data.lastStudyDate || ''), 16, ''),
    bestKarutaCombo: clampInt(Number(data.bestKarutaCombo), 0, 100000),
    recentActivity: sanitizeString(String(data.recentActivity || ''), 80, ''),
    seasonTheme: validSeasons.includes(rawSeason) ? rawSeason : 'yukiume',
    hasPin: Boolean(data.hasPin),
    updatedAt: toTimestampMillis(data.updatedAt),
  };
}

function saveCachedProfile(profile: CloudStudyProfile): void {
  try {
    localStorage.setItem(FRIEND_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function getCachedProfile(): CloudStudyProfile | null {
  try {
    const raw = localStorage.getItem(FRIEND_PROFILE_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CloudStudyProfile;
  } catch {
    return null;
  }
}

/**
 * Atomically reserves a unique friend code in Firebase Firestore using
 * Firestore-generated unique IDs + runTransaction collision checks.
 */
async function issueUniqueCodeAndCreateProfile(params: {
  ownerKeyHash: string;
  pinRaw?: string;
  payload: ReturnType<typeof buildLocalCloudPayload>;
}): Promise<{ profile: CloudStudyProfile; hasPin: boolean }> {
  const maxAttempts = 10;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Fetch a globally unique ID generated by Firebase Firestore SDK
    const firestoreUniqueId = doc(collection(db, 'friendCodes')).id;
    const candidateCode = buildCandidateCodeFromFirestoreId(firestoreUniqueId, attempt);
    const pinVerifierHash = await computePinVerifierHash(candidateCode, params.pinRaw || '');
    const hasPin = Boolean(pinVerifierHash);

    try {
      await withFirestoreRetry(() =>
        runTransaction(db, async tx => {
          const codeRef = doc(db, 'friendCodes', candidateCode);
          const profileRef = doc(db, 'userProfiles', candidateCode);
          const secretRef = doc(db, 'friendSecrets', candidateCode);

          const [codeSnap, profileSnap] = await Promise.all([
            tx.get(codeRef),
            tx.get(profileRef),
          ]);

          if (codeSnap.exists() || profileSnap.exists()) {
            throw new Error('CODE_COLLISION');
          }

          tx.set(secretRef, {
            code: candidateCode,
            ownerKeyHash: params.ownerKeyHash,
            pinVerifierHash,
            updatedAt: serverTimestamp(),
          });

          tx.set(codeRef, {
            code: candidateCode,
            nickname: params.payload.nickname,
            createdAt: serverTimestamp(),
          });

          tx.set(profileRef, {
            friendCode: candidateCode,
            ...params.payload,
            hasPin,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        })
      );

      const createdProfile: CloudStudyProfile = {
        friendCode: candidateCode,
        ...params.payload,
        hasPin,
        updatedAt: Date.now(),
      };
      saveCachedProfile(createdProfile);
      return { profile: createdProfile, hasPin };
    } catch (err) {
      if (err instanceof Error && err.message === 'CODE_COLLISION') {
        continue;
      }
      if (isPermissionError(err)) {
        handleFirestoreError(err, OperationType.CREATE, `friendCodes/${candidateCode}`);
      }
      throw err;
    }
  }

  throw new Error('一意の友達コードを生成できませんでした。もう一度お試しください。');
}

export async function syncMyStudyProfileToServer(options?: {
  nickname?: string;
  recentActivity?: string;
  pin?: string;
  allowLocalFallback?: boolean;
}): Promise<{ profile: CloudStudyProfile; hasPin: boolean; syncedToServer: boolean }> {
  const accountToken = getOrCreateFriendAccountToken();
  const ownerKeyHash = await sha256Hex(accountToken);
  const payload = buildLocalCloudPayload(options?.nickname, options?.recentActivity);
  const existingCode = getStoredFriendCode();

  try {
    if (existingCode) {
      const profileRef = doc(db, 'userProfiles', existingCode);
      const existingSnap = await withFirestoreRetry(() => getDoc(profileRef));

      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Record<string, unknown>;
        const secretRef = doc(db, 'friendSecrets', existingCode);
        const pinTrimmed = (options?.pin || '').trim();
        const pinVerifierHash =
          pinTrimmed.length >= 4 ? await computePinVerifierHash(existingCode, pinTrimmed) : null;
        const nextHasPin = pinVerifierHash !== null ? true : Boolean(existingData.hasPin);

        const batch = writeBatch(db);
        if (pinVerifierHash !== null) {
          batch.update(secretRef, {
            ownerKeyHash,
            pinVerifierHash,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(secretRef, {
            ownerKeyHash,
            updatedAt: serverTimestamp(),
          });
        }
        batch.update(profileRef, {
          ...payload,
          hasPin: nextHasPin,
          updatedAt: serverTimestamp(),
        });

        try {
          await withFirestoreRetry(() => batch.commit());
          const updatedProfile: CloudStudyProfile = {
            friendCode: existingCode,
            ...payload,
            hasPin: nextHasPin,
            updatedAt: Date.now(),
          };
          markLocalFriendAccountReady(accountToken, existingCode);
          saveCachedProfile(updatedProfile);
          return { profile: updatedProfile, hasPin: nextHasPin, syncedToServer: true };
        } catch (err) {
          // If this local code belonged to a different secret (stale local state) and no explicit PIN save was requested, issue a fresh unique code
          if (isPermissionError(err) && !pinTrimmed) {
            clearLocalFriendAccount();
          } else if (isPermissionError(err)) {
            handleFirestoreError(err, OperationType.UPDATE, `userProfiles/${existingCode}`);
          } else {
            throw err;
          }
        }
      }
    }

    const created = await issueUniqueCodeAndCreateProfile({
      ownerKeyHash,
      pinRaw: options?.pin,
      payload,
    });
    markLocalFriendAccountReady(accountToken, created.profile.friendCode);
    return {
      profile: created.profile,
      hasPin: created.hasPin,
      syncedToServer: true,
    };
  } catch (err) {
    console.error('Firestore sync error:', err);
    if (options?.allowLocalFallback) {
      const cached = getCachedProfile();
      if (cached && cached.friendCode) {
        return {
          profile: { ...cached, ...payload },
          hasPin: Boolean(cached.hasPin),
          syncedToServer: false,
        };
      }
    }
    throw new Error(formatFriendlyFirestoreError(err, '友達コードの発行・同期に失敗しました。'));
  }
}

function formatFriendlyFirestoreError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('the client is offline') || msg.includes('unavailable') || msg.includes('network')) {
    return 'Firestoreとの通信に失敗しました。インターネット接続をご確認のうえ、再度お試しください。';
  }
  if (msg.includes('Quota exceeded')) {
    return '本日のデータベース利用上限に達しました。明日あらためてお試しください。';
  }
  if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
    return '認証情報の確認に失敗しました。新しい友達コードで再試行してください。';
  }
  if (msg.startsWith('{') && msg.includes('operationType')) {
    return fallback;
  }
  return msg || fallback;
}

export async function recoverFriendAccountWithPin(
  friendCode: string,
  pin: string
): Promise<CloudStudyProfile> {
  const code = normalizeFriendCode(friendCode);
  const cleanPin = (pin || '').trim();
  if (!/^[A-Z0-9]{6,12}$/.test(code) || cleanPin.length < 4) {
    throw new Error('友達コードと4文字以上の合い言葉を入力してください。');
  }

  const profileRef = doc(db, 'userProfiles', code);
  const profileSnap = await withFirestoreRetry(() => getDoc(profileRef));
  if (!profileSnap.exists()) {
    throw new Error('この友達コードが見つかりませんでした。');
  }

  const newToken = generateRandomToken();
  const newOwnerKeyHash = await sha256Hex(newToken);
  const pinVerifierHash = await computePinVerifierHash(code, cleanPin);

  const secretRef = doc(db, 'friendSecrets', code);
  const batch = writeBatch(db);
  batch.update(secretRef, {
    ownerKeyHash: newOwnerKeyHash,
    pinVerifierHash,
    updatedAt: serverTimestamp(),
  });

  try {
    await withFirestoreRetry(() => batch.commit());
  } catch (err) {
    if (isPermissionError(err)) {
      throw new Error('友達コードまたは合い言葉が一致しません。');
    }
    throw new Error(formatFriendlyFirestoreError(err, 'アカウントの引き継ぎに失敗しました。'));
  }

  const mapped = mapFirestoreProfile(code, profileSnap.data() as Record<string, unknown>);
  markLocalFriendAccountReady(newToken, code);
  updateUserNickname(mapped.nickname);
  saveCachedProfile(mapped);
  return mapped;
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
  let myProfile: CloudStudyProfile;
  let hasPin = false;
  let syncedToServer = true;

  if (!options?.skipSync || !getStoredFriendCode()) {
    const syncRes = await syncMyStudyProfileToServer({ allowLocalFallback: true });
    myProfile = syncRes.profile;
    hasPin = syncRes.hasPin;
    syncedToServer = syncRes.syncedToServer;
  } else {
    const code = getStoredFriendCode();
    try {
      const snap = await withFirestoreRetry(() => getDoc(doc(db, 'userProfiles', code)));
      if (snap.exists()) {
        myProfile = mapFirestoreProfile(code, snap.data() as Record<string, unknown>);
        hasPin = Boolean(myProfile.hasPin);
        saveCachedProfile(myProfile);
      } else {
        const syncRes = await syncMyStudyProfileToServer({ allowLocalFallback: true });
        myProfile = syncRes.profile;
        hasPin = syncRes.hasPin;
        syncedToServer = syncRes.syncedToServer;
      }
    } catch {
      const syncRes = await syncMyStudyProfileToServer({ allowLocalFallback: true });
      myProfile = syncRes.profile;
      hasPin = syncRes.hasPin;
      syncedToServer = syncRes.syncedToServer;
    }
  }

  const myCode = myProfile.friendCode;
  if (!syncedToServer) {
    return {
      myProfile,
      hasPin,
      friends: [],
      incomingAlerts: [],
      syncedToServer: false,
    };
  }

  try {
    const [linksSnap, alertsSnap] = await Promise.all([
      withFirestoreRetry(() =>
        getDocs(query(collection(db, 'userProfiles', myCode, 'friends'), limit(50)))
      ),
      withFirestoreRetry(() =>
        getDocs(query(collection(db, 'userProfiles', myCode, 'incomingAlerts'), limit(30)))
      ),
    ]);

    const friendCodes = linksSnap.docs
      .map(d => normalizeFriendCode(String((d.data() as { friendCode?: string }).friendCode || d.id)))
      .filter(c => /^[A-Z0-9]{6,12}$/.test(c));

    const friendDocs = await Promise.all(
      friendCodes.map(async fc => {
        try {
          const s = await withFirestoreRetry(() => getDoc(doc(db, 'userProfiles', fc)));
          if (!s.exists()) return null;
          return mapFirestoreProfile(fc, s.data() as Record<string, unknown>);
        } catch {
          return null;
        }
      })
    );

    const friends = friendDocs.filter((p): p is CloudStudyProfile => p !== null);
    const friendSet = new Set(friends.map(f => f.friendCode));

    const incomingAlerts: IncomingFriendAlert[] = alertsSnap.docs
      .map(d => {
        const data = d.data() as Record<string, unknown>;
        return {
          fromCode: normalizeFriendCode(String(data.fromCode || d.id)),
          fromNickname: sanitizeString(String(data.fromNickname || ''), 30, '仲間'),
          createdAt: toTimestampMillis(data.createdAt),
        };
      })
      .filter(a => a.fromCode && !friendSet.has(a.fromCode));

    return {
      myProfile,
      hasPin,
      friends,
      incomingAlerts,
      syncedToServer: true,
    };
  } catch (err) {
    console.warn('Failed loading friends list from Firestore:', err);
    return {
      myProfile,
      hasPin,
      friends: [],
      incomingAlerts: [],
      syncedToServer: !isTransientNetworkError(err),
    };
  }
}

export async function addFriendByCode(rawCodeInput: string): Promise<CloudStudyProfile> {
  const targetCode = normalizeFriendCode(rawCodeInput);
  if (!/^[A-Z0-9]{6,12}$/.test(targetCode)) {
    throw new Error('友達コードは6〜12文字の半角英数字で入力してください。');
  }

  const syncRes = await syncMyStudyProfileToServer({ allowLocalFallback: false });
  const myProfile = syncRes.profile;
  const myCode = myProfile.friendCode;

  if (targetCode === myCode) {
    throw new Error('ご自身の友達コードは追加できません。');
  }

  const targetProfileRef = doc(db, 'userProfiles', targetCode);
  let targetSnap;
  try {
    targetSnap = await withFirestoreRetry(() => getDoc(targetProfileRef));
  } catch (err) {
    throw new Error(formatFriendlyFirestoreError(err, '友達の検索中に通信エラーが発生しました。'));
  }

  if (!targetSnap.exists()) {
    throw new Error(
      'この友達コードが見つかりませんでした。相手に一度「友達の学習」画面を開いてもらってください。'
    );
  }

  const targetProfile = mapFirestoreProfile(
    targetCode,
    targetSnap.data() as Record<string, unknown>
  );

  const accountToken = getOrCreateFriendAccountToken();
  const ownerKeyHash = await sha256Hex(accountToken);

  const [
    existingMyFriendSnap,
    existingTargetFriendSnap,
    existingIncomingFromTargetSnap,
    existingReverseAlertSnap,
  ] = await Promise.all([
    getDoc(doc(db, 'userProfiles', myCode, 'friends', targetCode)).catch(() => null),
    getDoc(doc(db, 'userProfiles', targetCode, 'friends', myCode)).catch(() => null),
    getDoc(doc(db, 'userProfiles', myCode, 'incomingAlerts', targetCode)).catch(() => null),
    getDoc(doc(db, 'userProfiles', targetCode, 'incomingAlerts', myCode)).catch(() => null),
  ]);

  const batch = writeBatch(db);
  batch.update(doc(db, 'friendSecrets', myCode), {
    ownerKeyHash,
    updatedAt: serverTimestamp(),
  });
  const myFriendRef = doc(db, 'userProfiles', myCode, 'friends', targetCode);
  if (existingMyFriendSnap && existingMyFriendSnap.exists()) {
    batch.update(myFriendRef, {
      nickname: targetProfile.nickname,
    });
  } else {
    batch.set(myFriendRef, {
      ownerCode: myCode,
      friendCode: targetCode,
      nickname: targetProfile.nickname,
      createdAt: serverTimestamp(),
    });
  }

  if (existingIncomingFromTargetSnap && existingIncomingFromTargetSnap.exists()) {
    batch.delete(doc(db, 'userProfiles', myCode, 'incomingAlerts', targetCode));
  }

  if (
    (!existingTargetFriendSnap || !existingTargetFriendSnap.exists()) &&
    (!existingReverseAlertSnap || !existingReverseAlertSnap.exists())
  ) {
    batch.set(doc(db, 'userProfiles', targetCode, 'incomingAlerts', myCode), {
      fromCode: myCode,
      fromNickname: myProfile.nickname,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await withFirestoreRetry(() => batch.commit());
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.WRITE, `userProfiles/${myCode}/friends/${targetCode}`);
    }
    throw new Error(formatFriendlyFirestoreError(err, '友達の追加に失敗しました。'));
  }

  return targetProfile;
}

export async function removeFriendByCode(friendCode: string): Promise<void> {
  const myCode = getStoredFriendCode();
  const targetCode = normalizeFriendCode(friendCode);
  if (!myCode || !targetCode) return;

  const accountToken = getOrCreateFriendAccountToken();
  const ownerKeyHash = await sha256Hex(accountToken);

  const batch = writeBatch(db);
  batch.update(doc(db, 'friendSecrets', myCode), {
    ownerKeyHash,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'userProfiles', myCode, 'friends', targetCode));

  try {
    await withFirestoreRetry(() => batch.commit());
  } catch (err) {
    if (isPermissionError(err)) {
      handleFirestoreError(err, OperationType.DELETE, `userProfiles/${myCode}/friends/${targetCode}`);
    }
    throw new Error(formatFriendlyFirestoreError(err, '削除に失敗しました。'));
  }
}

export async function dismissFriendAlert(fromCode: string): Promise<void> {
  const myCode = getStoredFriendCode();
  const targetFrom = normalizeFriendCode(fromCode);
  if (!myCode || !targetFrom) return;

  const accountToken = getOrCreateFriendAccountToken();
  const ownerKeyHash = await sha256Hex(accountToken);

  const batch = writeBatch(db);
  batch.update(doc(db, 'friendSecrets', myCode), {
    ownerKeyHash,
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'userProfiles', myCode, 'incomingAlerts', targetFrom));

  try {
    await withFirestoreRetry(() => batch.commit());
  } catch (err) {
    console.warn('Dismiss alert failed:', err);
  }
}
