import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { TimerSettings, WordItem, ScreenDisplayMode } from './types';
import {
  getKobunWords,
  parseCsv,
  getLatestRawCsvText,
  generateCsvString,
  setCachedKobunWords,
  setLatestRawCsvText,
} from './utils/csv';
import {
  getInitialSheetWords,
  getLastSyncTimestamp,
  fetchRealtimeGoogleSheetWords,
  fetchAuthorizedGoogleSheetWords,
  writeWordToGoogleSheet,
  extractSpreadsheetId,
  extractSheetGid,
  getEditSpreadsheetUrl,
  saveEditSpreadsheetUrl,
  getStoredRawCsvText,
  getConfiguredSheetUrl,
  saveConfiguredSheetUrl,
  clearSheetCache,
  DEFAULT_GOOGLE_SHEET_URL,
} from './utils/googleSheets';
import {
  initGoogleAuth,
  googleSignIn,
  googleSignOut,
  getGoogleAccessToken,
  getCurrentGoogleUser,
} from './utils/googleAuth';
import { formatMeaningsPlain, parseMeaningEntries } from './utils/meaning';
import { HomeScreen } from './components/HomeScreen';
import { TimerScreen } from './components/TimerScreen';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { NicknameModal } from './components/NicknameModal';
import { AdminModal } from './components/AdminModal';
import { WordOverridePatch } from './components/AdminDebugPanel';
import { WordbookScreen } from './components/WordbookScreen';
import { SheetWriteConfirmModal } from './components/SheetWriteConfirmModal';
import {
  getWordOverrides,
  saveWordOverride,
  removeWordOverride,
  clearAllWordOverrides,
  applyWordOverrides,
  getAddedWords,
  saveAddedWord,
  removeAddedWord,
  purgeLegacyPlaceholderData,
  WordOverrideMap,
} from './utils/admin';

const STORAGE_KEY = 'kobuntimer_settings_v2';
const POLL_INTERVAL_MS = 12000;

const DEFAULT_SETTINGS: TimerSettings = {
  intervalSeconds: 10,
  cooldownSeconds: 1.0,
  rangeStart: 1,
  rangeEnd: 46,
  displayMode: 'word_and_timer',
  soundEnabled: true,
  soundType: 'chime',
  soundVolume: 0.8,
  speechEnabled: true,
  showKanji: true,
  showConjugation: true,
  showMeaning: true,
  showNotes: true,
  meaningTimingMode: 'immediate',
  meaningDelaySeconds: 2.0,
  shuffle: false,
  loop: false,
};

