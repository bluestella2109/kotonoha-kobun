import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import { getUserProfile, getTodayKey } from './history';
import { getMasteredWords } from './wordbook';
import { getGamificationStats, getJapaneseRank } from './gamification';
import { getThemePreferences, SeasonThemeId } from './theme';

export interface CloudStudyProfile {
  uid: string;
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
}

export interface FriendLinkEntry {
  ownerUid: string;
  friendUid: string;
  friendCode: string;
  nickname: string;
}

export interface FriendWithProfile {
  link: FriendLinkEntry;
  profile: CloudStudyProfile | null;
}

export interface IncomingFriendAlert {
  id: string;
  fromUid: string;
  toUid: string;
  fromCode: string;
  fromNickname: string;
}

/**
 * Firebase Auth UIDから決定的で共有しやすい8文字英数字の友達コードを生成
 */
export function deriveFriendCode(uid: string): string {
  const clean = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < uid.length; i++) {
    const c = uid.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  let v1 = h1 >>> 0;
  let v2 = h2 >>> 0;
  for (let i = 0; i < 4; i++) {
    out += alphabet[v1 % alphabet.length];
    v1 = Math.floor(v1 / alphabet.length);
  }
  for (let i = 0; i < 4; i++) {
    out += alphabet[v2 % alphabet.length];
    v2 = Math.floor(v2 / alphabet.length);
  }
  if (out.length < 6 && clean.length >= 6) {
    return clean.slice(0, 8);
  }
  return out;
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

export function buildLocalCloudPayload(user: User, recentActivity?: string): CloudStudyProfile {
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
  const fallbackName = sanitizeString(user.displayName || '', 30, '名無しの門下生');
  const nickname = sanitizeString(localProfile.nickname || fallbackName, 30, '名無しの門下生');

  return {
    uid: user.uid,
    friendCode: deriveFriendCode(user.uid),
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

export async function syncMyStudyProfileToFirestore(
  user: User,
  recentActivity?: string
): Promise<CloudStudyProfile> {
  const payload = buildLocalCloudPayload(user, recentActivity);
  const profilePath = `userProfiles/${user.uid}`;
  const profileRef = doc(db, 'userProfiles', user.uid);
  const codePath = `friendCodes/${payload.friendCode}`;
  const codeRef = doc(db, 'friendCodes', payload.friendCode);

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = snap.data() as Partial<CloudStudyProfile>;
      await updateDoc(profileRef, {
        nickname: payload.nickname,
        rankTitle: payload.rankTitle,
        rankLevel: payload.rankLevel,
        rankSeal: payload.rankSeal,
        streakDays: payload.streakDays,
        masteredCount: payload.masteredCount,
        totalWordsLearned: payload.totalWordsLearned,
        totalStudySeconds: payload.totalStudySeconds,
        todayStudySeconds: payload.todayStudySeconds,
        lastStudyDate: payload.lastStudyDate,
        bestKarutaCombo: payload.bestKarutaCombo,
        recentActivity: recentActivity
          ? payload.recentActivity
          : sanitizeString(existingData.recentActivity || payload.recentActivity, 80, ''),
        seasonTheme: payload.seasonTheme,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }

  try {
    const codeSnap = await getDoc(codeRef);
    if (!codeSnap.exists()) {
      await setDoc(codeRef, {
        code: payload.friendCode,
        ownerUid: user.uid,
        nickname: payload.nickname,
        createdAt: serverTimestamp(),
      });
    } else if ((codeSnap.data()?.nickname as string | undefined) !== payload.nickname) {
      await updateDoc(codeRef, {
        nickname: payload.nickname,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, codePath);
  }

  return payload;
}

export async function loadMyProfileAndFriends(user: User): Promise<{
  myProfile: CloudStudyProfile;
  friends: FriendWithProfile[];
  incomingAlerts: IncomingFriendAlert[];
}> {
  const myProfile = await syncMyStudyProfileToFirestore(user);

  const friendsPath = `userProfiles/${user.uid}/friends`;
  let friendLinks: FriendLinkEntry[] = [];
  try {
    const q = query(collection(db, friendsPath), limit(30));
    const snap = await getDocs(q);
    friendLinks = snap.docs.map(d => d.data() as FriendLinkEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, friendsPath);
  }

  const friends: FriendWithProfile[] = await Promise.all(
    friendLinks.map(async link => {
      const targetPath = `userProfiles/${link.friendUid}`;
      try {
        const snap = await getDoc(doc(db, 'userProfiles', link.friendUid));
        return {
          link,
          profile: snap.exists() ? (snap.data() as CloudStudyProfile) : null,
        };
      } catch (err) {
        console.warn(`Failed reading friend profile ${targetPath}:`, err);
        return { link, profile: null };
      }
    })
  );

  let incomingAlerts: IncomingFriendAlert[] = [];
  const notifPath = 'friendNotifications';
  try {
    const notifQ = query(
      collection(db, notifPath),
      where('toUid', '==', user.uid),
      limit(20)
    );
    const notifSnap = await getDocs(notifQ);
    const friendUidSet = new Set(friendLinks.map(f => f.friendUid));
    incomingAlerts = notifSnap.docs
      .map(d => ({
        id: d.id,
        ...(d.data() as Omit<IncomingFriendAlert, 'id'>),
      }))
      .filter(alert => !friendUidSet.has(alert.fromUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, notifPath);
  }

  return { myProfile, friends, incomingAlerts };
}

export async function addFriendByCode(
  user: User,
  myProfile: CloudStudyProfile,
  rawCodeInput: string
): Promise<FriendWithProfile> {
  const normalizedCode = rawCodeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{6,12}$/.test(normalizedCode)) {
    throw new Error('友達コードは6〜12文字の半角英数字で入力してください。');
  }
  if (normalizedCode === myProfile.friendCode) {
    throw new Error('ご自身の友達コードは追加できません。');
  }

  const codePath = `friendCodes/${normalizedCode}`;
  let targetUid = '';
  let targetNickname = '仲間';
  try {
    const codeSnap = await getDoc(doc(db, 'friendCodes', normalizedCode));
    if (!codeSnap.exists()) {
      throw new Error('この友達コードは見つかりませんでした。相手に一度「仲間ページ」を開いてもらってください。');
    }
    const data = codeSnap.data();
    targetUid = String(data.ownerUid || '');
    targetNickname = sanitizeString(String(data.nickname || '仲間'), 30, '仲間');
  } catch (err) {
    if (err instanceof Error && err.message.includes('見つかりませんでした')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.GET, codePath);
  }

  if (!targetUid || targetUid === user.uid) {
    throw new Error('有効な相手のアカウントが見つかりませんでした。');
  }

  const linkPath = `userProfiles/${user.uid}/friends/${targetUid}`;
  const linkRef = doc(db, 'userProfiles', user.uid, 'friends', targetUid);
  const linkEntry: FriendLinkEntry = {
    ownerUid: user.uid,
    friendUid: targetUid,
    friendCode: normalizedCode,
    nickname: targetNickname,
  };

  try {
    const existingLink = await getDoc(linkRef);
    if (!existingLink.exists()) {
      await setDoc(linkRef, {
        ...linkEntry,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, linkPath);
  }

  // Send gentle one-time notification so friend can add back easily
  const notifId = `${user.uid}_${targetUid}`;
  const notifPath = `friendNotifications/${notifId}`;
  try {
    const notifRef = doc(db, 'friendNotifications', notifId);
    const notifSnap = await getDoc(notifRef);
    if (!notifSnap.exists()) {
      await setDoc(notifRef, {
        fromUid: user.uid,
        toUid: targetUid,
        fromCode: myProfile.friendCode,
        fromNickname: myProfile.nickname,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn(`Notification skipped for ${notifPath}:`, err);
  }

  let friendProfile: CloudStudyProfile | null = null;
  const friendProfilePath = `userProfiles/${targetUid}`;
  try {
    const profSnap = await getDoc(doc(db, 'userProfiles', targetUid));
    if (profSnap.exists()) {
      friendProfile = profSnap.data() as CloudStudyProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, friendProfilePath);
  }

  return {
    link: linkEntry,
    profile: friendProfile,
  };
}

export async function removeFriend(user: User, friendUid: string): Promise<void> {
  const path = `userProfiles/${user.uid}/friends/${friendUid}`;
  try {
    await deleteDoc(doc(db, 'userProfiles', user.uid, 'friends', friendUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function dismissFriendNotification(notifId: string): Promise<void> {
  const path = `friendNotifications/${notifId}`;
  try {
    await deleteDoc(doc(db, 'friendNotifications', notifId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
