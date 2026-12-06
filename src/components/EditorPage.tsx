import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Plus,
  Search,
  Save,
  Trash2,
  Volume2,
  Check,
  AlertCircle,
  Copy,
  RotateCw,
  LogOut,
  FileSpreadsheet,
  Sliders,
  BookOpen,
  Upload,
  Download,
  Image as ImageIcon,
  Sparkles,
  CheckCircle2,
  Code2,
} from 'lucide-react';
import {
  WordItem,
  TimerSettings,
  MeaningEntry,
  RelatedWordEntry,
  KOBUN_CHAPTERS,
  getKobunPart,
} from '../types';
import {
  WordOverrideMap,
  logoutAdmin,
  injectSampleLearningData,
  addBonusStudyTime,
  getSessionAdminPass,
} from '../utils/admin';
import { clearAllStoredSessions } from '../utils/history';
import { speakWord } from '../utils/audio';
import { parseCsv, generateCsvString } from '../utils/csv';
import {
  DEFAULT_GOOGLE_SHEET_URL,
  extractSpreadsheetId,
} from '../utils/googleSheets';
import {
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  isValidGasWebAppUrl,
  saveServerGasUrl,
  fetchWordsFromGas,
  syncAllWordsViaGas,
} from '../utils/gas';
import {
  getSiteLogoSrc,
  saveCustomSiteLogo,
  hasCustomSiteLogo,
  DEFAULT_LOGO_PATH,
} from '../utils/logo';
import {
  parseMeaningEntries,
  formatMeaningsPlain,
  stripMeaningMarkers,
} from '../utils/meaning';
import { AdminDebugPanel, WordOverridePatch } from './AdminDebugPanel';
import { PosConjugationWizard } from './PosConjugationWizard';
import { MeaningListEditor } from './MeaningListEditor';
import { RelatedFormsEditor } from './RelatedFormsEditor';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SiteLogo } from './SiteLogo';

type EditorTabId = 'words' | 'gas_sync' | 'system';

interface EditorPageProps {
  masterWords: WordItem[];
  settings: TimerSettings;
  onUpdateSettings: (next: TimerSettings) => void;
  onBackToHome: () => void;
  onLoggedOut: () => void;
  // Sync & GAS
  gasUrl: string;
  onSaveGasUrl: (url: string) => void;
  sheetUrl: string;
  onSaveSheetUrl: (url: string) => void;
  onSyncSheet: () => Promise<void>;
  isSyncingSheet: boolean;
  lastSyncedTime: number | null;
  rawCsvText: string;
  // Word mutations (already push to GAS/Sheet)
  wordOverrides: WordOverrideMap;
  onAddWord: (word: Omit<WordItem, 'isCustomAdded'>) => Promise<{ ok: boolean; gasSynced: boolean; error?: string } | void> | void;
  onSaveWordOverride: (id: number, patch: WordOverridePatch) => Promise<{ ok: boolean; gasSynced: boolean; error?: string } | void> | void;
  onDeleteWord: (id: number) => Promise<void> | void;
  onClearAllWordOverrides: () => void;
  onForceSyncWithCsv: () => Promise<void>;
  // OAuth Fallback
  isGoogleAuthenticated: boolean;
  googleUserEmail: string | null;
  editSheetUrl: string;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onSaveEditSheetUrl: (url: string) => void;
}

