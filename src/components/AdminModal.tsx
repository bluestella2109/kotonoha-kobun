import React, { useState, useEffect } from 'react';
import {
  X,
  Shield,
  KeyRound,
  Database,
  Sliders,
  BarChart3,
  Trash2,
  Plus,
  Save,
  RotateCcw,
  Volume2,
  Download,
  Upload,
  Search,
  Check,
  Zap,
  Bell,
  Gauge,
  RotateCw,
  Cpu,
  Sparkles,
  Clock,
  FileSpreadsheet,
  LogOut,
} from 'lucide-react';
import { WordItem, TimerSettings, MeaningEntry, RelatedWordEntry } from '../types';
import {
  isAdminAuthenticated,
  loginAdmin,
  logoutAdmin,
  injectSampleLearningData,
  addBonusStudyTime,
  saveSystemNotice,
  getSystemNotice,
  WordOverrideMap,
} from '../utils/admin';
import { getStoredSessions, clearAllStoredSessions } from '../utils/history';
import { playAlertSound, speakWord } from '../utils/audio';
import { generateCsvString, parseCsv } from '../utils/csv';
import { formatMeaningsPlain, parseMeaningEntries } from '../utils/meaning';
import { extractSpreadsheetId, isPublishedWebOnlyUrl } from '../utils/googleSheets';
import { AdminDebugPanel, WordOverridePatch } from './AdminDebugPanel';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { PosConjugationWizard } from './PosConjugationWizard';
import { MeaningListEditor } from './MeaningListEditor';
import { RelatedFormsEditor } from './RelatedFormsEditor';
import { MeaningDisplay } from './MeaningDisplay';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  masterWords: WordItem[];
  settings: TimerSettings;
  onUpdateSettings: (newSettings: TimerSettings) => void;
  isSyncingSheet?: boolean;
  lastSyncedTime?: number | null;
  sheetUrl: string;
  onSaveSheetUrl: (url: string) => void;
  onSyncSheet?: () => void;
  rawCsvText: string;
  wordOverrides: WordOverrideMap;
  onAddWord: (word: Omit<WordItem, 'isCustomAdded'>) => void;
  onRemoveAddedWord: (id: number) => void;
  onSaveWordOverride: (id: number, patch: WordOverridePatch) => void;
  onRemoveWordOverride: (id: number) => void;
  onClearAllWordOverrides: () => void;
  onForceSyncWithCsv: () => Promise<void>;
  isGoogleAuthenticated?: boolean;
  googleUserEmail?: string | null;
  editSheetUrl?: string;
  onSignInGoogle?: () => Promise<void>;
  onSignOutGoogle?: () => Promise<void>;
  onSaveEditSheetUrl?: (url: string) => void;
  onRequestSheetWrite?: (word: WordItem, action: 'add' | 'edit') => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  masterWords,
  settings,
  onUpdateSettings,
  isSyncingSheet = false,
  lastSyncedTime,
  sheetUrl,
  onSaveSheetUrl,
  onSyncSheet,
  rawCsvText,
  wordOverrides,
  onAddWord,
  onRemoveAddedWord,
  onSaveWordOverride,
  onRemoveWordOverride,
  onClearAllWordOverrides,
  onForceSyncWithCsv,
  isGoogleAuthenticated = false,
  googleUserEmail,
  editSheetUrl = '',
  onSignInGoogle,
  onSignOutGoogle,
  onSaveEditSheetUrl,
  onRequestSheetWrite,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'words' | 'debug' | 'analytics' | 'system'>('words');

  // New word creation form
  const nextSuggestedId = masterWords.length > 0 ? Math.max(...masterWords.map(w => w.id)) + 1 : 1;
  const [newWordId, setNewWordId] = useState<string>(String(nextSuggestedId));
  const [newWordText, setNewWordText] = useState('');
  const [newKanjiText, setNewKanjiText] = useState('');
  const [newPosText, setNewPosText] = useState('');
  const [newConjugationText, setNewConjugationText] = useState('');
  const [newMeanings, setNewMeanings] = useState<MeaningEntry[]>([{ text: '', isBold: false }]);
  const [newNotesText, setNewNotesText] = useState('');
  const [newRelatedForms, setNewRelatedForms] = useState<RelatedWordEntry[]>([]);

  // Inline Word Editor states
  const [wordSearch, setWordSearch] = useState('');
  const [editingWordId, setEditingWordId] = useState<number | null>(null);
  const [editWordText, setEditWordText] = useState('');
  const [editKanjiText, setEditKanjiText] = useState('');
  const [editPosText, setEditPosText] = useState('');
  const [editConjugationText, setEditConjugationText] = useState('');
  const [editMeanings, setEditMeanings] = useState<MeaningEntry[]>([{ text: '', isBold: false }]);
  const [editNotesText, setEditNotesText] = useState('');
  const [editRelatedForms, setEditRelatedForms] = useState<RelatedWordEntry[]>([]);

  // Sheet URLs
  const [sheetUrlInput, setSheetUrlInput] = useState(sheetUrl);
  const [editUrlInput, setEditUrlInput] = useState(editSheetUrl);
  const [authBusy, setAuthBusy] = useState(false);

  // System settings states
  const [noticeText, setNoticeText] = useState(() => getSystemNotice());
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(settings.speedMultiplier || 1);
  const [unrestrictedTime, setUnrestrictedTime] = useState<boolean>(!!settings.unrestrictedTimeRange);

  const [actionMessage, setActionMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsAuthenticated(isAdminAuthenticated());
      setNoticeText(getSystemNotice());
      setSheetUrlInput(sheetUrl);
      setEditUrlInput(editSheetUrl);
      setLoginError(null);
      setPasswordInput('');
      const nextId = masterWords.length > 0 ? Math.max(...masterWords.map(w => w.id)) + 1 : 1;
      setNewWordId(String(nextId));
    }
  }, [isOpen, masterWords, sheetUrl, editSheetUrl]);

  if (!isOpen) return null;

  const showFeedback = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(null), 3500);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (loginAdmin(passwordInput)) {
      setIsAuthenticated(true);
      setLoginError(null);
    } else {
      setLoginError('パスワードが正しくありません（初期値: admin10406）');
    }
  };

  const handleLogout = () => {
    logoutAdmin();
    setIsAuthenticated(false);
    setPasswordInput('');
  };

  const filteredWords = masterWords.filter(w => {
    if (!wordSearch.trim()) return true;
    const q = wordSearch.toLowerCase().trim();
    return (
      String(w.id) === q ||
      w.word.toLowerCase().includes(q) ||
      (w.kanji || '').toLowerCase().includes(q) ||
      (w.partOfSpeech || '').toLowerCase().includes(q) ||
      (w.conjugation || '').toLowerCase().includes(q) ||
      w.meaning.toLowerCase().includes(q) ||
      (w.notes || '').toLowerCase().includes(q) ||
      (w.relatedForms || []).some(
        rf =>
          rf.word.toLowerCase().includes(q) ||
          rf.relationType.toLowerCase().includes(q)
      )
    );
  });

  const handleCreateNewWord = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedWord = newWordText.trim();
    const trimmedKanji = newKanjiText.trim();
    const trimmedPos = newPosText.trim();
    const trimmedConjugation = newConjugationText.trim();
    const validMeanings = newMeanings.filter(m => m.text.trim().length > 0);
    const plainMeaning = formatMeaningsPlain(validMeanings);
    const trimmedNotes = newNotesText.trim();
    const validRelated = newRelatedForms.filter(r => r.word.trim().length > 0);
    const parsedId = parseInt(newWordId, 10);

    if (!trimmedWord || validMeanings.length === 0) {
      showFeedback('「① 単語」と「⑤ 意味（①以上）」を入力してください。');
      return;
    }

    const finalId = Number.isFinite(parsedId) && parsedId > 0 ? parsedId : nextSuggestedId;

    onAddWord({
      id: finalId,
      word: trimmedWord,
      kanji: trimmedKanji,
      partOfSpeech: trimmedPos,
      conjugation: trimmedConjugation,
      meaning: plainMeaning,
      meanings: validMeanings,
      notes: trimmedNotes,
      relatedForms: validRelated,
      reading: trimmedWord,
    });

    setNewWordText('');
    setNewKanjiText('');
    setNewPosText('');
    setNewConjugationText('');
    setNewMeanings([{ text: '', isBold: false }]);
    setNewNotesText('');
    setNewRelatedForms([]);
    setNewWordId(String(finalId + 1));
    showFeedback(
      `古文単語 No.${finalId}「${trimmedWord}${trimmedKanji ? `（${trimmedKanji}）` : ''}」を登録しました。`
    );
  };

  const handleSaveWordEdit = (id: number) => {
    const validMeanings = editMeanings.filter(m => m.text.trim().length > 0);
    const plainMeaning = formatMeaningsPlain(validMeanings);
    const validRelated = editRelatedForms.filter(r => r.word.trim().length > 0);

    onSaveWordOverride(id, {
      word: editWordText.trim() || undefined,
      kanji: editKanjiText.trim(),
      partOfSpeech: editPosText.trim(),
      conjugation: editConjugationText.trim(),
      meaning: plainMeaning || undefined,
      meanings: validMeanings,
      notes: editNotesText.trim(),
      relatedForms: validRelated,
    });
    setEditingWordId(null);
    showFeedback(`単語 No.${id} の変更を保存しました。`);
  };

  const handleResetSingleWord = (id: number) => {
    onRemoveWordOverride(id);
    showFeedback(`単語 No.${id} をスプレッドシート元の表記に復元しました。`);
  };

  const handleExportAllCsv = () => {
    const csvContent = generateCsvString(masterWords);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'kobun_words_export.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showFeedback(`全 ${masterWords.length} 単語をCSV出力しました。`);
  };

  const handleImportCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = String(ev.target?.result || '');
      const parsed = parseCsv(text);
      if (parsed.length === 0) {
        showFeedback('有効な単語データを解析できませんでした。');
        return;
      }
      onUpdateSettings({
        ...settings,
        customCsvText: text,
        customCsvName: file.name,
        rangeStart: 1,
        rangeEnd: parsed.length,
      });
      showFeedback(`${file.name} から ${parsed.length} 単語を反映しました。`);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleResetMasterWords = async () => {
    if (confirm('すべての追加単語・個別編集をリセットしてスプレッドシートの最新状態に戻しますか？')) {
      onClearAllWordOverrides();
      onUpdateSettings({
        ...settings,
        customCsvText: undefined,
        customCsvName: undefined,
      });
      await onForceSyncWithCsv();
      showFeedback('スプレッドシートの最新状態にリセットしました。');
    }
  };

  const handleSaveSystemTweaks = () => {
    saveSystemNotice(noticeText);
    onUpdateSettings({
      ...settings,
      systemNotice: noticeText.trim() || undefined,
      speedMultiplier,
      unrestrictedTimeRange: unrestrictedTime,
    });
    showFeedback('システム設定を保存しました。');
  };

  const handleInjectSampleData = () => {
    injectSampleLearningData();
    showFeedback('テスト用学習履歴（過去5日分）を注入しました。');
  };

  const handleAddBonus = (seconds: number) => {
    addBonusStudyTime(seconds);
    showFeedback(`学習時間に +${Math.round(seconds / 60)}分 を加算しました。`);
  };

  const handleClearHistory = () => {
    if (confirm('すべてのユーザー学習履歴をリセットしますか？')) {
      clearAllStoredSessions();
      showFeedback('すべての学習履歴を初期化しました。');
    }
  };

  const editSheetId = extractSpreadsheetId(editUrlInput);
  const isPubUrl = isPublishedWebOnlyUrl(editUrlInput);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1A1614]/65 backdrop-blur-xs">
      <div className="w-full max-w-5xl bg-[#FCF9F2] border border-[#D4CBB8] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-[#1F1B18]">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[#E5DEC9] bg-[#F5F0E6]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#B83B2A] border border-[#8C2A1C] text-[#FCF9F2] flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-mincho text-lg font-bold text-[#1F1B18]">管理者コンソール</h2>
                {isAuthenticated && (
                  <span className="text-xs font-medium text-[#2F5D46]">｜ 認証済み</span>
                )}
              </div>
              <p className="text-xs text-[#5C544B]">
                古文単語登録・番号付き意味（太字対応）・派生語枠・Googleスプレッドシート双方向連携
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EAE3D2] text-xs text-[#5C544B] hover:text-[#1F1B18] cursor-pointer whitespace-nowrap"
              >
                ログアウト
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[#EAE3D2] text-[#5C544B] hover:text-[#1F1B18] cursor-pointer"
              aria-label="閉じる"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Feedback Bar */}
        {actionMessage && (
          <div className="shrink-0 bg-[#ECFDF5] border-b border-[#2F5D46]/30 px-6 py-2.5 text-xs text-[#2F5D46] font-semibold flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{actionMessage}</span>
          </div>
        )}

        {!isAuthenticated ? (
          <div className="p-8 sm:p-12 flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-6">
            <div className="w-14 h-14 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] flex items-center justify-center text-[#B83B2A]">
              <KeyRound className="w-7 h-7" />
            </div>

            <div>
              <h3 className="font-mincho text-lg font-bold text-[#1F1B18]">管理者認証</h3>
              <p className="text-xs text-[#5C544B] mt-1">
                単語の追加・編集やスプレッドシート設定を行うにはパスワードを入力してください。
              </p>
            </div>

            <form onSubmit={handleLogin} className="w-full space-y-4">
              <div>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={e => {
                    setPasswordInput(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="パスワードを入力 (admin10406)"
                  className="w-full h-11 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg px-4 text-center text-[#1F1B18] text-sm placeholder-[#8C8378] focus:outline-none focus:border-[#1E3F5A]"
                  autoFocus
                />
                {loginError && <p className="text-xs text-[#B83B2A] mt-2 font-medium">{loginError}</p>}
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] font-bold text-sm transition-colors cursor-pointer"
              >
                ログインして管理画面を開く
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
            {/* Left-Side Menu Bar */}
            <aside
              className="shrink-0 sm:w-52 border-b sm:border-b-0 sm:border-r border-[#E5DEC9] bg-[#F5F0E6]/80 p-2.5 sm:p-3.5 flex flex-row sm:flex-col gap-1.5 overflow-x-auto sm:overflow-y-auto"
              aria-label="管理者メニュー"
            >
              {[
                { id: 'words', label: `単語追加・編集 (${masterWords.length}語)`, icon: Database },
                { id: 'debug', label: 'データ構造検査', icon: Cpu },
                { id: 'analytics', label: '学習管理・テスト', icon: BarChart3 },
                { id: 'system', label: '制限解除・システム', icon: Sliders },
              ].map(tab => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border text-left ${
                      isActive
                        ? 'bg-[#FCF9F2] text-[#1F1B18] border-[#B83B2A] shadow-xs'
                        : 'border-transparent text-[#5C544B] hover:text-[#1F1B18] hover:bg-[#EFE8D8]/70'
                    }`}
                  >
                    <tab.icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#B83B2A]' : 'text-[#6B635B]'}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </aside>

            {/* Right Scrollable Panel */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {activeTab === 'words' && (
                <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
                  {/* New Word Form */}
                  <form
                    onSubmit={handleCreateNewWord}
                    className="p-5 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-3 border-b border-[#E5DEC9]">
                      <h3 className="font-mincho text-sm font-bold text-[#1F1B18] flex items-center gap-1.5">
                        <Plus className="w-4 h-4 text-[#B83B2A]" />
                        <span>新しい古文単語を追加（スプレッドシート反映可）</span>
                      </h3>
                      <span className="text-[11px] text-[#5C544B]">
                        番号付き意味・太字指定・派生語枠に対応
                      </span>
                    </div>

                    {/* Row 1: No. / ①単語 / ②漢字等 */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                      <div className="sm:col-span-2 space-y-1.5">
                        <label className="text-xs font-semibold text-[#5C544B] block">番号 (No.)</label>
                        <input
                          type="number"
                          min={1}
                          value={newWordId}
                          onChange={e => setNewWordId(e.target.value)}
                          className="w-full h-10 bg-[#FCF9F2] border border-[#CFC5B0] rounded-lg px-3 text-xs font-mono font-bold text-[#1F1B18] focus:outline-none focus:border-[#1E3F5A]"
                        />
                      </div>

                      <div className="sm:col-span-5 space-y-1.5">
                        <label className="text-xs font-semibold text-[#5C544B] block">
                          ① 単語（見出し・読み）
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={newWordText}
                            onChange={e => setNewWordText(e.target.value)}
                            placeholder="例: をかし / すく"
                            className="flex-1 h-10 bg-[#FCF9F2] border border-[#CFC5B0] rounded-lg px-3 text-xs font-bold text-[#1F1B18] focus:outline-none focus:border-[#1E3F5A]"
                          />
                          <button
                            type="button"
                            onClick={() => speakWord(newWordText, newWordText)}
                            className="h-10 px-3 rounded-lg bg-[#FCF9F2] border border-[#CFC5B0] text-[#1E3F5A] hover:bg-[#EAE3D2] cursor-pointer shrink-0 flex items-center gap-1 text-xs font-medium"
                            title="読み上げテスト"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>試聴</span>
                          </button>
                        </div>
                      </div>

                      <div className="sm:col-span-5 space-y-1.5">
                        <label className="text-xs font-semibold text-[#5C544B] block">
                          ② 漢字等（任意）
                        </label>
                        <input
                          type="text"
                          value={newKanjiText}
                          onChange={e => setNewKanjiText(e.target.value)}
                          placeholder="例: 好く / 好き者、数寄者"
                          className="w-full h-10 bg-[#FCF9F2] border border-[#CFC5B0] rounded-lg px-3 text-xs text-[#1E3F5A] font-medium focus:outline-none focus:border-[#1E3F5A]"
                        />
                      </div>
                    </div>

                    {/* Row 2: ③ 品詞 & ④ 活用の種類 */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#5C544B] block">
                        ③ 品詞・④ 活用の種類（ボタンで順番に選択）
                      </label>
                      <PosConjugationWizard
                        partOfSpeech={newPosText}
                        conjugation={newConjugationText}
                        onChange={(nextPos, nextConj) => {
                          setNewPosText(nextPos);
                          setNewConjugationText(nextConj);
                        }}
                      />
                    </div>

                    {/* Row 3: ⑤ 番号付き意味 + 太字チェック */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#5C544B] block">
                        ⑤ 意味（丸付き番号ごとに入力・重要な意味に「太字」チェック）
                      </label>
                      <MeaningListEditor
                        meanings={newMeanings}
                        onChange={setNewMeanings}
                      />
                    </div>

                    {/* Row 4: ⑥ 備考・補足 */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#5C544B] block">
                        ⑥ 備考・補足（任意）
                      </label>
                      <input
                        type="text"
                        value={newNotesText}
                        onChange={e => setNewNotesText(e.target.value)}
                        placeholder="例: 普通とは違うものに対して興味深く感じる様子"
                        className="w-full h-10 bg-[#FCF9F2] border border-[#CFC5B0] rounded-lg px-3 text-xs text-[#5C544B] focus:outline-none focus:border-[#1E3F5A]"
                      />
                    </div>

                    {/* Row 5: ⑦ 派生語・同音異義語などの枠追加 */}
                    <RelatedFormsEditor
                      forms={newRelatedForms}
                      onChange={setNewRelatedForms}
                    />

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5DEC9]">
                      <button
                        type="button"
                        onClick={() => {
                          setNewWordText('');
                          setNewKanjiText('');
                          setNewPosText('');
                          setNewConjugationText('');
                          setNewMeanings([{ text: '', isBold: false }]);
                          setNewNotesText('');
                          setNewRelatedForms([]);
                        }}
                        className="h-10 px-3.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EAE3D2] text-xs font-medium text-[#5C544B] cursor-pointer"
                      >
                        入力クリア
                      </button>
                      <button
                        type="submit"
                        className="h-10 px-5 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        単語を登録する
                      </button>
                    </div>
                  </form>

                  {/* Google Sheet Two-Way Sync & CSV Toolbar */}
                  <div className="p-4 rounded-xl bg-[#FCF9F2] border border-[#DDD4C0] space-y-3 text-xs">
                    {/* Auth & Write-back URL */}
                    {onSignInGoogle && onSaveEditSheetUrl && (
                      <div className="pb-3 border-b border-[#EFE8D8] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="font-semibold text-[#1F1B18] flex items-center gap-1.5">
                            <FileSpreadsheet className="w-4 h-4 text-[#2F5D46]" />
                            <span>スプレッドシート双方向書き込み設定</span>
                          </div>
                          {isGoogleAuthenticated ? (
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-semibold text-[#2F5D46]">
                                ✓ {googleUserEmail || 'Google連携済み'}
                              </span>
                              {onSignOutGoogle && (
                                <button
                                  type="button"
                                  onClick={onSignOutGoogle}
                                  className="px-2 py-1 rounded border border-[#CFC5B0] text-[11px] text-[#5C544B] hover:text-[#B83B2A] flex items-center gap-1 cursor-pointer"
                                >
                                  <LogOut className="w-3 h-3" />
                                  <span>解除</span>
                                </button>
                              )}
                            </div>
                          ) : (
                            <GoogleSignInButton
                              onClick={async () => {
                                setAuthBusy(true);
                                try {
                                  await onSignInGoogle();
                                } finally {
                                  setAuthBusy(false);
                                }
                              }}
                              disabled={authBusy}
                              label={authBusy ? '接続中...' : 'Googleでログイン'}
                            />
                          )}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="url"
                            value={editUrlInput}
                            onChange={e => setEditUrlInput(e.target.value)}
                            placeholder="書き込み用スプレッドシート編集URL (https://docs.google.com/spreadsheets/d/〇〇〇/edit)"
                            className="flex-1 h-9 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg px-3 text-xs text-[#1F1B18] placeholder-[#8C8378] focus:outline-none focus:border-[#1E3F5A]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onSaveEditSheetUrl(editUrlInput.trim());
                              showFeedback('書き込み先スプレッドシートURLを保存しました。');
                            }}
                            className="h-9 px-4 rounded-lg bg-[#2F5D46] hover:bg-[#234735] text-[#FCF9F2] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          >
                            編集URLを保存
                          </button>
                        </div>
                        {isPubUrl ? (
                          <p className="text-[11px] text-[#B83B2A]">
                            ※「2PACX-...」公開URLは読込専用です。書き込みにはスプレッドシートの編集URL（/spreadsheets/d/ID/edit）を指定してください。
                          </p>
                        ) : editSheetId ? (
                          <p className="text-[11px] text-[#2F5D46]">✓ 書き込み対象スプレッドシートID設定済み</p>
                        ) : null}
                      </div>
                    )}

                    {/* Read URL */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="url"
                        value={sheetUrlInput}
                        onChange={e => setSheetUrlInput(e.target.value)}
                        placeholder="Googleスプレッドシート公開CSV URL（リアルタイム自動読込）"
                        className="flex-1 h-9 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg px-3 text-xs text-[#1F1B18] placeholder-[#8C8378] focus:outline-none focus:border-[#1E3F5A]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onSaveSheetUrl(sheetUrlInput);
                          if (onSyncSheet) {
                            onSyncSheet();
                          } else {
                            showFeedback('スプレッドシートURL設定を保存しました。');
                          }
                        }}
                        disabled={isSyncingSheet}
                        className="h-9 px-4 rounded-lg bg-[#1E3F5A] hover:bg-[#162F44] text-[#FCF9F2] font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                        <span>シート同期</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE8D8]">
                      <span className="text-[11px] text-[#6B635B]">
                        CSV列形式: <code className="font-mono text-[#1F1B18]">No.,単語,漢字等,品詞,活用の種類,意味,備考・補足,派生語・同音異義語</code>
                      </span>
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="h-8 px-3 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EAE3D2] text-[#1F1B18] font-medium flex items-center gap-1.5 cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          <span>CSV読込</span>
                          <input type="file" accept=".csv,.txt" onChange={handleImportCsvFile} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={handleExportAllCsv}
                          className="h-8 px-3 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EAE3D2] text-[#1F1B18] font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV出力</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetMasterWords}
                          className="h-8 px-3 rounded-lg border border-[#CFC5B0] hover:border-[#B83B2A] text-[#5C544B] hover:text-[#B83B2A] font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>シート同期へ初期化</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Search & Registered Words List */}
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#6B635B] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={wordSearch}
                        onChange={e => setWordSearch(e.target.value)}
                        placeholder="登録済み単語を検索（番号・単語・漢字等・品詞・意味・派生語）..."
                        className="w-full h-10 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg pl-9 pr-4 text-xs text-[#1F1B18] placeholder-[#8C8378] focus:outline-none focus:border-[#1E3F5A]"
                      />
                    </div>

                    <div className="space-y-2 border border-[#DDD4C0] rounded-xl p-3 bg-[#F5F0E6]/60 max-h-[28rem] overflow-y-auto">
                      {filteredWords.length === 0 ? (
                        <div className="text-center py-6 text-xs text-[#6B635B]">
                          表示できる単語がありません。スプレッドシートに行を追加するか、上のフォームから単語を登録してください。
                        </div>
                      ) : (
                        filteredWords.slice(0, 150).map(word => {
                          const isEditing = editingWordId === word.id;

                          return (
                            <div
                              key={word.id}
                              className="p-3.5 rounded-lg bg-[#FCF9F2] border border-[#DDD4C0] text-xs"
                            >
                              {isEditing ? (
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between pb-2 border-b border-[#EFE8D8]">
                                    <span className="font-mono font-bold text-[#B83B2A]">No.{word.id} を編集中</span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleSaveWordEdit(word.id)}
                                        className="px-3 py-1.5 rounded-md bg-[#2F5D46] hover:bg-[#234735] text-[#FCF9F2] font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <Save className="w-3 h-3" />
                                        <span>保存（シート反映）</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingWordId(null)}
                                        className="px-3 py-1.5 rounded-md bg-[#EFE8D8] text-[#5C544B] hover:text-[#1F1B18] cursor-pointer"
                                      >
                                        取消
                                      </button>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-semibold text-[#5C544B] block">① 単語</label>
                                      <input
                                        type="text"
                                        value={editWordText}
                                        onChange={e => setEditWordText(e.target.value)}
                                        className="w-full h-9 bg-[#F5F0E6] border border-[#CFC5B0] rounded-md px-2.5 text-xs font-bold text-[#1F1B18]"
                                      />
                                    </div>
                                    <div className="space-y-1">
                                      <label className="text-[11px] font-semibold text-[#5C544B] block">② 漢字等</label>
                                      <input
                                        type="text"
                                        value={editKanjiText}
                                        onChange={e => setEditKanjiText(e.target.value)}
                                        className="w-full h-9 bg-[#F5F0E6] border border-[#CFC5B0] rounded-md px-2.5 text-xs text-[#1E3F5A]"
                                      />
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[11px] font-semibold text-[#5C544B] block">③ 品詞・④ 活用の種類</label>
                                    <PosConjugationWizard
                                      partOfSpeech={editPosText}
                                      conjugation={editConjugationText}
                                      compact
                                      onChange={(nextPos, nextConj) => {
                                        setEditPosText(nextPos);
                                        setEditConjugationText(nextConj);
                                      }}
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[11px] font-semibold text-[#5C544B] block">⑤ 意味（番号別・太字チェック）</label>
                                    <MeaningListEditor
                                      meanings={editMeanings}
                                      onChange={setEditMeanings}
                                      compact
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[11px] font-semibold text-[#5C544B] block">⑥ 備考・補足</label>
                                    <input
                                      type="text"
                                      value={editNotesText}
                                      onChange={e => setEditNotesText(e.target.value)}
                                      className="w-full h-9 bg-[#F5F0E6] border border-[#CFC5B0] rounded-md px-2.5 text-xs text-[#5C544B]"
                                    />
                                  </div>

                                  <RelatedFormsEditor
                                    forms={editRelatedForms}
                                    onChange={setEditRelatedForms}
                                  />
                                </div>
                              ) : (
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div className="flex-1 min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                      <span className="font-mono tabular-nums font-bold text-[#6B635B]">
                                        No.{word.id}
                                      </span>
                                      <span className="font-mincho font-bold text-[#1F1B18] text-sm">
                                        {word.word}
                                      </span>
                                      {word.kanji && (
                                        <span className="text-[#1E3F5A] font-medium">
                                          【{word.kanji}】
                                        </span>
                                      )}
                                      {(word.partOfSpeech || word.conjugation) && (
                                        <PartOfSpeechBadge
                                          partOfSpeech={word.partOfSpeech}
                                          conjugation={word.conjugation}
                                          size="sm"
                                        />
                                      )}
                                      {word.isCustomAdded && (
                                        <span className="text-[11px] font-semibold text-[#B83B2A]">｜ 追加語</span>
                                      )}
                                      {wordOverrides[word.id] && (
                                        <span className="text-[11px] font-semibold text-[#1E3F5A]">｜ 編集済</span>
                                      )}
                                    </div>
                                    <MeaningDisplay meaning={word.meaning} meanings={word.meanings} compact />
                                    {word.notes && (
                                      <div className="text-[11px] text-[#6B635B] truncate">
                                        補足: {word.notes}
                                      </div>
                                    )}
                                    {word.relatedForms && word.relatedForms.length > 0 && (
                                      <div className="text-[11px] text-[#1E3F5A]">
                                        ＋ {word.relatedForms.map(r => `${r.relationType}「${r.word}」`).join(' / ')}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => speakWord(word.word, word.word)}
                                      className="p-1.5 rounded-md text-[#5C544B] hover:text-[#1E3F5A] hover:bg-[#EFE8D8] cursor-pointer"
                                      title="読み上げテスト"
                                    >
                                      <Volume2 className="w-3.5 h-3.5" />
                                    </button>
                                    {onRequestSheetWrite && (
                                      <button
                                        type="button"
                                        onClick={() => onRequestSheetWrite(word, word.isCustomAdded ? 'add' : 'edit')}
                                        className="px-2 py-1 rounded-md border border-[#2F5D46]/40 bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#2F5D46] font-semibold flex items-center gap-1 cursor-pointer"
                                        title="この単語をGoogleスプレッドシートへ反映"
                                      >
                                        <FileSpreadsheet className="w-3 h-3" />
                                        <span>シート反映</span>
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingWordId(word.id);
                                        setEditWordText(word.word);
                                        setEditKanjiText(word.kanji || '');
                                        setEditPosText(word.partOfSpeech || '');
                                        setEditConjugationText(word.conjugation || '');
                                        const initialM =
                                          word.meanings && word.meanings.length > 0
                                            ? word.meanings
                                            : parseMeaningEntries(word.meaning);
                                        setEditMeanings(initialM.length > 0 ? initialM : [{ text: '', isBold: false }]);
                                        setEditNotesText(word.notes || '');
                                        setEditRelatedForms(word.relatedForms || []);
                                      }}
                                      className="px-2.5 py-1 rounded-md border border-[#CFC5B0] hover:bg-[#EFE8D8] text-[#1F1B18] font-medium cursor-pointer"
                                    >
                                      編集
                                    </button>
                                    {wordOverrides[word.id] && (
                                      <button
                                        type="button"
                                        onClick={() => handleResetSingleWord(word.id)}
                                        className="px-2 py-1 rounded-md border border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18] cursor-pointer"
                                      >
                                        復元
                                      </button>
                                    )}
                                    {word.isCustomAdded && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onRemoveAddedWord(word.id);
                                          showFeedback(`追加単語 No.${word.id} を削除しました。`);
                                        }}
                                        className="p-1.5 rounded-md text-[#6B635B] hover:text-[#B83B2A] cursor-pointer"
                                        title="追加した単語を削除"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                      {filteredWords.length > 150 && (
                        <div className="text-center py-2 text-xs text-[#6B635B]">
                          最初の150件を表示中（検索で絞り込んでください）
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'debug' && (
                <AdminDebugPanel
                  masterWords={masterWords}
                  rawCsvText={rawCsvText}
                  sheetUrl={sheetUrl}
                  wordOverrides={wordOverrides}
                  onSaveWordOverride={onSaveWordOverride}
                  onRemoveWordOverride={onRemoveWordOverride}
                  onClearAllWordOverrides={onClearAllWordOverrides}
                  onForceSyncWithCsv={onForceSyncWithCsv}
                  isSyncingSheet={isSyncingSheet}
                  lastSyncedTime={lastSyncedTime ?? null}
                />
              )}

              {activeTab === 'analytics' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-4 flex flex-col justify-between">
                      <span className="text-xs text-[#5C544B]">収録単語総数</span>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#1F1B18] mt-1">
                        {masterWords.length}語
                      </div>
                    </div>
                    <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-4 flex flex-col justify-between">
                      <span className="text-xs text-[#5C544B]">保存セッション数</span>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#1F1B18] mt-1">
                        {getStoredSessions().length}件
                      </div>
                    </div>
                    <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-4 flex flex-col justify-between">
                      <span className="text-xs text-[#5C544B]">タイマー速度</span>
                      <div className="text-2xl font-bold font-mono tabular-nums text-[#B46914] mt-1">
                        {speedMultiplier}x
                      </div>
                    </div>
                    <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-4 flex flex-col justify-between">
                      <span className="text-xs text-[#5C544B]">時間制限解除</span>
                      <div className="text-2xl font-bold font-mono text-[#B83B2A] mt-1">
                        {unrestrictedTime ? 'ON' : 'OFF'}
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1F1B18]">
                      <Zap className="w-4 h-4 text-[#B46914]" />
                      <span>テストデータ・学習記録操作</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        onClick={handleInjectSampleData}
                        className="p-4 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-left transition-colors space-y-1.5 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#1F1B18] flex items-center justify-between">
                          <span>サンプル学習履歴注入</span>
                          <Sparkles className="w-3.5 h-3.5 text-[#B46914]" />
                        </div>
                        <p className="text-[11px] text-[#5C544B]">
                          過去5日分の学習履歴と連続日数を追加します。
                        </p>
                      </button>

                      <button
                        onClick={() => handleAddBonus(3600)}
                        className="p-4 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-left transition-colors space-y-1.5 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#1F1B18] flex items-center justify-between">
                          <span>学習時間 +1時間 加算</span>
                          <Clock className="w-3.5 h-3.5 text-[#1E3F5A]" />
                        </div>
                        <p className="text-[11px] text-[#5C544B]">
                          累計および本日の学習時間に3600秒を加算します。
                        </p>
                      </button>

                      <button
                        onClick={handleClearHistory}
                        className="p-4 rounded-xl border border-[#B83B2A]/40 bg-[#FDF2F0] hover:bg-[#FCE8E4] text-left transition-colors space-y-1.5 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-[#B83B2A] flex items-center justify-between">
                          <span>全学習履歴を初期化</span>
                          <Trash2 className="w-3.5 h-3.5" />
                        </div>
                        <p className="text-[11px] text-[#8C2A1C]">
                          保存されている学習記録をすべて消去します。
                        </p>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'system' && (
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  <label className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-5 flex items-center justify-between gap-4 cursor-pointer">
                    <div>
                      <div className="text-sm font-bold text-[#1F1B18] flex items-center gap-2">
                        <Gauge className="w-4 h-4 text-[#B83B2A]" />
                        <span>タイマー制限解除モード</span>
                      </div>
                      <p className="text-xs text-[#5C544B] mt-0.5">
                        通常5〜20秒の制限を解除し、0.5秒〜60秒まで設定可能にします。
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={unrestrictedTime}
                      onChange={e => setUnrestrictedTime(e.target.checked)}
                      className="w-5 h-5 rounded accent-[#B83B2A] cursor-pointer shrink-0"
                    />
                  </label>

                  <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-5 space-y-3">
                    <div className="text-sm font-bold text-[#1F1B18] flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#B46914]" />
                      <span>タイマー進行倍率 ({speedMultiplier}倍速)</span>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 5, 10].map(multiplier => (
                        <button
                          key={multiplier}
                          type="button"
                          onClick={() => setSpeedMultiplier(multiplier)}
                          className={`h-10 rounded-lg text-xs font-mono font-bold transition-colors border cursor-pointer ${
                            speedMultiplier === multiplier
                              ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18]'
                              : 'bg-[#FCF9F2] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
                          }`}
                        >
                          {multiplier}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-5 space-y-3">
                    <div className="text-sm font-bold text-[#1F1B18] flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#1E3F5A]" />
                      <span>ホーム画面お知らせメッセージ</span>
                    </div>
                    <input
                      type="text"
                      value={noticeText}
                      onChange={e => setNoticeText(e.target.value)}
                      placeholder="例: スプレッドシートに随時古文単語を追加中"
                      className="w-full h-10 bg-[#FCF9F2] border border-[#CFC5B0] rounded-lg px-3.5 text-xs sm:text-sm text-[#1F1B18] focus:outline-none focus:border-[#1E3F5A]"
                    />
                  </div>

                  <div className="bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl p-5 space-y-3">
                    <div className="text-sm font-bold text-[#1F1B18] flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-[#2F5D46]" />
                      <span>音声・合図音テスト</span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { id: 'chime', label: 'チャイム' },
                        { id: 'bell', label: '澄んだ鈴' },
                        { id: 'marimba', label: '木琴' },
                        { id: 'whistle', label: '笛' },
                      ].map(snd => (
                        <button
                          key={snd.id}
                          type="button"
                          onClick={() => playAlertSound(snd.id as any, 0.9)}
                          className="h-9 px-3.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EAE3D2] text-xs text-[#1F1B18] cursor-pointer"
                        >
                          {snd.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => speakWord('をかし', 'をかし')}
                        className="h-9 px-3.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EAE3D2] text-xs text-[#1E3F5A] font-medium cursor-pointer"
                      >
                        日本語読み上げ: をかし
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      onClick={handleSaveSystemTweaks}
                      className="h-10 px-6 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] font-bold text-xs flex items-center gap-2 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>システム設定を保存</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-t border-[#E5DEC9] bg-[#F5F0E6]">
          <div className="text-xs text-[#6B635B] font-mono">
            {isAuthenticated ? '管理者権限: 有効' : '未ログイン'}
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#1F1B18] hover:bg-[#322C27] text-[#FCF9F2] text-xs font-bold cursor-pointer"
          >
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
};