export default function App() {
  useEffect(() => {
    purgeLegacyPlaceholderData();
    try {
      localStorage.removeItem('kobuntimer_settings_v1');
    } catch {
      // ignore
    }
  }, []);

  const [settings, setSettings] = useState<TimerSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const minLimit = parsed.unrestrictedTimeRange ? 0.5 : 5;
        const maxLimit = parsed.unrestrictedTimeRange ? 60 : 20;
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          intervalSeconds: Math.max(minLimit, Math.min(maxLimit, parsed.intervalSeconds || 10)),
          cooldownSeconds: parsed.cooldownSeconds ?? 1.0,
          displayMode: parsed.displayMode || 'word_and_timer',
        };
      }
    } catch (e) {
      console.warn('Failed to parse saved settings:', e);
    }
    return DEFAULT_SETTINGS;
  });

  const [view, setView] = useState<'home' | 'timer' | 'wordbook'>('home');
  const [customSessionWordIds, setCustomSessionWordIds] = useState<number[] | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'display' | 'time' | 'range' | 'audio' | 'data'>('display');
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isNicknameOpen, setIsNicknameOpen] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);

  const [wordOverrides, setWordOverrides] = useState<WordOverrideMap>(() => getWordOverrides());
  const [addedWords, setAddedWords] = useState<WordItem[]>(() => getAddedWords());
  const [sheetUrl, setSheetUrl] = useState<string>(() => getConfiguredSheetUrl());
  const [editSheetUrl, setEditSheetUrl] = useState<string>(() => getEditSpreadsheetUrl());
  const [rawCsvText, setRawCsvText] = useState<string>(() => getStoredRawCsvText() || getLatestRawCsvText());

  const [sheetWords, setSheetWords] = useState<WordItem[]>(() => getInitialSheetWords());
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [lastSyncedTime, setLastSyncedTime] = useState<number | null>(() => getLastSyncTimestamp());
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);

  // Google Auth & Sheets Write-back states
  const [isGoogleAuthenticated, setIsGoogleAuthenticated] = useState<boolean>(() => Boolean(getGoogleAccessToken()));
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(() => getCurrentGoogleUser()?.email ?? null);
  const [pendingSheetWrite, setPendingSheetWrite] = useState<{
    word: WordItem;
    action: 'add' | 'edit';
  } | null>(null);
  const [isWritingSheet, setIsWritingSheet] = useState(false);
  const [sheetWriteError, setSheetWriteError] = useState<string | null>(null);

  const lastSyncedCsvRef = useRef<string>(rawCsvText);
  const lastSyncedCountRef = useRef<number>(sheetWords.length);
  const lastSyncAttemptRef = useRef<number>(0);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      user => {
        setIsGoogleAuthenticated(true);
        setGoogleUserEmail(user.email || null);
      },
      () => {
        setIsGoogleAuthenticated(Boolean(getGoogleAccessToken()));
        if (!getCurrentGoogleUser()) {
          setGoogleUserEmail(null);
        }
      }
    );
    return () => unsubscribe();
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    const res = await googleSignIn();
    if (res) {
      setIsGoogleAuthenticated(true);
      setGoogleUserEmail(res.user.email || null);
      setSheetWriteError(null);
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    await googleSignOut();
    setIsGoogleAuthenticated(false);
    setGoogleUserEmail(null);
  }, []);

  const handleSaveEditSheetUrl = useCallback((url: string) => {
    saveEditSpreadsheetUrl(url);
    setEditSheetUrl(url);
    setSheetWriteError(null);
  }, []);

  const syncWordsToServer = useCallback(async (csvText: string) => {
    try {
      await fetch('/api/words', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText }),
      });
    } catch (err) {
      console.warn('Server word sync skipped:', err);
    }
  }, []);

  const handleSyncSheet = useCallback(
    async (isManual = true, overrideUrl?: string) => {
      const activeUrl = (overrideUrl ?? sheetUrl ?? DEFAULT_GOOGLE_SHEET_URL).trim();
      lastSyncAttemptRef.current = Date.now();

      const accessToken = getGoogleAccessToken();
      const editId = extractSpreadsheetId(editSheetUrl);

      // Prefer authenticated live Sheets API when signed in + edit URL configured (avoids /pub CDN delay)
      if (accessToken && editId) {
        if (isManual) setIsSyncingSheet(true);
        try {
          const authResult = await fetchAuthorizedGoogleSheetWords({
            spreadsheetId: editId,
            accessToken,
            gid: extractSheetGid(editSheetUrl),
          });
          const csvGenerated = generateCsvString(authResult.words);
          lastSyncedCsvRef.current = csvGenerated;
          lastSyncedCountRef.current = authResult.words.length;
          setSheetWords(authResult.words);
          setRawCsvText(csvGenerated);
          setLatestRawCsvText(csvGenerated);
          setLastSyncedTime(authResult.timestamp);

          if (isManual) {
            setSyncFeedback(`スプレッドシート（API直接）から最新 ${authResult.words.length} 単語を取得しました。`);
            setTimeout(() => setSyncFeedback(null), 3500);
          }
          if (isManual) setIsSyncingSheet(false);
          return;
        } catch (authErr) {
          console.warn('Authorized Sheets API read failed, falling back to published CSV:', authErr);
          if (isManual) setIsSyncingSheet(false);
        }
      }

      if (!activeUrl) {
        const bundled = getKobunWords();
        setSheetWords(bundled);
        setRawCsvText(getLatestRawCsvText());
        return;
      }

      if (isManual) {
        setIsSyncingSheet(true);
      }

      try {
        const result = await fetchRealtimeGoogleSheetWords(activeUrl);
        const changed = result.csvText !== lastSyncedCsvRef.current;

        if (changed || lastSyncedCountRef.current !== result.words.length) {
          lastSyncedCsvRef.current = result.csvText;
          lastSyncedCountRef.current = result.words.length;
          setSheetWords(result.words);
          setRawCsvText(result.csvText);
        }
        setLastSyncedTime(result.timestamp);

        if (isManual) {
          setSyncFeedback(`スプレッドシートから最新 ${result.words.length} 単語を取得しました。`);
          setTimeout(() => setSyncFeedback(null), 3500);
        }
      } catch (err) {
        console.warn('Spreadsheet fetch error:', err);
        if (isManual) {
          setSyncFeedback('スプレッドシートの取得に失敗しました。現在のデータを使用します。');
          setTimeout(() => setSyncFeedback(null), 4000);
        }
      } finally {
        if (isManual) {
          setIsSyncingSheet(false);
        }
      }
    },
    [sheetUrl, editSheetUrl]
  );

  // Initial sync on mount & whenever sheetUrl changes
  useEffect(() => {
    void handleSyncSheet(false);
  }, [sheetUrl, handleSyncSheet]);

  // Real-time automatic background polling & window focus re-sync
  useEffect(() => {
    if (!sheetUrl.trim()) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void handleSyncSheet(false);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastSyncAttemptRef.current < 3000) return;
      void handleSyncSheet(false);
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [sheetUrl, handleSyncSheet]);

  const handleSaveSheetUrl = useCallback((url: string) => {
    const trimmed = url.trim() || DEFAULT_GOOGLE_SHEET_URL;
    saveConfiguredSheetUrl(trimmed);
    setSheetUrl(trimmed);
    if (extractSpreadsheetId(trimmed)) {
      setEditSheetUrl(getEditSpreadsheetUrl());
    }
    clearSheetCache();
  }, []);

  const handleOpenSettings = useCallback(
    (tab: 'display' | 'time' | 'range' | 'audio' | 'data' = 'display') => {
      setSettingsTab(tab);
      setIsSettingsOpen(true);
    },
    []
  );

  const handleOpenHistory = useCallback(() => setIsHistoryOpen(true), []);
  const handleOpenNickname = useCallback(() => setIsNicknameOpen(true), []);
  const handleOpenWordbook = useCallback(() => setView('wordbook'), []);
  const handleOpenAdmin = useCallback(() => setIsAdminOpen(true), []);

  const handleStartWithRange = useCallback((start: number, end: number) => {
    setCustomSessionWordIds(null);
    setSettings(prev => ({
      ...prev,
      rangeStart: start,
      rangeEnd: end,
    }));
    setView('timer');
  }, []);

  const handleStartSelectedWords = useCallback((wordIds: number[]) => {
    if (wordIds.length === 0) return;
    setCustomSessionWordIds(wordIds);
    setView('timer');
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  }, [settings]);

  const masterWords: WordItem[] = useMemo(() => {
    let base: WordItem[];
    if (settings.customCsvText && settings.customCsvText.trim()) {
      const parsed = parseCsv(settings.customCsvText);
      base = parsed.length > 0 ? parsed : sheetWords;
    } else {
      base = sheetWords;
    }
    return applyWordOverrides(base, wordOverrides, addedWords);
  }, [settings.customCsvText, sheetWords, wordOverrides, addedWords]);

  const getCurrentBaseWords = useCallback((): WordItem[] => {
    if (settings.customCsvText && settings.customCsvText.trim()) {
      const parsed = parseCsv(settings.customCsvText);
      if (parsed.length > 0) return parsed;
    }
    return sheetWords;
  }, [settings.customCsvText, sheetWords]);

  const propagateWordChanges = useCallback(
    (nextOverrides: WordOverrideMap, nextAdded: WordItem[], expandedId?: number) => {
      const base = getCurrentBaseWords();
      const nextMaster = applyWordOverrides(base, nextOverrides, nextAdded);
      const nextCsv = generateCsvString(nextMaster);

      setRawCsvText(nextCsv);
      setLatestRawCsvText(nextCsv);
      setCachedKobunWords(nextMaster);

      setSettings(prev => {
        const shouldUpdateCsv = Boolean(prev.customCsvText && prev.customCsvText.trim());
        const nextRangeEnd =
          expandedId !== undefined && expandedId > prev.rangeEnd
            ? expandedId
            : prev.rangeEnd;
        if (!shouldUpdateCsv && nextRangeEnd === prev.rangeEnd) {
          return prev;
        }
        return {
          ...prev,
          ...(shouldUpdateCsv ? { customCsvText: nextCsv } : {}),
          rangeEnd: nextRangeEnd,
        };
      });

      void syncWordsToServer(nextCsv);
    },
    [getCurrentBaseWords, syncWordsToServer]
  );

  const handleRequestSheetWrite = useCallback((word: WordItem, action: 'add' | 'edit') => {
    setSheetWriteError(null);
    setPendingSheetWrite({ word, action });
  }, []);

  const handleAddWord = useCallback(
    (newWord: Omit<WordItem, 'isCustomAdded'>) => {
      const updated = saveAddedWord(newWord);
      setAddedWords([...updated]);
      propagateWordChanges(wordOverrides, updated, newWord.id);

      const savedItem = updated.find(w => w.id === newWord.id) || {
        ...newWord,
        isCustomAdded: true,
      };
      handleRequestSheetWrite(savedItem, 'add');
    },
    [wordOverrides, propagateWordChanges, handleRequestSheetWrite]
  );

  const handleRemoveAddedWord = useCallback(
    (id: number) => {
      const updated = removeAddedWord(id);
      setAddedWords([...updated]);
      propagateWordChanges(wordOverrides, updated);
    },
    [wordOverrides, propagateWordChanges]
  );

  const handleSaveWordOverride = useCallback(
    (id: number, patch: WordOverridePatch) => {
      const updated = saveWordOverride(id, patch);
      setWordOverrides({ ...updated });
      propagateWordChanges(updated, addedWords);

      const base = getCurrentBaseWords();
      const merged = applyWordOverrides(base, updated, addedWords).find(w => w.id === id);
      if (merged) {
        handleRequestSheetWrite(merged, 'edit');
      } else {
        const meanings =
          patch.meanings && patch.meanings.length > 0
            ? patch.meanings
            : parseMeaningEntries(patch.meaning || '');
        handleRequestSheetWrite(
          {
            id,
            word: patch.word || '',
            kanji: patch.kanji || '',
            partOfSpeech: patch.partOfSpeech || '',
            conjugation: patch.conjugation || '',
            meaning: formatMeaningsPlain(meanings) || patch.meaning || '',
            meanings,
            notes: patch.notes || '',
            relatedForms: patch.relatedForms || [],
          },
          'edit'
        );
      }
    },
    [addedWords, propagateWordChanges, getCurrentBaseWords, handleRequestSheetWrite]
  );

  const handleConfirmSheetWrite = useCallback(
    async (targetSheetUrl: string) => {
      if (!pendingSheetWrite) return;
      const spreadsheetId = extractSpreadsheetId(targetSheetUrl);
      const token = getGoogleAccessToken();
      if (!spreadsheetId || !token) {
        setSheetWriteError('Googleアカウントの認証、または編集用スプレッドシートURLを確認してください。');
        return;
      }

      setIsWritingSheet(true);
      setSheetWriteError(null);
      try {
        const gid = extractSheetGid(targetSheetUrl);
        const result = await writeWordToGoogleSheet({
          spreadsheetId,
          accessToken: token,
          word: pendingSheetWrite.word,
          gid,
        });

        // Clear local pending override/addition once persisted cleanly to Sheet
        const writtenId = pendingSheetWrite.word.id;
        const nextOv = removeWordOverride(writtenId);
        const nextAdded = removeAddedWord(writtenId);
        setWordOverrides({ ...nextOv });
        setAddedWords([...nextAdded]);

        // Refresh immediately via Sheets API so updated data reflects right away
        try {
          const fresh = await fetchAuthorizedGoogleSheetWords({
            spreadsheetId,
            accessToken: token,
            gid,
          });
          const csvGenerated = generateCsvString(fresh.words);
          lastSyncedCsvRef.current = csvGenerated;
          lastSyncedCountRef.current = fresh.words.length;
          setSheetWords(fresh.words);
          setRawCsvText(csvGenerated);
          setLatestRawCsvText(csvGenerated);
          setLastSyncedTime(fresh.timestamp);
        } catch {
          // fallback if immediate refresh fails
        }

        setPendingSheetWrite(null);
        setSyncFeedback(
          `No.${writtenId}「${pendingSheetWrite.word.word}」をスプレッドシートへ${
            result.action === 'updated' ? `更新（${result.rowNumber}行目）` : '追記'
          }しました。`
        );
        setTimeout(() => setSyncFeedback(null), 4000);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'スプレッドシート書き込み中にエラーが発生しました。';
        setSheetWriteError(msg);
      } finally {
        setIsWritingSheet(false);
      }
    },
    [pendingSheetWrite]
  );

  const handleRemoveWordOverride = useCallback(
    (id: number) => {
      const updated = removeWordOverride(id);
      setWordOverrides({ ...updated });
      propagateWordChanges(updated, addedWords);
    },
    [addedWords, propagateWordChanges]
  );

  const handleClearAllWordOverrides = useCallback(() => {
    clearAllWordOverrides();
    setWordOverrides({});
    setAddedWords([]);
    fetch('/api/words/reset', { method: 'POST' }).catch(() => {});
  }, []);

  const maxWordId = useMemo(
    () => (masterWords.length > 0 ? Math.max(...masterWords.map(w => w.id)) : 0),
    [masterWords]
  );

  const maxAllowedRangeId = Math.max(380, maxWordId);

  // Keep user's chapter selection (up to 380) intact instead of shrinking it when sheet only has first few rows
  useEffect(() => {
    setSettings(prev => {
      const clampedStart = Math.max(1, Math.min(prev.rangeStart, maxAllowedRangeId));
      const clampedEnd = Math.max(clampedStart, Math.min(prev.rangeEnd, maxAllowedRangeId));
      if (clampedStart === prev.rangeStart && clampedEnd === prev.rangeEnd) {
        return prev;
      }
      return {
        ...prev,
        rangeStart: clampedStart,
        rangeEnd: clampedEnd,
      };
    });
  }, [maxAllowedRangeId]);

  const sessionWords: WordItem[] = useMemo(() => {
    if (masterWords.length === 0) return [];
    let slice: WordItem[];

    if (customSessionWordIds && customSessionWordIds.length > 0) {
      const idSet = new Set(customSessionWordIds);
      const selected = masterWords.filter(w => idSet.has(w.id));
      slice = selected.length > 0 ? selected : masterWords;
    } else {
      slice = masterWords.filter(w => w.id >= settings.rangeStart && w.id <= settings.rangeEnd);
    }

    if (settings.shuffle && slice.length > 1) {
      const shuffled = [...slice];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      return shuffled;
    }

    return slice;
  }, [masterWords, customSessionWordIds, settings.rangeStart, settings.rangeEnd, settings.shuffle]);

  const handleStart = useCallback(() => {
    const matched = masterWords.filter(w => w.id >= settings.rangeStart && w.id <= settings.rangeEnd);
    if (matched.length === 0) return;
    setCustomSessionWordIds(null);
    setView('timer');
  }, [masterWords, settings.rangeStart, settings.rangeEnd]);

  const handleExit = useCallback(() => {
    setCustomSessionWordIds(null);
    setView('home');
  }, []);

  const handleQuickIntervalChange = useCallback((sec: number) => {
    setSettings(prev => ({
      ...prev,
      intervalSeconds: Math.max(prev.unrestrictedTimeRange ? 0.5 : 5, Math.min(prev.unrestrictedTimeRange ? 60 : 20, sec)),
    }));
  }, []);

  const handleQuickRangeChange = useCallback(
    (start: number, end: number) => {
      const safeStart = Math.max(1, Math.min(start, maxAllowedRangeId));
      const safeEnd = Math.max(safeStart, Math.min(maxAllowedRangeId, end));
      setSettings(prev => ({
        ...prev,
        rangeStart: safeStart,
        rangeEnd: safeEnd,
      }));
    },
    [maxAllowedRangeId]
  );

  const handleDisplayModeChange = useCallback((mode: ScreenDisplayMode) => {
    setSettings(prev => ({
      ...prev,
      displayMode: mode,
    }));
  }, []);

  const handleToggleSpeech = useCallback(() => {
    setSettings(prev => ({
      ...prev,
      speechEnabled: !prev.speechEnabled,
    }));
  }, []);

  useEffect(() => {
    const isAnyModalOpen =
      isSettingsOpen || isHistoryOpen || isNicknameOpen || isAdminOpen || Boolean(pendingSheetWrite);
    if (view !== 'home' || isAnyModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleStart();
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        handleOpenSettings('display');
      } else if (e.code === 'KeyW') {
        e.preventDefault();
        handleOpenWordbook();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        handleOpenHistory();
      } else if (e.code === 'KeyN') {
        e.preventDefault();
        handleOpenNickname();
      } else if (e.code === 'KeyA') {
        e.preventDefault();
        handleOpenAdmin();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    view,
    isSettingsOpen,
    isHistoryOpen,
    isNicknameOpen,
    isAdminOpen,
    pendingSheetWrite,
    handleStart,
    handleOpenSettings,
    handleOpenWordbook,
    handleOpenHistory,
    handleOpenNickname,
    handleOpenAdmin,
  ]);

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] selection:bg-[#B83B2A] selection:text-[#FCF9F2] antialiased">
      {view === 'home' && (
        <HomeScreen
          settings={settings}
          words={masterWords}
          onStart={handleStart}
          onOpenSettings={handleOpenSettings}
          onOpenHistory={handleOpenHistory}
          onOpenNickname={handleOpenNickname}
          onOpenWordbook={handleOpenWordbook}
          onOpenAdmin={handleOpenAdmin}
          onQuickIntervalChange={handleQuickIntervalChange}
          onQuickRangeChange={handleQuickRangeChange}
          onDisplayModeChange={handleDisplayModeChange}
          onToggleSpeech={handleToggleSpeech}
          isSyncingSheet={isSyncingSheet}
          hasCustomSheetUrl={!!sheetUrl}
          onSyncSheet={() => handleSyncSheet(true)}
          isGoogleAuthenticated={isGoogleAuthenticated}
          hasEditSheetUrl={Boolean(extractSpreadsheetId(editSheetUrl))}
        />
      )}

      {view === 'timer' && (
        <TimerScreen
          words={sessionWords}
          totalMasterWords={masterWords.length}
          settings={settings}
          isCustomSelection={!!(customSessionWordIds && customSessionWordIds.length > 0)}
          onExit={handleExit}
          onOpenHistory={handleOpenHistory}
        />
      )}

      {view === 'wordbook' && (
        <WordbookScreen
          words={masterWords}
          settings={settings}
          onBackToHome={() => setView('home')}
          onStartWithRange={handleStartWithRange}
          onStartSelectedWords={handleStartSelectedWords}
          isSyncingSheet={isSyncingSheet}
          hasCustomSheetUrl={!!sheetUrl}
          onSyncSheet={() => handleSyncSheet(true)}
          onOpenSheetSettings={() => handleOpenSettings('data')}
        />
      )}

      {syncFeedback && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] bg-[#1F1B18] text-[#FCF9F2] text-xs px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2">
          <span className="font-medium">{syncFeedback}</span>
        </div>
      )}

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSave={newSettings => setSettings(newSettings)}
        totalAvailableWords={masterWords.length}
        maxWordId={maxWordId}
        initialTab={settingsTab}
        onAddWord={handleAddWord}
        isGoogleAuthenticated={isGoogleAuthenticated}
        googleUserEmail={googleUserEmail}
        editSheetUrl={editSheetUrl}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onSaveEditSheetUrl={handleSaveEditSheetUrl}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
      />

      <NicknameModal
        isOpen={isNicknameOpen}
        onClose={() => setIsNicknameOpen(false)}
        onSaved={() => {}}
      />

      <AdminModal
        isOpen={isAdminOpen}
        onClose={() => setIsAdminOpen(false)}
        masterWords={masterWords}
        settings={settings}
        onUpdateSettings={s => setSettings(s)}
        isSyncingSheet={isSyncingSheet}
        lastSyncedTime={lastSyncedTime}
        sheetUrl={sheetUrl}
        onSaveSheetUrl={handleSaveSheetUrl}
        onSyncSheet={() => handleSyncSheet(true)}
        rawCsvText={rawCsvText}
        wordOverrides={wordOverrides}
        onAddWord={handleAddWord}
        onRemoveAddedWord={handleRemoveAddedWord}
        onSaveWordOverride={handleSaveWordOverride}
        onRemoveWordOverride={handleRemoveWordOverride}
        onClearAllWordOverrides={handleClearAllWordOverrides}
        onForceSyncWithCsv={async () => {
          await handleSyncSheet(true);
          setRawCsvText(getStoredRawCsvText() || getLatestRawCsvText());
        }}
        isGoogleAuthenticated={isGoogleAuthenticated}
        googleUserEmail={googleUserEmail}
        editSheetUrl={editSheetUrl}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
        onSaveEditSheetUrl={handleSaveEditSheetUrl}
        onRequestSheetWrite={handleRequestSheetWrite}
      />

      <SheetWriteConfirmModal
        isOpen={Boolean(pendingSheetWrite)}
        word={pendingSheetWrite?.word ?? null}
        actionLabel={pendingSheetWrite?.action === 'add' ? '追加' : '更新'}
        isGoogleAuthenticated={isGoogleAuthenticated}
        googleUserEmail={googleUserEmail}
        editSheetUrl={editSheetUrl}
        isWriting={isWritingSheet}
        writeError={sheetWriteError}
        onSignInGoogle={handleSignInGoogle}
        onSaveEditSheetUrl={handleSaveEditSheetUrl}
        onConfirmWrite={handleConfirmSheetWrite}
        onCancel={() => {
          setPendingSheetWrite(null);
          setSheetWriteError(null);
        }}
      />
    </div>
  );
}
