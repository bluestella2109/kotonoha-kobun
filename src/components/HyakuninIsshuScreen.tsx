import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Filter,
  Grid3x3,
  HelpCircle,
  LayoutGrid,
  List,
  Menu,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Upload,
  User,
  Volume2,
  X,
  XCircle,
  FileDown,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react';
import {
  HYAKUNIN_ISSHU_POEMS,
  HyakuninMorpheme,
  HyakuninPoem,
  HyakuninProgress,
  HyakuninSeasonTag,
  loadHyakuninProgress,
  toggleHyakuninFavorite,
  toggleHyakuninMastered,
} from '../data/hyakuninIsshuData';
import {
  cacheHyakuninPoems,
  parseHyakuninCsv,
  serializeHyakuninToCsv,
} from '../utils/hyakuninSheets';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { SiteLogo } from './SiteLogo';
import { QuizStageFrame } from './dojo/QuizStageFrame';
import { playCardFlipSound, playQuizBubuuSound, playQuizPinponSound } from '../utils/audio';
import { PdfExportModal } from './PdfExportModal';
import { recordSubjectMistake, resolveSubjectMistake } from '../utils/mistakeNotebook';

interface HyakuninIsshuScreenProps {
  onBackToHome: () => void;
  onOpenWordbook: () => void;
  onOpenKanbun?: () => void;
  onToggleMenu?: () => void;
  soundEnabled?: boolean;
  soundVolume?: number;
  poems?: HyakuninPoem[];
  onSyncHyakunin?: () => void;
  isSyncingHyakunin?: boolean;
  hasSheetUrl?: boolean;
}

export type HyakuninTab = 'browse' | 'quiz' | 'game';
type HyakuninDensityMode = 'detailed' | 'compact' | 'list';
type KimarijiLenFilter = 'all' | '1' | '2' | '3' | '4+';
type PoemRangeFilter = 'all' | '1-25' | '26-50' | '51-75' | '76-100';
type QuizSubMode = 'kami_to_shimo' | 'poem_to_author' | 'author_to_poem';
type KarutaDifficulty = 'solo' | 'cpu_easy' | 'cpu_normal' | 'cpu_master';
type KarutaPresetCount = 8 | 15 | 25 | 7 | 100;

const DENSITY_STORAGE_KEY = 'kobuntimer_hyakunin_density_v1';

function speakText(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const clean = text.replace(/[\s\u3000]/g, ' ');
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = 'ja-JP';
    utter.rate = 0.82;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // speech synthesis fallback silent
  }
}

