import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Users,
  UserPlus,
  Copy,
  Check,
  RotateCw,
  LogIn,
  LogOut,
  Flame,
  Trophy,
  Clock,
  BookOpen,
  Trash2,
  Sparkles,
  Bell,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, signInWithGoogleForFriends } from '../utils/firebaseClient';
import {
  addFriendByCode,
  CloudStudyProfile,
  dismissFriendNotification,
  FriendWithProfile,
  IncomingFriendAlert,
  loadMyProfileAndFriends,
  removeFriend,
  syncMyStudyProfileToFirestore,
} from '../utils/friendsService';
import { formatDurationHuman, getTodayKey, updateUserNickname } from '../utils/history';
import { SEASON_THEMES } from '../utils/theme';
import { SiteLogo } from './SiteLogo';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';

interface FriendsScreenProps {
  onBackToHome: () => void;
}

type SortKey = 'rank' | 'today' | 'streak' | 'mastered';

export const FriendsScreen: React.FC<FriendsScreenProps> = ({ onBackToHome }) => {
  const [user, setUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [myProfile, setMyProfile] = useState<CloudStudyProfile | null>(null);
  const [friends, setFriends] = useState<FriendWithProfile[]>([]);
  const [incomingAlerts, setIncomingAlerts] = useState<IncomingFriendAlert[]>([]);

  const [friendCodeInput, setFriendCodeInput] = useState<string>('');
  const [isAddingFriend, setIsAddingFriend] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortKey>('rank');

  const [isEditingNick, setIsEditingNick] = useState<boolean>(false);
  const [nickInput, setNickInput] = useState<string>('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const refreshAll = useCallback(async (activeUser: User) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await loadMyProfileAndFriends(activeUser);
      setMyProfile(data.myProfile);
      setNickInput(data.myProfile.nickname);
      setFriends(data.friends);
      setIncomingAlerts(data.incomingAlerts);
    } catch (err) {
      console.error('Friends load error:', err);
      setErrorMsg('学習仲間の読み込みに失敗しました。通信状況を確認してください。');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user) {
      void refreshAll(user);
    } else if (authReady && !user) {
      setMyProfile(null);
      setFriends([]);
      setIncomingAlerts([]);
    }
  }, [authReady, user, refreshAll]);

  const handleSignIn = async () => {
    setErrorMsg(null);
    try {
      const loggedIn = await signInWithGoogleForFriends();
      if (loggedIn) {
        setUser(loggedIn);
      }
    } catch (err) {
      console.warn('Google sign-in failed:', err);
      setErrorMsg('Googleログインに失敗しました。ポップアップがブロックされていないか確認してください。');
    }
  };

  const handleSignOut = async () => {
    await auth.signOut();
    setUser(null);
    setMyProfile(null);
    setFriends([]);
  };

  const handleManualSync = async () => {
    if (!user) return;
    setIsSyncing(true);
    setErrorMsg(null);
    try {
      await refreshAll(user);
      setInfoMsg('最新の学習状況をクラウドへ同期しました。');
      window.setTimeout(() => setInfoMsg(null), 3000);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveNickname = async () => {
    if (!user) return;
    const trimmed = nickInput.trim();
    if (!trimmed) return;
    updateUserNickname(trimmed);
    setIsEditingNick(false);
    setIsSyncing(true);
    try {
      const updated = await syncMyStudyProfileToFirestore(user);
      setMyProfile(updated);
      setInfoMsg('雅号を更新しました。');
      window.setTimeout(() => setInfoMsg(null), 2500);
    } catch {
      setErrorMsg('雅号の更新に失敗しました。');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCopyCode = async () => {
    if (!myProfile) return;
    try {
      await navigator.clipboard.writeText(myProfile.friendCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAddFriend = async (codeOverride?: string, alertId?: string) => {
    if (!user || !myProfile) return;
    const targetCode = codeOverride ?? friendCodeInput;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsAddingFriend(true);
    try {
      const added = await addFriendByCode(user, myProfile, targetCode);
      setFriends(prev => {
        const exists = prev.some(f => f.link.friendUid === added.link.friendUid);
        return exists ? prev : [added, ...prev];
      });
      if (!codeOverride) {
        setFriendCodeInput('');
      }
      if (alertId) {
        await dismissFriendNotification(alertId).catch(() => {});
        setIncomingAlerts(prev => prev.filter(a => a.id !== alertId));
      }
      setInfoMsg(`${added.profile?.nickname || added.link.nickname} さんを友達に追加しました！`);
      window.setTimeout(() => setInfoMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '友達の追加に失敗しました。');
    } finally {
      setIsAddingFriend(false);
    }
  };

  const handleRemoveFriend = async (friendUid: string, friendName: string) => {
    if (!user) return;
    try {
      await removeFriend(user, friendUid);
      setFriends(prev => prev.filter(f => f.link.friendUid !== friendUid));
      setInfoMsg(`${friendName} さんを一覧から外しました。`);
      window.setTimeout(() => setInfoMsg(null), 2500);
    } catch {
      setErrorMsg('削除に失敗しました。');
    }
  };

  const handleDismissAlert = async (alertId: string) => {
    try {
      await dismissFriendNotification(alertId);
      setIncomingAlerts(prev => prev.filter(a => a.id !== alertId));
    } catch {
      // ignore
    }
  };

  const todayKey = getTodayKey();

  const sortedParticipants = useMemo(() => {
    if (!myProfile) return [];
    const list: Array<{ isMe: boolean; profile: CloudStudyProfile }> = [
      { isMe: true, profile: myProfile },
      ...friends
        .filter((f): f is { link: FriendWithProfile['link']; profile: CloudStudyProfile } =>
          Boolean(f.profile)
        )
        .map(f => ({ isMe: false, profile: f.profile })),
    ];

    list.sort((a, b) => {
      if (sortBy === 'today') {
        const at = a.profile.lastStudyDate === todayKey ? a.profile.todayStudySeconds : 0;
        const bt = b.profile.lastStudyDate === todayKey ? b.profile.todayStudySeconds : 0;
        if (bt !== at) return bt - at;
      } else if (sortBy === 'streak') {
        if (b.profile.streakDays !== a.profile.streakDays) {
          return b.profile.streakDays - a.profile.streakDays;
        }
      } else if (sortBy === 'mastered') {
        if (b.profile.masteredCount !== a.profile.masteredCount) {
          return b.profile.masteredCount - a.profile.masteredCount;
        }
      }
      if (b.profile.rankLevel !== a.profile.rankLevel) {
        return b.profile.rankLevel - a.profile.rankLevel;
      }
      return b.profile.totalWordsLearned - a.profile.totalWordsLearned;
    });

    return list;
  }, [myProfile, friends, sortBy, todayKey]);

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col relative z-10">
      <header className="sticky top-0 z-30 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ホーム</span>
            </button>
            <SiteLogo className="w-7 h-7" />
            <h1 className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18] truncate">
              仲間・友達の学習状況
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <ThemeSwitcherBar compact />
            </div>
            {user && (
              <>
                <button
                  type="button"
                  onClick={handleManualSync}
                  disabled={isSyncing || isLoading}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#2F5D46] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isSyncing || isLoading ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">最新に更新</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-xs font-medium text-[#5C544B] flex items-center gap-1 cursor-pointer"
                  title="ログアウト"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ログアウト</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6">
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-[#FDF2F0] border border-[#B83B2A]/45 text-xs text-[#8C2A1C] flex items-center gap-2 animate-wa-rise">
            <AlertCircle className="w-4 h-4 shrink-0 text-[#B83B2A]" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#2F5D46]/40 text-xs text-[#2F5D46] flex items-center gap-2 font-semibold animate-wa-rise">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>{infoMsg}</span>
          </div>
        )}

        {/* ==================== NOT SIGNED IN ==================== */}
        {authReady && !user && (
          <div className="wa-card rounded-3xl p-6 sm:p-10 text-center max-w-xl mx-auto space-y-5 animate-wa-rise">
            <div className="w-16 h-16 rounded-2xl bg-[#FDF2F0] border border-[#B83B2A]/35 text-[#B83B2A] mx-auto flex items-center justify-center">
              <Users className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18]">
                学習仲間とつながる
              </h2>
              <p className="text-xs sm:text-sm text-[#5C544B] leading-relaxed">
                Googleアカウントでログインすると、あなた専用の「友達コード」が発行されます。友達を追加すると、お互いの段位・連続学習日数・習得語数・本日の学習状況を確認して励まし合えます。
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignIn}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-sm font-bold inline-flex items-center gap-2 shadow-md cursor-pointer transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Googleでログインして始める</span>
            </button>
          </div>
        )}

        {/* ==================== SIGNED IN CONTENT ==================== */}
        {user && (
          <>
            {/* My Card & Friend Code */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <section className="lg:col-span-7 wa-card rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[#B83B2A] text-[#FCF9F2] font-mincho font-bold text-2xl flex items-center justify-center shadow-sm shrink-0">
                      {myProfile?.rankSeal || '初'}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-mincho text-[#8C2A1C] font-bold">
                        {myProfile?.rankTitle || '読込中...'}（第{myProfile?.rankLevel || 1}位）
                      </div>
                      {isEditingNick ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={30}
                            value={nickInput}
                            onChange={e => setNickInput(e.target.value)}
                            className="px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] text-sm font-bold text-[#1F1B18] w-44"
                          />
                          <button
                            type="button"
                            onClick={handleSaveNickname}
                            className="px-2.5 py-1 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                          >
                            保存
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2 className="font-mincho text-xl font-bold text-[#1F1B18]">
                            {myProfile?.nickname || '読み込み中...'}
                          </h2>
                          <button
                            type="button"
                            onClick={() => setIsEditingNick(true)}
                            className="p-1 rounded hover:bg-[#EFE8D8] text-[#5C544B] cursor-pointer"
                            title="雅号を変更"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Shareable Friend Code */}
                  <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] space-y-1">
                    <div className="text-[10px] font-bold text-[#5C544B]">あなたの友達コード</div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base sm:text-lg font-bold tracking-widest text-[#B83B2A]">
                        {myProfile?.friendCode || '--------'}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        disabled={!myProfile}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#FCF9F2] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#2F5D46]" />
                            <span className="text-[#2F5D46]">済</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>コピー</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {myProfile && (
                  <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#E5DEC9] text-center text-xs">
                    <div className="p-2 rounded-xl bg-[#F5F0E6]">
                      <div className="text-[10px] text-[#6B635B]">連続</div>
                      <div className="font-mono font-bold text-[#B83B2A]">{myProfile.streakDays}日</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F5F0E6]">
                      <div className="text-[10px] text-[#6B635B]">習得</div>
                      <div className="font-mono font-bold text-[#2F5D46]">{myProfile.masteredCount}語</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F5F0E6]">
                      <div className="text-[10px] text-[#6B635B]">累計語数</div>
                      <div className="font-mono font-bold text-[#1E3F5A]">{myProfile.totalWordsLearned}語</div>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F5F0E6]">
                      <div className="text-[10px] text-[#6B635B]">本日</div>
                      <div className="font-mono font-bold text-[#1F1B18]">
                        {myProfile.lastStudyDate === todayKey
                          ? formatDurationHuman(myProfile.todayStudySeconds)
                          : '0秒'}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Add Friend Form */}
              <section className="lg:col-span-5 wa-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-mincho font-bold text-base text-[#1F1B18]">
                    <UserPlus className="w-4 h-4 text-[#B83B2A]" />
                    <span>友達コードで仲間を追加</span>
                  </div>
                  <p className="text-xs text-[#5C544B] leading-relaxed">
                    友達から共有してもらった8文字の「友達コード」を入力すると、お互いの学習状況を見ることができます。
                  </p>
                </div>

                <form
                  onSubmit={e => {
                    e.preventDefault();
                    void handleAddFriend();
                  }}
                  className="space-y-2.5"
                >
                  <input
                    type="text"
                    value={friendCodeInput}
                    onChange={e => setFriendCodeInput(e.target.value.toUpperCase())}
                    placeholder="例：AB12CD34"
                    maxLength={12}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] font-mono text-sm font-bold tracking-widest uppercase focus:outline-none focus:border-[#B83B2A]"
                  />
                  <button
                    type="submit"
                    disabled={isAddingFriend || !friendCodeInput.trim()}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 text-[#FCF9F2] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{isAddingFriend ? '検索中...' : '友達を追加する'}</span>
                  </button>
                </form>
              </section>
            </div>

            {/* Incoming Alerts (People who added you) */}
            {incomingAlerts.length > 0 && (
              <section className="wa-card rounded-2xl p-4 sm:p-5 border border-[#C6A463] space-y-3">
                <div className="flex items-center gap-2 text-xs font-mincho font-bold text-[#8C2A1C]">
                  <Bell className="w-4 h-4 text-[#B83B2A]" />
                  <span>あなたを友達追加した仲間（1タップで追加できます）</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {incomingAlerts.map(alert => (
                    <div
                      key={alert.id}
                      className="p-3 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1F1B18] truncate">
                          {alert.fromNickname} さん
                        </div>
                        <div className="text-[10px] font-mono text-[#5C544B]">
                          コード：{alert.fromCode}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleAddFriend(alert.fromCode, alert.id)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-[#B83B2A] text-[#FCF9F2] text-[11px] font-bold cursor-pointer"
                        >
                          追加する
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDismissAlert(alert.id)}
                          className="min-h-[34px] px-2 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] text-[11px] text-[#5C544B] cursor-pointer"
                        >
                          閉じる
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Friends Leaderboard & Progress View */}
            <section className="wa-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5DEC9] pb-3.5">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#B46914]" />
                  <h2 className="font-mincho text-lg font-bold text-[#1F1B18]">
                    仲間との精進比べ（{friends.length}人の友達）
                  </h2>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap text-xs">
                  {([
                    { id: 'rank', label: '段位順' },
                    { id: 'today', label: '本日学習順' },
                    { id: 'streak', label: '連続日数順' },
                    { id: 'mastered', label: '習得語数順' },
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSortBy(tab.id)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg border font-semibold cursor-pointer transition-colors ${
                        sortBy === tab.id
                          ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                          : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B] hover:bg-[#EFE8D8]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading && friends.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#5C544B]">
                  仲間の学習データを読み込み中...
                </div>
              ) : friends.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-mincho font-bold text-[#1F1B18]">
                    まだ友達が登録されていません
                  </p>
                  <p className="text-xs text-[#5C544B]">
                    上のフォームから友達コードを入力するか、ご自身のコード「{myProfile?.friendCode}」を友達に共有してみてください。
                  </p>
                </div>
              ) : null}

              <div className="space-y-3">
                {sortedParticipants.map((entry, idx) => {
                  const p = entry.profile;
                  const studiedToday = p.lastStudyDate === todayKey && p.todayStudySeconds > 0;
                  const seasonBadge = SEASON_THEMES[p.seasonTheme]?.shortName || '雪梅';

                  return (
                    <div
                      key={p.uid}
                      className={`p-4 rounded-2xl border transition-colors ${
                        entry.isMe
                          ? 'bg-[#FDF2F0] border-[#B83B2A]/45'
                          : 'bg-[#FCF9F2] border-[#DDD4C0]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono text-sm font-bold text-[#6B635B] w-6 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="w-11 h-11 rounded-xl bg-[#B83B2A] text-[#FCF9F2] font-mincho font-bold text-xl flex items-center justify-center shrink-0">
                            {p.rankSeal}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mincho font-bold text-base text-[#1F1B18] truncate">
                                {p.nickname}
                              </span>
                              {entry.isMe && (
                                <span className="px-1.5 py-0.5 rounded bg-[#B83B2A] text-[#FCF9F2] text-[10px] font-bold">
                                  あなた
                                </span>
                              )}
                              {studiedToday && (
                                <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#2F5D46]/30 text-[#2F5D46] text-[10px] font-bold">
                                  本日学習済
                                </span>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-[#F5F0E6] border border-[#DDD4C0] text-[10px] text-[#5C544B]">
                                {seasonBadge}の庭
                              </span>
                            </div>
                            <div className="text-xs text-[#5C544B] flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-[#8C2A1C]">{p.rankTitle}</span>
                              {p.recentActivity && (
                                <>
                                  <span>・</span>
                                  <span className="truncate max-w-[240px]">{p.recentActivity}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 sm:gap-4 flex-wrap text-xs shrink-0 pl-9 sm:pl-0">
                          <div className="flex items-center gap-1 text-[#B83B2A] font-mono font-bold">
                            <Flame className="w-3.5 h-3.5" />
                            <span>{p.streakDays}日</span>
                          </div>
                          <div className="flex items-center gap-1 text-[#2F5D46] font-mono font-bold">
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>習得 {p.masteredCount}語</span>
                          </div>
                          <div className="flex items-center gap-1 text-[#1E3F5A] font-mono font-bold">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              本日 {p.lastStudyDate === todayKey ? formatDurationHuman(p.todayStudySeconds) : '0秒'}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#6B635B]">
                            累計 {p.totalWordsLearned}語
                          </div>

                          {!entry.isMe && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveFriend(p.uid, p.nickname)}
                              className="p-1.5 rounded-lg hover:bg-[#FDF2F0] text-[#8C8378] hover:text-[#B83B2A] cursor-pointer"
                              title="友達から外す"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
