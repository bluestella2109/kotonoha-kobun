import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  Star,
  CheckCircle,
  Eye,
  EyeOff,
  Play,
  BookOpen,
  RotateCw,
  CheckSquare,
  Square,
  X,
  SlidersHorizontal,
  Filter,
  LayoutGrid,
  Grid3x3,
  List,
  CalendarCheck,
} from 'lucide-react';
import { WordItem, TimerSettings, KOBUN_CHAPTERS, getKobunPart } from '../types';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
} from '../utils/wordbook';
import { getGamificationStats } from '../utils/gamification';
import { getForgettingCurveSummary } from '../utils/forgettingCurve';
import { POS_LEGEND_ITEMS, PosCategory, getPartOfSpeechInfo } from '../utils/pos';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { WordKnowledgeCard } from './WordKnowledgeCard';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { getSiteLogoSrc, DEFAULT_LOGO_PATH } from '../utils/logo';
import { playCardFlipSound } from '../utils/audio';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers, hasBoldMeaning } from '../utils/meaning';

type WordbookDensityMode = 'detailed' | 'compact' | 'list';
const DENSITY_STORAGE_KEY = 'kobuntimer_wordbook_density_v1';

interface WordbookScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  onBackToHome: () => void;
  onStartWithRange: (start: number, end: number) => void;
  onStartSelectedWords: (wordIds: number[]) => void;
  onStartTodayReview10?: () => void;
  isSyncingSheet?: boolean;
  hasCustomSheetUrl?: boolean;
  onSyncSheet?: () => void;
}

function getPrimaryMeaningSummary(item: WordItem): string {
  const entries =
    item.meanings && item.meanings.length > 0
      ? item.meanings
      : parseMeaningEntries(item.meaning || '');
  const plain = formatMeaningsPlain(entries);
  return plain || stripMeaningMarkers(item.meaning || '') || '（意味未入力）';
}