function downloadCsvFile(content: string, filename: string) {
  const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const HyakuninIsshuScreen: React.FC<HyakuninIsshuScreenProps> = ({
  onBackToHome,
  onOpenWordbook,
  onOpenKanbun,
  onToggleMenu,
  soundEnabled = true,
  soundVolume = 0.7,
  poems,
  onSyncHyakunin,
  isSyncingHyakunin = false,
}) => {
  const allPoems = useMemo(() => {
    return poems && poems.length > 0 ? poems : HYAKUNIN_ISSHU_POEMS;
  }, [poems]);

  const [activeTab, setActiveTab] = useState<HyakuninTab>('browse');
  const [densityMode, setDensityMode] = useState<HyakuninDensityMode>(() => {
    try {
      const saved = localStorage.getItem(DENSITY_STORAGE_KEY);
      if (saved === 'detailed' || saved === 'compact' || saved === 'list') return saved;
    } catch {
      // ignore
    }
    return 'detailed';
  });

  const [showFilterBar, setShowFilterBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [seasonFilter, setSeasonFilter] = useState<'all' | HyakuninSeasonTag>('all');
  const [kimarijiFilter, setKimarijiFilter] = useState<KimarijiLenFilter>('all');
  const [rangeFilter, setRangeFilter] = useState<PoemRangeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'mastered' | 'unmastered' | 'favorite'>(
    'all'
  );
  const [redSheetMode, setRedSheetMode] = useState(false);
  const [revealedCardIds, setRevealedCardIds] = useState<Set<number>>(new Set());
  const [revealedTokens, setRevealedTokens] = useState<Set<number>>(new Set());
  const [detailPoemId, setDetailPoemId] = useState<number | null>(null);
  const [breakdownViewMode, setBreakdownViewMode] = useState<'ruled' | 'vertical'>('ruled');
  const [progress, setProgress] = useState<HyakuninProgress>(() => loadHyakuninProgress());

  // CSV & PDF Modal State
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [csvPasteText, setCsvPasteText] = useState('');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);

  // Quiz state
  const [quizSubMode, setQuizSubMode] = useState<QuizSubMode>('kami_to_shimo');
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizCombo, setQuizCombo] = useState(0);
  const [quizAnsweredId, setQuizAnsweredId] = useState<number | null>(null);
  const [quizSeed, setQuizSeed] = useState(1);

  // Playable Karuta Game State
  const [gameStage, setGameStage] = useState<'setup' | 'playing' | 'finished'>('setup');
  const [gameDifficulty, setGameDifficulty] = useState<KarutaDifficulty>('cpu_normal');
  const [gamePresetCount, setGamePresetCount] = useState<KarutaPresetCount>(15);
  const [autoVoiceReader, setAutoVoiceReader] = useState(true);

  const [gameDeck, setGameDeck] = useState<HyakuninPoem[]>([]);
  const [currentPoemIndex, setCurrentPoemIndex] = useState(0);
  const [boardCards, setBoardCards] = useState<HyakuninPoem[]>([]);
  const [playerTakenIds, setPlayerTakenIds] = useState<number[]>([]);
  const [cpuTakenIds, setCpuTakenIds] = useState<number[]>([]);
  const [otetsukiCount, setOtetsukiCount] = useState(0);
  const [penaltyUntil, setPenaltyUntil] = useState<number>(0);
  const [matchStartTime, setMatchStartTime] = useState<number>(0);
  const [matchTotalTime, setMatchTotalTime] = useState<number>(0);
  const cardServeTimeRef = useRef<number>(0);
  const cpuTimerRef = useRef<number | null>(null);

  const handleChangeDensity = (next: HyakuninDensityMode) => {
    setDensityMode(next);
    try {
      localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const filteredPoems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPoems.filter(p => {
      if (rangeFilter === '1-25' && (p.id < 1 || p.id > 25)) return false;
      if (rangeFilter === '26-50' && (p.id < 26 || p.id > 50)) return false;
      if (rangeFilter === '51-75' && (p.id < 51 || p.id > 75)) return false;
      if (rangeFilter === '76-100' && p.id < 76) return false;
      if (seasonFilter !== 'all' && p.seasonTag !== seasonFilter) return false;
      if (kimarijiFilter === '1' && p.kimariji.length !== 1) return false;
      if (kimarijiFilter === '2' && p.kimariji.length !== 2) return false;
      if (kimarijiFilter === '3' && p.kimariji.length !== 3) return false;
      if (kimarijiFilter === '4+' && p.kimariji.length < 4) return false;
      if (statusFilter === 'mastered' && !progress.masteredIds.includes(p.id)) return false;
      if (statusFilter === 'unmastered' && progress.masteredIds.includes(p.id)) return false;
      if (statusFilter === 'favorite' && !progress.favoriteIds.includes(p.id)) return false;

      if (!q) return true;
      return (
        String(p.id) === q ||
        p.kamiNoKu.toLowerCase().includes(q) ||
        p.shimoNoKu.toLowerCase().includes(q) ||
        p.reading.toLowerCase().includes(q) ||
        p.author.toLowerCase().includes(q) ||
        p.kimariji.toLowerCase().includes(q) ||
        p.modernTranslation.toLowerCase().includes(q)
      );
    });
  }, [allPoems, searchQuery, seasonFilter, kimarijiFilter, rangeFilter, statusFilter, progress]);

  const detailPoem: HyakuninPoem | null = useMemo(() => {
    if (detailPoemId === null) return null;
    return allPoems.find(p => p.id === detailPoemId) || null;
  }, [allPoems, detailPoemId]);

  const openDetailPoem = (id: number) => {
    setDetailPoemId(id);
    setRevealedTokens(new Set());
    if (soundEnabled) {
      playCardFlipSound(Math.min(0.6, soundVolume));
    }
  };

  const handlePrevModalPoem = () => {
    if (!detailPoem) return;
    const navList = filteredPoems.length > 0 ? filteredPoems : allPoems;
    const idx = navList.findIndex(p => p.id === detailPoem.id);
    const prevIdx = idx > 0 ? idx - 1 : navList.length - 1;
    openDetailPoem(navList[prevIdx].id);
  };

  const handleNextModalPoem = () => {
    if (!detailPoem) return;
    const navList = filteredPoems.length > 0 ? filteredPoems : allPoems;
    const idx = navList.findIndex(p => p.id === detailPoem.id);
    const nextIdx = idx >= 0 && idx < navList.length - 1 ? idx + 1 : 0;
    openDetailPoem(navList[nextIdx].id);
  };

  const toggleCardReveal = (id: number) => {
    setRevealedCardIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTokenPeek = (idx: number) => {
    if (!redSheetMode) return;
    setRevealedTokens(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleToggleMastered = (id: number) => {
    setProgress(toggleHyakuninMastered(id));
  };

  const handleToggleFavorite = (id: number) => {
    setProgress(toggleHyakuninFavorite(id));
  };

  // ==================== QUIZ GENERATION ====================
  const quizQuestions = useMemo(() => {
    const pool = filteredPoems.length >= 4 ? filteredPoems : allPoems;
    const shuffled = [...pool].sort((a, b) => {
      const ha = ((a.id * 37 + quizSeed * 13) % 101) - ((b.id * 37 + quizSeed * 13) % 101);
      return ha;
    });
    const picks = shuffled.slice(0, Math.min(10, shuffled.length));
    return picks.map(target => {
      const others = allPoems
        .filter(p => p.id !== target.id)
        .sort(
          (a, b) =>
            ((a.id * 19 + target.id + quizSeed) % 97) - ((b.id * 19 + target.id + quizSeed) % 97)
        )
        .slice(0, 3);
      const options = [target, ...others].sort(
        (a, b) => ((a.id * 29 + quizSeed) % 17) - ((b.id * 29 + quizSeed) % 17)
      );
      return { target, options };
    });
  }, [allPoems, filteredPoems, quizSeed]);

  const currentQuiz = quizQuestions[quizIndex] || quizQuestions[0];

  const handleAnswerQuiz = (chosenId: number) => {
    if (quizAnsweredId !== null || !currentQuiz) return;
    setQuizAnsweredId(chosenId);
    if (chosenId === currentQuiz.target.id) {
      setQuizScore(s => s + 1);
      setQuizCombo(c => c + 1);
      resolveSubjectMistake('hyakunin', currentQuiz.target.id);
    } else {
      setQuizCombo(0);
      recordSubjectMistake('hyakunin', currentQuiz.target.id);
    }
  };

  const handleNextQuiz = () => {
    if (quizIndex + 1 < quizQuestions.length) {
      setQuizIndex(i => i + 1);
      setQuizAnsweredId(null);
    } else {
      setQuizSeed(s => s + 1);
      setQuizIndex(0);
      setQuizScore(0);
      setQuizCombo(0);
      setQuizAnsweredId(null);
    }
  };

  const handleSpeakCurrentQuiz = useCallback(() => {
    if (!currentQuiz) return;
    if (quizSubMode === 'kami_to_shimo') {
      speakText(`${currentQuiz.target.kamiNoKu}`);
    } else if (quizSubMode === 'poem_to_author') {
      speakText(`${currentQuiz.target.kamiNoKu}、${currentQuiz.target.shimoNoKu}`);
    } else {
      speakText(`作者、${currentQuiz.target.author}`);
    }
  }, [currentQuiz, quizSubMode]);

  // ==================== KARUTA GAME LOGIC ====================
  const handleStartGame = () => {
    let selected: HyakuninPoem[] = [];
    if (gamePresetCount === 7) {
      selected = allPoems.filter(p => p.kimariji.length === 1);
    } else if (gamePresetCount === 100) {
      selected = [...allPoems];
    } else {
      const shuffled = [...allPoems].sort(() => Math.random() - 0.5);
      selected = shuffled.slice(0, gamePresetCount);
    }

    const shuffledDeck = [...selected].sort(() => Math.random() - 0.5);
    setGameDeck(shuffledDeck);
    setBoardCards([...selected].sort((a, b) => a.id - b.id));
    setCurrentPoemIndex(0);
    setPlayerTakenIds([]);
    setCpuTakenIds([]);
    setOtetsukiCount(0);
    setPenaltyUntil(0);
    const now = Date.now();
    setMatchStartTime(now);
    cardServeTimeRef.current = now;
    setGameStage('playing');

    if (autoVoiceReader && shuffledDeck[0]) {
      setTimeout(() => {
        speakText(shuffledDeck[0].kamiNoKu);
      }, 400);
    }
  };

  const currentPoem = gameDeck[currentPoemIndex] || null;

  const advanceToNextPoem = useCallback(() => {
    if (cpuTimerRef.current) {
      window.clearTimeout(cpuTimerRef.current);
      cpuTimerRef.current = null;
    }

    const nextIdx = currentPoemIndex + 1;
    if (nextIdx >= gameDeck.length) {
      const elapsed = Math.round((Date.now() - matchStartTime) / 1000);
      setMatchTotalTime(elapsed);
      setGameStage('finished');
      if (soundEnabled) playQuizPinponSound(soundVolume);
    } else {
      setCurrentPoemIndex(nextIdx);
      cardServeTimeRef.current = Date.now();
      if (autoVoiceReader && gameDeck[nextIdx]) {
        speakText(gameDeck[nextIdx].kamiNoKu);
      }
    }
  }, [autoVoiceReader, currentPoemIndex, gameDeck, matchStartTime, soundEnabled, soundVolume]);

  useEffect(() => {
    if (gameStage !== 'playing' || !currentPoem || gameDifficulty === 'solo') {
      if (cpuTimerRef.current) {
        window.clearTimeout(cpuTimerRef.current);
        cpuTimerRef.current = null;
      }
      return;
    }

    const kimarijiBonus = (currentPoem.kimariji.length - 1) * 300;
    let baseDelay = 4500;
    let variance = 2000;
    if (gameDifficulty === 'cpu_easy') {
      baseDelay = 6500;
      variance = 3000;
    } else if (gameDifficulty === 'cpu_normal') {
      baseDelay = 3800;
      variance = 1500;
    } else if (gameDifficulty === 'cpu_master') {
      baseDelay = 1500;
      variance = 800;
    }

    const delay = Math.max(900, baseDelay + kimarijiBonus + (Math.random() * variance - variance / 2));

    cpuTimerRef.current = window.setTimeout(() => {
      if (soundEnabled) playCardFlipSound(soundVolume * 0.8);
      setCpuTakenIds(prev => [...prev, currentPoem.id]);
      setBoardCards(prev => prev.filter(c => c.id !== currentPoem.id));
      advanceToNextPoem();
    }, delay);

    return () => {
      if (cpuTimerRef.current) {
        window.clearTimeout(cpuTimerRef.current);
        cpuTimerRef.current = null;
      }
    };
  }, [gameStage, currentPoem, gameDifficulty, soundEnabled, soundVolume, advanceToNextPoem]);

  const handlePlayerTapCard = (poem: HyakuninPoem) => {
    if (gameStage !== 'playing' || !currentPoem) return;

    if (Date.now() < penaltyUntil) {
      if (soundEnabled) playQuizBubuuSound(soundVolume * 0.7);
      return;
    }

    if (poem.id === currentPoem.id) {
      if (soundEnabled) playCardFlipSound(soundVolume);
      setPlayerTakenIds(prev => [...prev, poem.id]);
      setBoardCards(prev => prev.filter(c => c.id !== poem.id));
      advanceToNextPoem();
    } else {
      if (soundEnabled) playQuizBubuuSound(soundVolume);
      setOtetsukiCount(c => c + 1);
      setPenaltyUntil(Date.now() + 1800);
    }
  };

  const isPenaltyActive = Date.now() < penaltyUntil;

  // CSV Import / Export Handlers
  const handleExportCsv = () => {
    const csv = serializeHyakuninToCsv(allPoems);
    downloadCsvFile(csv, `hyakunin_isshu_${allPoems.length}poems.csv`);
  };

  const handleImportCsv = () => {
    try {
      if (!csvPasteText.trim()) {
        setCsvFeedback('CSVテキストが入力されていません。');
        return;
      }
      const parsed = parseHyakuninCsv(csvPasteText);
      if (parsed.length === 0) {
        setCsvFeedback('有効な百人一首データが見つかりませんでした。ヘッダー列をご確認ください。');
        return;
      }
      cacheHyakuninPoems(parsed);
      setCsvFeedback(`${parsed.length}首の百人一首を取り込みました。`);
      setTimeout(() => {
        setIsCsvModalOpen(false);
        setCsvFeedback(null);
        setCsvPasteText('');
      }, 1500);
    } catch {
      setCsvFeedback('CSVの解析中にエラーが発生しました。形式をご確認ください。');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const content = String(ev.target?.result || '');
      setCsvPasteText(content);
    };
    reader.readAsText(file);
  };

  const masteredPercentage = Math.round((progress.masteredIds.length / allPoems.length) * 100);
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    seasonFilter !== 'all' ||
    kimarijiFilter !== 'all' ||
    rangeFilter !== 'all' ||
    statusFilter !== 'all';

  const densityOptions: Array<{
    id: HyakuninDensityMode;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'detailed', label: '詳細', hint: '歌・決まり字・品詞・現代語訳を表示', icon: LayoutGrid },
    { id: 'compact', label: '標準', hint: '歌・作者・決まり字を簡潔表示', icon: Grid3x3 },
    { id: 'list', label: '一覧', hint: '1行形式で素早く一覧表示', icon: List },
  ];

  const quizPromptTitle =
    quizSubMode === 'kami_to_shimo'
      ? '上の句に続く「下の句」を選ぼう'
      : quizSubMode === 'poem_to_author'
      ? 'この歌を詠んだ歌人を選ぼう'
      : 'この歌人が詠んだ歌を選ぼう';

  const isQuizCorrect = currentQuiz && quizAnsweredId === currentQuiz.target.id;

  return (
    <div className="min-h-screen washi-canvas text-[var(--wa-ink)] flex flex-col select-none relative z-10 pb-20 md:pb-6 animate-wa-page-slide">
      {/* Header bar (Cream × Soft Enji) */}
      <header className="sticky top-0 z-30 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/92 backdrop-blur-md px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onToggleMenu && (
              <button
                type="button"
                onClick={onToggleMenu}
                aria-label="メニューを開く"
                title="学習メニュー"
                className="min-h-[38px] min-w-[38px] rounded-xl bg-[#211918] hover:bg-[#322624] text-[#F4EAE2] border border-[#C9AE82]/35 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <Menu className="w-4 h-4 text-[#D6B489]" />
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-ink)] flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">ホーム</span>
            </button>
            <SiteLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <h1 className="font-mincho text-base sm:text-xl font-bold text-[var(--wa-ink)] truncate">
                  小倉百人一首
                </h1>
                <span className="text-[11px] font-mono tabular-nums text-[var(--wa-ink-muted)] shrink-0">
                  {progress.masteredIds.length}/{allPoems.length}首
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onSyncHyakunin && (
              <button
                type="button"
                onClick={onSyncHyakunin}
                disabled={isSyncingHyakunin}
                title="スプレッドシートから百人一首を同期"
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[#3F6351] dark:text-[#86CE9F] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingHyakunin ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">同期</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsPdfOpen(true)}
              title="百人一首をPDF出力"
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
              <span className="hidden sm:inline">PDF出力</span>
            </button>

            <button
              type="button"
              onClick={() => setIsToolsOpen(v => !v)}
              aria-expanded={isToolsOpen}
              title="ツール・絞り込みを開閉"
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                isToolsOpen || hasActiveFilters || redSheetMode
                  ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                  : 'bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] border-[var(--wa-border)] text-[var(--wa-ink)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isToolsOpen ? '閉じる' : 'ツール'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  isToolsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setIsCsvModalOpen(true)}
              title="百人一首のCSV入出力"
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink-muted)] hidden sm:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>

            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>

            {onOpenKanbun && (
              <button
                type="button"
                onClick={onOpenKanbun}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] hidden md:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>漢文へ</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWordbook}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] hidden md:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[var(--wa-season-accent)]" />
              <span>単語帳</span>
            </button>

            {activeTab === 'browse' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowFilterBar(s => !s)}
                  className={`min-h-[38px] min-w-[38px] sm:min-w-0 p-2 sm:px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    showFilterBar || hasActiveFilters
                      ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                      : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                  title="検索・主題・決まり字で絞り込む"
                  aria-expanded={showFilterBar}
                >
                  <Filter className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">絞り込み</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRedSheetMode(r => !r);
                    setRevealedCardIds(new Set());
                    setRevealedTokens(new Set());
                  }}
                  className={`min-h-[38px] min-w-[38px] sm:min-w-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border cursor-pointer whitespace-nowrap ${
                    redSheetMode
                      ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                      : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                  title="赤シート（下の句・現代語訳を隠す）"
                >
                  {redSheetMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span className="hidden sm:inline">赤シート</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Collapsible Search & Filter Panel */}
        {showFilterBar && activeTab === 'browse' && (
          <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-[var(--wa-border-subtle)] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2">
            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-4 h-4 text-[var(--wa-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="歌番号・歌詞・作者・決まり字・訳で検索..."
                className="w-full h-9 bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] rounded-xl pl-9 pr-8 text-xs sm:text-sm text-[var(--wa-ink)] placeholder-[var(--wa-ink-muted)]/70 focus:outline-none focus:border-[var(--wa-season-accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)] cursor-pointer"
                  aria-label="検索をクリア"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <select
                aria-label="主題・季節"
                value={seasonFilter}
                onChange={e => setSeasonFilter(e.target.value as 'all' | HyakuninSeasonTag)}
                className="h-9 px-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] font-semibold text-[var(--wa-ink)]"
              >
                <option value="all">全主題（{allPoems.length}首）</option>
                <option value="春">春</option>
                <option value="夏">夏</option>
                <option value="秋">秋</option>
                <option value="冬">冬</option>
                <option value="恋">恋</option>
                <option value="雑">雑・旅</option>
              </select>

              <select
                aria-label="決まり字の文字数"
                value={kimarijiFilter}
                onChange={e => setKimarijiFilter(e.target.value as KimarijiLenFilter)}
                className="h-9 px-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] font-semibold text-[var(--wa-ink)]"
              >
                <option value="all">決まり字：すべて</option>
                <option value="1">1字決まり（むすめふさほせ）</option>
                <option value="2">2字決まり</option>
                <option value="3">3字決まり</option>
                <option value="4+">4字〜6字決まり</option>
              </select>

              <select
                aria-label="習得状況"
                value={statusFilter}
                onChange={e =>
                  setStatusFilter(
                    e.target.value as 'all' | 'mastered' | 'unmastered' | 'favorite'
                  )
                }
                className="h-9 px-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] font-semibold text-[var(--wa-ink)]"
              >
                <option value="all">すべて表示</option>
                <option value="unmastered">未習得のみ</option>
                <option value="mastered">習得済みのみ</option>
                <option value="favorite">お気に入り ({progress.favoriteIds.length})</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSeasonFilter('all');
                    setKimarijiFilter('all');
                    setRangeFilter('all');
                    setStatusFilter('all');
                  }}
                  className="h-9 px-2.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-alt)] text-[var(--wa-ink-muted)] font-medium cursor-pointer"
                >
                  解除
                </button>
              )}
            </div>
          </div>
        )}

        {/* Toolbar Strip: 3-Way Tab Switcher (collapsible) */}
        {isToolsOpen && (
        <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-[var(--wa-border-subtle)] flex flex-wrap items-center justify-between text-xs text-[var(--wa-ink-muted)] gap-2.5 animate-wa-rise">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('browse')}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  activeTab === 'browse'
                    ? 'bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                全{allPoems.length}首・品詞分解
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('quiz')}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'quiz'
                    ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>歌・作者クイズ</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('game')}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'game'
                    ? 'bg-[#3F6351] text-[#FDFBF6] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <Swords className="w-3.5 h-3.5" />
                <span>かるた対戦</span>
              </button>
            </div>

            {activeTab === 'browse' && (
              <div
                className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]"
                role="group"
                aria-label="表示密度の切り替え"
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
                      className={`min-h-[30px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[var(--wa-surface)] text-[var(--wa-ink)] font-bold shadow-xs'
                          : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline">習得率</span>
              <div className="w-16 sm:w-20 h-1.5 bg-[var(--wa-surface-elevated)] rounded-full overflow-hidden">
                <div
                  style={{ width: `${masteredPercentage}%` }}
                  className="h-full bg-[#3F6351] dark:bg-[#86CE9F] transition-all duration-300"
                />
              </div>
              <span className="font-mono tabular-nums text-[#3F6351] dark:text-[#86CE9F] font-semibold">
                {masteredPercentage}%
              </span>
            </div>
            <span className="text-[var(--wa-border-strong)]" aria-hidden="true">
              ｜
            </span>
            <span className="font-mono tabular-nums text-[var(--wa-ink-muted)]">
              {filteredPoems.length}首
            </span>
          </div>
        </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-3.5 pb-24 sm:p-6 sm:pb-24 md:pb-8 lg:p-8 space-y-4 flex flex-col">
        {/* ==================== TAB 1: BROWSE ==================== */}
        {activeTab === 'browse' && (
          <>
            {/* Quick Range Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs">
              {(
                [
                  { id: 'all', label: `すべて (${allPoems.length}首)` },
                  { id: '1-25', label: '1〜25首' },
                  { id: '26-50', label: '26〜50首' },
                  { id: '51-75', label: '51〜75首' },
                  { id: '76-100', label: '76〜100首' },
                ] as const
              ).map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRangeFilter(item.id)}
                  className={`min-h-[32px] px-3 py-1 rounded-xl border font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    rangeFilter === item.id
                      ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                      : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {filteredPoems.length === 0 ? (
              <div className="text-center py-20 px-4 rounded-2xl border border-dashed border-[var(--wa-border-strong)] bg-[var(--wa-surface)]">
                <h3 className="font-mincho text-lg font-bold text-[var(--wa-ink)]">
                  条件に一致する歌が見つかりませんでした
                </h3>
                <p className="text-xs text-[var(--wa-ink-muted)] mt-1">
                  検索語句や主題・決まり字の絞り込みを解除してください。
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSeasonFilter('all');
                    setKimarijiFilter('all');
                    setRangeFilter('all');
                    setStatusFilter('all');
                  }}
                  className="mt-4 px-4 py-2 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] text-xs font-semibold cursor-pointer"
                >
                  絞り込みをリセット
                </button>
              </div>
            ) : densityMode === 'list' ? (
              /* List Density Mode */
              <div className="rounded-2xl overflow-hidden divide-y divide-[var(--wa-border-subtle)] border border-[var(--wa-border)] bg-[var(--wa-surface)]">
                {filteredPoems.map(poem => {
                  const isMastered = progress.masteredIds.includes(poem.id);
                  const isFavorite = progress.favoriteIds.includes(poem.id);
                  return (
                    <div
                      key={poem.id}
                      onClick={() => openDetailPoem(poem.id)}
                      className="p-3 sm:p-4 hover:bg-[var(--wa-surface-alt)] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[var(--wa-season-soft)] font-mono text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center justify-center shrink-0 tabular-nums">
                          {poem.id}
                        </span>
                        <div className="min-w-0">
                          <div className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)] truncate">
                            {poem.kamiNoKu} {poem.shimoNoKu}
                          </div>
                          <div className="text-xs text-[var(--wa-ink-muted)] flex items-center gap-2 mt-0.5">
                            <span>{poem.author}</span>
                            <span>·</span>
                            <span className="font-mono text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                              決まり字「{poem.kimariji}」
                            </span>
                            <span>·</span>
                            <span>{poem.seasonTag}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleToggleFavorite(poem.id);
                          }}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isFavorite
                              ? 'bg-[#FAF2E6] dark:bg-[#2F2519] border-[#A86D3A]/45 text-[#A86D3A] dark:text-[#E8BA78]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[#A86D3A]'
                          }`}
                          aria-label="お気に入り登録"
                        >
                          <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            handleToggleMastered(poem.id);
                          }}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            isMastered
                              ? 'bg-[#EEF3EF] dark:bg-[#192D1A] border-[#3F6351]/50 text-[#3F6351] dark:text-[#86CE9F]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[#3F6351]'
                          }`}
                          aria-label="習得状況の切り替え"
                        >
                          <CheckCircle2 className={`w-4 h-4 ${isMastered ? 'fill-current' : ''}`} />
                        </button>
                        <div className="text-xs text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] font-semibold flex items-center gap-0.5">
                          <span>詳細</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Grid Density Modes (Detailed & Compact) */
              <div
                className={`grid gap-3.5 sm:gap-4.5 ${
                  densityMode === 'compact'
                    ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
                    : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {filteredPoems.map(poem => {
                  const isMastered = progress.masteredIds.includes(poem.id);
                  const isFavorite = progress.favoriteIds.includes(poem.id);
                  const isRevealed = revealedCardIds.has(poem.id);

                  return (
                    <article
                      key={poem.id}
                      className={`rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-md border bg-[var(--wa-surface)] ${
                        isMastered
                          ? 'border-[#3F6351]/45 dark:border-[#86CE9F]/40'
                          : 'border-[var(--wa-border)] hover:border-[var(--wa-season-accent)]'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Card Header: Number, Season, Actions */}
                        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--wa-border-subtle)]">
                          <div className="text-xs font-mono font-semibold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                            第{poem.id}首 · {poem.seasonTag}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleFavorite(poem.id)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isFavorite
                                  ? 'text-[#A86D3A] dark:text-[#E8BA78] bg-[#FAF2E6] dark:bg-[#2F2519]'
                                  : 'text-[var(--wa-ink-muted)] hover:text-[#A86D3A]'
                              }`}
                              aria-label="お気に入り"
                            >
                              <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleMastered(poem.id)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isMastered
                                  ? 'text-[#3F6351] dark:text-[#86CE9F] bg-[#EEF3EF] dark:bg-[#192D1A]'
                                  : 'text-[var(--wa-ink-muted)] hover:text-[#3F6351]'
                              }`}
                              aria-label="習得"
                            >
                              <CheckCircle2 className={`w-4 h-4 ${isMastered ? 'fill-current' : ''}`} />
                            </button>
                          </div>
                        </div>

                        {/* Poem Text with Kimariji highlight */}
                        <div className="space-y-2">
                          <div className="text-xs text-[var(--wa-ink-muted)] font-medium">
                            {poem.author}
                          </div>
                          <div className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)] leading-snug">
                            <div>
                              <span className="text-[var(--wa-season-accent)] border-b-2 border-[var(--wa-season-accent)]/40 pb-0.5">
                                {poem.kamiNoKu.slice(0, poem.kimariji.length)}
                              </span>
                              {poem.kamiNoKu.slice(poem.kimariji.length)}
                            </div>
                            <div
                              className={`mt-1 transition-all ${
                                redSheetMode && !isRevealed
                                  ? 'blur-xs select-none opacity-40 bg-[var(--wa-surface-alt)] p-1 rounded cursor-pointer'
                                  : 'text-[var(--wa-ink)]/85'
                              }`}
                              onClick={() => redSheetMode && toggleCardReveal(poem.id)}
                            >
                              {poem.shimoNoKu}
                            </div>
                          </div>
                        </div>

                        {/* Detailed Mode: Modern translation & morpheme preview */}
                        {densityMode === 'detailed' && (
                          <div className="pt-2 border-t border-[var(--wa-border-subtle)] space-y-2">
                            <p
                              className={`text-xs text-[var(--wa-ink-muted)] leading-relaxed ${
                                redSheetMode && !isRevealed
                                  ? 'blur-xs select-none opacity-40 bg-[var(--wa-surface-alt)] p-1 rounded cursor-pointer'
                                  : ''
                              }`}
                              onClick={() => redSheetMode && toggleCardReveal(poem.id)}
                            >
                              {poem.modernTranslation}
                            </p>

                            <div className="flex flex-wrap gap-1.5 pt-1 text-[10.5px] text-[var(--wa-ink-muted)]">
                              {poem.tokens.slice(0, 4).map((tk, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 rounded-md bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)]"
                                >
                                  {tk.surface}
                                  <span className="text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] ml-1">
                                    {tk.pos}
                                  </span>
                                </span>
                              ))}
                              {poem.tokens.length > 4 && (
                                <span className="px-1 py-0.5 text-[var(--wa-ink-muted)]">他</span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Card Footer */}
                      <div className="mt-4 pt-2.5 border-t border-[var(--wa-border-subtle)] flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => speakText(`${poem.kamiNoKu}、${poem.shimoNoKu}`)}
                          className="text-[var(--wa-ink-muted)] hover:text-[var(--wa-season-accent)] flex items-center gap-1 cursor-pointer"
                          title="歌を読み上げる"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span className="text-[11px]">朗読</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openDetailPoem(poem.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>品詞分解・解説</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ==================== TAB 2: TACTILE CARD DECK QUIZ ==================== */}
        {activeTab === 'quiz' && currentQuiz && (
          <div className="w-full max-w-2xl mx-auto space-y-4 flex-1 flex flex-col justify-center">
            {/* Sub-mode switch */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 p-1 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] self-center">
              {(
                [
                  { id: 'kami_to_shimo', label: '上の句 → 下の句' },
                  { id: 'poem_to_author', label: '歌 → 作者名' },
                  { id: 'author_to_poem', label: '作者名 → 歌' },
                ] as const
              ).map(m => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setQuizSubMode(m.id);
                    setQuizAnsweredId(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    quizSubMode === m.id
                      ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-xs'
                      : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <QuizStageFrame
              progressPct={
                ((quizIndex + (quizAnsweredId !== null ? 1 : 0)) / Math.max(1, quizQuestions.length)) *
                100
              }
              progressActive={quizCombo >= 2 || isQuizCorrect}
              combo={quizCombo}
              rightMeta={`${quizIndex + 1} / ${quizQuestions.length} · 正解 ${quizScore}`}
              promptTitle={quizPromptTitle}
              maxWidthClass="max-w-2xl"
              footer={
                quizAnsweredId !== null ? (
                  <div
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 animate-wa-rise ${
                      isQuizCorrect
                        ? 'bg-[#EAF8E6] dark:bg-[#192D1A] border-[#46A302]/45 text-[#1F4A04] dark:text-[#B7F4A5]'
                        : 'bg-[#FBECEF] dark:bg-[#361D22] border-[#C23B4B]/45 text-[#7D1C28] dark:text-[#FAC5CB]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        {isQuizCorrect ? (
                          <>
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            <span>正解！</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-5 h-5 shrink-0" />
                            <span>
                              正解：
                              {quizSubMode === 'poem_to_author'
                                ? currentQuiz.target.author
                                : quizSubMode === 'author_to_poem'
                                ? `${currentQuiz.target.kamiNoKu} ${currentQuiz.target.shimoNoKu}`
                                : currentQuiz.target.shimoNoKu}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openDetailPoem(currentQuiz.target.id)}
                        className="text-xs font-bold underline underline-offset-4 cursor-pointer flex items-center gap-1"
                      >
                        <span>品詞分解を見る</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-xs text-[var(--wa-ink)] bg-[var(--wa-surface)]/90 p-3 rounded-xl border border-[var(--wa-border)] space-y-1">
                      <div className="font-semibold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                        決まり字「{currentQuiz.target.kimariji}」 · 作者：{currentQuiz.target.author}
                      </div>
                      <div className="text-[var(--wa-ink-muted)] leading-relaxed">
                        訳：{currentQuiz.target.modernTranslation}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleNextQuiz}
                      className={`w-full min-h-[48px] text-sm cursor-pointer wa-tactile-cta ${
                        isQuizCorrect ? 'wa-tactile-cta--green' : 'wa-tactile-cta--enji'
                      }`}
                    >
                      {quizIndex + 1 < quizQuestions.length ? '次の問題へ進む' : '新しい10問を始める'}
                    </button>
                  </div>
                ) : undefined
              }
            >
              {/* Stacked Card Deck */}
              <div className="wa-deck-stack">
                <div
                  key={`${quizIndex}-${quizSubMode}-${quizSeed}`}
                  className={`wa-deck-card wa-deck-card--enter p-5 sm:p-7 text-center space-y-3 relative ${
                    quizAnsweredId !== null
                      ? isQuizCorrect
                        ? 'wa-deck-card--correct'
                        : 'wa-deck-card--wrong'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={handleSpeakCurrentQuiz}
                    className="absolute right-3.5 top-3.5 p-2 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-season-accent)] cursor-pointer"
                    title="音声を再生"
                    aria-label="読み上げ音声"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>

                  <div className="text-[11px] font-mono text-[var(--wa-ink-muted)]">
                    第{currentQuiz.target.id}首 · {currentQuiz.target.seasonTag}
                  </div>

                  {quizSubMode === 'kami_to_shimo' && (
                    <>
                      <div className="text-xs text-[var(--wa-ink-muted)]">{currentQuiz.target.author}</div>
                      <div className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)] leading-relaxed">
                        <span className="text-[var(--wa-season-accent)] underline underline-offset-4">
                          {currentQuiz.target.kamiNoKu.slice(0, currentQuiz.target.kimariji.length)}
                        </span>
                        {currentQuiz.target.kamiNoKu.slice(currentQuiz.target.kimariji.length)}
                      </div>
                    </>
                  )}

                  {quizSubMode === 'poem_to_author' && (
                    <div className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)] leading-relaxed">
                      {currentQuiz.target.kamiNoKu}
                      <br />
                      {currentQuiz.target.shimoNoKu}
                    </div>
                  )}

                  {quizSubMode === 'author_to_poem' && (
                    <div className="font-mincho text-2xl sm:text-3xl font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                      {currentQuiz.target.author}
                    </div>
                  )}
                </div>
              </div>

              {/* 4 Tactile Choices */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuiz.options.map(opt => {
                  const chosen = quizAnsweredId === opt.id;
                  const isCorrect = opt.id === currentQuiz.target.id;
                  let choiceMod = '';
                  if (quizAnsweredId !== null) {
                    if (isCorrect) choiceMod = 'wa-tactile-choice--correct';
                    else if (chosen) choiceMod = 'wa-tactile-choice--wrong';
                    else choiceMod = 'wa-tactile-choice--dim';
                  }

                  let label = opt.shimoNoKu;
                  if (quizSubMode === 'poem_to_author') {
                    label = opt.author;
                  } else if (quizSubMode === 'author_to_poem') {
                    label = `${opt.kamiNoKu} ${opt.shimoNoKu}`;
                  }

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={quizAnsweredId !== null}
                      onClick={() => handleAnswerQuiz(opt.id)}
                      className={`wa-tactile-choice min-h-[68px] p-4 text-left font-mincho text-sm sm:text-base font-bold cursor-pointer flex items-center justify-between gap-2 ${choiceMod}`}
                    >
                      <span>{label}</span>
                      {quizAnsweredId !== null && isCorrect && (
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                      )}
                      {quizAnsweredId !== null && chosen && !isCorrect && (
                        <XCircle className="w-5 h-5 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </QuizStageFrame>
          </div>
        )}

        {/* ==================== TAB 3: PLAYABLE KARUTA GAME ==================== */}
        {activeTab === 'game' && (
          <div className="max-w-5xl w-full mx-auto space-y-5 animate-wa-rise">
            {/* Setup Stage */}
            {gameStage === 'setup' && (
              <div className="rounded-3xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-5 sm:p-8 space-y-6 shadow-sm">
                <div className="text-center space-y-2">
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                    競技かるた · 取り札ゲーム
                  </div>
                  <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[var(--wa-ink)]">
                    百人一首 対戦設定
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--wa-ink-muted)] max-w-lg mx-auto">
                    読み上げられる上の句を聞き、場に並んだ下の句の取り札を素早く選びます。
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Preset Count Selection */}
                  <div className="p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-3">
                    <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center gap-1.5">
                      <Bookmark className="w-4 h-4" />
                      <span>並べる札の枚数</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      {[
                        { count: 8 as KarutaPresetCount, label: '8札（入門・短時間）' },
                        { count: 15 as KarutaPresetCount, label: '15札（標準）' },
                        { count: 25 as KarutaPresetCount, label: '25札（じっくり）' },
                        { count: 7 as KarutaPresetCount, label: '7札（1字決まり）' },
                      ].map(item => (
                        <button
                          key={item.count}
                          type="button"
                          onClick={() => setGamePresetCount(item.count)}
                          className={`wa-tactile-choice p-3 text-left font-bold cursor-pointer ${
                            gamePresetCount === item.count ? 'wa-tactile-choice--selected' : ''
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Opponent Selection */}
                  <div className="p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-3">
                    <div className="text-xs font-bold text-[#3F6351] dark:text-[#86CE9F] flex items-center gap-1.5">
                      <User className="w-4 h-4" />
                      <span>対戦相手（CPUの反応速度）</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      {[
                        { id: 'solo' as KarutaDifficulty, label: 'ひとり練習（計測）' },
                        { id: 'cpu_easy' as KarutaDifficulty, label: 'CPU 初級（約7秒）' },
                        { id: 'cpu_normal' as KarutaDifficulty, label: 'CPU 標準（約4秒）' },
                        { id: 'cpu_master' as KarutaDifficulty, label: 'CPU 上級（1〜2秒）' },
                      ].map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setGameDifficulty(item.id)}
                          className={`wa-tactile-choice p-3 text-left font-bold cursor-pointer ${
                            gameDifficulty === item.id ? 'wa-tactile-choice--selected' : ''
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Speech synthesis toggle */}
                <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[var(--wa-season-accent)]" />
                    <span className="font-bold text-[var(--wa-ink)]">音声の自動読み上げ</span>
                    <span className="text-[var(--wa-ink-muted)] hidden sm:inline">
                      （出題時に上の句を自動で読み上げます）
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoVoiceReader(v => !v)}
                    className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer transition-colors ${
                      autoVoiceReader
                        ? 'bg-[#3F6351] border-[#3F6351] text-[#FDFBF6]'
                        : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                    }`}
                  >
                    {autoVoiceReader ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="wa-tactile-cta wa-tactile-cta--enji min-h-[52px] px-8 py-3 font-mincho text-base sm:text-lg cursor-pointer inline-flex items-center justify-center gap-2"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>対戦を始める</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Playing Stage (Arena) */}
            {gameStage === 'playing' && currentPoem && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="text-xs font-bold px-3 py-1 rounded-xl bg-[#3F6351] text-[#FDFBF6] tabular-nums">
                      あなた: {playerTakenIds.length}札
                    </div>
                    {gameDifficulty !== 'solo' && (
                      <div className="text-xs font-bold px-3 py-1 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] tabular-nums">
                        相手CPU: {cpuTakenIds.length}札
                      </div>
                    )}
                    <div className="text-xs font-mono tabular-nums text-[var(--wa-ink-muted)]">
                      残り {boardCards.length}札（第 {currentPoemIndex + 1} / {gameDeck.length}首）
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {otetsukiCount > 0 && (
                      <span className="text-xs text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] font-semibold tabular-nums">
                        お手つき {otetsukiCount}回
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setGameStage('setup')}
                      className="px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-xs font-semibold text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)] cursor-pointer"
                    >
                      設定に戻る
                    </button>
                  </div>
                </div>

                {/* Reciter Card */}
                <div className="p-5 sm:p-6 rounded-2xl bg-[#241B1A] text-[#F6EFE6] shadow-lg text-center relative overflow-hidden border-2 border-[#C2A477]/65">
                  {isPenaltyActive && (
                    <div className="absolute inset-0 bg-[#873E46]/92 backdrop-blur-xs flex items-center justify-center text-sm font-bold text-[#FDFBF6] z-20">
                      お手つきです。少しお待ちください…
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#D8CAC1] pb-2 border-b border-[#C2A477]/35">
                    <span className="font-mono">読み札 · 第{currentPoem.id}首</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#E6C896] font-bold">
                        決まり字: {currentPoem.kimariji}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(currentPoem.kamiNoKu)}
                        className="p-1.5 rounded-lg bg-[#382C2A] hover:bg-[#493A38] text-[#F6EFE6] cursor-pointer"
                        title="もう一度読み上げる"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="my-4 font-mincho text-xl sm:text-3xl font-bold leading-relaxed tracking-wider">
                    <span className="text-[#E6C896] underline underline-offset-8">
                      {currentPoem.kamiNoKu.slice(0, currentPoem.kimariji.length)}
                    </span>
                    {currentPoem.kamiNoKu.slice(currentPoem.kimariji.length)}
                  </div>

                  <div className="text-xs text-[#C7B8B0]">
                    対応する下の句の札をタップしてください
                  </div>
                </div>

                {/* Tatami Mat Field */}
                <div className="p-4 sm:p-6 rounded-3xl bg-[#3F5648] dark:bg-[#233329] border-4 border-[#2C3E33] shadow-inner space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#DCE8DF] px-1 font-semibold">
                    <span>下の句の取り札</span>
                    <span className="font-mono tabular-nums">{boardCards.length}枚</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {boardCards.map(card => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handlePlayerTapCard(card)}
                        className="wa-tactile-choice min-h-[108px] p-3 flex flex-col justify-between text-left group cursor-pointer"
                      >
                        <div className="text-[10px] font-mono text-[var(--wa-season-accent)] self-end tabular-nums">
                          #{card.id}
                        </div>
                        <div className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)] leading-snug group-hover:text-[var(--wa-season-accent)] my-auto">
                          {card.shimoNoKu}
                        </div>
                        <div className="text-[10px] text-[var(--wa-ink-muted)] truncate">
                          {card.author}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Finished Stage */}
            {gameStage === 'finished' && (
              <div className="rounded-3xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-6 sm:p-8 space-y-6 text-center shadow-sm">
                <div className="space-y-3">
                  <div className="w-16 h-16 rounded-full bg-[var(--wa-season-soft)] border border-[var(--wa-season-accent)]/35 flex items-center justify-center mx-auto text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                    <Trophy className="w-8 h-8" />
                  </div>

                  <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[var(--wa-ink)]">
                    対戦終了
                  </h2>

                  <div className="text-base sm:text-lg font-bold">
                    {gameDifficulty === 'solo' ? (
                      <span className="text-[#3F6351] dark:text-[#86CE9F]">
                        全{playerTakenIds.length}札を取りきりました
                      </span>
                    ) : playerTakenIds.length > cpuTakenIds.length ? (
                      <span className="text-[#3F6351] dark:text-[#86CE9F]">
                        おめでとうございます！あなたの勝ちです
                      </span>
                    ) : playerTakenIds.length < cpuTakenIds.length ? (
                      <span className="text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                        惜しい！相手CPUの勝ちです
                      </span>
                    ) : (
                      <span className="text-[var(--wa-ink)]">引き分けでした</span>
                    )}
                  </div>
                </div>

                {/* Match Stats */}
                <div className="max-w-md mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="p-3 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                    <div className="text-[var(--wa-ink-muted)]">あなた</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[#3F6351] dark:text-[#86CE9F] mt-0.5">
                      {playerTakenIds.length}札
                    </div>
                  </div>
                  {gameDifficulty !== 'solo' && (
                    <div className="p-3 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                      <div className="text-[var(--wa-ink-muted)]">相手CPU</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-[var(--wa-season-accent)] mt-0.5">
                        {cpuTakenIds.length}札
                      </div>
                    </div>
                  )}
                  <div className="p-3 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                    <div className="text-[var(--wa-ink-muted)]">タイム</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[var(--wa-ink)] mt-0.5">
                      {matchTotalTime}秒
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                    <div className="text-[var(--wa-ink-muted)]">お手つき</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-[var(--wa-season-accent)] mt-0.5">
                      {otetsukiCount}回
                    </div>
                  </div>
                </div>

                {/* Match Review */}
                <div className="text-left space-y-2.5 pt-4 border-t border-[var(--wa-border-subtle)]">
                  <h3 className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    <span>今回出題された歌の復習</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {gameDeck.map(poem => {
                      const takenByPlayer = playerTakenIds.includes(poem.id);
                      return (
                        <div
                          key={poem.id}
                          className="p-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--wa-ink)] truncate">
                              第{poem.id}首 · {poem.kamiNoKu}
                            </div>
                            <div className="text-[11px] text-[var(--wa-ink-muted)] truncate">
                              {poem.shimoNoKu}（{poem.author}）
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                takenByPlayer
                                  ? 'bg-[#EEF3EF] dark:bg-[#192D1A] text-[#3F6351] dark:text-[#86CE9F]'
                                  : 'bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                              }`}
                            >
                              {takenByPlayer ? '取得' : 'CPU'}
                            </span>
                            <button
                              type="button"
                              onClick={() => openDetailPoem(poem.id)}
                              className="text-xs text-[var(--wa-season-accent)] font-bold hover:underline cursor-pointer"
                            >
                              詳細
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="wa-tactile-cta wa-tactile-cta--enji min-h-[46px] px-6 py-2.5 text-xs sm:text-sm cursor-pointer"
                  >
                    もう一度対戦する
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameStage('setup')}
                    className="min-h-[46px] px-6 py-2.5 rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-ink)] font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    設定を変更する
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* CSV Export / Import Modal */}
      {isCsvModalOpen && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-[#1A1614]/65 backdrop-blur-xs animate-wa-backdrop-fade"
          onClick={() => setIsCsvModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-3xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] p-5 sm:p-7 space-y-4 max-h-[90dvh] overflow-y-auto relative shadow-2xl animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--wa-border-subtle)]">
              <div className="flex items-center gap-2">
                <Download className="w-5 h-5 text-[var(--wa-season-accent)]" />
                <h3 className="font-mincho font-bold text-base sm:text-lg text-[var(--wa-ink)]">
                  百人一首 CSV管理
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCsvModalOpen(false)}
                className="p-1.5 rounded-xl text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)] hover:bg-[var(--wa-surface-alt)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="p-3.5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-2">
                <div className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                  CSVエクスポート
                </div>
                <p className="text-[var(--wa-ink-muted)] leading-relaxed">
                  現在登録されている{allPoems.length}
                  首のデータをGoogleスプレッドシート互換のCSV形式でダウンロードします。
                </p>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-4 py-2 rounded-xl bg-[#3F6351] hover:bg-[#314E40] text-[#FDFBF6] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>CSVファイルをダウンロード</span>
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-2">
                <div className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                  CSVインポート（読み込み）
                </div>
                <p className="text-[var(--wa-ink-muted)] leading-relaxed">
                  CSVファイルを選択するか、下のテキスト枠にCSVデータを貼り付けて取り込みます。
                </p>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="block w-full text-xs text-[var(--wa-ink-muted)] file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[var(--wa-surface)] file:text-[var(--wa-ink)] cursor-pointer"
                />
                <textarea
                  value={csvPasteText}
                  onChange={e => setCsvPasteText(e.target.value)}
                  placeholder="CSVのヘッダーおよび行データを貼り付け..."
                  rows={4}
                  className="w-full p-2.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-xs font-mono text-[var(--wa-ink)] focus:outline-none focus:border-[var(--wa-season-accent)]"
                />
                <button
                  type="button"
                  onClick={handleImportCsv}
                  className="px-4 py-2 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>このCSVを取り込む</span>
                </button>
              </div>

              {csvFeedback && (
                <div className="p-3 rounded-xl bg-[#EEF3EF] dark:bg-[#192D1A] border border-[#3F6351]/50 text-[#3F6351] dark:text-[#86CE9F] font-bold text-center">
                  {csvFeedback}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Full Poem Detail Fullscreen Window */}
      {detailPoem && (() => {
        const isMastered = progress.masteredIds.includes(detailPoem.id);
        const isFavorite = progress.favoriteIds.includes(detailPoem.id);

        const cleanKami = detailPoem.kamiNoKu.replace(/\s+/g, '');
        let accLen = 0;
        let splitIdx = Math.ceil(detailPoem.tokens.length * 0.6);
        let bestDiff = Infinity;
        detailPoem.tokens.forEach((tk, idx) => {
          accLen += tk.surface.replace(/\s+/g, '').length;
          const diff = Math.abs(accLen - cleanKami.length);
          if (diff <= bestDiff) {
            bestDiff = diff;
            splitIdx = idx + 1;
          }
        });
        const indexedTokens = detailPoem.tokens.map((tk, idx) => ({ tk, idx }));
        const kamiTokens = indexedTokens.slice(0, splitIdx);
        const shimoTokens = indexedTokens.slice(splitIdx);

        const getPosAccentStyle = (pos: string) => {
          if (pos.includes('助動')) {
            return {
              bar: 'bg-[var(--wa-season-accent)]',
              badge:
                'bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] border-[var(--wa-season-accent)]/35',
            };
          }
          if (pos.includes('助')) {
            return {
              bar: 'bg-[#5D6B7A]',
              badge:
                'bg-[#F1F3F6] dark:bg-[#1D252E] text-[#4C5C6C] dark:text-[#B5C4D4] border-[#5D6B7A]/35',
            };
          }
          if (pos.includes('動') || pos.includes('形')) {
            return {
              bar: 'bg-[#A86D3A]',
              badge:
                'bg-[#FAF2E6] dark:bg-[#2F2519] text-[#8C5B32] dark:text-[#E8BA78] border-[#A86D3A]/35',
            };
          }
          return {
            bar: 'bg-[#3F6351]',
            badge:
              'bg-[#EEF3EF] dark:bg-[#192D1A] text-[#3F6351] dark:text-[#86CE9F] border-[#3F6351]/35',
          };
        };

        const renderRuledColumn = (
          label: string,
          subLabel: string,
          rows: Array<{ tk: HyakuninMorpheme; idx: number }>
        ) => (
          <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 bg-[var(--wa-surface-alt)] border-b border-[var(--wa-border-subtle)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mincho font-bold text-sm text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                  {label}
                </span>
                <span className="text-[11px] text-[var(--wa-ink-muted)]">{subLabel}</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[var(--wa-ink-muted)]">
                {rows.length}語
              </span>
            </div>

            <div className="grid grid-cols-[88px_125px_1fr] sm:grid-cols-[106px_165px_1fr] bg-[var(--wa-surface-elevated)]/60 border-b border-[var(--wa-border)] text-[10px] sm:text-[11px] font-bold">
              <div className="px-3 py-1.5 text-[var(--wa-ink)]">単語</div>
              <div className="px-3 py-1.5 text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] border-l border-[var(--wa-border)]">
                品詞・活用
              </div>
              <div className="px-3 py-1.5 text-[#3F6351] dark:text-[#86CE9F] border-l border-[var(--wa-border)]">
                意味・働き
              </div>
            </div>

            <div className="divide-y divide-[var(--wa-border-subtle)]">
              {rows.map(({ tk, idx }) => {
                const isRevealed = revealedTokens.has(idx);
                const posStyle = getPosAccentStyle(tk.pos);
                const hasConj = Boolean(tk.conjType || tk.conjForm);

                return (
                  <div
                    key={idx}
                    className="grid grid-cols-[88px_125px_1fr] sm:grid-cols-[106px_165px_1fr] items-stretch hover:bg-[var(--wa-surface-alt)]/50 transition-colors"
                  >
                    <div className="relative px-3 py-3 flex items-center gap-2">
                      <span className={`w-1 self-stretch rounded-full shrink-0 ${posStyle.bar}`} />
                      <span className="font-mincho text-lg sm:text-xl font-bold text-[var(--wa-ink)] leading-snug break-all">
                        {tk.surface}
                      </span>
                    </div>

                    <div className="border-l border-[var(--wa-border-subtle)] bg-[var(--wa-season-soft)]/45 dark:bg-[#2B1D1B] px-2.5 py-2.5 flex flex-col justify-center gap-1">
                      <span
                        className={`self-start px-1.5 py-0.5 rounded border text-[11px] font-bold leading-tight ${posStyle.badge}`}
                      >
                        {tk.pos}
                      </span>
                      {hasConj && (
                        <div className="text-[11px] leading-snug text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] font-medium space-y-0.5">
                          {tk.conjType && <div>活用：{tk.conjType}</div>}
                          {tk.conjForm && <div className="font-bold">形：{tk.conjForm}</div>}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleTokenPeek(idx)}
                      className="border-l border-[var(--wa-border-subtle)] bg-[var(--wa-surface-alt)]/35 px-3 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span
                        className={`text-xs sm:text-sm font-medium text-[var(--wa-ink)] leading-relaxed transition-all ${
                          redSheetMode && !isRevealed ? 'blur-xs select-none opacity-35' : ''
                        }`}
                      >
                        {tk.meaning}
                      </span>
                      {redSheetMode && !isRevealed && (
                        <span className="text-[10px] font-bold text-[var(--wa-season-accent)] shrink-0">
                          表示
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );

        return createPortal(
          <div className="fixed inset-0 z-[100] w-screen h-[100dvh] bg-[var(--wa-canvas-bg)] text-[var(--wa-ink)] flex flex-col overflow-hidden animate-wa-page-slide">
            <header className="shrink-0 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/95 px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setDetailPoemId(null)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>一覧へ</span>
                </button>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] text-sm">
                    第{detailPoem.id}首
                  </span>
                  <span className="font-sans font-bold text-[var(--wa-ink)]">
                    決まり字「{detailPoem.kimariji}」
                  </span>
                  <span className="font-sans font-bold text-[var(--wa-ink-muted)]">
                    · {detailPoem.seasonTag}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => speakText(`${detailPoem.kamiNoKu}、${detailPoem.shimoNoKu}`)}
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1 cursor-pointer"
                  title="朗読を聞く"
                >
                  <Volume2 className="w-4 h-4 text-[var(--wa-season-accent)]" />
                  <span className="hidden sm:inline">朗読</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRedSheetMode(r => !r);
                    setRevealedTokens(new Set());
                  }}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    redSheetMode
                      ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                      : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                  }`}
                >
                  {redSheetMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">赤シート</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleFavorite(detailPoem.id)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                    isFavorite
                      ? 'bg-[#FAF2E6] dark:bg-[#2F2519] border-[#A86D3A]/50 text-[#A86D3A] dark:text-[#E8BA78]'
                      : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[#A86D3A]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                  <span className="hidden md:inline">お気に入り</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleToggleMastered(detailPoem.id)}
                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border transition-colors ${
                    isMastered
                      ? 'bg-[#EEF3EF] dark:bg-[#192D1A] border-[#3F6351]/50 text-[#3F6351] dark:text-[#86CE9F]'
                      : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[#3F6351]'
                  }`}
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 ${isMastered ? 'fill-current' : ''}`} />
                  <span className="hidden sm:inline">{isMastered ? '習得済み' : '習得にする'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailPoemId(null)}
                  className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-[var(--wa-surface-alt)] flex items-center justify-center cursor-pointer text-[var(--wa-ink-muted)]"
                  aria-label="閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 sm:py-7">
              <div className="max-w-6xl mx-auto space-y-6 pb-10">
                <div className="p-5 sm:p-6 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)] space-y-2 text-center">
                  <div className="text-xs text-[var(--wa-ink-muted)] font-medium">{detailPoem.author}</div>
                  <div className="font-mincho text-xl sm:text-3xl font-bold text-[var(--wa-ink)] tracking-wider leading-relaxed">
                    <span className="text-[var(--wa-season-accent)] underline underline-offset-4">
                      {detailPoem.kamiNoKu}
                    </span>
                    <span className="mx-2 text-[var(--wa-ink-muted)]">／</span>
                    <span>{detailPoem.shimoNoKu}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-mono text-[var(--wa-ink-muted)]">
                    {detailPoem.reading}
                  </div>
                </div>

                {/* 品詞分解 */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>単語ごとの品詞分解・意味（全{detailPoem.tokens.length}語）</span>
                    </h4>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-[11px] text-[var(--wa-ink-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#A86D3A]" />用言
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[var(--wa-season-accent)]" />助動詞
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#5D6B7A]" />助詞
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#3F6351]" />体言・他
                        </span>
                      </div>

                      <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[11px]">
                        <button
                          type="button"
                          onClick={() => setBreakdownViewMode('ruled')}
                          className={`px-2.5 py-1 rounded-lg cursor-pointer font-semibold ${
                            breakdownViewMode === 'ruled'
                              ? 'bg-[var(--wa-surface)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                              : 'text-[var(--wa-ink-muted)]'
                          }`}
                        >
                          分解表
                        </button>
                        <button
                          type="button"
                          onClick={() => setBreakdownViewMode('vertical')}
                          className={`px-2.5 py-1 rounded-lg cursor-pointer font-semibold ${
                            breakdownViewMode === 'vertical'
                              ? 'bg-[var(--wa-surface)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                              : 'text-[var(--wa-ink-muted)]'
                          }`}
                        >
                          縦書き短冊
                        </button>
                      </div>
                    </div>
                  </div>

                  {breakdownViewMode === 'ruled' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                      {renderRuledColumn('上の句', detailPoem.kamiNoKu, kamiTokens)}
                      {renderRuledColumn('下の句', detailPoem.shimoNoKu, shimoTokens)}
                    </div>
                  ) : (
                    <div className="p-4 sm:p-6 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)] overflow-x-auto">
                      <div
                        className="flex flex-row-reverse items-stretch justify-start gap-2.5 min-w-max py-2 px-1"
                        style={{ writingMode: 'horizontal-tb' }}
                      >
                        {detailPoem.tokens.map((tk, idx) => {
                          const isRevealed = revealedTokens.has(idx);
                          return (
                            <div
                              key={idx}
                              className="flex flex-col items-center justify-between w-16 sm:w-20 border-r border-[var(--wa-border)] pr-2.5 pl-1 shrink-0"
                            >
                              <div
                                className="min-h-[84px] text-center font-mincho text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] leading-snug pb-2 border-b-2 border-[var(--wa-season-accent)]/45 w-full flex flex-col items-center justify-end gap-0.5"
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                <span>{tk.pos}</span>
                                {tk.conjType && (
                                  <span className="text-[10.5px] text-[var(--wa-season-accent)]">
                                    {tk.conjType}
                                  </span>
                                )}
                                {tk.conjForm && <span className="text-[10.5px] font-extrabold">{tk.conjForm}</span>}
                              </div>

                              <div
                                className="font-mincho text-2xl font-bold text-[var(--wa-ink)] my-4 leading-none tracking-widest"
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                {tk.surface}
                              </div>

                              <button
                                type="button"
                                onClick={() => toggleTokenPeek(idx)}
                                className={`min-h-[84px] text-center font-mincho text-xs font-bold text-[#3F6351] dark:text-[#86CE9F] leading-snug pt-2 border-t-2 border-[#3F6351]/45 w-full flex flex-col items-center justify-start cursor-pointer ${
                                  redSheetMode && !isRevealed ? 'blur-xs opacity-40' : ''
                                }`}
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                <span>{tk.meaning}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Commentary & Rhetorical Devices */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                  <div className="p-5 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)] space-y-2">
                    <div className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center gap-1.5 text-xs">
                      <Bookmark className="w-4 h-4" />
                      <span>現代語訳・鑑賞</span>
                    </div>
                    <p className="text-sm sm:text-base text-[var(--wa-ink)] font-mincho leading-relaxed">
                      {detailPoem.modernTranslation}
                    </p>
                    {detailPoem.commentary && (
                      <div className="pt-2.5 border-t border-[var(--wa-border-subtle)] text-xs sm:text-sm text-[var(--wa-ink-muted)] leading-relaxed">
                        <span className="font-bold text-[var(--wa-ink)]">鑑賞・背景：</span>
                        {detailPoem.commentary}
                      </div>
                    )}
                  </div>

                  <div className="p-5 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)] space-y-2">
                    <div className="font-bold text-[#3F6351] dark:text-[#86CE9F] flex items-center gap-1.5 text-xs">
                      <Sparkles className="w-4 h-4" />
                      <span>修辞法・表現技法</span>
                    </div>
                    {detailPoem.rhetoricalDevices && detailPoem.rhetoricalDevices.length > 0 ? (
                      <ul className="space-y-1.5 pt-1">
                        {detailPoem.rhetoricalDevices.map((dev, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 text-xs sm:text-sm text-[var(--wa-ink)] leading-relaxed"
                          >
                            <Bookmark className="w-3.5 h-3.5 text-[#3F6351] dark:text-[#86CE9F] shrink-0 mt-1" />
                            <span>{dev}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[var(--wa-ink-muted)] text-xs sm:text-sm pt-1">
                        素直な心情をそのまま詠みあげた平明な歌です。
                      </p>
                    )}
                  </div>
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-[var(--wa-border)]">
                  <button
                    type="button"
                    onClick={handlePrevModalPoem}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-alt)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>前の首へ</span>
                  </button>
                  <span className="font-mono tabular-nums text-xs text-[var(--wa-ink-muted)]">
                    第{detailPoem.id}首 / 全{filteredPoems.length > 0 ? filteredPoems.length : allPoems.length}首
                  </span>
                  <button
                    type="button"
                    onClick={handleNextModalPoem}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-alt)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>次の首へ</span>
                    <ChevronRight className="w-4 h-4" />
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
        kind="hyakunin"
        filteredPoems={filteredPoems}
        allPoems={allPoems}
        filterSummary={
          hasActiveFilters
            ? `絞り込み中（${filteredPoems.length}首）`
            : `全${allPoems.length}首`
        }
      />
    </div>
  );
};
