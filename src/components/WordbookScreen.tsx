import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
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
  LayoutGrid,
  List,
  CalendarCheck,
  Shuffle,
  StickyNote,
  ChevronLeft,
  ChevronRight,
  Clock,
  BarChart3,
  Bookmark,
  Utensils,
  HelpCircle,
  Menu,
  Sparkles,
  Layers,
  AlertCircle,
  RotateCcw,
  FileDown,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { WordItem, TimerSettings, KOBUN_CHAPTERS, getKobunPart } from '../types';
import {
  getWordBookmarks,
  toggleWordBookmark,
  getMasteredWords,
  toggleWordMastered,
  setWordsMasteredBulk,
  setWordsBookmarkedBulk,
  getWordPersonalMemos,
  saveWordPersonalMemo,
} from '../utils/wordbook';
import { getGamificationStats } from '../utils/gamification';
import { getForgettingCurveSummary } from '../utils/forgettingCurve';
import { getUserProfile } from '../utils/history';
import { markWordDiscovered } from '../utils/codex';
import { POS_LEGEND_ITEMS, PosCategory, getPartOfSpeechInfo } from '../utils/pos';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { WordKnowledgeCard } from './WordKnowledgeCard';
import { WordWithRelatedDisplay } from './WordWithRelatedDisplay';
import { WordSetQuickBar } from './WordSetQuickBar';
import { UmeBlossomSvg } from './JapaneseDecorations';
import { SavedWordSet, resolveWordSetWords } from '../utils/wordSets';
import { playCardFlipSound } from '../utils/audio';
import {
  formatMeaningsPlain,
  parseMeaningEntries,
  stripMeaningMarkers,
  hasBoldMeaning,
} from '../utils/meaning';
import { DojoMode } from './PracticeDojoScreen';
import { PdfExportModal } from './PdfExportModal';
import { JODOSHI_ENTRIES } from '../data/jodoshiData';

function findRelatedJodoshiEntry(word: WordItem): (typeof JODOSHI_ENTRIES)[number] | null {
  const pos = word.partOfSpeech || '';
  const wText = (word.word || '').replace(/[\s　（）()]/g, '');
  const notesText = word.notes || '';
  const isJodoshiWord = pos.includes('助動詞');

  for (const entry of JODOSHI_ENTRIES) {
    const tokens = entry.word
      .split(/[・／/]/)
      .map(t => t.replace(/[\s　（）()]/g, '').trim())
      .filter(Boolean);
    if (isJodoshiWord && tokens.some(t => wText === t || (t.length >= 2 && wText.includes(t)))) {
      return entry;
    }
    if (
      notesText &&
      tokens.some(t => notesText.includes(`助動詞「${t}」`) || notesText.includes(`助動詞『${t}』`))
    ) {
      return entry;
    }
  }
  return null;
}

type WordbookListStyle = 'grid' | 'list';
type WordbookSortMode = 'id' | 'kana' | 'miss' | 'due' | 'unmastered';
type RedSheetTarget = 'meaning' | 'word';
type PageSizeOption = 10 | 20 | 30 | 50 | 100 | 'all';

const PAGE_SIZE_STORAGE_KEY = 'kobuntimer_wordbook_page_size_v1';
const PAGE_SIZE_OPTIONS: Array<{ value: PageSizeOption; label: string }> = [
  { value: 10, label: '10件' },
  { value: 20, label: '20件' },
  { value: 30, label: '30件' },
  { value: 50, label: '50件' },
  { value: 100, label: '100件' },
  { value: 'all', label: 'すべて' },
];

function loadSavedPageSize(): PageSizeOption {
  try {
    const raw = localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
    if (raw === 'all') return 'all';
    const num = Number(raw);
    if (num === 10 || num === 20 || num === 30 || num === 50 || num === 100) return num;
  } catch {
    // ignore storage errors
  }
  return 20;
}

interface WordbookScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  activeWordSetId?: string | null;
  onApplyWordSet?: (set: SavedWordSet, target?: 'apply_only' | 'timer' | 'test' | 'dojo') => void;
  onBackToHome: () => void;
  onStartWithRange: (start: number, end: number) => void;
  onStartSelectedWords: (wordIds: number[]) => void;
  onStartDojoWithWords?: (wordIds: number[], mode: DojoMode) => void;
  onStartTodayReview10?: () => void;
  onOpenJodoshi?: () => void;
  onOpenConsole?: () => void;
  onOpenDojo?: () => void;
  onOpenHyakunin?: () => void;
  onOpenKanbun?: () => void;
  onOpenAnalytics?: () => void;
  onOpenSettings?: () => void;
  onToggleMenu?: () => void;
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

