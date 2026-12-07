import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Users,
  UserPlus,
  Copy,
  Check,
  RotateCw,
  Flame,
  Trophy,
  Clock,
  BookOpen,
  Trash2,
  Sparkles,
  Bell,
  Edit3,
  AlertCircle,
  Link2,
  KeyRound,
} from 'lucide-react';
import {
  addFriendByCode,
  CloudStudyProfile,
  dismissFriendAlert,
  hasLocalFriendAccount,
  IncomingFriendAlert,
  loadMyProfileAndFriends,
  recoverFriendAccountWithPin,
  removeFriendByCode,
  syncMyStudyProfileToServer,
} from '../utils/friendsService';
import {
  formatDurationHuman,
  getTodayKey,
  getUserProfile,
  updateUserNickname,
} from '../utils/history';
import { SEASON_THEMES } from '../utils/theme';
import { SiteLogo } from './SiteLogo';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';

interface FriendsScreenProps {
  onBackToHome: () => void;
  initialFriendCode?: string;
}

type SortKey = 'rank' | 'today' | 'streak' | 'mastered';

export const FriendsScreen: React.FC<FriendsScreenProps> = ({
  onBackToHome,
  initialFriendCode = '',
}) => {
  const localNick = getUserProfile().nickname.trim();
  const [isAccountReady, setIsAccountReady] = useState<boolean>(
    () => hasLocalFriendAccount() || Boolean(localNick)
  );
  const [setupMode, setSetupMode] = useState<'new' | 'recover'>('new');
  const [setupNick, setSetupNick] = useState<string>(() => localNick);
  const [setupPin, setSetupPin] = useState<string>('');
  const [recoverCode, setRecoverCode] = useState<string>('');
  const [recoverPin, setRecoverPin] = useState<string>('');
  const [isSubmittingSetup, setIsSubmittingSetup] = useState<boolean>(false);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isServerSynced, setIsServerSynced] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [myProfile, setMyProfile] = useState<CloudStudyProfile | null>(null);
  const [hasPin, setHasPin] = useState<boolean>(false);
  const [friends, setFriends] = useState<CloudStudyProfile[]>([]);
  const [incomingAlerts, setIncomingAlerts] = useState<IncomingFriendAlert[]>([]);

  const [friendCodeInput, setFriendCodeInput] = useState<string>(() => initialFriendCode);
  const [isAddingFriend, setIsAddingFriend] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortKey>('rank');

  const [isEditingNick, setIsEditingNick] = useState<boolean>(false);
  const [nickInput, setNickInput] = useState<string>(() => localNick);
  const [showPinEditor, setShowPinEditor] = useState<boolean>(false);
  const [newPinInput, setNewPinInput] = useState<string>('');
  const skipNextAutoRefreshRef = React.useRef<boolean>(false);

  const refreshAll = useCallback(async (skipSync = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await loadMyProfileAndFriends({ skipSync });
      setMyProfile(data.myProfile);
      setHasPin(data.hasPin);
      setIsServerSynced(data.syncedToServer);
      setNickInput(data.myProfile.nickname);
      setFriends(data.friends);
      setIncomingAlerts(data.incomingAlerts);
    } catch (err) {
      console.error('Friends load error:', err);
      setErrorMsg(
        err instanceof Error ? err.message : '学習仲間の読み込みに失敗しました。'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAccountReady) {
      const shouldSkipSync = skipNextAutoRefreshRef.current;
      skipNextAutoRefreshRef.current = false;
      void refreshAll(shouldSkipSync);
    }
  }, [isAccountReady, refreshAll]);

  useEffect(() => {
    if (initialFriendCode) {
      setFriendCodeInput(initialFriendCode.toUpperCase());
    }
  }, [initialFriendCode]);

  const handleCreateQuickAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = setupNick.trim();
    if (!trimmed) {
      setErrorMsg('雅号（ニックネーム）を入力してください。');
      return;
    }
    const pinTrimmed = setupPin.trim();
    if (pinTrimmed.length > 0 && pinTrimmed.length < 4) {
      setErrorMsg('合い言葉を設定する場合は4文字以上で入力してください（空欄のままでも開始できます）。');
      return;
    }
    setErrorMsg(null);
    setIsSubmittingSetup(true);
    try {
      updateUserNickname(trimmed);
      const res = await syncMyStudyProfileToServer({
        nickname: trimmed,
        pin: pinTrimmed,
        allowLocalFallback: true,
      });
      setMyProfile(res.profile);
      setHasPin(res.hasPin);
      setIsServerSynced(res.syncedToServer);
      setNickInput(res.profile.nickname);
      skipNextAutoRefreshRef.current = true;
      setIsAccountReady(true);
      setInfoMsg(
        res.syncedToServer
          ? `友達コード「${res.profile.friendCode}」を発行しました！`
          : `友達コード「${res.profile.friendCode}」を発行しました（現在ローカル保存モード）`
      );
      window.setTimeout(() => setInfoMsg(null), 4000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '登録に失敗しました。');
    } finally {
      setIsSubmittingSetup(false);
    }
  };

  const handleRecoverAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmittingSetup(true);
    try {
      const profile = await recoverFriendAccountWithPin(recoverCode, recoverPin);
      setMyProfile(profile);
      setIsServerSynced(true);
      setNickInput(profile.nickname);
      skipNextAutoRefreshRef.current = true;
      setIsAccountReady(true);
      setInfoMsg('別端末のアカウントを引き継ぎました！');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '引き継ぎに失敗しました。');
    } finally {
      setIsSubmittingSetup(false);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setErrorMsg(null);
    try {
      await refreshAll(false);
      setInfoMsg('最新の学習状況を同期しました。');
      window.setTimeout(() => setInfoMsg(null), 2600);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveNickname = async () => {
    const trimmed = nickInput.trim();
    if (!trimmed) return;
    updateUserNickname(trimmed);
    setIsEditingNick(false);
    setIsSyncing(true);
    try {
      const updated = await syncMyStudyProfileToServer({
        nickname: trimmed,
        allowLocalFallback: true,
      });
      setMyProfile(updated.profile);
      setIsServerSynced(updated.syncedToServer);
      setInfoMsg('雅号を更新しました。');
      window.setTimeout(() => setInfoMsg(null), 2500);
    } catch {
      setErrorMsg('雅号の更新に失敗しました。');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPinInput.trim().length < 4) {
      setErrorMsg('合い言葉は4文字以上で設定してください。');
      return;
    }
    setErrorMsg(null);
    setIsSyncing(true);
    try {
      const updated = await syncMyStudyProfileToServer({
        pin: newPinInput.trim(),
        allowLocalFallback: false,
      });
      setHasPin(updated.hasPin);
      setIsServerSynced(updated.syncedToServer);
      setNewPinInput('');
      setShowPinEditor(false);
      setInfoMsg('引き継ぎ用の合い言葉を保存しました。');
      window.setTimeout(() => setInfoMsg(null), 3000);
    } catch {
      setErrorMsg('合い言葉の保存に失敗しました。');
    } finally {
      setIsSyncing(false);
    }
  };

  const copyTextSafely = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below for iframe / Safari restrictions
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyCode = async () => {
    if (!myProfile) return;
    const ok = await copyTextSafely(myProfile.friendCode);
    if (ok) {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    }
  };

  const handleCopyInviteLink = async () => {
    if (!myProfile) return;
    const url = `${window.location.origin}/?friend=${myProfile.friendCode}`;
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    }
  };

  const handleAddFriend = async (codeOverride?: string, alertFromCode?: string) => {
    const targetCode = codeOverride ?? friendCodeInput;
    setErrorMsg(null);
    setInfoMsg(null);
    setIsAddingFriend(true);
    try {
      const added = await addFriendByCode(targetCode);
      setFriends(prev => {
        const exists = prev.some(f => f.friendCode === added.friendCode);
        return exists ? prev.map(f => (f.friendCode === added.friendCode ? added : f)) : [added, ...prev];
      });
      if (!codeOverride) {
        setFriendCodeInput('');
      }
      if (alertFromCode) {
        setIncomingAlerts(prev => prev.filter(a => a.fromCode !== alertFromCode));
      }
      setInfoMsg(`${added.nickname} さんを友達に追加しました！`);
      window.setTimeout(() => setInfoMsg(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '友達の追加に失敗しました。');
    } finally {
      setIsAddingFriend(false);
    }
  };

  const handleRemoveFriend = async (friendCode: string, friendName: string) => {
    try {
      await removeFriendByCode(friendCode);
      setFriends(prev => prev.filter(f => f.friendCode !== friendCode));
      setInfoMsg(`${friendName} さんを一覧から外しました。`);
      window.setTimeout(() => setInfoMsg(null), 2500);
    } catch {
      setErrorMsg('削除に失敗しました。');
    }
  };

  const handleDismissAlert = async (fromCode: string) => {
    try {
      await dismissFriendAlert(fromCode);
      setIncomingAlerts(prev => prev.filter(a => a.fromCode !== fromCode));
    } catch {
      // ignore
    }
  };

  const todayKey = getTodayKey();

  const sortedParticipants = useMemo(() => {
    if (!myProfile) return [];
    const list: Array<{ isMe: boolean; profile: CloudStudyProfile }> = [
      { isMe: true, profile: myProfile },
      ...friends.map(f => ({ isMe: false, profile: f })),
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
            {isAccountReady && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing || isLoading}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#2F5D46] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncing || isLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">最新に更新</span>
              </button>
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

        {isAccountReady && !isServerSynced && (
          <div className="p-3.5 rounded-xl bg-[#FDF9EE] border border-[#C6A463] text-xs text-[#6B5416] flex items-center justify-between gap-3 flex-wrap">
            <span>
              現在サーバーと未同期のため、この端末内の仮コードを表示しています（通信が回復すると自動で同じコードのまま同期されます）。
            </span>
            <button
              type="button"
              onClick={() => void handleManualSync()}
              disabled={isSyncing}
              className="px-3 py-1.5 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] font-bold shrink-0 cursor-pointer disabled:opacity-50"
            >
              再同期する
            </button>
          </div>
        )}

        {/* ==================== INSTANT SETUP (NO GOOGLE LOGIN NEEDED) ==================== */}
        {!isAccountReady && (
          <div className="wa-card rounded-3xl p-6 sm:p-8 max-w-xl mx-auto space-y-5 animate-wa-rise">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#FDF2F0] border border-[#B83B2A]/35 text-[#B83B2A] flex items-center justify-center shrink-0">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-mincho text-lg sm:text-xl font-bold text-[#1F1B18]">
                  ニックネームだけで仲間とつながる
                </h2>
                <p className="text-xs text-[#5C544B]">
                  ログイン手続きは不要です。お名前を入れるだけですぐに友達コードが発行されます。
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EFE8D8] border border-[#DDD4C0] text-xs">
              <button
                type="button"
                onClick={() => {
                  setSetupMode('new');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-lg font-bold cursor-pointer transition-colors ${
                  setupMode === 'new' ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs' : 'text-[#5C544B]'
                }`}
              >
                新しく始める
              </button>
              <button
                type="button"
                onClick={() => {
                  setSetupMode('recover');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-lg font-bold cursor-pointer transition-colors ${
                  setupMode === 'recover' ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs' : 'text-[#5C544B]'
                }`}
              >
                別端末から引き継ぐ
              </button>
            </div>

            {setupMode === 'new' ? (
              <form onSubmit={handleCreateQuickAccount} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#1F1B18]">
                    雅号（ニックネーム）<span className="text-[#B83B2A] ml-1">*必須</span>
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    required
                    value={setupNick}
                    onChange={e => setSetupNick(e.target.value)}
                    placeholder="例：さくら、太郎"
                    className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] text-sm font-semibold focus:outline-none focus:border-[#B83B2A]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#5C544B]">
                    引き継ぎ用の合い言葉（任意・4文字以上）
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={setupPin}
                    onChange={e => setSetupPin(e.target.value)}
                    placeholder="別のiPadやスマホに引き継ぐ際に使用（あとでも設定可）"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] text-xs focus:outline-none focus:border-[#1E3F5A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingSetup || !setupNick.trim()}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 text-[#FCF9F2] text-sm font-bold flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isSubmittingSetup ? '準備中...' : '友達コードを発行して始める'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRecoverAccount} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#1F1B18]">自分の友達コード</label>
                  <input
                    type="text"
                    maxLength={12}
                    required
                    value={recoverCode}
                    onChange={e => setRecoverCode(e.target.value.toUpperCase())}
                    placeholder="例：AB12CD34"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] font-mono text-sm font-bold tracking-widest uppercase"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#1F1B18]">設定した合い言葉</label>
                  <input
                    type="text"
                    maxLength={32}
                    required
                    value={recoverPin}
                    onChange={e => setRecoverPin(e.target.value)}
                    placeholder="4文字以上の合い言葉"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSubmittingSetup || !recoverCode.trim() || recoverPin.trim().length < 4}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1E3F5A] hover:bg-[#173248] disabled:opacity-45 text-[#FCF9F2] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{isSubmittingSetup ? '確認中...' : 'この端末へ引き継ぐ'}</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* ==================== READY CONTENT ==================== */}
        {isAccountReady && (
          <>
            {/* My Card & Shareable Friend Code */}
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

                  {/* Shareable Friend Code + Invite URL */}
                  <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] space-y-1.5">
                    <div className="text-[10px] font-bold text-[#5C544B]">あなたの友達コード</div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-base sm:text-lg font-bold tracking-widest text-[#B83B2A] mr-1">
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
                            <span>コード</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        disabled={!myProfile}
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#FCF9F2] hover:bg-[#EFE8D8] border border-[#CFC5B0] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="開くだけで友達追加できるURLをコピー"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#2F5D46]" />
                            <span className="text-[#2F5D46]">URL済</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            <span>招待URL</span>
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

                {/* Optional PIN backup row */}
                <div className="pt-2 border-t border-[#E5DEC9]/70 flex items-center justify-between gap-2 flex-wrap text-[11px] text-[#5C544B]">
                  <span className="flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#1E3F5A]" />
                    <span>
                      引き継ぎ用合い言葉：{hasPin ? '設定済み' : '未設定（別端末へ引き継ぐ場合に設定）'}
                    </span>
                  </span>
                  {!showPinEditor ? (
                    <button
                      type="button"
                      onClick={() => setShowPinEditor(true)}
                      className="text-[#1E3F5A] font-bold hover:underline cursor-pointer"
                    >
                      {hasPin ? '変更する' : '合い言葉を設定'}
                    </button>
                  ) : (
                    <form onSubmit={handleSavePin} className="flex items-center gap-1.5">
                      <input
                        type="text"
                        maxLength={32}
                        value={newPinInput}
                        onChange={e => setNewPinInput(e.target.value)}
                        placeholder="4文字以上"
                        className="px-2 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] text-xs w-28"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPinEditor(false)}
                        className="px-2 py-1 rounded-lg border border-[#CFC5B0] text-xs cursor-pointer"
                      >
                        取消
                      </button>
                    </form>
                  )}
                </div>
              </section>

              {/* Add Friend Form */}
              <section className="lg:col-span-5 wa-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-mincho font-bold text-base text-[#1F1B18]">
                    <UserPlus className="w-4 h-4 text-[#B83B2A]" />
                    <span>友達コードで仲間を追加</span>
                  </div>
                  <p className="text-xs text-[#5C544B] leading-relaxed">
                    友達の8文字コードを入力して追加すると、お互いの段位・連続日数・今日の学習時間をいつでも確認できます。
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
                      key={alert.fromCode}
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
                          onClick={() => void handleAddFriend(alert.fromCode, alert.fromCode)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-[#B83B2A] text-[#FCF9F2] text-[11px] font-bold cursor-pointer"
                        >
                          追加する
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDismissAlert(alert.fromCode)}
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
                <div className="py-8 text-center space-y-2">
                  <p className="text-sm font-mincho font-bold text-[#1F1B18]">
                    まだ友達が登録されていません
                  </p>
                  <p className="text-xs text-[#5C544B]">
                    上のフォームから友達コードを入力するか、「招待URL」を友達に送ってみてください。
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
                      key={p.friendCode}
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
                              本日{' '}
                              {p.lastStudyDate === todayKey
                                ? formatDurationHuman(p.todayStudySeconds)
                                : '0秒'}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#6B635B]">
                            累計 {p.totalWordsLearned}語
                          </div>

                          {!entry.isMe && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveFriend(p.friendCode, p.nickname)}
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