export const EditorPage: React.FC<EditorPageProps> = ({
  masterWords,
  settings,
  onUpdateSettings,
  onBackToHome,
  onLoggedOut,
  gasUrl,
  onSaveGasUrl,
  sheetUrl,
  onSaveSheetUrl,
  onSyncSheet,
  isSyncingSheet,
  lastSyncedTime,
  rawCsvText,
  wordOverrides,
  onAddWord,
  onSaveWordOverride,
  onDeleteWord,
  onClearAllWordOverrides,
  onForceSyncWithCsv,
  isGoogleAuthenticated,
  googleUserEmail,
  editSheetUrl,
  onSignInGoogle,
  onSignOutGoogle,
  onSaveEditSheetUrl,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTabId>('words');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChapter, setSelectedChapter] = useState<string>('all');

  // Mobile/Tablet master-detail view toggle
  const [mobileShowForm, setMobileShowForm] = useState(false);

  // Word Editor Form State
  const nextSuggestedId = useMemo(
    () => (masterWords.length > 0 ? Math.max(...masterWords.map(w => w.id)) + 1 : 1),
    [masterWords]
  );

  const [editingMode, setEditingMode] = useState<'new' | 'edit'>(() =>
    masterWords.length > 0 ? 'edit' : 'new'
  );
  const [formId, setFormId] = useState<number>(() => masterWords[0]?.id ?? 1);
  const [formWord, setFormWord] = useState('');
  const [formKanji, setFormKanji] = useState('');
  const [formPos, setFormPos] = useState('');
  const [formConj, setFormConj] = useState('');
  const [formMeanings, setFormMeanings] = useState<MeaningEntry[]>([{ text: '', isBold: false }]);
  const [formNotes, setFormNotes] = useState('');
  const [formRelated, setFormRelated] = useState<RelatedWordEntry[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [isSavingWord, setIsSavingWord] = useState(false);

  // GAS & Sheet Settings State
  const [gasInput, setGasInput] = useState(gasUrl);
  const [gasFeedback, setGasFeedback] = useState<string | null>(null);
  const [isTestingGas, setIsTestingGas] = useState(false);
  const [isPushingAllGas, setIsPushingAllGas] = useState(false);
  const [showGasTemplate, setShowGasTemplate] = useState(() => !isValidGasWebAppUrl(gasUrl));
  const [copiedScript, setCopiedScript] = useState(false);

  const [sheetUrlInput, setSheetUrlInput] = useState(sheetUrl || DEFAULT_GOOGLE_SHEET_URL);
  const [editSheetUrlInput, setEditSheetUrlInput] = useState(editSheetUrl);

  // Logo & CSV State
  const [logoSrc, setLogoSrc] = useState<string>(() => getSiteLogoSrc());
  const [customLogoExists, setCustomLogoExists] = useState(() => hasCustomSiteLogo());
  const [noticeInput, setNoticeInput] = useState(settings.systemNotice || '');

  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setGasInput(gasUrl);
  }, [gasUrl]);

  useEffect(() => {
    setEditSheetUrlInput(editSheetUrl);
  }, [editSheetUrl]);

  const loadWordIntoForm = (item: WordItem) => {
    setEditingMode('edit');
    setFormId(item.id);
    setFormWord(item.word);
    setFormKanji(item.kanji || '');
    setFormPos(item.partOfSpeech || '');
    setFormConj(item.conjugation || '');
    const m =
      item.meanings && item.meanings.length > 0
        ? item.meanings
        : parseMeaningEntries(item.meaning || '');
    setFormMeanings(m.length > 0 ? m : [{ text: '', isBold: false }]);
    setFormNotes(item.notes || '');
    setFormRelated(item.relatedForms || []);
    setFormError(null);
    setMobileShowForm(true);
  };

  const startNewWordForm = () => {
    setEditingMode('new');
    setFormId(nextSuggestedId);
    setFormWord('');
    setFormKanji('');
    setFormPos('');
    setFormConj('');
    setFormMeanings([{ text: '', isBold: false }]);
    setFormNotes('');
    setFormRelated([]);
    setFormError(null);
    setMobileShowForm(true);
  };

  // Initialize form on first mount when words exist
  const initializedFormRef = useRef(false);
  useEffect(() => {
    if (!initializedFormRef.current && masterWords.length > 0) {
      initializedFormRef.current = true;
      const first = masterWords[0];
      setEditingMode('edit');
      setFormId(first.id);
      setFormWord(first.word);
      setFormKanji(first.kanji || '');
      setFormPos(first.partOfSpeech || '');
      setFormConj(first.conjugation || '');
      const m =
        first.meanings && first.meanings.length > 0
          ? first.meanings
          : parseMeaningEntries(first.meaning || '');
      setFormMeanings(m.length > 0 ? m : [{ text: '', isBold: false }]);
      setFormNotes(first.notes || '');
      setFormRelated(first.relatedForms || []);
    }
  }, [masterWords]);

  const filteredWords = useMemo(() => {
    return masterWords.filter(w => {
      const ch = KOBUN_CHAPTERS.find(c => c.id === selectedChapter);
      if (ch && (w.id < ch.start || w.id > ch.end)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          String(w.id) === q ||
          w.word.toLowerCase().includes(q) ||
          (w.kanji || '').toLowerCase().includes(q) ||
          w.meaning.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [masterWords, selectedChapter, searchQuery]);

  const showToast = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 4000);
  };

  const handleSaveWordForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedMeanings = formMeanings.filter(m => m.text.trim().length > 0);
    if (!formWord.trim() || cleanedMeanings.length === 0) {
      setFormError('「① 単語」と「⑤ 意味（1つ以上）」は必須です。');
      return;
    }

    const cleanedRelated = formRelated.filter(r => r.word.trim().length > 0);
    const plainMeaning = formatMeaningsPlain(cleanedMeanings);
    const existing = masterWords.find(w => w.id === formId);

    setFormError(null);
    setIsSavingWord(true);
    try {
      if (editingMode === 'new' && !existing) {
        const res = await onAddWord({
          id: formId,
          word: formWord.trim(),
          kanji: formKanji.trim(),
          partOfSpeech: formPos.trim(),
          conjugation: formConj.trim(),
          meaning: plainMeaning,
          meanings: cleanedMeanings,
          notes: formNotes.trim(),
          relatedForms: cleanedRelated,
          reading: formWord.trim(),
        });
        setEditingMode('edit');
        if (!res || res.gasSynced) {
          showToast(
            isValidGasWebAppUrl(gasUrl)
              ? `No.${formId}「${formWord.trim()}」を保存し、スプレッドシートへリアルタイム反映しました。`
              : `No.${formId}「${formWord.trim()}」を保存しました。`
          );
        }
      } else {
        const res = await onSaveWordOverride(formId, {
          word: formWord.trim(),
          kanji: formKanji.trim(),
          partOfSpeech: formPos.trim(),
          conjugation: formConj.trim(),
          meaning: plainMeaning,
          meanings: cleanedMeanings,
          notes: formNotes.trim(),
          relatedForms: cleanedRelated,
        });
        if (!res || res.gasSynced) {
          showToast(
            isValidGasWebAppUrl(gasUrl)
              ? `No.${formId}「${formWord.trim()}」を更新し、スプレッドシートへリアルタイム反映しました。`
              : `No.${formId}「${formWord.trim()}」を更新しました。`
          );
        }
      }
    } finally {
      setIsSavingWord(false);
    }
  };

  const handleDeleteCurrentWord = async () => {
    await onDeleteWord(formId);
    showToast(`No.${formId} を削除しました。`);
    startNewWordForm();
  };

  const handleSaveAndTestGas = async () => {
    const trimmed = gasInput.trim();
    if (!trimmed) {
      onSaveGasUrl('');
      await saveServerGasUrl('', getSessionAdminPass());
      setGasFeedback('GAS連携URLを解除しました。');
      return;
    }
    if (!isValidGasWebAppUrl(trimmed)) {
      setGasFeedback('https://script.google.com/macros/ から始まるウェブアプリURLを入力してください。');
      return;
    }

    setIsTestingGas(true);
    setGasFeedback(null);
    try {
      const result = await fetchWordsFromGas(trimmed);
      onSaveGasUrl(trimmed);
      await saveServerGasUrl(trimmed, getSessionAdminPass());
      setGasFeedback(`接続成功！現在 ${result.words.length} 語を読み込みました。以降は編集内容がリアルタイムでシートへ反映されます。`);
      await onSyncSheet();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '接続に失敗しました。';
      setGasFeedback(`接続エラー: ${msg}`);
    } finally {
      setIsTestingGas(false);
    }
  };

  const handlePushAllToGas = async () => {
    if (!isValidGasWebAppUrl(gasUrl) || masterWords.length === 0) return;
    setIsPushingAllGas(true);
    setGasFeedback(null);
    try {
      const res = await syncAllWordsViaGas(gasUrl, masterWords);
      setGasFeedback(
        `スプレッドシートへ全単語を同期しました（更新 ${res.updatedCount}件 ／ 新規追記 ${res.appendedCount}件）。`
      );
      await onSyncSheet();
    } catch (err) {
      setGasFeedback(err instanceof Error ? err.message : '一括同期に失敗しました。');
    } finally {
      setIsPushingAllGas(false);
    }
  };

  const handleCopyScript = () => {
    navigator.clipboard?.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = typeof ev.target?.result === 'string' ? ev.target.result : '';
      if (dataUrl.startsWith('data:image/')) {
        saveCustomSiteLogo(dataUrl);
        setLogoSrc(dataUrl);
        setCustomLogoExists(true);
        showToast('サイトロゴとホームアイコンを更新しました。');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      const parsed = parseCsv(text);
      if (parsed.length > 0) {
        onUpdateSettings({
          ...settings,
          customCsvText: text,
          customCsvName: file.name,
        });
        showToast(`${file.name} から ${parsed.length} 語を読み込みました。`);
      } else {
        showToast('有効な単語行が見つかりませんでした。');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadCsv = () => {
    const csvStr = generateCsvString(masterWords);
    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', '古文単語データ.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleLogout = () => {
    logoutAdmin();
    onLoggedOut();
  };

  const gasActive = isValidGasWebAppUrl(gasUrl);

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-3 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1F1B18] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ホームへ</span>
            </button>
            <SiteLogo className="w-8 h-8" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18]">
                  編集者専用ページ
                </h1>
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                    gasActive
                      ? 'bg-[#ECFDF5] border border-[#2F5D46]/40 text-[#2F5D46]'
                      : 'bg-[#FEF3C7] border border-[#D97706]/40 text-[#92400E]'
                  }`}
                >
                  {gasActive ? 'GASリアルタイム連携中' : 'GAS未接続（読込のみ）'}
                </span>
              </div>
              <p className="text-[11px] text-[#5C544B] hidden sm:block">
                単語の追加・修正・削除をスプレッドシートへ即時反映します
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('words');
                startNewWordForm();
              }}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>新規単語</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-medium text-[#5C544B] hover:text-[#1F1B18] flex items-center gap-1.5 cursor-pointer"
              title="編集者ログアウト"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ログアウト</span>
            </button>
          </div>
        </div>

        {/* Clean 3-Tab Switcher */}
        <div className="max-w-7xl mx-auto mt-2.5 flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'words', label: '① 単語の追加・編集', icon: BookOpen },
            { id: 'gas_sync', label: '② GAS自動同期・ロゴ', icon: FileSpreadsheet },
            { id: 'system', label: '③ システム・点検', icon: Sliders },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as EditorTabId)}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18]'
                    : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B] hover:text-[#1F1B18]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {statusBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#2F5D46] text-[#FCF9F2] text-xs font-semibold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6">
        {/* TAB 1: SIMPLE INTUITIVE WORD EDITOR */}
        {activeTab === 'words' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT PANEL: Word List */}
            <section
              className={`lg:col-span-5 wa-card rounded-2xl p-4 space-y-3 ${
                mobileShowForm ? 'hidden lg:block' : 'block'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-mincho text-sm font-bold text-[#1F1B18]">
                  登録単語一覧（{filteredWords.length}件）
                </h2>
                <button
                  type="button"
                  onClick={startNewWordForm}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[#B83B2A] text-[#FCF9F2] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>新しく追加</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#6B635B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="番号・単語・漢字・意味で絞り込む..."
                  className="w-full h-10 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg pl-9 pr-3 text-xs text-[#1F1B18] focus:outline-none focus:border-[#1E3F5A]"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSelectedChapter('all')}
                  className={`px-2.5 py-1.5 rounded-md whitespace-nowrap cursor-pointer border ${
                    selectedChapter === 'all'
                      ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A] font-semibold'
                      : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B]'
                  }`}
                >
                  全章
                </button>
                {KOBUN_CHAPTERS.map(ch => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChapter(ch.id)}
                    className={`px-2.5 py-1.5 rounded-md whitespace-nowrap cursor-pointer border ${
                      selectedChapter === ch.id
                        ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A] font-semibold'
                        : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B]'
                    }`}
                  >
                    {ch.shortName}
                  </button>
                ))}
              </div>

              <div className="space-y-1.5 max-h-[60vh] lg:max-h-[68vh] overflow-y-auto pr-1">
                {filteredWords.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#6B635B]">
                    単語が見つかりませんでした
                  </div>
                ) : (
                  filteredWords.map(w => {
                    const active = editingMode === 'edit' && formId === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => loadWordIntoForm(w)}
                        className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-[#FDF2F0] border-[#B83B2A]'
                            : 'bg-[#F5F0E6] border-[#E5DEC9] hover:border-[#B8AFA0]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#1E3F5A] shrink-0">
                              No.{w.id}
                            </span>
                            <span className="font-mincho font-bold text-sm text-[#1F1B18] truncate">
                              {w.word}
                            </span>
                            {w.kanji && (
                              <span className="text-[11px] text-[#5C544B] truncate">
                                【{w.kanji}】
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#5C544B] truncate mt-0.5">
                            {stripMeaningMarkers(w.meaning)}
                          </div>
                        </div>
                        {(w.partOfSpeech || w.conjugation) && (
                          <PartOfSpeechBadge
                            partOfSpeech={w.partOfSpeech}
                            conjugation={w.conjugation}
                            size="sm"
                          />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </section>

            {/* RIGHT PANEL: Clean Numbered Form */}
            <section
              className={`lg:col-span-7 wa-card rounded-2xl p-4 sm:p-6 ${
                mobileShowForm ? 'block' : 'hidden lg:block'
              }`}
            >
              <form onSubmit={handleSaveWordForm} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5DEC9]">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileShowForm(false)}
                      className="lg:hidden min-h-[38px] px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>一覧へ</span>
                    </button>
                    <h2 className="font-mincho text-base font-bold text-[#1F1B18]">
                      {editingMode === 'new' ? '新しい単語を登録' : `No.${formId} を編集`}
                    </h2>
                    <span className="text-[11px] text-[#5C544B]">
                      {getKobunPart(formId)?.shortName}
                    </span>
                  </div>

                  {editingMode === 'edit' && (
                    <button
                      type="button"
                      onClick={handleDeleteCurrentWord}
                      className="min-h-[36px] px-3 py-1 rounded-lg border border-[#B83B2A]/35 text-[#B83B2A] hover:bg-[#FDF2F0] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>削除</span>
                    </button>
                  )}
                </div>

                {/* No. + ① 単語 + ② 漢字等 */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-xs font-bold text-[#5C544B] block">番号 (No.)</label>
                    <input
                      type="number"
                      min={1}
                      value={formId}
                      onChange={e => setFormId(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      disabled={editingMode === 'edit'}
                      className="w-full h-11 bg-[#F5F0E6] border border-[#CFC5B0] disabled:opacity-65 rounded-xl px-3 font-mono font-bold text-sm text-[#1F1B18]"
                    />
                  </div>

                  <div className="sm:col-span-5 space-y-1">
                    <label className="text-xs font-bold text-[#5C544B] block">① 単語（必須）</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={formWord}
                        onChange={e => setFormWord(e.target.value)}
                        placeholder="例: をかし"
                        className="flex-1 min-w-0 h-11 bg-[#F5F0E6] border border-[#CFC5B0] rounded-xl px-3 font-mincho font-bold text-sm text-[#1F1B18]"
                      />
                      <button
                        type="button"
                        onClick={() => formWord && speakWord(formWord, formWord)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1E3F5A] flex items-center justify-center cursor-pointer"
                        title="音声テスト"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-xs font-bold text-[#5C544B] block">② 漢字等</label>
                    <input
                      type="text"
                      value={formKanji}
                      onChange={e => setFormKanji(e.target.value)}
                      placeholder="例: 可笑し"
                      className="w-full h-11 bg-[#F5F0E6] border border-[#CFC5B0] rounded-xl px-3 text-sm text-[#1F1B18]"
                    />
                  </div>
                </div>

                {/* ③ 品詞・④ 活用の種類 (Button Wizard) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#5C544B] block">
                    ③ 品詞・④ 活用の種類（ボタン選択）
                  </label>
                  <PosConjugationWizard
                    partOfSpeech={formPos}
                    conjugation={formConj}
                    onChange={(p, c) => {
                      setFormPos(p);
                      setFormConj(c);
                    }}
                  />
                </div>

                {/* ⑤ 意味（丸付き番号・太字チェック） */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#5C544B] block">
                    ⑤ 意味（丸付き番号・番号ごとに太字チェック可）
                  </label>
                  <MeaningListEditor meanings={formMeanings} onChange={setFormMeanings} />
                </div>

                {/* ⑥ 備考・補足 */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-[#5C544B] block">⑥ 備考・補足</label>
                  <input
                    type="text"
                    value={formNotes}
                    onChange={e => setFormNotes(e.target.value)}
                    placeholder="語源・接続・覚えるコツなど（任意）"
                    className="w-full h-11 bg-[#F5F0E6] border border-[#CFC5B0] rounded-xl px-3 text-sm text-[#1F1B18]"
                  />
                </div>

                {/* ⑦ 派生語・同音異義語などの枠 */}
                <RelatedFormsEditor forms={formRelated} onChange={setFormRelated} />

                {formError && (
                  <div className="p-3 rounded-xl bg-[#FDF2F0] border border-[#B83B2A] text-xs font-semibold text-[#8C2A1C] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="submit"
                    disabled={isSavingWord}
                    className="flex-1 min-h-[48px] px-6 py-3 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-60 text-[#FCF9F2] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {isSavingWord
                        ? 'スプレッドシートへ反映中...'
                        : gasActive
                        ? '保存してスプレッドシートへ即時反映'
                        : '保存する'}
                    </span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

        {/* TAB 2: GAS REALTIME SYNC, PUBLISHED SHEET, LOGO, CSV */}
        {activeTab === 'gas_sync' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            {/* Google Apps Script Real-time Card */}
            <section className="wa-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-mincho text-base font-bold text-[#1F1B18] flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#B83B2A]" />
                    <span>Google Apps Script (GAS) リアルタイム双方向連携</span>
                  </h2>
                  <p className="text-xs text-[#5C544B] mt-1 leading-relaxed">
                    ウェブ公開スプレッドシートへ、このサイトでの追加・修正・削除をリアルタイムで自動書き込み＆読み込みします。
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                    gasActive
                      ? 'bg-[#ECFDF5] border border-[#2F5D46]/40 text-[#2F5D46]'
                      : 'bg-[#F5F0E6] border border-[#CFC5B0] text-[#6B635B]'
                  }`}
                >
                  {gasActive ? '接続設定済み' : '未設定'}
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-[#5C544B] block">
                  GAS ウェブアプリ URL（デプロイURL）
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={gasInput}
                    onChange={e => setGasInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 h-11 bg-[#F5F0E6] border border-[#CFC5B0] rounded-xl px-3 text-xs font-mono text-[#1F1B18]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveAndTestGas}
                    disabled={isTestingGas}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCw className={`w-3.5 h-3.5 ${isTestingGas ? 'animate-spin' : ''}`} />
                    <span>{isTestingGas ? '接続中...' : '保存して接続テスト'}</span>
                  </button>
                </div>

                {gasActive && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handlePushAllToGas}
                      disabled={isPushingAllGas}
                      className="min-h-[40px] px-4 py-2 rounded-lg bg-[#2F5D46] hover:bg-[#234735] text-[#FCF9F2] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>
                        {isPushingAllGas
                          ? '全単語を送信中...'
                          : `現在の全 ${masterWords.length} 語をシートへ一括同期`}
                      </span>
                    </button>
                  </div>
                )}

                {gasFeedback && (
                  <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#CFC5B0] text-xs font-medium text-[#1F1B18]">
                    {gasFeedback}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#E5DEC9]">
                <button
                  type="button"
                  onClick={() => setShowGasTemplate(s => !s)}
                  className="text-xs font-bold text-[#1E3F5A] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Code2 className="w-4 h-4" />
                  <span>{showGasTemplate ? '▲ GAS設定手順とコードを閉じる' : '▼ 初めての方：スプレッドシートへのGAS設定手順とコードを表示'}</span>
                </button>

                {showGasTemplate && (
                  <div className="mt-3 p-4 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] space-y-3 text-xs text-[#2F2824]">
                    <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                      <li>対象のスプレッドシートを開き、上部メニューの <strong>「拡張機能」→「Apps Script」</strong> を開きます。</li>
                      <li>下の「コードをコピー」を押して、エディタ内の既存コードをすべて消して貼り付けます（保存 Ctrl+S）。</li>
                      <li>右上の <strong>「デプロイ」→「新しいデプロイ」</strong> から種類「ウェブアプリ」を選択します。</li>
                      <li>次のユーザーとして実行：<strong>「自分」</strong>、アクセスできるユーザー：<strong>「全員」</strong> にし、発行されたURLを上の欄に貼り付けて保存します。</li>
                    </ol>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleCopyScript}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#1F1B18] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedScript ? 'コピーしました' : 'GASコード (コード.gs) をコピー'}</span>
                      </button>
                    </div>
                    <pre className="p-3 rounded-lg bg-[#1A1614] text-[#E5DEC9] text-[10px] font-mono overflow-x-auto max-h-48">
                      {GOOGLE_APPS_SCRIPT_TEMPLATE}
                    </pre>
                  </div>
                )}
              </div>
            </section>

            {/* Published CSV Fallback & OAuth Fallback */}
            <section className="wa-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h2 className="font-mincho text-base font-bold text-[#1F1B18]">
                公開スプレッドシート読込URL & Google OAuth連携（補助）
              </h2>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#5C544B] block">
                  読込用公開URL（GAS未設定時に使用）
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={sheetUrlInput}
                    onChange={e => setSheetUrlInput(e.target.value)}
                    className="flex-1 h-10 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg px-3 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      onSaveSheetUrl(sheetUrlInput);
                      await onSyncSheet();
                      showToast('公開シートURLを保存・同期しました。');
                    }}
                    disabled={isSyncingSheet}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] text-xs font-semibold cursor-pointer"
                  >
                    URL保存 & 読込
                  </button>
                </div>
                {lastSyncedTime && (
                  <p className="text-[11px] text-[#6B635B]">
                    最終同期: {new Date(lastSyncedTime).toLocaleTimeString('ja-JP')}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#E5DEC9] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#5C544B]">
                    Google OAuth直接書込（/d/ID/edit 形式をお持ちの場合）
                  </span>
                  {isGoogleAuthenticated ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#2F5D46] font-semibold">
                        連携中{googleUserEmail ? ` (${googleUserEmail})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={onSignOutGoogle}
                        className="px-2.5 py-1 rounded border border-[#CFC5B0] bg-[#F5F0E6] text-[#5C544B] hover:text-[#1F1B18] cursor-pointer"
                      >
                        解除
                      </button>
                    </div>
                  ) : (
                    <GoogleSignInButton
                      onClick={onSignInGoogle}
                      label="Googleでログイン"
                    />
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={editSheetUrlInput}
                    onChange={e => setEditSheetUrlInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/シートID/edit"
                    className="flex-1 h-10 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg px-3 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSaveEditSheetUrl(editSheetUrlInput);
                      showToast(
                        extractSpreadsheetId(editSheetUrlInput)
                          ? '編集用スプレッドシートURLを保存しました。'
                          : '編集用URLを保存しました（書込には/d/ID/edit形式が必要です）。'
                      );
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-semibold cursor-pointer"
                  >
                    保存
                  </button>
                </div>
              </div>
            </section>

            {/* Site Logo & CSV Export/Import */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="wa-card rounded-2xl p-5 space-y-3">
                <h3 className="font-mincho text-sm font-bold text-[#1F1B18] flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#B83B2A]" />
                  <span>サイトロゴ・ホームアイコン設定</span>
                </h3>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-xl bg-[#F5F0E6] border border-dashed border-[#D4CBB8] flex items-center justify-center p-1 shrink-0">
                    <img
                      src={logoSrc || DEFAULT_LOGO_PATH}
                      alt="サイトロゴ"
                      className="w-full h-full object-contain bg-transparent"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={logoFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoFileInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] text-xs font-semibold cursor-pointer"
                    >
                      画像を選択
                    </button>
                    {customLogoExists && (
                      <button
                        type="button"
                        onClick={() => {
                          saveCustomSiteLogo('');
                          setLogoSrc(DEFAULT_LOGO_PATH);
                          setCustomLogoExists(false);
                          showToast('既定のロゴに戻しました。');
                        }}
                        className="min-h-[40px] px-3 py-2 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-medium cursor-pointer"
                      >
                        初期ロゴへ戻す
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="wa-card rounded-2xl p-5 space-y-3">
                <h3 className="font-mincho text-sm font-bold text-[#1F1B18]">
                  CSVバックアップ・読込
                </h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={csvFileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvFileInputRef.current?.click()}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>CSV読込</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV書き出し</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 3: SYSTEM & DEBUG */}
        {activeTab === 'system' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <section className="wa-card rounded-2xl p-5 sm:p-6 space-y-5">
              <h2 className="font-mincho text-base font-bold text-[#1F1B18]">
                タイマー・ホーム表示の管理者オプション
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-[#1F1B18]">タイマー秒数制限を解除</div>
                    <div className="text-[11px] text-[#5C544B] mt-0.5">0.5秒〜60秒の自由設定を許可</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!!settings.unrestrictedTimeRange}
                    onChange={e =>
                      onUpdateSettings({ ...settings, unrestrictedTimeRange: e.target.checked })
                    }
                    className="w-5 h-5 accent-[#B83B2A]"
                  />
                </label>

                <div className="p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-2">
                  <div className="text-xs font-bold text-[#1F1B18]">再生倍速</div>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 5, 10].map(sp => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => onUpdateSettings({ ...settings, speedMultiplier: sp })}
                        className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                          (settings.speedMultiplier || 1) === sp
                            ? 'bg-[#B83B2A] text-[#FCF9F2] border-[#B83B2A]'
                            : 'bg-[#FCF9F2] border-[#CFC5B0] text-[#5C544B]'
                        }`}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-[#5C544B] block">
                  ホーム画面のお知らせ帯（任意）
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noticeInput}
                    onChange={e => setNoticeInput(e.target.value)}
                    placeholder="例: 今週は第三章の小テストを実施します"
                    className="flex-1 h-10 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ ...settings, systemNotice: noticeInput.trim() });
                      showToast('お知らせを更新しました。');
                    }}
                    className="min-h-[40px] px-4 rounded-lg bg-[#1F1B18] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                  >
                    反映
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E5DEC9] flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    injectSampleLearningData();
                    showToast('テスト用学習履歴を注入しました。');
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-medium cursor-pointer"
                >
                  サンプル履歴注入
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addBonusStudyTime(1800);
                    showToast('学習時間 +30分を加算しました。');
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-medium cursor-pointer"
                >
                  学習時間 +30分
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearAllStoredSessions();
                    showToast('学習履歴を初期化しました。');
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#B83B2A]/40 text-[#B83B2A] bg-[#FDF2F0] text-xs font-medium cursor-pointer"
                >
                  履歴リセット
                </button>
              </div>
            </section>

            <section className="wa-card rounded-2xl p-5 sm:p-6">
              <AdminDebugPanel
                masterWords={masterWords}
                rawCsvText={rawCsvText}
                sheetUrl={gasActive ? gasUrl : sheetUrl}
                wordOverrides={wordOverrides}
                onSaveWordOverride={onSaveWordOverride}
                onRemoveWordOverride={() => {}}
                onClearAllWordOverrides={onClearAllWordOverrides}
                onForceSyncWithCsv={onForceSyncWithCsv}
                isSyncingSheet={isSyncingSheet}
                lastSyncedTime={lastSyncedTime}
              />
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