function formatStudyHours(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}秒`;
  if (total < 3600) return `${Math.round(total / 60)}分`;
  return `${(total / 3600).toFixed(1)}時間`;
}

function formatRelativeDate(timestamp?: number): string {
  if (!timestamp) return '未学習';
  const diffDays = Math.floor((Date.now() - timestamp) / 86_400_000);
  if (diffDays <= 0) return '今日';
  if (diffDays === 1) return '昨日';
  return `${diffDays}日前`;
}

/** Delicate corner seigaiha wave pattern SVG for hero card */
const SeigaihaCornerSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 220 120" fill="none" aria-hidden="true" className={className}>
    {[0, 44, 88, 132, 176].map((cx, i) => (
      <g key={i} stroke="currentColor" strokeWidth="1">
        <circle cx={cx} cy={120} r={42} />
        <circle cx={cx} cy={120} r={32} />
        <circle cx={cx} cy={120} r={22} />
        <circle cx={cx} cy={120} r={12} />
      </g>
    ))}
    {[22, 66, 110, 154].map((cx, i) => (
      <g key={`b-${i}`} stroke="currentColor" strokeWidth="1">
        <circle cx={cx} cy={88} r={42} />
        <circle cx={cx} cy={88} r={32} />
        <circle cx={cx} cy={88} r={22} />
        <circle cx={cx} cy={88} r={12} />
      </g>
    ))}
  </svg>
);

/** Subtle plum blossom branch accent for top-right canvas edge */
const PlumBranchDecorSvg: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 560 220" fill="none" aria-hidden="true" className={className}>
    <path
      d="M120 76h195c14 0 14 14 0 14H205c-14 0-14 14 0 14h110"
      stroke="#C9AE82"
      strokeWidth="1.5"
      opacity="0.45"
    />
    <path
      d="M360 122h170c12 0 12 12 0 12h-92c-12 0-12 12 0 12h122"
      stroke="#C9AE82"
      strokeWidth="1.2"
      opacity="0.38"
    />
    <path
      d="M560 10C495 36 446 66 392 84c-38 12-78 14-126 30"
      stroke="#6B4D42"
      strokeWidth="6"
      strokeLinecap="round"
      opacity="0.55"
    />
    <path
      d="M446 62c-16-18-32-30-60-40M392 84c-18 22-36 32-66 42"
      stroke="#6B4D42"
      strokeWidth="3.2"
      strokeLinecap="round"
      opacity="0.45"
    />
    {[
      { x: 486, y: 34, r: 11, c: '#A8555E' },
      { x: 432, y: 54, r: 10, c: '#B86A73' },
      { x: 378, y: 24, r: 9, c: '#F5EFE4' },
      { x: 344, y: 78, r: 10.5, c: '#9E4B54' },
      { x: 298, y: 104, r: 8.5, c: '#F5EFE4' },
      { x: 326, y: 126, r: 9, c: '#B86A73' },
      { x: 416, y: 92, r: 8, c: '#F5EFE4' },
      { x: 520, y: 58, r: 9, c: '#9E4B54' },
    ].map((f, idx) => (
      <g key={idx} transform={`translate(${f.x}, ${f.y})`} opacity="0.82">
        {[0, 72, 144, 216, 288].map(angle => (
          <ellipse
            key={angle}
            cx="0"
            cy={-f.r * 0.65}
            rx={f.r * 0.52}
            ry={f.r * 0.58}
            fill={f.c}
            stroke="#8C6A5B"
            strokeWidth="0.6"
            transform={`rotate(${angle})`}
          />
        ))}
        <circle cx="0" cy="0" r={f.r * 0.25} fill="#E4C88D" />
      </g>
    ))}
    <ellipse cx="242" cy="128" rx="6" ry="3.2" fill="#C4747D" opacity="0.55" transform="rotate(-24 242 128)" />
    <ellipse cx="386" cy="148" rx="5.5" ry="2.8" fill="#C4747D" opacity="0.48" transform="rotate(18 386 148)" />
    <ellipse cx="186" cy="162" rx="4.5" ry="2.5" fill="#B86A73" opacity="0.4" transform="rotate(-12 186 162)" />
  </svg>
);

export const WordbookScreen: React.FC<WordbookScreenProps> = ({
  words,
  settings,
  activeWordSetId = null,
  onApplyWordSet,
  onBackToHome,
  onStartWithRange,
  onStartSelectedWords,
  onStartDojoWithWords,
  onStartTodayReview10,
  onOpenJodoshi,
  onToggleMenu,
  isSyncingSheet,
  hasCustomSheetUrl,
  onSyncSheet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [appliedWordSet, setAppliedWordSet] = useState<SavedWordSet | null>(null);
  const [selectedPos, setSelectedPos] = useState<'all' | PosCategory>('all');
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [showWordSetPanel, setShowWordSetPanel] = useState(false);
  const [listStyle, setListStyle] = useState<WordbookListStyle>('grid');
  const [pageSize, setPageSize] = useState<PageSizeOption>(() => loadSavedPageSize());
  const [currentPage, setCurrentPage] = useState(1);

  const [sortMode, setSortMode] = useState<WordbookSortMode>('id');
  const [isRedSheetMode, setIsRedSheetMode] = useState(false);
  const [redSheetTarget, setRedSheetTarget] = useState<RedSheetTarget>('meaning');
  const [revealedWordIds, setRevealedWordIds] = useState<Set<number>>(new Set());

  const [detailWord, setDetailWord] = useState<WordItem | null>(null);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isToolbarOpen, setIsToolbarOpen] = useState(false);
  const [memoDraft, setMemoDraft] = useState('');
  const [memoSavedToast, setMemoSavedToast] = useState(false);
  const detailScrollRef = useRef<HTMLDivElement | null>(null);

  const [bookmarks, setBookmarks] = useState<Set<number>>(() => getWordBookmarks());
  const [mastered, setMastered] = useState<Set<number>>(() => getMasteredWords());
  const [personalMemos, setPersonalMemos] = useState<Record<number, string>>(() =>
    getWordPersonalMemos()
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const profile = useMemo(() => getUserProfile(), [words, mastered, bookmarks]);
  const gameStats = useMemo(() => getGamificationStats(), [words, bookmarks, mastered]);
  const memorySummary = useMemo(
    () =>
      getForgettingCurveSummary({
        words,
        bookmarks,
        mastered,
        missCounts: gameStats.wordMissCounts,
      }),
    [words, bookmarks, mastered, gameStats.wordMissCounts]
  );

  const boldWordCount = useMemo(() => words.filter(hasBoldMeaning).length, [words]);
  const unmasteredCount = useMemo(
    () => words.filter(w => !mastered.has(w.id)).length,
    [words, mastered]
  );
  const memoCount = useMemo(() => Object.keys(personalMemos).length, [personalMemos]);
  const masteredPercentage =
    words.length > 0 ? Math.round((mastered.size / words.length) * 100) : 0;

  useEffect(() => {
    try {
      localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(pageSize));
    } catch {
      // ignore storage errors
    }
  }, [pageSize]);

  useEffect(() => {
    if (detailWord) {
      setMemoDraft(personalMemos[detailWord.id] || '');
      setMemoSavedToast(false);
    }
  }, [detailWord, personalMemos]);

  const maxWordId = words.length > 0 ? Math.max(...words.map(w => w.id)) : 0;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 2400);
  };

  const openWordDetail = useCallback(
    (item: WordItem) => {
      markWordDiscovered(item.id);
      if (settings.soundEnabled) {
        playCardFlipSound(Math.min(0.55, settings.soundVolume));
      }
      setDetailWord(item);
      if (detailScrollRef.current) {
        detailScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [settings.soundEnabled, settings.soundVolume]
  );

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

  const handleBulkMastered = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setWordsMasteredBulk(ids, true);
    setBookmarks(new Set(getWordBookmarks()));
    setMastered(new Set(getMasteredWords()));
    showToast(`${ids.length}語を「覚えた」にしました`);
  };

  const handleBulkBookmarked = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setWordsBookmarkedBulk(ids, true);
    setBookmarks(new Set(getWordBookmarks()));
    setMastered(new Set(getMasteredWords()));
    showToast(`${ids.length}語を「要チェック」にしました`);
  };

  const handleSaveMemo = () => {
    if (!detailWord) return;
    const updated = saveWordPersonalMemo(detailWord.id, memoDraft);
    setPersonalMemos(updated);
    setMemoSavedToast(true);
    window.setTimeout(() => setMemoSavedToast(false), 2000);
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
    const filtered = words.filter(item => {
      if (chapterFilter !== 'all') {
        const matchedChapter = KOBUN_CHAPTERS.find(ch => ch.id === chapterFilter);
        if (matchedChapter && (item.id < matchedChapter.start || item.id > matchedChapter.end)) {
          return false;
        }
      }

      if (statusFilter === 'unmastered' && mastered.has(item.id)) return false;
      if (statusFilter === 'mastered' && !mastered.has(item.id)) return false;
      if (statusFilter === 'bookmarked' && !bookmarks.has(item.id)) return false;
      if (statusFilter === 'due' && !memorySummary.prioritiesById[item.id]?.isDue) return false;
      if (statusFilter === 'bold' && !hasBoldMeaning(item)) return false;
      if (statusFilter === 'memo' && !personalMemos[item.id]) return false;
      if (statusFilter === 'selected' && !selectedIds.has(item.id)) return false;
      if (statusFilter === 'wordset' && appliedWordSet) {
        if (appliedWordSet.kind === 'ids' && appliedWordSet.wordIds) {
          if (!appliedWordSet.wordIds.includes(item.id)) return false;
        } else if (item.id < appliedWordSet.rangeStart || item.id > appliedWordSet.rangeEnd) {
          return false;
        }
      }

      if (selectedPos !== 'all') {
        const pos = getPartOfSpeechInfo(item.partOfSpeech, item.conjugation);
        if (pos.id !== selectedPos) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const idMatch = String(item.id) === q || `no.${item.id}` === q || `#${item.id}` === q;
        const wordMatch = item.word.toLowerCase().includes(q);
        const kanjiMatch = (item.kanji || '').toLowerCase().includes(q);
        const posMatch = (item.partOfSpeech || '').toLowerCase().includes(q);
        const conjMatch = (item.conjugation || '').toLowerCase().includes(q);
        const meaningMatch = item.meaning.toLowerCase().includes(q);
        const notesMatch = (item.notes || '').toLowerCase().includes(q);
        const memoMatch = (personalMemos[item.id] || '').toLowerCase().includes(q);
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
          memoMatch ||
          relatedMatch
        );
      }

      return true;
    });

    if (sortMode === 'id') return filtered;

    const sorted = [...filtered];
    if (sortMode === 'kana') {
      sorted.sort((a, b) => a.word.localeCompare(b.word, 'ja'));
    } else if (sortMode === 'miss') {
      sorted.sort((a, b) => {
        const ma = gameStats.wordMissCounts[a.id] || 0;
        const mb = gameStats.wordMissCounts[b.id] || 0;
        if (mb !== ma) return mb - ma;
        const ba = bookmarks.has(a.id) ? 1 : 0;
        const bb = bookmarks.has(b.id) ? 1 : 0;
        if (bb !== ba) return bb - ba;
        return a.id - b.id;
      });
    } else if (sortMode === 'due') {
      sorted.sort((a, b) => {
        const pa = memorySummary.prioritiesById[a.id]?.urgencyScore ?? -1;
        const pb = memorySummary.prioritiesById[b.id]?.urgencyScore ?? -1;
        if (pb !== pa) return pb - pa;
        return a.id - b.id;
      });
    } else if (sortMode === 'unmastered') {
      sorted.sort((a, b) => {
        const ua = mastered.has(a.id) ? 1 : 0;
        const ub = mastered.has(b.id) ? 1 : 0;
        if (ua !== ub) return ua - ub;
        return a.id - b.id;
      });
    }
    return sorted;
  }, [
    words,
    chapterFilter,
    statusFilter,
    appliedWordSet,
    selectedPos,
    searchQuery,
    bookmarks,
    mastered,
    personalMemos,
    selectedIds,
    memorySummary,
    gameStats.wordMissCounts,
    sortMode,
  ]);

  // Reset to page 1 when filters or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, chapterFilter, selectedPos, sortMode, pageSize, appliedWordSet]);

  const effectivePageSize = pageSize === 'all' ? Math.max(1, filteredWords.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredWords.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = (safePage - 1) * effectivePageSize;
  const pageItems = useMemo(
    () =>
      pageSize === 'all'
        ? filteredWords
        : filteredWords.slice(pageStartIdx, pageStartIdx + pageSize),
    [filteredWords, pageSize, pageStartIdx]
  );

  const detailWordIndex = useMemo(() => {
    if (!detailWord) return -1;
    return filteredWords.findIndex(w => w.id === detailWord.id);
  }, [detailWord, filteredWords]);

  const handleStepDetail = useCallback(
    (delta: -1 | 1) => {
      if (filteredWords.length === 0) return;
      const baseIdx = detailWordIndex === -1 ? 0 : detailWordIndex;
      const nextIdx = (baseIdx + delta + filteredWords.length) % filteredWords.length;
      openWordDetail(filteredWords[nextIdx]);
    },
    [detailWordIndex, filteredWords, openWordDetail]
  );

  const handleJumpRandomDetail = () => {
    if (filteredWords.length === 0) return;
    if (filteredWords.length === 1) {
      openWordDetail(filteredWords[0]);
      return;
    }
    let nextIdx = detailWordIndex;
    while (nextIdx === detailWordIndex) {
      nextIdx = Math.floor(Math.random() * filteredWords.length);
    }
    const target = filteredWords[nextIdx];
    openWordDetail(target);
    showToast(`#${String(target.id).padStart(3, '0')}「${target.word}」を開きました`);
  };

  // Keyboard shortcuts inside detail view
  useEffect(() => {
    if (!detailWord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepDetail(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepDetail(1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setDetailWord(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailWord, handleStepDetail]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setChapterFilter('all');
    setSelectedPos('all');
    setSortMode('id');
    setCurrentPage(1);
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    chapterFilter !== 'all' ||
    selectedPos !== 'all' ||
    sortMode !== 'id';

  const handleSelectAllPage = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      pageItems.forEach(w => next.add(w.id));
      return next;
    });
    showToast(`このページの${pageItems.length}語を選択しました`);
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      filteredWords.forEach(w => next.add(w.id));
      return next;
    });
    showToast(`表示条件の${filteredWords.length}語を選択しました`);
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    if (statusFilter === 'selected') {
      setStatusFilter('all');
    }
  };

  const getTargetWordIds = (): number[] => {
    if (selectedIds.size > 0) {
      return words.filter(w => selectedIds.has(w.id)).map(w => w.id);
    }
    return filteredWords.map(w => w.id);
  };

  const handleStartPractice = () => {
    if (selectedIds.size > 0) {
      const orderedIds = words.filter(w => selectedIds.has(w.id)).map(w => w.id);
      if (orderedIds.length > 0) onStartSelectedWords(orderedIds);
      return;
    }
    if (filteredWords.length === 0) return;
    if (
      statusFilter !== 'all' ||
      selectedPos !== 'all' ||
      sortMode !== 'id' ||
      searchQuery.trim()
    ) {
      onStartSelectedWords(filteredWords.map(w => w.id));
    } else if (chapterFilter !== 'all') {
      const matchedChapter = KOBUN_CHAPTERS.find(ch => ch.id === chapterFilter);
      if (matchedChapter) onStartWithRange(matchedChapter.start, matchedChapter.end);
      else onStartSelectedWords(filteredWords.map(w => w.id));
    } else {
      const minId = Math.min(...filteredWords.map(w => w.id));
      const maxId = Math.max(...filteredWords.map(w => w.id));
      onStartWithRange(minId, maxId);
    }
  };

  const handlePageChange = (page: number) => {
    const clamped = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hideMeanings = isRedSheetMode && redSheetTarget === 'meaning';
  const hideWords = isRedSheetMode && redSheetTarget === 'word';

  const statusTabs = [
    { id: 'all', label: `すべて (${words.length})` },
    { id: 'unmastered', label: `未習得 (${unmasteredCount})` },
    { id: 'bookmarked', label: `要チェック (${bookmarks.size})` },
    { id: 'mastered', label: `覚えた (${mastered.size})` },
    ...(boldWordCount > 0 ? [{ id: 'bold', label: `重要太字 (${boldWordCount})` }] : []),
    ...(memorySummary.dueWords.length > 0
      ? [{ id: 'due', label: `復習期日 (${memorySummary.dueWords.length})` }]
      : []),
    ...(memoCount > 0 ? [{ id: 'memo', label: `メモ有 (${memoCount})` }] : []),
    ...(appliedWordSet ? [{ id: 'wordset', label: appliedWordSet.name }] : []),
    ...(selectedIds.size > 0 ? [{ id: 'selected', label: `選択 (${selectedIds.size})` }] : []),
  ];

  // Build visible page numbers with ellipsis
  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const items: Array<number | 'dots'> = [1];
    if (safePage > 3) items.push('dots');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let i = start; i <= end; i++) items.push(i);
    if (safePage < totalPages - 2) items.push('dots');
    items.push(totalPages);
    return items;
  }, [totalPages, safePage]);

  const showingFrom = filteredWords.length === 0 ? 0 : pageStartIdx + 1;
  const showingTo =
    pageSize === 'all'
      ? filteredWords.length
      : Math.min(filteredWords.length, pageStartIdx + pageSize);

  return (
    <div className="min-h-screen washi-canvas text-[#2A2020] dark:text-[#F6EFE6] relative z-10 overflow-x-clip">
      {/* Decorative Plum Blossom Branch (top-right) */}
      <PlumBranchDecorSvg className="pointer-events-none select-none absolute top-0 right-0 w-[340px] sm:w-[460px] lg:w-[540px] h-auto z-0 opacity-75 dark:opacity-22" />

      {/* Toast notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full bg-[#2A2020] dark:bg-[#F6EFE6] text-[#FDFBF6] dark:text-[#1B1515] text-xs font-semibold shadow-lg animate-wa-rise max-w-[92vw]">
          {toastMessage}
        </div>
      )}

      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 pt-4 pb-32 sm:px-7 sm:pt-6 lg:px-10 lg:pt-8 lg:pb-16 space-y-5">
        {/* Compact Top Bar: Menu Toggle + Home + Sync + Practice */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {onToggleMenu && (
              <button
                type="button"
                onClick={onToggleMenu}
                aria-label="メニューを開く"
                className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#211918] hover:bg-[#322624] text-[#F4EAE2] text-xs font-medium flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Menu className="w-4 h-4 text-[#D6B489]" />
                <span className="hidden sm:inline">メニュー</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FDFBF6]/92 dark:bg-[#231C1B]/92 border border-[#DFD2C5] dark:border-[#433634] text-xs font-medium text-[#2A2020] dark:text-[#F6EFE6] flex items-center gap-1.5 cursor-pointer hover:border-[#9E4B54]/60 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
              <span>ホーム</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {hasCustomSheetUrl && onSyncSheet && (
              <button
                type="button"
                onClick={onSyncSheet}
                disabled={isSyncingSheet}
                className="min-h-[38px] min-w-[38px] rounded-full bg-[#FDFBF6]/92 dark:bg-[#231C1B]/92 border border-[#DFD2C5] dark:border-[#433634] flex items-center justify-center cursor-pointer disabled:opacity-50"
                aria-label="スプレッドシートを再読み込み"
                title="スプレッドシートを再読み込み"
              >
                <RotateCw
                  className={`w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7] ${
                    isSyncingSheet ? 'animate-spin' : ''
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsPdfOpen(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FDFBF6]/92 dark:bg-[#231C1B]/92 border border-[#DFD2C5] dark:border-[#433634] hover:border-[#9E4B54]/60 text-xs font-semibold text-[#2A2020] dark:text-[#F6EFE6] flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              title="単語帳をPDF出力・印刷"
            >
              <FileDown className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
              <span className="hidden sm:inline">PDF出力</span>
            </button>
            <button
              type="button"
              onClick={handleStartPractice}
              disabled={filteredWords.length === 0 && selectedIds.size === 0}
              className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-xs transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>
                {selectedIds.size > 0 ? `選択${selectedIds.size}語を練習` : 'この範囲を練習'}
              </span>
            </button>
          </div>
        </div>

        {/* Editorial Title Header + Mastery Pill */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-baseline gap-3">
              <h1 className="font-mincho text-3xl sm:text-4xl font-bold tracking-[0.08em] text-[#2A2020] dark:text-[#F6EFE6]">
                単語帳
              </h1>
              <span className="hidden sm:inline-block w-10 h-px bg-[#9E4B54]/45 align-middle mb-2" />
            </div>
            <div className="flex items-center gap-3 text-[11px] tracking-[0.22em] text-[#8E776B] dark:text-[#C9B3A9] font-mono">
              <span>WORD BOOK</span>
              <span className="flex-1 max-w-[120px] h-px bg-[#D7C6B8] dark:bg-[#4B3D3A]" />
            </div>
            <p className="font-mincho text-xs sm:text-sm text-[#5C4B44] dark:text-[#CBBAB2] pt-0.5">
              単語をタップすると、カード型の詳細画面でくわしく確認できます。
            </p>
          </div>

          {/* Right Capsule Progress Meter */}
          <div className="self-start sm:self-auto bg-[#FDFBF6]/92 dark:bg-[#231C1B]/92 backdrop-blur-xs border border-[#DFD2C5] dark:border-[#433634] rounded-full px-5 py-2.5 shadow-[0_6px_20px_rgba(42,32,32,0.06)] min-w-[235px] sm:min-w-[260px]">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span className="text-[11px] text-[#665553] dark:text-[#C9B9B5]">習得率</span>
                <span className="font-mincho text-2xl font-bold text-[#2A2020] dark:text-[#F6EFE6] tabular-nums leading-none">
                  {masteredPercentage}%
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#665553] dark:text-[#C9B9B5]">
                {mastered.size} / {words.length}語
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#ECE2D5] dark:bg-[#3A2E2C] overflow-hidden mt-2">
              <div
                style={{ width: `${masteredPercentage}%` }}
                className="h-full rounded-full bg-[#9E4B54] dark:bg-[#E59FA7] transition-all duration-500"
              />
            </div>
          </div>
        </header>

        {/* Collapsible Toolbar Toggle Strip */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsToolbarOpen(v => !v)}
            aria-expanded={isToolbarOpen}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs ${
              isToolbarOpen || hasActiveFilters || statusFilter !== 'all' || isRedSheetMode
                ? 'bg-[#F7ECEB] dark:bg-[#3A2326] border-[#9E4B54]/60 text-[#873E46] dark:text-[#F0B8BE]'
                : 'bg-[#FDFBF6]/92 dark:bg-[#231C1B]/92 border-[#DFD2C5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6] hover:border-[#9E4B54]/50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
            <span>{isToolbarOpen ? 'ツール・絞り込みを閉じる' : 'ツール・検索・絞り込み'}</span>
            {(hasActiveFilters || statusFilter !== 'all') && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#9E4B54] text-[#FDFBF6] text-[10px] font-bold">
                適用中
              </span>
            )}
            {isToolbarOpen ? (
              <ChevronUp className="w-3.5 h-3.5 opacity-75" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 opacity-75" />
            )}
          </button>

          <div className="flex items-center gap-2 text-xs text-[#665553] dark:text-[#C9B9B5]">
            <span className="font-mono tabular-nums font-semibold">
              表示 {filteredWords.length} / {words.length}語
            </span>
            <button
              type="button"
              onClick={() => {
                if (filteredWords.length > 0) openWordDetail(filteredWords[0]);
              }}
              disabled={filteredWords.length === 0}
              className="min-h-[34px] px-3 py-1 rounded-full bg-[#F7ECEB] dark:bg-[#3A2326] border border-[#9E4B54]/40 hover:border-[#9E4B54] disabled:opacity-40 text-xs font-semibold text-[#873E46] dark:text-[#F0B8BE] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">カード詳細でめくる</span>
            </button>
          </div>
        </div>

        {/* Collapsible Upper Tools Wrapper */}
        {isToolbarOpen && (
          <div className="space-y-3 animate-wa-rise">
        {/* Compact Progress Summary & Quick Card-Detail Launch Strip */}
        <section
          aria-label="学習概要"
          className="rounded-2xl bg-[#FDFBF6]/90 dark:bg-[#231C1B]/90 border border-[#DFD2C5] dark:border-[#433634] px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_6px_20px_rgba(42,32,32,0.04)]"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="flex items-center gap-1.5 text-[#5C4B44] dark:text-[#CBBAB2]">
              <CheckCircle className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
              <span>覚えた</span>
              <strong className="font-mono tabular-nums text-[#2A2020] dark:text-[#F6EFE6]">
                {mastered.size}語
              </strong>
            </span>
            <span className="flex items-center gap-1.5 text-[#5C4B44] dark:text-[#CBBAB2]">
              <Star className="w-3.5 h-3.5 text-[#9C6526] dark:text-[#E5B87B]" />
              <span>要チェック</span>
              <strong className="font-mono tabular-nums text-[#2A2020] dark:text-[#F6EFE6]">
                {bookmarks.size}語
              </strong>
            </span>
            <span className="flex items-center gap-1.5 text-[#5C4B44] dark:text-[#CBBAB2]">
              <Clock className="w-3.5 h-3.5 text-[#8E776B] dark:text-[#C9B3A9]" />
              <span>学習時間</span>
              <strong className="font-mono tabular-nums text-[#2A2020] dark:text-[#F6EFE6]">
                {formatStudyHours(profile.totalStudySeconds)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onStartTodayReview10 && words.length > 0 && (
              <button
                type="button"
                onClick={onStartTodayReview10}
                className="min-h-[34px] px-3 py-1 rounded-full bg-[#F8F3EA] dark:bg-[#1B1515] border border-[#D7C6B6] dark:border-[#433634] hover:border-[#9E4B54]/60 text-xs font-medium text-[#873E46] dark:text-[#F0B8BE] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>今日の復習10語</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (filteredWords.length > 0) openWordDetail(filteredWords[0]);
              }}
              disabled={filteredWords.length === 0}
              className="min-h-[34px] px-3.5 py-1 rounded-full bg-[#F7ECEB] dark:bg-[#3A2326] border border-[#9E4B54]/40 hover:border-[#9E4B54] disabled:opacity-40 text-xs font-semibold text-[#873E46] dark:text-[#F0B8BE] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>カード詳細でめくる</span>
            </button>
          </div>
        </section>

        {/* Horizontal Filter Tabs + Search + Filter + Random Strip */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 rounded-xl bg-[#EFE6DA]/85 dark:bg-[#2A2120]/90 border border-[#DFD2C5] dark:border-[#433634] overflow-x-auto max-w-full">
            {statusTabs.map((tab, idx) => {
              const active = statusFilter === tab.id;
              return (
                <React.Fragment key={tab.id}>
                  {idx > 0 && !active && statusFilter !== statusTabs[idx - 1].id && (
                    <span
                      className="w-px h-3.5 bg-[#D3C3B5] dark:bg-[#493B39] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#9E4B54] text-[#FDFBF6] font-semibold shadow-xs'
                        : 'text-[#564540] dark:text-[#CBBAB2] hover:text-[#2A2020] dark:hover:text-[#F6EFE6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                </React.Fragment>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <div className="relative flex-1 sm:w-56 md:w-64 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[#8E776B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="単語・意味・番号で検索..."
                className="w-full h-9 rounded-full bg-[#F4ECE1]/90 dark:bg-[#241C1B] border border-[#DDD0C3] dark:border-[#433634] pl-9 pr-8 text-xs text-[#2A2020] dark:text-[#F6EFE6] placeholder-[#968277] focus:outline-none focus:border-[#9E4B54] dark:focus:border-[#D79199] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#665553] hover:text-[#2A2020] cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowFilterDrawer(v => !v)}
              aria-expanded={showFilterDrawer}
              className={`h-9 px-3.5 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                showFilterDrawer ||
                chapterFilter !== 'all' ||
                selectedPos !== 'all' ||
                sortMode !== 'id'
                  ? 'bg-[#F7ECEB] dark:bg-[#3A2326] border-[#9E4B54] text-[#873E46] dark:text-[#F0B8BE]'
                  : 'bg-[#FDFBF6]/90 dark:bg-[#241C1B] border-[#DDD0C3] dark:border-[#433634] text-[#4A3B36] dark:text-[#D7C6BE] hover:border-[#9E4B54]/60'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>絞り込み</span>
            </button>

            <button
              type="button"
              onClick={handleJumpRandomDetail}
              disabled={filteredWords.length === 0}
              className="h-9 px-3.5 rounded-full bg-[#FDFBF6]/90 dark:bg-[#241C1B] border border-[#DDD0C3] dark:border-[#433634] hover:border-[#9E4B54]/60 disabled:opacity-40 text-xs font-medium text-[#4A3B36] dark:text-[#D7C6BE] flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
              <span>ランダム</span>
            </button>
          </div>
        </div>

        {/* Expandable Advanced Filter Drawer */}
        {showFilterDrawer && (
          <section
            aria-label="絞り込み設定"
            className="rounded-2xl bg-[#FDFBF6]/95 dark:bg-[#231C1B] border border-[#DFD2C5] dark:border-[#433634] p-4 sm:p-5 space-y-4 animate-wa-rise"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#665553] dark:text-[#C9B9B5] font-medium block">章</span>
                <select
                  value={chapterFilter}
                  onChange={e => setChapterFilter(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg bg-[#F8F3EA] dark:bg-[#1B1515] border border-[#DCCFC5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6] focus:outline-none focus:border-[#9E4B54] cursor-pointer"
                >
                  <option value="all">すべての章</option>
                  {KOBUN_CHAPTERS.map(ch => (
                    <option key={ch.id} value={ch.id}>
                      {ch.shortName}（{ch.start}〜{ch.end}）
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[#665553] dark:text-[#C9B9B5] font-medium block">並び順</span>
                <select
                  value={sortMode}
                  onChange={e => setSortMode(e.target.value as WordbookSortMode)}
                  className="w-full h-9 px-3 rounded-lg bg-[#F8F3EA] dark:bg-[#1B1515] border border-[#DCCFC5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6] focus:outline-none focus:border-[#9E4B54] cursor-pointer"
                >
                  <option value="id">番号順</option>
                  <option value="kana">五十音順</option>
                  <option value="unmastered">未習得を先頭に</option>
                  <option value="miss">まちがえやすい順</option>
                  <option value="due">復習優先順</option>
                </select>
              </label>

              <div className="space-y-1">
                <span className="text-[#665553] dark:text-[#C9B9B5] font-medium block">
                  赤シート（隠す項目）
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (isRedSheetMode && redSheetTarget === 'meaning') {
                        setIsRedSheetMode(false);
                      } else {
                        setIsRedSheetMode(true);
                        setRedSheetTarget('meaning');
                        setRevealedWordIds(new Set());
                      }
                    }}
                    className={`flex-1 h-9 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      isRedSheetMode && redSheetTarget === 'meaning'
                        ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FDFBF6]'
                        : 'bg-[#F8F3EA] dark:bg-[#1B1515] border-[#DCCFC5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6]'
                    }`}
                  >
                    意味を隠す
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isRedSheetMode && redSheetTarget === 'word') {
                        setIsRedSheetMode(false);
                      } else {
                        setIsRedSheetMode(true);
                        setRedSheetTarget('word');
                        setRevealedWordIds(new Set());
                      }
                    }}
                    className={`flex-1 h-9 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      isRedSheetMode && redSheetTarget === 'word'
                        ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FDFBF6]'
                        : 'bg-[#F8F3EA] dark:bg-[#1B1515] border-[#DCCFC5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6]'
                    }`}
                  >
                    古語を隠す
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span className="text-[#665553] dark:text-[#C9B9B5] font-medium mr-1">品詞：</span>
              <button
                type="button"
                onClick={() => setSelectedPos('all')}
                className={`px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                  selectedPos === 'all'
                    ? 'bg-[#9E4B54] text-[#FDFBF6] border-[#9E4B54] font-semibold'
                    : 'bg-[#F8F3EA] dark:bg-[#1B1515] border-[#DCCFC5] dark:border-[#433634] text-[#665553] dark:text-[#C9B9B5]'
                }`}
              >
                すべて
              </button>
              {POS_LEGEND_ITEMS.map(pos => {
                const active = selectedPos === pos.id;
                return (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => setSelectedPos(active ? 'all' : pos.id)}
                    className={`px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#9E4B54] text-[#FDFBF6] border-[#9E4B54] font-semibold'
                        : 'bg-[#F8F3EA] dark:bg-[#1B1515] border-[#DCCFC5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6]'
                    }`}
                  >
                    {pos.fullLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE6DB] dark:border-[#362C2B] text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowWordSetPanel(v => !v)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg border font-medium flex items-center gap-1.5 cursor-pointer ${
                    showWordSetPanel
                      ? 'bg-[#F7ECEB] dark:bg-[#3A2326] border-[#9E4B54] text-[#873E46] dark:text-[#F0B8BE]'
                      : 'bg-[#F8F3EA] dark:bg-[#1B1515] border-[#DCCFC5] dark:border-[#433634] text-[#2A2020] dark:text-[#F6EFE6]'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>マイセット</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllPage}
                  disabled={pageItems.length === 0}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DCCFC5] dark:border-[#433634] bg-[#F8F3EA] dark:bg-[#1B1515] text-[#2A2020] dark:text-[#F6EFE6] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
                  <span>このページを選択</span>
                </button>
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  disabled={filteredWords.length === 0}
                  className="min-h-[34px] px-3 py-1 rounded-lg border border-[#DCCFC5] dark:border-[#433634] bg-[#F8F3EA] dark:bg-[#1B1515] text-[#2A2020] dark:text-[#F6EFE6] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                >
                  <Layers className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
                  <span>絞り込み全件を選択</span>
                </button>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold text-[#9E4B54] dark:text-[#E59FA7] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>条件をリセット</span>
                </button>
              )}
            </div>
          </section>
        )}
          </div>
        )}

        {showWordSetPanel && (
          <WordSetQuickBar
            allWords={words}
            currentRangeStart={
              filteredWords.length > 0
                ? Math.min(...filteredWords.map(w => w.id))
                : settings.rangeStart
            }
            currentRangeEnd={
              filteredWords.length > 0
                ? Math.max(...filteredWords.map(w => w.id))
                : settings.rangeEnd
            }
            selectedWordIds={Array.from(selectedIds)}
            activeWordSetId={appliedWordSet?.id ?? activeWordSetId}
            onApplyWordSet={(set, target) => {
              if (target === 'apply_only' || !target) {
                setAppliedWordSet(set);
                setStatusFilter('wordset');
                const resolved = resolveWordSetWords(set, words);
                if (set.kind === 'ids' && resolved.length > 0) {
                  setSelectedIds(new Set(resolved.map(w => w.id)));
                }
              }
              onApplyWordSet?.(set, target);
            }}
            allowCreate
            showLaunchActions
            title="よく使う単語セット（保存・呼び出し）"
          />
        )}

        {/* List Controls Bar: Result Count + ⑤ Display Count Selector + View Switch + Red Sheet */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 pb-2 border-b border-[#E3D6C9] dark:border-[#3A2E2C]">
          <div className="flex items-center gap-2 text-xs text-[#5C4B44] dark:text-[#CBBAB2]">
            <span className="font-mono tabular-nums font-bold text-[#2A2020] dark:text-[#F6EFE6]">
              全 {filteredWords.length} 語
            </span>
            {filteredWords.length > 0 && (
              <span className="font-mono tabular-nums">
                （{showingFrom}〜{showingTo}語を表示）
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Display Count Selector (⑤) */}
            <label className="inline-flex items-center gap-1.5 text-xs text-[#5C4B44] dark:text-[#CBBAB2]">
              <span className="whitespace-nowrap">表示数</span>
              <select
                value={pageSize}
                onChange={e => {
                  const val = e.target.value;
                  setPageSize(val === 'all' ? 'all' : (Number(val) as PageSizeOption));
                }}
                aria-label="1ページの表示数"
                className="h-8 px-2.5 rounded-lg bg-[#FDFBF6] dark:bg-[#231C1B] border border-[#D7C6B6] dark:border-[#433634] text-xs font-mono font-semibold text-[#2A2020] dark:text-[#F6EFE6] focus:outline-none focus:border-[#9E4B54] cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map(opt => (
                  <option key={String(opt.value)} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Quick Red Sheet Toggle */}
            <button
              type="button"
              onClick={() => {
                setIsRedSheetMode(r => !r);
                setRevealedWordIds(new Set());
              }}
              aria-pressed={isRedSheetMode}
              className={`h-8 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                isRedSheetMode
                  ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FDFBF6]'
                  : 'bg-[#FDFBF6] dark:bg-[#231C1B] border-[#D7C6B6] dark:border-[#433634] text-[#5C4B44] dark:text-[#CBBAB2] hover:border-[#9E4B54]/60'
              }`}
            >
              {isRedSheetMode ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
              <span>赤シート</span>
            </button>

            {/* Card / List Toggle */}
            <div className="inline-flex p-0.5 rounded-lg bg-[#EFE6DA] dark:bg-[#2A2120] border border-[#DFD2C5] dark:border-[#433634]">
              <button
                type="button"
                onClick={() => setListStyle('grid')}
                className={`h-7 px-2.5 rounded-md text-xs flex items-center gap-1 cursor-pointer transition-colors ${
                  listStyle === 'grid'
                    ? 'bg-[#FDFBF6] dark:bg-[#1B1515] text-[#2A2020] dark:text-[#F6EFE6] font-semibold shadow-xs'
                    : 'text-[#665553] dark:text-[#C9B9B5]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>カード</span>
              </button>
              <button
                type="button"
                onClick={() => setListStyle('list')}
                className={`h-7 px-2.5 rounded-md text-xs flex items-center gap-1 cursor-pointer transition-colors ${
                  listStyle === 'list'
                    ? 'bg-[#FDFBF6] dark:bg-[#1B1515] text-[#2A2020] dark:text-[#F6EFE6] font-semibold shadow-xs'
                    : 'text-[#665553] dark:text-[#C9B9B5]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>一覧</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Word Grid / List */}
        {filteredWords.length === 0 ? (
          <div className="text-center py-20 px-4 rounded-2xl border border-dashed border-[#DCCFC5] dark:border-[#433634] bg-[#FDFBF6]/80 dark:bg-[#231C1B]/80">
            <BookOpen className="w-10 h-10 text-[#B4A09B] mx-auto mb-3" />
            <h3 className="font-mincho text-lg font-bold text-[#2A2020] dark:text-[#F6EFE6]">
              条件に合う単語が見つかりませんでした
            </h3>
            <p className="text-xs text-[#665553] dark:text-[#C9B9B5] mt-1">
              検索する言葉を変えるか、絞り込みをリセットしてください。
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 px-5 py-2.5 rounded-full bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-semibold transition-colors cursor-pointer"
            >
              条件をリセット
            </button>
          </div>
        ) : listStyle === 'list' ? (
          <div className="rounded-2xl bg-[#FDFBF6] dark:bg-[#231C1B] border border-[#DFD2C5] dark:border-[#433634] overflow-hidden divide-y divide-[#EFE6DB] dark:divide-[#362C2B] shadow-[0_6px_22px_rgba(42,32,32,0.05)]">
            {pageItems.map(item => {
              const isMastered = mastered.has(item.id);
              const isBookmarked = bookmarks.has(item.id);
              const isSelected = selectedIds.has(item.id);
              const isRevealed = revealedWordIds.has(item.id);
              const isMeaningHidden = hideMeanings && !isRevealed;
              const isWordHidden = hideWords && !isRevealed;
              const hasMemo = Boolean(personalMemos[item.id]);
              const isDue = Boolean(memorySummary.prioritiesById[item.id]?.isDue);

              return (
                <div
                  key={item.id}
                  onClick={() => openWordDetail(item)}
                  className="px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#F7F0E5] dark:hover:bg-[#2B2220] transition-colors"
                >
                  <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleToggleSelect(item.id);
                      }}
                      className={`p-0.5 cursor-pointer shrink-0 ${
                        isSelected ? 'text-[#9E4B54]' : 'text-[#B4A09B] hover:text-[#2A2020]'
                      }`}
                      aria-label={`No.${item.id}を選択`}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <span className="font-mono text-xs text-[#7B685E] w-10 shrink-0 tabular-nums">
                      #{String(item.id).padStart(3, '0')}
                    </span>

                    <div
                      onClick={e => {
                        if (hideWords) {
                          e.stopPropagation();
                          handleToggleReveal(item.id);
                        }
                      }}
                      className={`min-w-[90px] sm:min-w-[138px] shrink-0 ${
                        isWordHidden
                          ? 'text-xs font-medium text-[#873E46] dark:text-[#F0B8BE]'
                          : 'font-mincho text-base sm:text-lg font-bold text-[#2A2020] dark:text-[#F6EFE6]'
                      } truncate`}
                    >
                      {isWordHidden ? 'タップで古語を表示' : item.word}
                    </div>

                    <div
                      onClick={e => {
                        if (hideMeanings) {
                          e.stopPropagation();
                          handleToggleReveal(item.id);
                        }
                      }}
                      className={`flex-1 min-w-0 text-xs sm:text-sm truncate ${
                        isMeaningHidden
                          ? 'text-[#873E46] dark:text-[#F0B8BE] font-medium'
                          : 'text-[#5C4B44] dark:text-[#D1C1B9]'
                      }`}
                    >
                      {isMeaningHidden ? (
                        'タップで意味を表示'
                      ) : (
                        <MeaningDisplay
                          meaning={item.meaning}
                          meanings={item.meanings}
                          inline
                          compact
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isDue && (
                      <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-medium text-[#9E4B54] dark:text-[#E59FA7]">
                        <AlertCircle className="w-3 h-3" />
                        <span>復習</span>
                      </span>
                    )}
                    {hasMemo && (
                      <StickyNote
                        className="hidden sm:block w-3.5 h-3.5 text-[#9C6526] dark:text-[#E5B87B]"
                        aria-label="メモあり"
                      />
                    )}
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleToggleBookmark(item.id);
                      }}
                      className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                        isBookmarked
                          ? 'text-[#9C6526] dark:text-[#E5B87B] bg-[#FBF2E4] dark:bg-[#382919]'
                          : 'text-[#B4A09B] hover:bg-[#F1E6D8] dark:hover:bg-[#322826]'
                      }`}
                      aria-label="要チェック"
                    >
                      <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        handleToggleMastered(item.id);
                      }}
                      className={`p-1.5 rounded-full cursor-pointer transition-colors ${
                        isMastered
                          ? 'text-[#9E4B54] dark:text-[#E59FA7] bg-[#F7ECEB] dark:bg-[#3A2326]'
                          : 'text-[#B4A09B] hover:bg-[#F1E6D8] dark:hover:bg-[#322826]'
                      }`}
                      aria-label="覚えた"
                    >
                      <CheckCircle className="w-4 h-4" />
                    </button>
                    <ChevronRight className="w-4 h-4 text-[#C6B4A7] hidden sm:block" />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pageItems.map(item => {
              const isMastered = mastered.has(item.id);
              const isBookmarked = bookmarks.has(item.id);
              const isSelected = selectedIds.has(item.id);
              const isRevealed = revealedWordIds.has(item.id);
              const isMeaningHidden = hideMeanings && !isRevealed;
              const isWordHidden = hideWords && !isRevealed;
              const hasMemo = Boolean(personalMemos[item.id]);
              const isBold = hasBoldMeaning(item);
              const relatedCount = item.relatedForms?.length || 0;
              const isDue = Boolean(memorySummary.prioritiesById[item.id]?.isDue);

              return (
                <article
                  key={item.id}
                  onClick={() => openWordDetail(item)}
                  className={`group rounded-2xl p-4 sm:p-5 bg-[var(--wa-surface)] border transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-2.5 relative ${
                    isSelected
                      ? 'border-[#9E4B54] ring-1 ring-[#9E4B54]/25 shadow-sm'
                      : 'border-[#E0D4C6] dark:border-[#3F3331] hover:border-[#9E4B54]/60'
                  }`}
                >
                  {/* Minimal Header: Checkbox + #ID + Status Dots */}
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#8A756A] dark:text-[#BDAFA8]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleToggleSelect(item.id);
                        }}
                        className={`p-0.5 rounded cursor-pointer ${
                          isSelected ? 'text-[#9E4B54]' : 'text-[#BCAAA2] hover:text-[#2A2020]'
                        }`}
                        aria-label={`No.${item.id}を選択`}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-3.5 h-3.5" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="tabular-nums font-semibold">
                        #{String(item.id).padStart(3, '0')}
                      </span>
                      {isMastered ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#3F6351]" title="覚えた" />
                      ) : isDue ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#C28636]" title="復習期日" />
                      ) : null}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleToggleBookmark(item.id);
                        }}
                        className={`p-1 rounded-full cursor-pointer transition-colors ${
                          isBookmarked
                            ? 'text-[#9C6526] dark:text-[#E5B87B]'
                            : 'text-[#C4B2AA] hover:text-[#9C6526]'
                        }`}
                        aria-label="要チェック"
                      >
                        <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          handleToggleMastered(item.id);
                        }}
                        className={`p-1 rounded-full cursor-pointer transition-colors ${
                          isMastered
                            ? 'text-[#3F6351] dark:text-[#86C4A3]'
                            : 'text-[#C4B2AA] hover:text-[#3F6351]'
                        }`}
                        aria-label="覚えた"
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Primary Word */}
                  <div
                    onClick={e => {
                      if (hideWords) {
                        e.stopPropagation();
                        handleToggleReveal(item.id);
                      }
                    }}
                    className="space-y-0.5 py-0.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h2
                        className={`truncate ${
                          isWordHidden
                            ? 'text-xs font-medium text-[#873E46] dark:text-[#F0B8BE] py-1'
                            : 'font-mincho text-2xl font-bold tracking-wide text-[#2A2020] dark:text-[#F6EFE6] group-hover:text-[#9E4B54] dark:group-hover:text-[#E59FA7] transition-colors'
                        }`}
                      >
                        {isWordHidden ? 'タップで表示' : item.word}
                      </h2>
                      {item.partOfSpeech && (
                        <PartOfSpeechBadge
                          partOfSpeech={item.partOfSpeech}
                          size="sm"
                          showDetail={false}
                        />
                      )}
                    </div>
                    {!isWordHidden && item.kanji && (
                      <p className="text-[11px] font-mincho text-[#847065] dark:text-[#C5B2AA] truncate">
                        {item.kanji}
                      </p>
                    )}
                  </div>

                  {/* Meaning */}
                  <div
                    onClick={e => {
                      if (hideMeanings) {
                        e.stopPropagation();
                        handleToggleReveal(item.id);
                      }
                    }}
                    className={`pt-2.5 border-t border-[#ECE1D4] dark:border-[#362B29] text-[13px] leading-relaxed line-clamp-2 min-h-[2.7rem] ${
                      isMeaningHidden
                        ? 'text-[#873E46] dark:text-[#F0B8BE] font-medium'
                        : 'text-[#4A3B35] dark:text-[#D5C6BE]'
                    }`}
                  >
                    {isMeaningHidden ? (
                      'タップで意味を表示'
                    ) : (
                      <MeaningDisplay
                        meaning={item.meaning}
                        meanings={item.meanings}
                        inline
                        compact
                      />
                    )}
                  </div>

                  {/* Quiet Footer */}
                  {(isBold || relatedCount > 0 || hasMemo) && (
                    <div className="flex items-center gap-2.5 text-[10px] text-[#8E776B] dark:text-[#BFAEA5] pt-0.5">
                      {isBold && (
                        <span className="text-[#9E4B54] dark:text-[#E59FA7] font-semibold">重要</span>
                      )}
                      {relatedCount > 0 && <span>関連 {relatedCount}</span>}
                      {hasMemo && (
                        <span className="inline-flex items-center gap-0.5 text-[#9C6526] dark:text-[#E5B87B]">
                          <StickyNote className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination Bar */}
        {pageSize !== 'all' && totalPages > 1 && (
          <nav
            aria-label="ページ切り替え"
            className="pt-4 flex flex-wrap items-center justify-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => handlePageChange(safePage - 1)}
              disabled={safePage <= 1}
              className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FDFBF6] dark:bg-[#231C1B] border border-[#D7C6B6] dark:border-[#433634] hover:border-[#9E4B54]/60 disabled:opacity-35 text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">前へ</span>
            </button>

            {pageNumbers.map((num, i) =>
              num === 'dots' ? (
                <span
                  key={`dots-${i}`}
                  className="px-2 text-xs text-[#8E776B] select-none"
                  aria-hidden="true"
                >
                  ...
                </span>
              ) : (
                <button
                  key={num}
                  type="button"
                  onClick={() => handlePageChange(num)}
                  aria-current={safePage === num ? 'page' : undefined}
                  className={`min-h-[38px] min-w-[38px] px-2.5 rounded-full text-xs font-mono tabular-nums cursor-pointer transition-colors border ${
                    safePage === num
                      ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FDFBF6] font-bold shadow-xs'
                      : 'bg-[#FDFBF6] dark:bg-[#231C1B] border-[#D7C6B6] dark:border-[#433634] text-[#4A3B36] dark:text-[#D5C6BE] hover:border-[#9E4B54]/60'
                  }`}
                >
                  {num}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => handlePageChange(safePage + 1)}
              disabled={safePage >= totalPages}
              className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#FDFBF6] dark:bg-[#231C1B] border border-[#D7C6B6] dark:border-[#433634] hover:border-[#9E4B54]/60 disabled:opacity-35 text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span className="hidden sm:inline">次へ</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </nav>
        )}
      </main>

      {/* Sticky Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-24 md:bottom-5 left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-3xl bg-white/97 dark:bg-[#231C1B]/97 backdrop-blur-md border border-[#9E4B54]/45 rounded-2xl px-4 py-3 shadow-xl flex flex-wrap items-center justify-between gap-2.5 animate-wa-rise">
          <div className="flex items-center gap-2 text-xs font-bold text-[#2A2020] dark:text-[#F6EFE6]">
            <CheckSquare className="w-4 h-4 text-[#9E4B54] dark:text-[#E59FA7]" />
            <span className="font-mono tabular-nums">{selectedIds.size}語を選択中</span>
            <button
              type="button"
              onClick={handleClearSelection}
              className="text-xs font-medium text-[#665553] dark:text-[#C9B9B5] hover:underline cursor-pointer ml-1"
            >
              解除
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleBulkMastered}
              className="min-h-[34px] px-3 py-1 rounded-full bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>覚えた</span>
            </button>
            <button
              type="button"
              onClick={handleBulkBookmarked}
              className="min-h-[34px] px-3 py-1 rounded-full bg-[#FBF2E4] dark:bg-[#382919] border border-[#C99B63]/50 text-[#8A561B] dark:text-[#E5B87B] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Star className="w-3.5 h-3.5" />
              <span>要チェック</span>
            </button>
            {onStartDojoWithWords && (
              <>
                <button
                  type="button"
                  onClick={() => onStartDojoWithWords(getTargetWordIds(), 'quiz')}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-[#F4ECE1] dark:bg-[#2E2524] text-[#2A2020] dark:text-[#F6EFE6] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>四択</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartDojoWithWords(getTargetWordIds(), 'sushida')}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-[#F4ECE1] dark:bg-[#2E2524] text-[#2A2020] dark:text-[#F6EFE6] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Utensils className="w-3.5 h-3.5" />
                  <span>寿司打</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleStartPractice}
              className="min-h-[34px] px-3 py-1 rounded-full bg-[#2A2020] dark:bg-[#F6EFE6] text-[#FDFBF6] dark:text-[#1B1515] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>タイマー</span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== ENRICHED FULL-SCREEN WORD DETAIL VIEW (IMG_0108 カードデザイン + 多彩な詳細情報) ==================== */}
      {detailWord &&
        (() => {
          const isMastered = mastered.has(detailWord.id);
          const isBookmarked = bookmarks.has(detailWord.id);
          const memState = memorySummary.memoryMap[detailWord.id];
          const priorityInfo = memorySummary.prioritiesById[detailWord.id];
          const posInfo = getPartOfSpeechInfo(detailWord.partOfSpeech, detailWord.conjugation);
          const partInfo = getKobunPart(detailWord.id);
          const missCount = gameStats.wordMissCounts[detailWord.id] || 0;
          const isBold = hasBoldMeaning(detailWord);
          const relatedCount = detailWord.relatedForms?.length || 0;
          const isDetailRevealed = revealedWordIds.has(detailWord.id);
          const isDetailMeaningHidden = hideMeanings && !isDetailRevealed;
          const isDetailWordHidden = hideWords && !isDetailRevealed;

          const wordMasteryPct = isMastered
            ? 100
            : memState
            ? Math.min(95, Math.round(((memState.hitStreak + 1) / 5) * 100))
            : 0;
          const statusText = isMastered
            ? '覚えた'
            : memState
            ? `学習中（${Math.min(5, memState.hitStreak + 1)}/5）`
            : '未学習';

          const ringSize = 124;
          const ringStroke = 10;
          const ringRadius = (ringSize - ringStroke) / 2;
          const ringCircumference = 2 * Math.PI * ringRadius;
          const ringDashOffset = ringCircumference * (1 - wordMasteryPct / 100);

          const positionLabel =
            detailWordIndex >= 0
              ? `${detailWordIndex + 1} / ${filteredWords.length}`
              : `#${String(detailWord.id).padStart(3, '0')}`;

          return createPortal(
            <div className="fixed inset-0 z-[100] w-screen h-[100dvh] washi-canvas text-[#2A2020] dark:text-[#F6EFE6] flex flex-col overflow-hidden animate-wa-page-slide">
              {/* Decorative Plum Blossom Branch */}
              <PlumBranchDecorSvg className="pointer-events-none select-none absolute top-12 right-0 w-[300px] sm:w-[440px] h-auto z-0 opacity-60 dark:opacity-18" />

              {/* Sticky Header */}
              <header className="relative z-20 shrink-0 bg-[#FDFBF6]/94 dark:bg-[#231C1B]/95 backdrop-blur-md border-b border-[#DCCFC5] dark:border-[#433634] px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setDetailWord(null)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-full border border-[#DCCFC5] dark:border-[#433634] bg-[#F8F3EA] dark:bg-[#1B1515] hover:border-[#9E4B54]/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#9E4B54] dark:text-[#E59FA7]" />
                    <span>一覧へ戻る</span>
                  </button>
                  <div className="flex items-center gap-2 text-xs text-[#665553] dark:text-[#C9B9B5] min-w-0 truncate">
                    <span className="font-mono font-bold text-[#2A2020] dark:text-[#F6EFE6] tabular-nums">
                      #{String(detailWord.id).padStart(3, '0')}
                    </span>
                    {partInfo && (
                      <span className="hidden sm:inline truncate">・{partInfo.shortName}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRedSheetMode(r => !r);
                      setRevealedWordIds(new Set());
                    }}
                    className={`min-h-[36px] px-3 rounded-full border text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors ${
                      isRedSheetMode
                        ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FDFBF6]'
                        : 'bg-[#F8F3EA] dark:bg-[#1B1515] border-[#DCCFC5] dark:border-[#433634] text-[#5C4B44] dark:text-[#CBBAB2]'
                    }`}
                  >
                    {isRedSheetMode ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">赤シート</span>
                  </button>

                  {filteredWords.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={handleJumpRandomDetail}
                        className="min-h-[36px] px-2.5 rounded-full border border-[#DCCFC5] dark:border-[#433634] bg-[#F8F3EA] dark:bg-[#1B1515] text-xs font-medium flex items-center gap-1 cursor-pointer hover:border-[#9E4B54]/60"
                        title="ランダム表示"
                      >
                        <Shuffle className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStepDetail(-1)}
                        className="min-h-[36px] px-2.5 sm:px-3 rounded-full border border-[#DCCFC5] dark:border-[#433634] bg-[#F8F3EA] dark:bg-[#1B1515] text-xs font-semibold flex items-center gap-1 cursor-pointer hover:border-[#9E4B54]/60"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">前へ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStepDetail(1)}
                        className="min-h-[36px] px-2.5 sm:px-3 rounded-full border border-[#DCCFC5] dark:border-[#433634] bg-[#F8F3EA] dark:bg-[#1B1515] text-xs font-semibold flex items-center gap-1 cursor-pointer hover:border-[#9E4B54]/60"
                      >
                        <span className="hidden sm:inline">次へ</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailWord(null)}
                    className="min-h-[36px] min-w-[36px] p-1.5 rounded-full hover:bg-[#F4ECE1] dark:hover:bg-[#2E2524] text-[#665553] dark:text-[#C9B9B5] cursor-pointer flex items-center justify-center"
                    aria-label="閉じる"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </header>

              {/* Scrollable Rich Detail Canvas */}
              <div
                ref={detailScrollRef}
                className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-8"
              >
                <div className="max-w-5xl mx-auto space-y-6 pb-12">
                  {/* 2-Column IMG_0108 Centerpiece Stage */}
                  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_276px] gap-6 items-start">
                    {/* LEFT: Centerpiece Word Card Carousel */}
                    <div className="space-y-4 min-w-0">
                      <div className="flex items-center gap-2 sm:gap-3.5">
                        {filteredWords.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleStepDetail(-1)}
                            aria-label="前のカード"
                            className="hidden sm:flex w-10 h-10 shrink-0 rounded-full bg-[#FDFBF6]/92 dark:bg-[#231C1B] border border-[#DDD0C3] dark:border-[#433634] hover:border-[#9E4B54]/70 hover:text-[#9E4B54] items-center justify-center shadow-[0_4px_14px_rgba(42,32,32,0.06)] cursor-pointer transition-colors"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                        )}

                        <article className="flex-1 min-w-0 rounded-[24px] bg-gradient-to-br from-[#FDFBF6] via-[#FAF4EA] to-[#F4EBDC] dark:from-[#28201E] dark:via-[#231C1B] dark:to-[#1E1716] border border-[#CBB6A0]/85 dark:border-[#554442] shadow-[0_18px_46px_rgba(42,32,32,0.10)] px-5 py-5 sm:px-9 sm:py-7 min-h-[340px] sm:min-h-[385px] flex flex-col justify-between relative overflow-hidden">
                          <SeigaihaCornerSvg className="pointer-events-none absolute -bottom-3 -left-2 w-48 sm:w-56 h-auto text-[#C6B19A]/35 dark:text-[#C6B19A]/12" />

                          {/* Top Meta Bar */}
                          <div className="relative z-10 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-mono tabular-nums text-[#5C4B44] dark:text-[#C9B9B5]">
                              <button
                                type="button"
                                onClick={() => handleToggleSelect(detailWord.id)}
                                className={`p-0.5 rounded cursor-pointer transition-colors ${
                                  selectedIds.has(detailWord.id)
                                    ? 'text-[#9E4B54] dark:text-[#E59FA7]'
                                    : 'text-[#B4A09B] hover:text-[#2A2020]'
                                }`}
                                aria-label={`No.${detailWord.id}を選択`}
                              >
                                {selectedIds.has(detailWord.id) ? (
                                  <CheckSquare className="w-4 h-4" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>
                              <span className="font-semibold">
                                #{String(detailWord.id).padStart(3, '0')}
                              </span>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <span className="text-xs sm:text-sm font-mincho text-[#5C4B44] dark:text-[#D5C3BB] hidden xs:inline">
                                古文{posInfo ? `・${posInfo.fullLabel}` : ''}
                              </span>
                              <UmeBlossomSvg className="w-5 h-5 shrink-0" petalColor="#9E4B54" />
                              <div className="flex items-center gap-1 pl-1 border-l border-[#DFD2C5] dark:border-[#433634]">
                                <button
                                  type="button"
                                  onClick={() => handleToggleBookmark(detailWord.id)}
                                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                                    isBookmarked
                                      ? 'bg-[#FBF2E4] dark:bg-[#382919] text-[#9C6526] dark:text-[#E5B87B]'
                                      : 'text-[#A6928A] hover:bg-[#F1E6D8] dark:hover:bg-[#322826]'
                                  }`}
                                  aria-label="要チェック"
                                >
                                  <Star
                                    className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleMastered(detailWord.id)}
                                  className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                                    isMastered
                                      ? 'bg-[#F7ECEB] dark:bg-[#3A2326] text-[#9E4B54] dark:text-[#E59FA7]'
                                      : 'text-[#A6928A] hover:bg-[#F1E6D8] dark:hover:bg-[#322826]'
                                  }`}
                                  aria-label="覚えた"
                                >
                                  <CheckCircle className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Center Word Heading */}
                          <div className="relative z-10 text-center py-6 sm:py-8 space-y-2.5">
                            {isDetailWordHidden ? (
                              <button
                                type="button"
                                onClick={() => handleToggleReveal(detailWord.id)}
                                className="px-5 py-2.5 rounded-full bg-[#F7ECEB] dark:bg-[#3A2326] border border-[#9E4B54]/40 text-[#873E46] dark:text-[#F0B8BE] text-sm font-semibold cursor-pointer"
                              >
                                タップして古語を表示
                              </button>
                            ) : (
                              <>
                                <h2 className="font-mincho text-4xl sm:text-6xl font-bold tracking-[0.06em] text-[#2A2020] dark:text-[#F6EFE6] leading-tight">
                                  {detailWord.word}
                                </h2>
                                {(detailWord.kanji || detailWord.conjugation) && (
                                  <p className="text-xs sm:text-sm font-mincho text-[#7B685E] dark:text-[#C5B2AA]">
                                    {[detailWord.kanji, detailWord.conjugation]
                                      .filter(Boolean)
                                      .join(' ／ ')}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px]">
                                  {isBold && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F7ECEB] dark:bg-[#3A2326] text-[#873E46] dark:text-[#F0B8BE] font-semibold">
                                      <Sparkles className="w-3 h-3" />
                                      <span>重要太字あり</span>
                                    </span>
                                  )}
                                  {relatedCount > 0 && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F3ECE1] dark:bg-[#312826] text-[#5C4B44] dark:text-[#D5C3BB] font-medium">
                                      <Layers className="w-3 h-3" />
                                      <span>関連語 {relatedCount}件</span>
                                    </span>
                                  )}
                                  {Boolean(personalMemos[detailWord.id]) && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FBF2E4] dark:bg-[#382919] text-[#8A561B] dark:text-[#E5B87B] font-medium">
                                      <StickyNote className="w-3 h-3" />
                                      <span>メモあり</span>
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          {/* Divider + Soft-Enji「意味」Pill + Meaning */}
                          <div className="relative z-10 space-y-4">
                            <div className="flex items-center gap-4">
                              <div className="flex-1 h-px bg-[#D9C6B2] dark:bg-[#493B38]" />
                              <button
                                type="button"
                                onClick={() => {
                                  if (hideMeanings) handleToggleReveal(detailWord.id);
                                }}
                                className="px-5 py-1 rounded-full bg-[#9E4B54] text-[#FDFBF6] text-xs font-semibold tracking-[0.18em] shadow-xs cursor-pointer"
                              >
                                意味
                              </button>
                              <div className="flex-1 h-px bg-[#D9C6B2] dark:bg-[#493B38]" />
                            </div>

                            <div
                              onClick={() => {
                                if (hideMeanings) handleToggleReveal(detailWord.id);
                              }}
                              className="text-center min-h-[56px] flex flex-col items-center justify-center gap-2"
                            >
                              {isDetailMeaningHidden ? (
                                <span className="px-5 py-2 rounded-full bg-[#F7ECEB] dark:bg-[#3A2326] text-[#873E46] dark:text-[#F0B8BE] text-sm font-medium cursor-pointer">
                                  タップして意味を表示
                                </span>
                              ) : (
                                <div className="font-mincho text-lg sm:text-2xl text-[#2A2020] dark:text-[#F2E9E1] leading-relaxed max-w-xl">
                                  {detailWord.meanings?.length || detailWord.meaning ? (
                                    <MeaningDisplay
                                      meaning={detailWord.meaning}
                                      meanings={detailWord.meanings}
                                      inline
                                    />
                                  ) : (
                                    getPrimaryMeaningSummary(detailWord)
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Cross-link to matching Jodoshi conjugation table */}
                            {onOpenJodoshi && (() => {
                              const matchedJodoshi = findRelatedJodoshiEntry(detailWord);
                              if (!matchedJodoshi) return null;
                              return (
                                <div className="flex justify-center pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDetailWord(null);
                                      onOpenJodoshi();
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#C9B3A0] dark:border-[#53403E] bg-[#F7F0E5] dark:bg-[#2A2120] hover:border-[#9E4B54] text-xs font-semibold text-[#873E46] dark:text-[#F0B8BE] cursor-pointer transition-colors"
                                  >
                                    <span>
                                      助動詞「{matchedJodoshi.word}」の活用・見分け方を見る
                                    </span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        </article>

                        {filteredWords.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleStepDetail(1)}
                            aria-label="次のカード"
                            className="hidden sm:flex w-10 h-10 shrink-0 rounded-full bg-[#FDFBF6]/92 dark:bg-[#231C1B] border border-[#DDD0C3] dark:border-[#433634] hover:border-[#9E4B54]/70 hover:text-[#9E4B54] items-center justify-center shadow-[0_4px_14px_rgba(42,32,32,0.06)] cursor-pointer transition-colors"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        )}
                      </div>

                      {/* Counter & Prev/Next Bar */}
                      {filteredWords.length > 1 && (
                        <div className="space-y-3 sm:px-14">
                          <div className="flex items-center justify-center gap-4">
                            <div className="w-16 h-px bg-[#D8C7B6] dark:bg-[#493B38]" />
                            <span className="font-mono tabular-nums text-xs sm:text-sm text-[#5C4B44] dark:text-[#CBBAB2] tracking-wider">
                              {positionLabel}
                            </span>
                            <div className="w-16 h-px bg-[#D8C7B6] dark:bg-[#493B38]" />
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => handleStepDetail(-1)}
                              className="min-h-[40px] px-4 sm:px-5 py-2 rounded-full bg-[#F5ECE0]/90 dark:bg-[#241C1B] border border-[#D7C6B6] dark:border-[#433634] hover:border-[#9E4B54]/60 text-xs font-medium text-[#3D302B] dark:text-[#EFE4DC] flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <ChevronLeft className="w-4 h-4" />
                              <span>前のカード</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStepDetail(1)}
                              className="min-h-[40px] px-4 sm:px-5 py-2 rounded-full bg-[#F5ECE0]/90 dark:bg-[#241C1B] border border-[#D7C6B6] dark:border-[#433634] hover:border-[#9E4B54]/60 text-xs font-medium text-[#3D302B] dark:text-[#EFE4DC] flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <span>次のカード</span>
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* RIGHT: Enriched「学習ステータス」Donut Progress Card */}
                    <aside className="rounded-[24px] bg-[#FDFBF6]/92 dark:bg-[#231C1B]/92 backdrop-blur-xs border border-[#DFD2C5] dark:border-[#433634] p-5 sm:p-6 shadow-[0_10px_30px_rgba(42,32,32,0.06)] flex flex-col items-center gap-4 relative overflow-hidden">
                      <svg
                        viewBox="0 0 240 60"
                        fill="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-14 opacity-28 dark:opacity-14"
                      >
                        <path d="M0 54Q60 20 120 42T240 28V60H0Z" fill="#C9AE82" />
                      </svg>

                      <div className="relative z-10 flex items-center gap-1.5 text-sm font-mincho font-bold text-[#2A2020] dark:text-[#F6EFE6]">
                        <BarChart3 className="w-4 h-4 text-[#9E4B54] dark:text-[#E59FA7]" />
                        <span>この単語の記録</span>
                      </div>

                      {/* Circular Donut Ring for Word Mastery Stage */}
                      <div className="relative z-10 w-[124px] h-[124px] flex items-center justify-center">
                        <svg width={ringSize} height={ringSize} className="-rotate-90">
                          <circle
                            cx={ringSize / 2}
                            cy={ringSize / 2}
                            r={ringRadius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={ringStroke}
                            className="text-[#E7DDD0] dark:text-[#3A2F2D]"
                          />
                          <circle
                            cx={ringSize / 2}
                            cy={ringSize / 2}
                            r={ringRadius}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={ringStroke}
                            strokeLinecap="round"
                            strokeDasharray={ringCircumference}
                            strokeDashoffset={ringDashOffset}
                            className="text-[#9E4B54] dark:text-[#E59FA7] transition-all duration-700"
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="font-mincho text-2xl font-bold text-[#2A2020] dark:text-[#F6EFE6] tabular-nums leading-none">
                            {wordMasteryPct}%
                          </span>
                          <span className="text-[11px] text-[#665553] dark:text-[#C9B9B5] mt-1">
                            {statusText}
                          </span>
                        </div>
                      </div>

                      {/* Detailed Real Metrics List */}
                      <div className="relative z-10 w-full space-y-2 text-xs pt-1 border-t border-[#ECE2D5] dark:border-[#3A2E2C]">
                        <div className="flex items-center justify-between gap-2 pt-1.5">
                          <span className="text-[#665553] dark:text-[#C9B9B5]">意味の数</span>
                          <span className="font-mono tabular-nums font-bold text-[#2A2020] dark:text-[#F6EFE6]">
                            {detailWord.meanings?.length || 1}個
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#665553] dark:text-[#C9B9B5]">まちがえた回数</span>
                          <span className="font-mono tabular-nums font-bold text-[#9C6526] dark:text-[#E5B87B]">
                            {missCount}回
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#665553] dark:text-[#C9B9B5]">学習回数</span>
                          <span className="font-mono tabular-nums font-bold text-[#2A2020] dark:text-[#F6EFE6]">
                            {memState?.reviewCount || 0}回
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#665553] dark:text-[#C9B9B5]">最終学習</span>
                          <span className="font-medium text-[#2A2020] dark:text-[#F6EFE6]">
                            {formatRelativeDate(memState?.lastReviewedAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#665553] dark:text-[#C9B9B5]">次回の目安</span>
                          <span className="font-medium text-[#9E4B54] dark:text-[#E59FA7]">
                            {priorityInfo?.reasonLabel ||
                              (memState ? `${Math.round(memState.intervalDays)}日後` : 'すぐ確認')}
                          </span>
                        </div>
                        {partInfo && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#665553] dark:text-[#C9B9B5]">収録範囲</span>
                            <span className="font-medium text-[#2A2020] dark:text-[#F6EFE6] truncate max-w-[140px]">
                              {partInfo.shortName}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Overall Mastery Sub-Bar */}
                      <div className="relative z-10 w-full space-y-1.5 pt-2 border-t border-[#ECE2D5] dark:border-[#3A2E2C]">
                        <div className="flex items-center justify-between text-[11px] text-[#665553] dark:text-[#C9B9B5]">
                          <span>全体の習得率</span>
                          <span className="font-mono tabular-nums font-semibold">
                            {masteredPercentage}% ({mastered.size}/{words.length})
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#ECE2D5] dark:bg-[#3A2E2C] overflow-hidden">
                          <div
                            style={{ width: `${masteredPercentage}%` }}
                            className="h-full rounded-full bg-[#9E4B54] dark:bg-[#E59FA7]"
                          />
                        </div>
                      </div>

                      {/* Quick Action Buttons */}
                      <div className="relative z-10 w-full space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const id = detailWord.id;
                            setDetailWord(null);
                            onStartWithRange(id, Math.max(id, Math.min(maxWordId, id + 9)));
                          }}
                          className="w-full min-h-[40px] rounded-full bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>ここから10語練習</span>
                        </button>
                        {onStartTodayReview10 && (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailWord(null);
                              onStartTodayReview10();
                            }}
                            className="w-full min-h-[36px] rounded-full bg-[#FDFBF6] dark:bg-[#1B1515] border border-[#D7C6B6] dark:border-[#433634] hover:border-[#9E4B54]/60 text-[#873E46] dark:text-[#F0B8BE] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>今日の復習10語</span>
                          </button>
                        )}
                      </div>
                    </aside>
                  </div>

                  {/* Detailed Structured Meanings, Related Words & Notes */}
                  <section
                    aria-label="意味と関連語の詳細"
                    className="rounded-2xl p-5 sm:p-8 bg-gradient-to-br from-[#FDFBF6] to-[#F5ECE0] dark:from-[#261E1D] dark:to-[#1E1716] border border-[#CBB6A0]/80 dark:border-[#554442] shadow-[0_8px_24px_rgba(42,32,32,0.05)]"
                  >
                    <h3 className="font-mincho text-sm font-bold text-[#9E4B54] dark:text-[#E59FA7] tracking-[0.14em] pb-3 mb-4 border-b border-[#E6DACB] dark:border-[#3A2E2C]">
                      意味・関連語・活用・補足
                    </h3>
                    <WordWithRelatedDisplay
                      word={detailWord}
                      showMeanings
                      includeMeaningArea
                      showNotes
                      centered={false}
                      size="lg"
                    />
                  </section>

                  {/* Rich Knowledge Card (Examples, Grammar, Related Jumps) */}
                  <WordKnowledgeCard
                    word={detailWord}
                    allWords={words}
                    onJumpToWord={target => openWordDetail(target)}
                  />

                  {/* Personal Memo Editor */}
                  <section
                    aria-label="自分用メモ"
                    className="p-5 sm:p-6 rounded-2xl bg-[#FDFBF6] dark:bg-[#231C1B] border border-[#DFD2C5] dark:border-[#433634] space-y-3 shadow-[0_6px_20px_rgba(42,32,32,0.04)]"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mincho font-bold text-sm text-[#2A2020] dark:text-[#F6EFE6] flex items-center gap-1.5">
                        <StickyNote className="w-4 h-4 text-[#9E4B54] dark:text-[#E59FA7]" />
                        <span>自分用メモ</span>
                      </span>
                      {memoSavedToast && (
                        <span className="text-xs font-semibold text-[#9E4B54] dark:text-[#E59FA7]">
                          保存しました
                        </span>
                      )}
                    </div>
                    <textarea
                      value={memoDraft}
                      onChange={e => setMemoDraft(e.target.value)}
                      rows={3}
                      placeholder="覚え方・語呂合わせ・授業のメモなどを自由に残せます..."
                      className="w-full rounded-xl bg-[#F8F3EA] dark:bg-[#1B1515] border border-[#DCCFC5] dark:border-[#433634] px-3.5 py-2.5 text-sm text-[#2A2020] dark:text-[#F6EFE6] placeholder-[#9B8986] focus:outline-none focus:border-[#9E4B54] resize-y"
                    />
                    <div className="flex items-center justify-end gap-2">
                      {memoDraft && (
                        <button
                          type="button"
                          onClick={() => {
                            setMemoDraft('');
                            const updated = saveWordPersonalMemo(detailWord.id, '');
                            setPersonalMemos(updated);
                            setMemoSavedToast(true);
                            window.setTimeout(() => setMemoSavedToast(false), 1800);
                          }}
                          className="px-3 py-1.5 rounded-full text-xs text-[#665553] dark:text-[#C9B9B5] hover:text-[#2A2020] cursor-pointer"
                        >
                          消去
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSaveMemo}
                        className="px-4 py-1.5 rounded-full bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-semibold cursor-pointer"
                      >
                        メモを保存
                      </button>
                    </div>
                  </section>

                  {/* Bottom Status & Practice Action Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#DFD2C5] dark:border-[#433634]">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(detailWord.id)}
                        className={`min-h-[42px] px-4 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isBookmarked
                            ? 'bg-[#FBF2E4] dark:bg-[#382919] border-[#C99B63] text-[#8A561B] dark:text-[#E5B87B]'
                            : 'bg-[#FDFBF6] dark:bg-[#231C1B] border-[#DCCFC5] dark:border-[#433634] text-[#665553] dark:text-[#C9B9B5]'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
                        <span>{isBookmarked ? '要チェック中' : '要チェックにする'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleMastered(detailWord.id)}
                        className={`min-h-[42px] px-4 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isMastered
                            ? 'bg-[#9E4B54] border-[#873E46] text-[#FDFBF6]'
                            : 'bg-[#FDFBF6] dark:bg-[#231C1B] border-[#DCCFC5] dark:border-[#433634] text-[#665553] dark:text-[#C9B9B5]'
                        }`}
                      >
                        <CheckCircle className="w-4 h-4" />
                        <span>{isMastered ? '覚えた済み' : '覚えたにする'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const id = detailWord.id;
                        setDetailWord(null);
                        onStartWithRange(id, Math.max(id, Math.min(maxWordId, id + 9)));
                      }}
                      className="min-h-[42px] px-5 py-2 rounded-full bg-[#9E4B54] hover:bg-[#873E46] text-[#FDFBF6] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>ここから10語練習</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      <PdfExportModal
        open={isPdfOpen}
        onClose={() => setIsPdfOpen(false)}
        kind="wordbook"
        filteredWords={filteredWords}
        allWords={words}
        filterSummary={
          hasActiveFilters
            ? `絞り込み中（${filteredWords.length}語）`
            : `全単語（${words.length}語）`
        }
      />
    </div>
  );
};