export const WordbookScreen: React.FC<WordbookScreenProps> = ({
  words,
  onBackToHome,
  onStartWithRange,
  onStartSelectedWords,
  onStartTodayReview10,
  isSyncingSheet,
  hasCustomSheetUrl,
  onSyncSheet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<string>('all');
  const [selectedPos, setSelectedPos] = useState<'all' | PosCategory>('all');
  const [showPosBar, setShowPosBar] = useState(false);
  const [showMobileFilter, setShowMobileFilter] = useState(false);
  const [isRedSheetMode, setIsRedSheetMode] = useState(false);
  const [revealedWordIds, setRevealedWordIds] = useState<Set<number>>(new Set());
  const [detailWord, setDetailWord] = useState<WordItem | null>(null);

  const [densityMode, setDensityMode] = useState<WordbookDensityMode>(() => {
    try {
      const saved = localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'detailed' || saved === 'compact' || saved === 'list') return saved;
    } catch {
      // ignore
    }
    return 'detailed';
  });

  const handleChangeDensity = (next: WordbookDensityMode) => {
    setDensityMode(next);
    try {
      localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [logoSrc, setLogoSrc] = useState<string>(() => getSiteLogoSrc());

  const memorySummary = useMemo(
    () =>
      getForgettingCurveSummary({
        words,
        bookmarks,
        mastered,
        missCounts: getGamificationStats().wordMissCounts,
      }),
    [words, bookmarks, mastered]
  );
  const boldWordCount = useMemo(() => words.filter(hasBoldMeaning).length, [words]);

  useEffect(() => {
    const updateLogo = () => setLogoSrc(getSiteLogoSrc());
    window.addEventListener('kobuntimer:logo-updated', updateLogo);
    return () => window.removeEventListener('kobuntimer:logo-updated', updateLogo);
  }, []);

  const maxWordId = words.length > 0 ? Math.max(...words.map(w => w.id)) : 0;

  const handleToggleBookmark = (id: number) => {
    toggleWordBookmark(id);
    setBookmarks(new Set(getWordBookmarks()));
    setMastered(new Set(getMasteredWords()));
  };

  const handleToggleMastered = (id: number) => {
    toggleWordMastered(id);
    setBookmarks(new Set(getWordBookmarks()));
    setMastered(new Set(getMasteredWords()));
  };

  const handleToggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleReveal = (id: number) => {
    setRevealedWordIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredWords = useMemo(() => {
    return words.filter(item => {
      const matchedChapter = KOBUN_CHAPTERS.find(ch => ch.id === selectedPart);
      if (matchedChapter && (item.id < matchedChapter.start || item.id > matchedChapter.end)) {
        return false;
      }
      if (selectedPart === 'due' && !memorySummary.prioritiesById[item.id]?.isDue) return false;
      if (selectedPart === 'bold' && !hasBoldMeaning(item)) return false;
      if (selectedPart === 'bookmarked' && !bookmarks.has(item.id)) return false;
      if (selectedPart === 'mastered' && !mastered.has(item.id)) return false;
      if (selectedPart === 'selected' && !selectedIds.has(item.id)) return false;

      if (selectedPos !== 'all') {
        const pos = getPartOfSpeechInfo(item.partOfSpeech, item.conjugation);
        if (pos.id !== selectedPos) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const idMatch = String(item.id) === q || `no.${item.id}` === q;
        const wordMatch = item.word.toLowerCase().includes(q);
        const kanjiMatch = (item.kanji || '').toLowerCase().includes(q);
        const posMatch = (item.partOfSpeech || '').toLowerCase().includes(q);
        const conjMatch = (item.conjugation || '').toLowerCase().includes(q);
        const meaningMatch = item.meaning.toLowerCase().includes(q);
        const notesMatch = (item.notes || '').toLowerCase().includes(q);
        const relatedMatch = (item.relatedForms || []).some(
          rf =>
            rf.word.toLowerCase().includes(q) ||
            rf.kanji.toLowerCase().includes(q) ||
            rf.relationType.toLowerCase().includes(q) ||
            rf.meanings.some(m => m.text.toLowerCase().includes(q))
        );
        return (
          idMatch ||
          wordMatch ||
          kanjiMatch ||
          posMatch ||
          conjMatch ||
          meaningMatch ||
          notesMatch ||
          relatedMatch
        );
      }

      return true;
    });
  }, [words, selectedPart, selectedPos, searchQuery, bookmarks, mastered, selectedIds, memorySummary]);

  const masteredPercentage = words.length > 0 ? Math.round((mastered.size / words.length) * 100) : 0;

  const handleSelectAllFiltered = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      filteredWords.forEach(w => next.add(w.id));
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    if (selectedPart === 'selected') {
      setSelectedPart('all');
    }
  };

  const handleStartSelectedOnly = () => {
    if (selectedIds.size === 0) return;
    const orderedIds = words.filter(w => selectedIds.has(w.id)).map(w => w.id);
    if (orderedIds.length > 0) {
      onStartSelectedWords(orderedIds);
    }
  };

  const handleStartCurrentSlice = () => {
    if (filteredWords.length === 0) return;
    if (
      selectedPart === 'due' ||
      selectedPart === 'bold' ||
      selectedPart === 'bookmarked' ||
      selectedPart === 'mastered' ||
      selectedPart === 'selected' ||
      selectedPos !== 'all' ||
      searchQuery.trim()
    ) {
      onStartSelectedWords(filteredWords.map(w => w.id));
    } else {
      const matchedChapter = KOBUN_CHAPTERS.find(ch => ch.id === selectedPart);
      if (matchedChapter) {
        onStartWithRange(matchedChapter.start, matchedChapter.end);
      } else {
        const minId = Math.min(...filteredWords.map(w => w.id));
        const maxId = Math.max(...filteredWords.map(w => w.id));
        onStartWithRange(minId, maxId);
      }
    }
  };

  const densityOptions: Array<{
    id: WordbookDensityMode;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'detailed', label: '詳細', hint: '漢字・備考・派生語まで表示', icon: LayoutGrid },
    { id: 'compact', label: '標準', hint: '単語・品詞・主意味のみ', icon: Grid3x3 },
    { id: 'list', label: '一覧', hint: '1行形式で一覧表示', icon: List },
  ];

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col select-none relative z-10">
      {/* Compact Sticky Header with Icon Actions */}
      <header className="sticky top-0 z-30 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onBackToHome}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] transition-colors flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">ホーム</span>
            </button>
            <img
              src={logoSrc || DEFAULT_LOGO_PATH}
              alt="ことのは時計ロゴ"
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain bg-transparent shrink-0 drop-shadow-xs"
            />
            <div className="flex items-baseline gap-2 min-w-0">
              <h1 className="font-mincho text-base sm:text-xl font-bold text-[#1F1B18] truncate">
                古文単語帳
              </h1>
              <span className="text-[11px] font-mono tabular-nums text-[#6B635B] shrink-0">
                {words.length}語
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>
            <button
              type="button"
              onClick={() => setShowMobileFilter(s => !s)}
              className={`md:hidden min-h-[40px] min-w-[40px] p-2 rounded-lg border transition-colors cursor-pointer flex items-center justify-center ${
                showMobileFilter || searchQuery || selectedPart !== 'all'
                  ? 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                  : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B]'
              }`}
              title="検索・章で絞り込む"
              aria-label="検索・章で絞り込む"
            >
              <Filter className="w-4 h-4" />
            </button>

            {hasCustomSheetUrl && onSyncSheet && (
              <button
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="min-h-[40px] min-w-[40px] sm:min-w-0 p-2 sm:px-2.5 rounded-lg text-xs font-medium bg-[#F5F0E6] border border-[#CFC5B0] hover:bg-[#EFE8D8] text-[#1F1B18] transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                title="スプレッドシート再読込"
              >
                <RotateCw className={`w-4 h-4 text-[#2F5D46] ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span className="hidden md:inline">{isSyncingSheet ? '同期中' : '同期'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPosBar(s => !s)}
              className={`min-h-[40px] min-w-[40px] sm:min-w-0 p-2 sm:px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                showPosBar || selectedPos !== 'all'
                  ? 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                  : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
              }`}
              title="品詞色分けフィルタ"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden md:inline">品詞</span>
            </button>

            <button
              onClick={() => {
                setIsRedSheetMode(r => !r);
                setRevealedWordIds(new Set());
              }}
              className={`min-h-[40px] min-w-[40px] sm:min-w-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold transition-colors border cursor-pointer whitespace-nowrap ${
                isRedSheetMode
                  ? 'bg-[#FDF2F0] border-[#B83B2A] text-[#B83B2A]'
                  : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
              }`}
              title="赤シート（意味隠し）"
            >
              {isRedSheetMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span className="hidden sm:inline">赤シート</span>
            </button>

            {selectedIds.size > 0 ? (
              <button
                onClick={handleStartSelectedOnly}
                className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{selectedIds.size}語</span>
              </button>
            ) : (
              <button
                onClick={handleStartCurrentSlice}
                disabled={filteredWords.length === 0}
                className="min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-40 text-[#FCF9F2] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">開始 ({filteredWords.length}語)</span>
                <span className="sm:hidden">{filteredWords.length}語</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & 7 Chapters / Status Filter Tabs */}
        <div
          className={`max-w-6xl mx-auto mt-2.5 flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2 ${
            showMobileFilter ? 'flex' : 'hidden md:flex'
          }`}
        >
          <div className="relative w-full md:w-auto shrink-0">
            <Search className="w-4 h-4 text-[#6B635B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="単語・漢字・品詞・意味・番号で検索..."
              style={{ width: '400px', maxWidth: '100%' }}
              className="h-10 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg pl-9 pr-8 text-xs sm:text-sm text-[#1F1B18] placeholder-[#8C8378] focus:outline-none focus:border-[#1E3F5A] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#6B635B] hover:text-[#1F1B18] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#EFE8D8] rounded-lg border border-[#DDD4C0] overflow-x-auto max-w-full text-xs">
            {[
              { id: 'all', label: 'すべて' },
              { id: 'due', label: `復習期日(${memorySummary.dueWords.length})` },
              { id: 'bold', label: `太字意味(${boldWordCount})` },
              ...KOBUN_CHAPTERS.map(ch => ({
                id: ch.id,
                label: `${ch.shortName}(${ch.start}〜${ch.end})`,
              })),
              { id: 'bookmarked', label: `要復習(${bookmarks.size})` },
              { id: 'mastered', label: `習得済(${mastered.size})` },
              ...(selectedIds.size > 0
                ? [{ id: 'selected', label: `選択中(${selectedIds.size})` }]
                : []),
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setSelectedPart(tab.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedPart === tab.id
                    ? 'bg-[#FCF9F2] text-[#1F1B18] font-semibold shadow-xs'
                    : 'text-[#5C544B] hover:text-[#1F1B18]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Collapsible Part-of-Speech Filter Strip */}
        {(showPosBar || selectedPos !== 'all') && (
          <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-[#E5DEC9] flex items-center gap-2 flex-wrap text-xs">
            <span className="text-[11px] font-medium text-[#6B635B] shrink-0">品詞色分け:</span>
            <button
              type="button"
              onClick={() => setSelectedPos('all')}
              className={`px-2.5 py-1 rounded-sm border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                selectedPos === 'all'
                  ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18]'
                  : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
              }`}
            >
              全品詞
            </button>
            {POS_LEGEND_ITEMS.map(pos => {
              const active = selectedPos === pos.id;
              return (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => setSelectedPos(active ? 'all' : pos.id)}
                  className={`inline-flex items-center rounded-sm border text-[11px] font-mincho transition-all cursor-pointer whitespace-nowrap ${
                    pos.containerClass
                  } ${active ? 'ring-2 ring-[#1F1B18]/40 font-bold' : 'opacity-85 hover:opacity-100'}`}
                  title={`${pos.fullLabel}のみ表示`}
                >
                  <span className={`px-1.5 py-0.5 text-[10px] font-bold ${pos.sealClass}`}>
                    {pos.shortLabel}
                  </span>
                  <span className={`px-1.5 py-0.5 font-medium ${pos.detailTextClass}`}>
                    {pos.fullLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Toolbar Strip: Display Density Switcher + Selection + Mastery */}
        <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-[#E5DEC9] flex flex-wrap items-center justify-between text-xs text-[#5C544B] gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Density Switcher (Info-tiered, never just scaled down!) */}
            <div
              className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0]"
              role="group"
              aria-label="画面表示数・情報量の切り替え"
            >
              {densityOptions.map(opt => {
                const Icon = opt.icon;
                const active = densityMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangeDensity(opt.id)}
                    title={opt.hint}
                    className={`min-h-[30px] px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#FCF9F2] text-[#1F1B18] font-bold shadow-xs'
                        : 'text-[#5C544B] hover:text-[#1F1B18]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleSelectAllFiltered}
              disabled={filteredWords.length === 0}
              className="min-h-[32px] px-2.5 py-1 rounded-md border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40"
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#1E3F5A]" />
              <span className="hidden sm:inline">表示中をすべて選択</span>
              <span className="sm:hidden">全選択</span>
            </button>

            {onStartTodayReview10 && words.length > 0 && (
              <button
                type="button"
                onClick={onStartTodayReview10}
                className="min-h-[32px] px-2.5 py-1 rounded-md border border-[#1E3F5A]/45 bg-[#F0F4F8] hover:bg-[#E2EAF2] text-[#1E3F5A] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>今日の復習10語</span>
                {memorySummary.dueWords.length > 0 && (
                  <span className="font-mono text-[10px]">({memorySummary.dueWords.length})</span>
                )}
              </button>
            )}

            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="min-h-[32px] px-2.5 py-1 rounded-md border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#5C544B] hover:text-[#1F1B18] font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <X className="w-3.5 h-3.5" />
                <span>解除 ({selectedIds.size})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline">習得率</span>
              <div className="w-16 sm:w-20 h-1.5 bg-[#EFE8D8] rounded-full overflow-hidden">
                <div
                  style={{ width: `${masteredPercentage}%` }}
                  className="h-full bg-[#2F5D46] transition-all duration-300"
                />
              </div>
              <span className="font-mono tabular-nums text-[#2F5D46] font-semibold">
                {masteredPercentage}%
              </span>
            </div>
            <span className="text-[#B8AFA0]" aria-hidden="true">｜</span>
            <span className="font-mono tabular-nums text-[#6B635B]">
              {filteredWords.length}件
            </span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-3.5 sm:p-6 lg:p-8">
        {filteredWords.length === 0 ? (
          <div className="text-center py-20 px-4 rounded-xl border border-dashed border-[#CFC5B0] bg-[#FCF9F2]">
            <BookOpen className="w-10 h-10 text-[#9E9382] mx-auto mb-3" />
            <h3 className="font-mincho text-lg font-bold text-[#1F1B18]">
              条件に一致する古文単語が見つかりませんでした
            </h3>
            <p className="text-xs text-[#5C544B] mt-1">
              検索キーワードを変更するか、絞り込みを初期化してください。
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedPart('all');
                setSelectedPos('all');
              }}
              className="mt-4 px-4 py-2 rounded-lg bg-[#1F1B18] text-[#FCF9F2] text-xs font-semibold hover:bg-[#322C27] transition-colors cursor-pointer"
            >
              絞り込みを初期化
            </button>
          </div>
        ) : densityMode === 'list' ? (
          /* ================= 3. LIST LEDGER VIEW (帳面一望: 25〜40語/画面) ================= */
          <div className="bg-[#FCF9F2] border border-[#D4CBB8] rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-2 bg-[#F5F0E6] border-b border-[#E5DEC9] text-[11px] font-mincho text-[#6B635B] flex items-center justify-between">
              <span>一覧モード（単語をタップすると漢字・備考・派生語などの詳細が開きます）</span>
              <span className="font-mono">{filteredWords.length}語</span>
            </div>
            <div className="divide-y divide-[#EFE8D8]">
              {filteredWords.map(item => {
                const isBookmarked = bookmarks.has(item.id);
                const isMastered = mastered.has(item.id);
                const isSelected = selectedIds.has(item.id);
                const isHidden = isRedSheetMode && !revealedWordIds.has(item.id);
                const summary = getPrimaryMeaningSummary(item);

                return (
                  <div
                    key={item.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-[#FDF8F6]'
                        : isMastered
                        ? 'bg-[#F8FBF9]'
                        : 'hover:bg-[#F7F3EA]'
                    }`}
                  >
                    <div className="px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => handleToggleSelect(item.id)}
                          className={`p-1 rounded cursor-pointer shrink-0 ${
                            isSelected ? 'text-[#B83B2A]' : 'text-[#9E9382] hover:text-[#1F1B18]'
                          }`}
                          aria-label={`No.${item.id}を選択`}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>

                        <span className="font-mono text-xs text-[#6B635B] w-9 shrink-0 tabular-nums">
                          {item.id}
                        </span>

                        <button
                          type="button"
                          onClick={() => setDetailWord(item)}
                          className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18] hover:text-[#B83B2A] cursor-pointer text-left truncate min-w-[76px] sm:min-w-[110px]"
                          title="詳細を見る"
                        >
                          {item.word}
                        </button>

                        {item.partOfSpeech && (
                          <div className="hidden sm:block shrink-0">
                            <PartOfSpeechBadge partOfSpeech={item.partOfSpeech} size="sm" showDetail={false} />
                          </div>
                        )}

                        <div
                          onClick={() => {
                            if (isRedSheetMode) handleToggleReveal(item.id);
                            else setDetailWord(item);
                          }}
                          className={`flex-1 min-w-0 text-xs sm:text-sm truncate cursor-pointer ${
                            isHidden
                              ? 'px-2 py-0.5 rounded bg-[#FDF2F0] text-[#B83B2A] font-medium'
                              : 'text-[#4A423A]'
                          }`}
                        >
                          {isHidden ? (
                            'タップで意味表示'
                          ) : item.meanings?.length || item.meaning ? (
                            <MeaningDisplay meaning={item.meaning} meanings={item.meanings} inline compact />
                          ) : (
                            summary
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleBookmark(item.id)}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            isBookmarked ? 'text-[#B46914]' : 'text-[#9E9382] hover:text-[#5C544B]'
                          }`}
                          title="要復習"
                        >
                          <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#B46914]' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleMastered(item.id)}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            isMastered ? 'text-[#2F5D46]' : 'text-[#9E9382] hover:text-[#5C544B]'
                          }`}
                          title="習得済み"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {item.relatedForms && item.relatedForms.length > 0 && (
                      <div className="border-t border-dashed border-[#E5DEC9]">
                        {item.relatedForms.map((rel, rIdx) => (
                          <div
                            key={rIdx}
                            className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2.5 border-t first:border-t-0 border-[#EFE8D8]/70"
                          >
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                              <span className="w-6 shrink-0" aria-hidden="true" />
                              <span className="px-1.5 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-semibold shrink-0 whitespace-nowrap">
                                {rel.relationType || '関連語'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setDetailWord(item)}
                                className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18] hover:text-[#B83B2A] cursor-pointer text-left truncate min-w-[76px] sm:min-w-[110px]"
                                title="詳細を見る"
                              >
                                {rel.word}
                              </button>
                              {rel.partOfSpeech && (
                                <div className="hidden sm:block shrink-0">
                                  <PartOfSpeechBadge partOfSpeech={rel.partOfSpeech} size="sm" showDetail={false} />
                                </div>
                              )}
                              <div
                                onClick={() => {
                                  if (isRedSheetMode) handleToggleReveal(item.id);
                                  else setDetailWord(item);
                                }}
                                className={`flex-1 min-w-0 text-xs sm:text-sm truncate cursor-pointer ${
                                  isHidden
                                    ? 'px-2 py-0.5 rounded bg-[#FDF2F0] text-[#B83B2A] font-medium'
                                    : 'text-[#4A423A]'
                                }`}
                              >
                                {isHidden ? (
                                  'タップで意味表示'
                                ) : (
                                  <MeaningDisplay meaning="" meanings={rel.meanings} inline compact />
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : densityMode === 'compact' ? (
          /* ================= 2. COMPACT CARD GRID (簡潔多語: 12〜20語/画面) ================= */
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {filteredWords.map(item => {
              const isBookmarked = bookmarks.has(item.id);
              const isMastered = mastered.has(item.id);
              const isSelected = selectedIds.has(item.id);
              const isHidden = isRedSheetMode && !revealedWordIds.has(item.id);
              const summary = getPrimaryMeaningSummary(item);

              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'bg-[#FDF8F6] border-[#B83B2A] shadow-xs'
                      : isMastered
                      ? 'bg-[#FCF9F2] border-[#2F5D46]/45'
                      : 'bg-[#FCF9F2] border-[#DDD4C0] hover:border-[#B8AFA0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[11px] text-[#6B635B] font-mono tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleSelect(item.id)}
                        className={`cursor-pointer ${
                          isSelected ? 'text-[#B83B2A]' : 'text-[#9E9382] hover:text-[#1F1B18]'
                        }`}
                        aria-label={`No.${item.id}を選択`}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-3.5 h-3.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="font-semibold text-[#1F1B18]">No.{item.id}</span>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(item.id)}
                        className={`p-1 rounded cursor-pointer ${
                          isBookmarked ? 'text-[#B46914]' : 'text-[#9E9382] hover:text-[#5C544B]'
                        }`}
                        title="要復習"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#B46914]' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(item.id)}
                        className={`p-1 rounded cursor-pointer ${
                          isMastered ? 'text-[#2F5D46]' : 'text-[#9E9382] hover:text-[#5C544B]'
                        }`}
                        title="習得済み"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailWord(item)}
                          className="font-mincho text-lg font-bold text-[#1F1B18] hover:text-[#B83B2A] text-left cursor-pointer truncate"
                          title="詳細（漢字・備考・派生語）を見る"
                        >
                          {item.word}
                        </button>
                        {item.partOfSpeech && (
                          <PartOfSpeechBadge partOfSpeech={item.partOfSpeech} size="sm" showDetail={false} />
                        )}
                      </div>

                      <div
                        onClick={() => {
                          if (isRedSheetMode) handleToggleReveal(item.id);
                          else setDetailWord(item);
                        }}
                        className={`px-2.5 py-2 rounded-lg text-xs leading-snug cursor-pointer ${
                          isHidden
                            ? 'bg-[#FDF2F0] border border-[#B83B2A]/30 text-[#B83B2A] text-center font-medium'
                            : 'bg-[#F5F0E6] border border-[#E5DEC9] text-[#2F2824]'
                        }`}
                      >
                        {isHidden ? (
                          <span>タップで表示</span>
                        ) : (
                          <span className="line-clamp-2">
                            {item.meanings?.length || item.meaning ? (
                              <MeaningDisplay meaning={item.meaning} meanings={item.meanings} inline compact />
                            ) : (
                              summary
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {item.relatedForms && item.relatedForms.length > 0 && (
                      <div className="pt-2.5 border-t border-dashed border-[#D4CBB8] space-y-2.5">
                        {item.relatedForms.map((rel, rIdx) => (
                          <div key={rIdx} className="space-y-1.5">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-semibold">
                              {rel.relationType || '関連語'}
                            </span>
                            <div className="flex items-baseline justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setDetailWord(item)}
                                className="font-mincho text-lg font-bold text-[#1F1B18] hover:text-[#B83B2A] text-left cursor-pointer truncate"
                                title="詳細（漢字・備考・派生語）を見る"
                              >
                                {rel.word}
                              </button>
                              {rel.partOfSpeech && (
                                <PartOfSpeechBadge partOfSpeech={rel.partOfSpeech} size="sm" showDetail={false} />
                              )}
                            </div>
                            <div
                              onClick={() => {
                                if (isRedSheetMode) handleToggleReveal(item.id);
                                else setDetailWord(item);
                              }}
                              className={`px-2.5 py-2 rounded-lg text-xs leading-snug cursor-pointer ${
                                isHidden
                                  ? 'bg-[#FDF2F0] border border-[#B83B2A]/30 text-[#B83B2A] text-center font-medium'
                                  : 'bg-[#F5F0E6] border border-[#E5DEC9] text-[#2F2824]'
                              }`}
                            >
                              {isHidden ? (
                                <span>タップで表示</span>
                              ) : (
                                <span className="line-clamp-2">
                                  <MeaningDisplay meaning="" meanings={rel.meanings} inline compact />
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* ================= 1. DETAILED CARD GRID (標準詳細) ================= */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredWords.map(item => {
              const isBookmarked = bookmarks.has(item.id);
              const isMastered = mastered.has(item.id);
              const isSelected = selectedIds.has(item.id);
              const isHidden = isRedSheetMode && !revealedWordIds.has(item.id);
              const partInfo = getKobunPart(item.id);
              const hasRelated = Boolean(item.relatedForms && item.relatedForms.length > 0);

              return (
                <div
                  key={item.id}
                  className={`p-5 rounded-xl border transition-colors flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#FDF8F6] border-[#B83B2A] shadow-sm'
                      : isMastered
                      ? 'bg-[#FCF9F2] border-[#2F5D46]/45'
                      : 'bg-[#FCF9F2] border-[#DDD4C0] hover:border-[#B8AFA0]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between pb-2.5 border-b border-[#EFE8D8]">
                      <div className="flex items-center gap-2 text-xs text-[#6B635B] font-mono tabular-nums">
                        <button
                          type="button"
                          onClick={() => handleToggleSelect(item.id)}
                          className={`p-0.5 rounded transition-colors cursor-pointer flex items-center justify-center ${
                            isSelected ? 'text-[#B83B2A]' : 'text-[#9E9382] hover:text-[#1F1B18]'
                          }`}
                          title={isSelected ? '選択を解除' : 'この単語を学習リストに選択'}
                          aria-pressed={isSelected}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <span className="font-semibold text-[#1F1B18]">No. {item.id}</span>
                        {partInfo && (
                          <>
                            <span aria-hidden="true">｜</span>
                            <span className="font-mincho">{partInfo.shortName}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleToggleBookmark(item.id)}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            isBookmarked
                              ? 'text-[#B46914]'
                              : 'text-[#9E9382] hover:text-[#5C544B] hover:bg-[#EFE8D8]'
                          }`}
                          title={isBookmarked ? '要復習を解除' : '要復習に追加'}
                        >
                          <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-[#B46914]' : ''}`} />
                        </button>

                        <button
                          onClick={() => handleToggleMastered(item.id)}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            isMastered
                              ? 'text-[#2F5D46]'
                              : 'text-[#9E9382] hover:text-[#5C544B] hover:bg-[#EFE8D8]'
                          }`}
                          title={isMastered ? '習得済みを解除' : '習得済みにする'}
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="pt-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mincho text-2xl font-bold text-[#1F1B18] tracking-tight leading-snug">
                            {item.word}
                          </div>
                          {item.kanji && (
                            <div className="text-xs font-mincho text-[#5C544B] mt-0.5">
                              【{item.kanji}】
                            </div>
                          )}
                        </div>
                        {(item.partOfSpeech || item.conjugation) && (
                          <PartOfSpeechBadge
                            partOfSpeech={item.partOfSpeech}
                            conjugation={item.conjugation}
                            size="sm"
                          />
                        )}
                      </div>

                      <div
                        onClick={() => {
                          if (isRedSheetMode) handleToggleReveal(item.id);
                        }}
                        className={`mt-3 p-3 rounded-lg text-xs sm:text-sm leading-relaxed transition-colors ${
                          isHidden
                            ? 'bg-[#FDF2F0] border border-[#B83B2A]/30 text-[#B83B2A] select-none text-center cursor-pointer'
                            : 'bg-[#F5F0E6] border border-[#E5DEC9] text-[#2F2824]'
                        }`}
                      >
                        {isHidden ? (
                          <span className="flex items-center justify-center gap-1.5 text-xs font-medium">
                            <Eye className="w-3.5 h-3.5" />
                            <span>タップして意味を表示</span>
                          </span>
                        ) : (
                          <div className="space-y-2">
                            <MeaningDisplay
                              meaning={item.meaning}
                              meanings={item.meanings}
                            />

                            {item.notes && (
                              <div className="pt-1.5 border-t border-[#E5DEC9] text-[11px] text-[#6B635B]">
                                備考：{item.notes}
                              </div>
                            )}

                            <WordKnowledgeCard
                              word={item}
                              allWords={words}
                              compact
                              onJumpToWord={target => setDetailWord(target)}
                            />
                          </div>
                        )}
                      </div>

                      {hasRelated && (
                        <div className="mt-4 pt-3.5 border-t border-dashed border-[#D4CBB8] space-y-4">
                          {item.relatedForms!.map((rel, rIdx) => (
                            <div key={rIdx} className="space-y-2">
                              <div>
                                <span className="inline-block px-2 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-semibold">
                                  {rel.relationType || '関連語'}
                                </span>
                              </div>

                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-mincho text-2xl font-bold text-[#1F1B18] tracking-tight leading-snug">
                                    {rel.word}
                                  </div>
                                  {rel.kanji && (
                                    <div className="text-xs font-mincho text-[#5C544B] mt-0.5">
                                      【{rel.kanji}】
                                    </div>
                                  )}
                                </div>
                                {(rel.partOfSpeech || rel.conjugation) && (
                                  <PartOfSpeechBadge
                                    partOfSpeech={rel.partOfSpeech}
                                    conjugation={rel.conjugation}
                                    size="sm"
                                  />
                                )}
                              </div>

                              <div
                                onClick={() => {
                                  if (isRedSheetMode) handleToggleReveal(item.id);
                                }}
                                className={`p-3 rounded-lg text-xs sm:text-sm leading-relaxed transition-colors ${
                                  isHidden
                                    ? 'bg-[#FDF2F0] border border-[#B83B2A]/30 text-[#B83B2A] select-none text-center cursor-pointer'
                                    : 'bg-[#F5F0E6] border border-[#E5DEC9] text-[#2F2824]'
                                }`}
                              >
                                {isHidden ? (
                                  <span className="flex items-center justify-center gap-1.5 text-xs font-medium">
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>タップして意味を表示</span>
                                  </span>
                                ) : (
                                  <div className="space-y-2">
                                    <MeaningDisplay meaning="" meanings={rel.meanings} />
                                    {rel.notes && (
                                      <div className="pt-1.5 border-t border-[#E5DEC9] text-[11px] text-[#6B635B]">
                                        備考：{rel.notes}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 mt-3 flex items-center justify-between border-t border-[#EFE8D8] text-xs text-[#6B635B]">
                    <button
                      type="button"
                      onClick={() => handleToggleSelect(item.id)}
                      className={`font-medium cursor-pointer transition-colors ${
                        isSelected ? 'text-[#B83B2A] font-semibold' : 'hover:text-[#1F1B18]'
                      }`}
                    >
                      {isSelected ? '✓ 学習対象に選択中' : '選択して個別学習'}
                    </button>
                    <button
                      onClick={() => onStartWithRange(item.id, Math.max(item.id, Math.min(maxWordId, item.id + 9)))}
                      className="text-[#1E3F5A] hover:text-[#B83B2A] transition-colors flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <span>ここから10語</span>
                      <span>→</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Word Detail Popover Modal (triggered when clicking words in compact/list density modes) */}
      {detailWord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1614]/60 backdrop-blur-xs"
          onClick={() => setDetailWord(null)}
        >
          <div
            className="w-full max-w-lg wa-card rounded-2xl p-6 space-y-4 animate-tanzaku-unfold max-h-[85dvh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5DEC9]">
              <div>
                <div className="text-xs font-mono text-[#6B635B]">
                  No.{detailWord.id} ｜ {getKobunPart(detailWord.id)?.shortName}
                </div>
                <h2 className="font-mincho text-2xl font-bold text-[#1F1B18] mt-0.5">
                  {detailWord.word}
                </h2>
                {detailWord.kanji && (
                  <div className="text-xs font-mincho text-[#5C544B]">【{detailWord.kanji}】</div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDetailWord(null)}
                  className="min-h-[38px] min-w-[38px] p-2 rounded-lg hover:bg-[#EFE8D8] text-[#5C544B] cursor-pointer"
                  aria-label="閉じる"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(detailWord.partOfSpeech || detailWord.conjugation) && (
              <PartOfSpeechBadge
                partOfSpeech={detailWord.partOfSpeech}
                conjugation={detailWord.conjugation}
                size="md"
              />
            )}

            <div className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-2.5">
              <MeaningDisplay meaning={detailWord.meaning} meanings={detailWord.meanings} />
              {detailWord.notes && (
                <div className="pt-2 border-t border-[#E5DEC9] text-xs text-[#6B635B]">
                  備考：{detailWord.notes}
                </div>
              )}
            </div>

            <WordKnowledgeCard
              word={detailWord}
              allWords={words}
              onJumpToWord={target => {
                playCardFlipSound(0.4);
                setDetailWord(target);
              }}
            />

            {detailWord.relatedForms && detailWord.relatedForms.length > 0 && (
              <div className="pt-4 border-t border-dashed border-[#D4CBB8] space-y-4">
                {detailWord.relatedForms.map((rel, idx) => (
                  <div key={idx} className="space-y-3">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#E5DEC9]">
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-semibold mb-1">
                          {rel.relationType || '関連語'}
                        </span>
                        <h3 className="font-mincho text-2xl font-bold text-[#1F1B18]">
                          {rel.word}
                        </h3>
                        {rel.kanji && (
                          <div className="text-xs font-mincho text-[#5C544B]">【{rel.kanji}】</div>
                        )}
                      </div>
                      {(rel.partOfSpeech || rel.conjugation) && (
                        <PartOfSpeechBadge
                          partOfSpeech={rel.partOfSpeech}
                          conjugation={rel.conjugation}
                          size="md"
                        />
                      )}
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-2.5">
                      <MeaningDisplay meaning="" meanings={rel.meanings} />
                      {rel.notes && (
                        <div className="pt-2 border-t border-[#E5DEC9] text-xs text-[#6B635B]">
                          備考：{rel.notes}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
