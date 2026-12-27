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
  Clock,
  Download,
  Eye,
  EyeOff,
  Filter,
  Grid3x3,
  HelpCircle,
  LayoutGrid,
  List,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
  XCircle,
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
import { playCardFlipSound, playQuizBubuuSound, playQuizPinponSound } from '../utils/audio';

interface HyakuninIsshuScreenProps {
  onBackToHome: () => void;
  onOpenWordbook: () => void;
  onOpenKanbun?: () => void;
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
type QuizSubMode = 'kami_to_shimo' | 'poem_to_author' | 'author_to_poem';
type KarutaDifficulty = 'solo' | 'cpu_easy' | 'cpu_normal' | 'cpu_master';
type KarutaPresetCount = 8 | 15 | 25 | 7 | 100;

const DENSITY_STORAGE_KEY = 'kobuntimer_hyakunin_density_v1';

function formatPosGrammar(tk: HyakuninMorpheme): string {
  const parts = [tk.pos];
  if (tk.conjType) parts.push(tk.conjType);
  if (tk.conjForm) parts.push(tk.conjForm);
  return parts.join('・');
}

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
  soundEnabled = true,
  soundVolume = 0.7,
  poems,
  onSyncHyakunin,
  isSyncingHyakunin = false,
  hasSheetUrl = false,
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'mastered' | 'unmastered' | 'favorite'>(
    'all'
  );
  const [redSheetMode, setRedSheetMode] = useState(false);
  const [revealedCardIds, setRevealedCardIds] = useState<Set<number>>(new Set());
  const [revealedTokens, setRevealedTokens] = useState<Set<number>>(new Set());
  const [detailPoemId, setDetailPoemId] = useState<number | null>(null);
  const [breakdownViewMode, setBreakdownViewMode] = useState<'ruled' | 'vertical'>('ruled');
  const [progress, setProgress] = useState<HyakuninProgress>(() => loadHyakuninProgress());

  // CSV Modal State
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvPasteText, setCsvPasteText] = useState('');
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);

  // Quiz state (3出題形式: 上の句→下の句, 歌→作者名, 作者名→歌)
  const [quizSubMode, setQuizSubMode] = useState<QuizSubMode>('kami_to_shimo');
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizAnsweredId, setQuizAnsweredId] = useState<number | null>(null);
  const [quizSeed, setQuizSeed] = useState(1);

  // Playable Karuta Game State ("普通に百人一首として遊べる機能")
  const [gameStage, setGameStage] = useState<'setup' | 'playing' | 'finished'>('setup');
  const [gameDifficulty, setGameDifficulty] = useState<KarutaDifficulty>('cpu_normal');
  const [gamePresetCount, setGamePresetCount] = useState<KarutaPresetCount>(15);
  const [autoVoiceReader, setAutoVoiceReader] = useState(true);

  // Live match state
  const [gameDeck, setGameDeck] = useState<HyakuninPoem[]>([]);
  const [currentPoemIndex, setCurrentPoemIndex] = useState(0);
  const [boardCards, setBoardCards] = useState<HyakuninPoem[]>([]);
  const [playerTakenIds, setPlayerTakenIds] = useState<number[]>([]);
  const [cpuTakenIds, setCpuTakenIds] = useState<number[]>([]);
  const [otetsukiCount, setOtetsukiCount] = useState(0);
  const [penaltyUntil, setPenaltyUntil] = useState<number>(0);
  const [matchStartTime, setMatchStartTime] = useState<number>(0);
  const [matchTotalTime, setMatchTotalTime] = useState<number>(0);
  const [lastTakeStatus, setLastTakeStatus] = useState<'player' | 'cpu' | 'otetsuki' | null>(null);
  const [takeTimes, setTakeTimes] = useState<number[]>([]);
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
  }, [allPoems, searchQuery, seasonFilter, kimarijiFilter, statusFilter, progress]);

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
    if (!detailPoem || filteredPoems.length === 0) return;
    const idx = filteredPoems.findIndex(p => p.id === detailPoem.id);
    const prevIdx = idx > 0 ? idx - 1 : filteredPoems.length - 1;
    openDetailPoem(filteredPoems[prevIdx].id);
  };

  const handleNextModalPoem = () => {
    if (!detailPoem || filteredPoems.length === 0) return;
    const idx = filteredPoems.findIndex(p => p.id === detailPoem.id);
    const nextIdx = idx >= 0 && idx < filteredPoems.length - 1 ? idx + 1 : 0;
    openDetailPoem(filteredPoems[nextIdx].id);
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
      if (soundEnabled) playQuizPinponSound(soundVolume);
    } else {
      if (soundEnabled) playQuizBubuuSound(soundVolume);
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
      setQuizAnsweredId(null);
    }
  };

  // Speak current question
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
      // 1-character kimariji poems: むすめふさほせ
      selected = allPoems.filter(p => p.kimariji.length === 1);
    } else if (gamePresetCount === 100) {
      selected = [...allPoems];
    } else {
      // Random slice of poems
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
    setLastTakeStatus(null);
    setTakeTimes([]);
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

  // CPU Opponent take-timer calculation
  useEffect(() => {
    if (gameStage !== 'playing' || !currentPoem || gameDifficulty === 'solo') {
      if (cpuTimerRef.current) {
        window.clearTimeout(cpuTimerRef.current);
        cpuTimerRef.current = null;
      }
      return;
    }

    // Reaction time based on difficulty and kimariji length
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
      // CPU takes the card if it's still on the board!
      if (soundEnabled) playCardFlipSound(soundVolume * 0.8);
      setCpuTakenIds(prev => [...prev, currentPoem.id]);
      setBoardCards(prev => prev.filter(c => c.id !== currentPoem.id));
      setLastTakeStatus('cpu');

      advanceToNextPoem();
    }, delay);

    return () => {
      if (cpuTimerRef.current) {
        window.clearTimeout(cpuTimerRef.current);
        cpuTimerRef.current = null;
      }
    };
  }, [gameStage, currentPoem, gameDifficulty, soundEnabled, soundVolume]);

  const advanceToNextPoem = () => {
    if (cpuTimerRef.current) {
      window.clearTimeout(cpuTimerRef.current);
      cpuTimerRef.current = null;
    }

    const nextIdx = currentPoemIndex + 1;
    if (nextIdx >= gameDeck.length) {
      // Match Finished!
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
  };

  const handlePlayerTapCard = (poem: HyakuninPoem) => {
    if (gameStage !== 'playing' || !currentPoem) return;

    // Check penalty freeze
    if (Date.now() < penaltyUntil) {
      if (soundEnabled) playQuizBubuuSound(soundVolume * 0.7);
      return;
    }

    if (poem.id === currentPoem.id) {
      // CORRECT! Player takes the card
      const reaction = (Date.now() - cardServeTimeRef.current) / 1000;
      setTakeTimes(prev => [...prev, reaction]);
      if (soundEnabled) playCardFlipSound(soundVolume);
      setPlayerTakenIds(prev => [...prev, poem.id]);
      setBoardCards(prev => prev.filter(c => c.id !== poem.id));
      setLastTakeStatus('player');
      advanceToNextPoem();
    } else {
      // WRONG! お手つき Penalty
      if (soundEnabled) playQuizBubuuSound(soundVolume);
      setOtetsukiCount(c => c + 1);
      setPenaltyUntil(Date.now() + 1800); // 1.8s penalty lock
      setLastTakeStatus('otetsuki');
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
      setCsvFeedback(`${parsed.length}首の百人一首を取り込みました！`);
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
    statusFilter !== 'all';

  const densityOptions: Array<{
    id: HyakuninDensityMode;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'detailed', label: '詳細', hint: '歌・決まり字・修辞・現代語訳を表示', icon: LayoutGrid },
    { id: 'compact', label: '標準', hint: '歌・作者・決まり字のみ簡潔表示', icon: Grid3x3 },
    { id: 'list', label: '一覧', hint: '1行形式で100首を一覧表示', icon: List },
  ];

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col select-none relative z-10 pb-20 md:pb-6 animate-wa-page-slide">
      {/* Header bar matching WordbookScreen */}
      <header className="sticky top-0 z-30 rpg-header-bar backdrop-blur-md px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg rpg-btn-wood flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">ホーム</span>
            </button>
            <SiteLogo className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <h1 className="font-mincho text-base sm:text-xl font-bold text-[#1F1B18] truncate">
                  小倉百人一首
                </h1>
                <span className="text-[11px] font-mono tabular-nums text-[#6B635B] shrink-0">
                  {progress.masteredIds.length}/{allPoems.length}習得
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Sheet sync button */}
            {onSyncHyakunin && (
              <button
                type="button"
                onClick={onSyncHyakunin}
                disabled={isSyncingHyakunin}
                title="Googleスプレッドシート・GASから百人一首を同期"
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1E3F5A] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingHyakunin ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">シート同期</span>
              </button>
            )}

            {/* CSV Export/Import button */}
            <button
              type="button"
              onClick={() => setIsCsvModalOpen(true)}
              title="百人一首のCSV入出力・管理"
              className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#5C544B] hidden sm:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV管理</span>
            </button>

            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>

            {onOpenKanbun && (
              <button
                type="button"
                onClick={onOpenKanbun}
                className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#5C544B] hidden md:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>漢文へ</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWordbook}
              className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold text-[#1E3F5A] hidden md:flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>単語図鑑</span>
            </button>

            {activeTab === 'browse' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowFilterBar(s => !s)}
                  className={`min-h-[40px] min-w-[40px] sm:min-w-0 p-2 sm:px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    showFilterBar || hasActiveFilters
                      ? 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                      : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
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
                  className={`min-h-[40px] min-w-[40px] sm:min-w-0 flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold transition-colors border cursor-pointer whitespace-nowrap ${
                    redSheetMode
                      ? 'bg-[#FDF2F0] border-[#B83B2A] text-[#B83B2A]'
                      : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                  title="赤シート（現代語訳・下の句・品詞解説を隠す）"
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
          <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-[#E5DEC9] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2">
            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-4 h-4 text-[#6B635B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="歌番号・歌詞・作者・決まり字・訳で検索..."
                className="w-full h-9 bg-[#F5F0E6] border border-[#CFC5B0] rounded-lg pl-9 pr-8 text-xs sm:text-sm text-[#1F1B18] placeholder-[#8C8378] focus:outline-none focus:border-[#1E3F5A]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#6B635B] hover:text-[#1F1B18] cursor-pointer"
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
                className="h-9 px-2.5 rounded-lg bg-[#F5F0E6] border border-[#CFC5B0] font-semibold text-[#1F1B18]"
              >
                <option value="all">全主題（{allPoems.length}首）</option>
                <option value="春">春</option>
                <option value="夏">夏</option>
                <option value="秋">秋</option>
                <option value="冬">冬</option>
                <option value="恋">恋</option>
                <option value="雑">雑・羈旅</option>
              </select>

              <select
                aria-label="決まり字の文字数"
                value={kimarijiFilter}
                onChange={e => setKimarijiFilter(e.target.value as KimarijiLenFilter)}
                className="h-9 px-2.5 rounded-lg bg-[#F5F0E6] border border-[#CFC5B0] font-semibold text-[#1F1B18]"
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
                className="h-9 px-2.5 rounded-lg bg-[#F5F0E6] border border-[#CFC5B0] font-semibold text-[#1F1B18]"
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
                    setStatusFilter('all');
                  }}
                  className="h-9 px-2.5 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#5C544B] font-medium cursor-pointer"
                >
                  解除
                </button>
              )}
            </div>
          </div>
        )}

        {/* Toolbar Strip: 3-Way Tab Switcher (図鑑 / 歌人クイズ / 競技かるた対戦) */}
        <div className="max-w-6xl mx-auto mt-2.5 pt-2.5 border-t border-[#E5DEC9] flex flex-wrap items-center justify-between text-xs text-[#5C544B] gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0]">
              <button
                type="button"
                onClick={() => setActiveTab('browse')}
                className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-bold cursor-pointer transition-colors ${
                  activeTab === 'browse'
                    ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs'
                    : 'text-[#5C544B] hover:text-[#1F1B18]'
                }`}
              >
                全{allPoems.length}首・品詞分解
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('quiz')}
                className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'quiz'
                    ? 'bg-[#B83B2A] text-[#FCF9F2] shadow-xs'
                    : 'text-[#5C544B] hover:text-[#1F1B18]'
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>歌人・和歌クイズ</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('game')}
                className={`min-h-[32px] px-3 py-1 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'game'
                    ? 'bg-[#1E3F5A] text-[#FCF9F2] shadow-xs'
                    : 'text-[#5C544B] hover:text-[#1F1B18]'
                }`}
              >
                <Swords className="w-3.5 h-3.5" />
                <span>競技かるた対戦</span>
              </button>
            </div>

            {activeTab === 'browse' && (
              <div
                className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0]"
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
            <span className="text-[#B8AFA0]" aria-hidden="true">
              ｜
            </span>
            <span className="font-mono tabular-nums text-[#6B635B]">{filteredPoems.length}首</span>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-3.5 pb-24 sm:p-6 sm:pb-24 md:pb-8 lg:p-8 space-y-4">
        {/* ==================== TAB 1: BROWSE ==================== */}
        {activeTab === 'browse' && (
          filteredPoems.length === 0 ? (
            <div className="text-center py-20 px-4 rounded-xl border border-dashed border-[#CFC5B0] bg-[#FCF9F2]">
              <h3 className="font-mincho text-lg font-bold text-[#1F1B18]">
                条件に一致する歌が見つかりませんでした
              </h3>
              <p className="text-xs text-[#5C544B] mt-1">
                検索語句や主題・決まり字の絞り込みを解除してください。
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSeasonFilter('all');
                  setKimarijiFilter('all');
                  setStatusFilter('all');
                }}
                className="mt-4 px-4 py-2 rounded-lg bg-[#1F1B18] text-[#FCF9F2] text-xs font-semibold cursor-pointer"
              >
                絞り込みを初期化
              </button>
            </div>
          ) : densityMode === 'list' ? (
            /* List Density Mode */
            <div className="wa-card rounded-2xl overflow-hidden divide-y divide-[#E5DEC9] border border-[#D4CBB8]">
              {filteredPoems.map(poem => {
                const isMastered = progress.masteredIds.includes(poem.id);
                const isFavorite = progress.favoriteIds.includes(poem.id);
                return (
                  <div
                    key={poem.id}
                    onClick={() => openDetailPoem(poem.id)}
                    className="p-3 sm:p-4 hover:bg-[#F5F0E6] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-[#EFE8D8] font-mono text-xs font-bold text-[#8C2A1C] flex items-center justify-center shrink-0">
                        {poem.id}
                      </span>
                      <div className="min-w-0">
                        <div className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18] truncate">
                          {poem.kamiNoKu} {poem.shimoNoKu}
                        </div>
                        <div className="text-xs text-[#6B635B] flex items-center gap-2 mt-0.5">
                          <span>{poem.author}</span>
                          <span>·</span>
                          <span className="font-mono text-[#8C2A1C]">決まり字「{poem.kimariji}」</span>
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
                            ? 'bg-[#FEF8EC] border-[#B46914] text-[#B46914]'
                            : 'bg-[#FCF9F2] border-[#E5DEC9] text-[#A69B8D] hover:text-[#B46914]'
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
                            ? 'bg-[#EEF6F1] border-[#2F5D46] text-[#2F5D46]'
                            : 'bg-[#FCF9F2] border-[#E5DEC9] text-[#A69B8D] hover:text-[#2F5D46]'
                        }`}
                        aria-label="習得状況の切り替え"
                      >
                        <CheckCircle2 className={`w-4 h-4 ${isMastered ? 'fill-current' : ''}`} />
                      </button>
                      <div className="text-xs text-[#1E3F5A] font-semibold flex items-center gap-0.5">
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
                  <div
                    key={poem.id}
                    className={`wa-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all hover:shadow-md border ${
                      isMastered ? 'border-[#2F5D46]/40 bg-[#FAFBF9]' : 'border-[#D4CBB8]'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Card Header: Number, Author, Kimariji, Actions */}
                      <div className="flex items-center justify-between pb-2.5 border-b border-[#E5DEC9]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[#EFE8D8] text-[#8C2A1C]">
                            第{poem.id}首
                          </span>
                          <span className="text-[11px] font-semibold text-[#5C544B] px-1.5 py-0.5 rounded-sm bg-[#F5F0E6] border border-[#DDD4C0]">
                            {poem.seasonTag}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(poem.id)}
                            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                              isFavorite
                                ? 'text-[#B46914] bg-[#FEF8EC]'
                                : 'text-[#A69B8D] hover:text-[#B46914]'
                            }`}
                            aria-label="お気に入り"
                          >
                            <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleMastered(poem.id)}
                            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                              isMastered
                                ? 'text-[#2F5D46] bg-[#EEF6F1]'
                                : 'text-[#A69B8D] hover:text-[#2F5D46]'
                            }`}
                            aria-label="習得"
                          >
                            <CheckCircle2 className={`w-4 h-4 ${isMastered ? 'fill-current' : ''}`} />
                          </button>
                        </div>
                      </div>

                      {/* Poem Text with Kimariji highlight */}
                      <div className="space-y-2">
                        <div className="text-xs text-[#6B635B] font-medium">{poem.author}</div>
                        <div className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18] leading-snug">
                          <div>
                            <span className="text-[#B83B2A] border-b-2 border-[#B83B2A]/40 pb-0.5">
                              {poem.kamiNoKu.slice(0, poem.kimariji.length)}
                            </span>
                            {poem.kamiNoKu.slice(poem.kimariji.length)}
                          </div>
                          <div
                            className={`mt-1 transition-all ${
                              redSheetMode && !isRevealed
                                ? 'blur-xs select-none opacity-40 bg-[#F5F0E6] p-1 rounded-sm cursor-pointer'
                                : 'text-[#3E3832]'
                            }`}
                            onClick={() => redSheetMode && toggleCardReveal(poem.id)}
                          >
                            {poem.shimoNoKu}
                          </div>
                        </div>
                      </div>

                      {/* Detailed Mode: Modern translation & morpheme badge preview */}
                      {densityMode === 'detailed' && (
                        <div className="pt-2 border-t border-[#F0EAE1] space-y-2">
                          <p
                            className={`text-xs text-[#5C544B] leading-relaxed ${
                              redSheetMode && !isRevealed
                                ? 'blur-xs select-none opacity-40 bg-[#F5F0E6] p-1 rounded-sm cursor-pointer'
                                : ''
                            }`}
                            onClick={() => redSheetMode && toggleCardReveal(poem.id)}
                          >
                            {poem.modernTranslation}
                          </p>

                          <div className="flex flex-wrap gap-1 pt-1">
                            {poem.tokens.slice(0, 5).map((tk, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] px-1.5 py-0.5 rounded-sm bg-[#F5F0E6] text-[#5C544B] border border-[#E5DEC9]"
                              >
                                {tk.surface}
                                <span className="text-[#8C2A1C] ml-1">({tk.pos})</span>
                              </span>
                            ))}
                            {poem.tokens.length > 5 && (
                              <span className="text-[10px] px-1 text-[#8C8378]">他</span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card Footer: Detail Button + Web Speech */}
                    <div className="mt-4 pt-2.5 border-t border-[#E5DEC9] flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => speakText(`${poem.kamiNoKu}、${poem.shimoNoKu}`)}
                        className="text-[#5C544B] hover:text-[#B83B2A] flex items-center gap-1 cursor-pointer"
                        title="歌を読み上げる"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span className="text-[11px]">朗読</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openDetailPoem(poem.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#EFE8D8] hover:bg-[#E5DEC9] text-[#1E3F5A] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>解説・品詞分解</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* ==================== TAB 2: QUIZ (3出題形式 + 音声朗読) ==================== */}
        {activeTab === 'quiz' && currentQuiz && (
          <section className="max-w-3xl mx-auto wa-card rounded-3xl p-5 sm:p-7 space-y-5 animate-wa-rise">
            {/* Sub-mode switch: 上の句→下の句 / 歌→作者名 / 作者名→歌 */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9]">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold text-[#8C2A1C] mr-1">出題形式:</span>
                <button
                  type="button"
                  onClick={() => {
                    setQuizSubMode('kami_to_shimo');
                    setQuizAnsweredId(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    quizSubMode === 'kami_to_shimo'
                      ? 'bg-[#B83B2A] text-[#FCF9F2]'
                      : 'bg-[#EFE8D8] text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  上の句から下の句
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizSubMode('poem_to_author');
                    setQuizAnsweredId(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    quizSubMode === 'poem_to_author'
                      ? 'bg-[#B83B2A] text-[#FCF9F2]'
                      : 'bg-[#EFE8D8] text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  歌から作者名
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizSubMode('author_to_poem');
                    setQuizAnsweredId(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    quizSubMode === 'author_to_poem'
                      ? 'bg-[#B83B2A] text-[#FCF9F2]'
                      : 'bg-[#EFE8D8] text-[#5C544B] hover:text-[#1F1B18]'
                  }`}
                >
                  作者名から歌
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                <span>
                  第 {quizIndex + 1} / {quizQuestions.length} 問
                </span>
                <span className="font-bold text-[#2F5D46]">正解 {quizScore}問</span>
              </div>
            </div>

            {/* Quiz Question Card */}
            <div className="p-5 sm:p-6 rounded-2xl bg-[#F5F0E6] border border-[#D4CBB8] text-center space-y-3 relative">
              <button
                type="button"
                onClick={handleSpeakCurrentQuiz}
                className="absolute right-3.5 top-3.5 p-2 rounded-lg bg-[#FCF9F2] border border-[#D4CBB8] text-[#5C544B] hover:text-[#B83B2A] cursor-pointer"
                title="音声を再生"
                aria-label="読み上げ音声"
              >
                <Volume2 className="w-4 h-4" />
              </button>

              <div className="text-[11px] font-mono text-[#6B635B]">
                第{currentQuiz.target.id}首 · {currentQuiz.target.seasonTag}
              </div>

              {quizSubMode === 'kami_to_shimo' && (
                <>
                  <div className="text-xs text-[#6B635B]">{currentQuiz.target.author}</div>
                  <div className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18]">
                    <span className="text-[#B83B2A]">
                      {currentQuiz.target.kamiNoKu.slice(0, currentQuiz.target.kimariji.length)}
                    </span>
                    {currentQuiz.target.kamiNoKu.slice(currentQuiz.target.kimariji.length)}
                  </div>
                  <div className="text-xs text-[#1E3F5A] font-bold">
                    この歌に続く「下の句」を選んでください
                  </div>
                </>
              )}

              {quizSubMode === 'poem_to_author' && (
                <>
                  <div className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18] leading-relaxed">
                    {currentQuiz.target.kamiNoKu}
                    <br />
                    {currentQuiz.target.shimoNoKu}
                  </div>
                  <div className="text-xs text-[#1E3F5A] font-bold">
                    この歌を詠んだ「作者名」を選んでください
                  </div>
                </>
              )}

              {quizSubMode === 'author_to_poem' && (
                <>
                  <div className="font-mincho text-2xl sm:text-3xl font-bold text-[#8C2A1C]">
                    {currentQuiz.target.author}
                  </div>
                  <div className="text-xs text-[#1E3F5A] font-bold">
                    この歌人が詠んだ歌を選んでください
                  </div>
                </>
              )}
            </div>

            {/* Quiz 4 Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {currentQuiz.options.map(opt => {
                const chosen = quizAnsweredId === opt.id;
                const isCorrect = opt.id === currentQuiz.target.id;
                let style = 'bg-[#FCF9F2] border-[#D4CBB8] hover:border-[#B83B2A] text-[#1F1B18]';
                if (quizAnsweredId !== null) {
                  if (isCorrect) {
                    style = 'bg-[#EEF6F1] border-[#2F5D46] text-[#1F1B18] ring-2 ring-[#2F5D46]/30';
                  } else if (chosen) {
                    style = 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]';
                  } else {
                    style = 'bg-[#F5F0E6]/60 border-[#E5DEC9] text-[#8C8378] opacity-70';
                  }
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
                    className={`min-h-[64px] p-4 rounded-xl border-2 text-left font-mincho text-sm sm:text-base font-bold transition-all cursor-pointer flex items-center justify-between gap-2 ${style}`}
                  >
                    <span>{label}</span>
                    {quizAnsweredId !== null && isCorrect && (
                      <CheckCircle2 className="w-5 h-5 text-[#2F5D46] shrink-0" />
                    )}
                    {quizAnsweredId !== null && chosen && !isCorrect && (
                      <XCircle className="w-5 h-5 text-[#B83B2A] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Explanation & Next Question Banner */}
            {quizAnsweredId !== null && (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#F0F4F8] border border-[#1E3F5A]/30 space-y-3 animate-wa-rise">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {quizAnsweredId === currentQuiz.target.id ? (
                      <>
                        <CheckCircle2 className="w-5 h-5 text-[#2F5D46]" />
                        <span className="text-sm font-bold text-[#2F5D46]">見事正解！</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-5 h-5 text-[#8C2A1C]" />
                        <span className="text-sm font-bold text-[#8C2A1C]">
                          正解は「
                          {quizSubMode === 'poem_to_author'
                            ? currentQuiz.target.author
                            : quizSubMode === 'author_to_poem'
                            ? `${currentQuiz.target.kamiNoKu} ${currentQuiz.target.shimoNoKu}`
                            : currentQuiz.target.shimoNoKu}
                          」
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openDetailPoem(currentQuiz.target.id)}
                    className="text-xs font-bold text-[#B83B2A] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <span>この歌の品詞分解・解説を見る</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="text-xs text-[#1F1B18] leading-relaxed bg-[#FCF9F2] p-3 rounded-xl border border-[#DDD4C0] space-y-1">
                  <div className="font-semibold text-[#8C2A1C]">
                    決まり字: 「{currentQuiz.target.kimariji}」 · 作者: {currentQuiz.target.author}
                  </div>
                  <div>訳：{currentQuiz.target.modernTranslation}</div>
                </div>

                <button
                  type="button"
                  onClick={handleNextQuiz}
                  className="w-full min-h-[46px] rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                >
                  {quizIndex + 1 < quizQuestions.length ? '次の問題へ進む' : '新しい10問を始める'}
                </button>
              </div>
            )}
          </section>
        )}

        {/* ==================== TAB 3: PLAYABLE KARUTA GAME ==================== */}
        {activeTab === 'game' && (
          <div className="max-w-5xl mx-auto space-y-5 animate-wa-rise">
            {/* Setup Stage */}
            {gameStage === 'setup' && (
              <div className="rpg-frame rounded-3xl p-5 sm:p-8 space-y-6">
                <div className="text-center space-y-2 relative z-10">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1E3F5A] text-[#FCF9F2] text-xs font-bold">
                    <Swords className="w-3.5 h-3.5" />
                    <span>競技かるた・百人一首対戦</span>
                  </div>
                  <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1F1B18]">
                    畳の上の真剣勝負
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5C544B] max-w-lg mx-auto">
                    詠み手の上の句を聞き、場に並べられた下の句の取り札を素早く取ってください。
                    CPU対戦とお手つきペナルティ、自動朗読機能に対応しています。
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
                  {/* Preset Count Selection */}
                  <div className="p-4 rounded-2xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-3">
                    <label className="text-xs font-bold text-[#8C2A1C] flex items-center gap-1.5">
                      <Bookmark className="w-4 h-4" />
                      <span>勝負の札数</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        { count: 8 as KarutaPresetCount, label: '8札（入門・速攻）' },
                        { count: 15 as KarutaPresetCount, label: '15札（標準）' },
                        { count: 25 as KarutaPresetCount, label: '25札（一合戦）' },
                        { count: 7 as KarutaPresetCount, label: '7札（一字決まり名物札）' },
                      ].map(item => (
                        <button
                          key={item.count}
                          type="button"
                          onClick={() => setGamePresetCount(item.count)}
                          className={`p-3 rounded-xl border text-left font-bold cursor-pointer transition-colors ${
                            gamePresetCount === item.count
                              ? 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                              : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#1F1B18] hover:bg-[#EFE8D8]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Opponent Selection */}
                  <div className="p-4 rounded-2xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-3">
                    <label className="text-xs font-bold text-[#1E3F5A] flex items-center gap-1.5">
                      <User className="w-4 h-4" />
                      <span>対戦相手（CPU反応速度）</span>
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        { id: 'solo' as KarutaDifficulty, label: 'ソロ（タイム計測）' },
                        { id: 'cpu_easy' as KarutaDifficulty, label: 'CPU 入門（約7秒）' },
                        { id: 'cpu_normal' as KarutaDifficulty, label: 'CPU 標準（約4秒）' },
                        { id: 'cpu_master' as KarutaDifficulty, label: 'CPU 名人（瞬速1〜2秒）' },
                      ].map(item => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setGameDifficulty(item.id)}
                          className={`p-3 rounded-xl border text-left font-bold cursor-pointer transition-colors ${
                            gameDifficulty === item.id
                              ? 'bg-[#B83B2A] border-[#B83B2A] text-[#FCF9F2]'
                              : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#1F1B18] hover:bg-[#EFE8D8]'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Speech synthesis toggle */}
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8] text-xs relative z-10">
                  <div className="flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#8C2A1C]" />
                    <span className="font-bold text-[#1F1B18]">詠み手 音声自動朗読</span>
                    <span className="text-[#6B635B] hidden sm:inline">
                      （出題時にWeb Speech音声を自動再生）
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoVoiceReader(v => !v)}
                    className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer transition-colors ${
                      autoVoiceReader
                        ? 'bg-[#2F5D46] border-[#2F5D46] text-[#FCF9F2]'
                        : 'bg-[#EFE8D8] border-[#DDD4C0] text-[#6B635B]'
                    }`}
                  >
                    {autoVoiceReader ? '朗読 ON' : '朗読 OFF'}
                  </button>
                </div>

                <div className="text-center relative z-10">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="min-h-[50px] px-8 py-3 rounded-2xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] font-mincho text-base sm:text-lg font-bold shadow-lg cursor-pointer transition-transform active:scale-95 flex items-center justify-center gap-2 mx-auto"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>合戦開始（対戦を始める）</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Playing Stage (Arena) */}
            {gameStage === 'playing' && currentPoem && (
              <div className="space-y-4">
                {/* Arena Header: Score & Penalty Banner */}
                <div className="wa-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border border-[#D4CBB8]">
                  <div className="flex items-center gap-3">
                    <div className="text-xs font-bold px-3 py-1 rounded-lg bg-[#2F5D46] text-[#FCF9F2]">
                      あなた: {playerTakenIds.length} 札
                    </div>
                    {gameDifficulty !== 'solo' && (
                      <div className="text-xs font-bold px-3 py-1 rounded-lg bg-[#8C2A1C] text-[#FCF9F2]">
                        相手CPU: {cpuTakenIds.length} 札
                      </div>
                    )}
                    <div className="text-xs font-mono text-[#6B635B]">
                      残り {boardCards.length} 札（第 {currentPoemIndex + 1} / {gameDeck.length} 首）
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {otetsukiCount > 0 && (
                      <span className="text-xs text-[#8C2A1C] font-semibold">
                        お手つき {otetsukiCount}回
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setGameStage('setup')}
                      className="px-2.5 py-1 rounded-lg border border-[#DDD4C0] bg-[#FCF9F2] text-xs font-medium text-[#6B635B] hover:text-[#1F1B18] cursor-pointer"
                    >
                      中止
                    </button>
                  </div>
                </div>

                {/* Reciter Card (詠み札・読手席) */}
                <div className="p-5 sm:p-6 rounded-2xl bg-[#2A231D] text-[#FCF9F2] shadow-xl text-center relative overflow-hidden border-2 border-[#C6A463]">
                  {isPenaltyActive && (
                    <div className="absolute inset-0 bg-[#8C2A1C]/85 backdrop-blur-xs flex items-center justify-center text-sm font-bold text-[#FCF9F2] z-20 animate-pulse">
                      お手つきペナルティ中…（少々お待ちください）
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-[#E5DEC9] pb-2 border-b border-[#C6A463]/40">
                    <span className="font-mono">詠み札 · 第{currentPoem.id}首</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#C6A463] font-bold">
                        決まり字: {currentPoem.kimariji}
                      </span>
                      <button
                        type="button"
                        onClick={() => speakText(currentPoem.kamiNoKu)}
                        className="p-1.5 rounded-md bg-[#3D332B] hover:bg-[#4D4137] text-[#FCF9F2] cursor-pointer"
                        title="もう一度詠み上げる"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="my-4 font-mincho text-xl sm:text-3xl font-bold leading-relaxed tracking-wider">
                    <span className="text-[#E5B85C] underline underline-offset-8">
                      {currentPoem.kamiNoKu.slice(0, currentPoem.kimariji.length)}
                    </span>
                    {currentPoem.kamiNoKu.slice(currentPoem.kimariji.length)}
                  </div>

                  <div className="text-xs text-[#C2B8AA]">
                    場の取り札（下の句）から合致する札をタップしてください
                  </div>
                </div>

                {/* Tatami Mat Field (取り札一覧) */}
                <div className="p-4 sm:p-6 rounded-3xl bg-[#4A5D4E] border-4 border-[#354338] shadow-inner space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#D8E4DA] px-1 font-semibold">
                    <span>畳の場（下の句 取り札）</span>
                    <span>{boardCards.length}枚</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                    {boardCards.map(card => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handlePlayerTapCard(card)}
                        className="min-h-[110px] p-3 rounded-xl bg-[#FCF9F2] hover:bg-[#FFFDF9] border-2 border-[#D4CBB8] hover:border-[#B83B2A] shadow-md hover:shadow-lg transition-all duration-150 transform hover:-translate-y-1 active:translate-y-0 cursor-pointer flex flex-col justify-between text-left group"
                      >
                        <div className="text-[10px] font-mono text-[#8C2A1C] self-end">
                          #{card.id}
                        </div>
                        <div className="font-mincho text-sm sm:text-base font-bold text-[#1F1B18] leading-snug group-hover:text-[#B83B2A] my-auto">
                          {card.shimoNoKu}
                        </div>
                        <div className="text-[9px] text-[#A69B8D] truncate">{card.author}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Finished Stage */}
            {gameStage === 'finished' && (
              <div className="rpg-frame rounded-3xl p-6 sm:p-8 space-y-6 text-center">
                <div className="space-y-3 relative z-10">
                  <div className="w-16 h-16 rounded-full bg-[#EFE8D8] border-2 border-[#C6A463] flex items-center justify-center mx-auto text-[#8C2A1C]">
                    <Trophy className="w-8 h-8" />
                  </div>

                  <h2 className="font-mincho text-2xl sm:text-3xl font-bold text-[#1F1B18]">
                    合戦 終幕
                  </h2>

                  <div className="text-base sm:text-lg font-bold">
                    {gameDifficulty === 'solo' ? (
                      <span className="text-[#2F5D46]">
                        全{playerTakenIds.length}札を制覇しました！
                      </span>
                    ) : playerTakenIds.length > cpuTakenIds.length ? (
                      <span className="text-[#2F5D46]">見事勝利！ あなたの勝ちです！</span>
                    ) : playerTakenIds.length < cpuTakenIds.length ? (
                      <span className="text-[#8C2A1C]">惜敗… 相手CPUの勝ちです</span>
                    ) : (
                      <span className="text-[#1E3F5A]">引き分け（互角の勝負）</span>
                    )}
                  </div>
                </div>

                {/* Match Stats Table */}
                <div className="max-w-md mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs relative z-10">
                  <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8]">
                    <div className="text-[#6B635B]">あなた獲得</div>
                    <div className="text-lg font-bold font-mono text-[#2F5D46] mt-0.5">
                      {playerTakenIds.length}札
                    </div>
                  </div>
                  {gameDifficulty !== 'solo' && (
                    <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8]">
                      <div className="text-[#6B635B]">相手CPU</div>
                      <div className="text-lg font-bold font-mono text-[#8C2A1C] mt-0.5">
                        {cpuTakenIds.length}札
                      </div>
                    </div>
                  )}
                  <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8]">
                    <div className="text-[#6B635B]">所要時間</div>
                    <div className="text-lg font-bold font-mono text-[#1F1B18] mt-0.5">
                      {matchTotalTime}秒
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8]">
                    <div className="text-[#6B635B]">お手つき</div>
                    <div className="text-lg font-bold font-mono text-[#8C2A1C] mt-0.5">
                      {otetsukiCount}回
                    </div>
                  </div>
                </div>

                {/* Match Review: List of cards played in this game */}
                <div className="text-left space-y-2 pt-4 border-t border-[#C6A463]/40 relative z-10">
                  <h3 className="text-xs font-bold text-[#8C2A1C] flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    <span>この勝負に登場した歌の復習</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {gameDeck.map(poem => {
                      const takenByPlayer = playerTakenIds.includes(poem.id);
                      return (
                        <div
                          key={poem.id}
                          className="p-3 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1F1B18] truncate">
                              第{poem.id}首 · {poem.kamiNoKu}
                            </div>
                            <div className="text-[11px] text-[#5C544B] truncate">
                              {poem.shimoNoKu}（{poem.author}）
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${
                                takenByPlayer
                                  ? 'bg-[#EEF6F1] text-[#2F5D46]'
                                  : 'bg-[#FDF2F0] text-[#8C2A1C]'
                              }`}
                            >
                              {takenByPlayer ? '取得' : 'CPU'}
                            </span>
                            <button
                              type="button"
                              onClick={() => openDetailPoem(poem.id)}
                              className="text-xs text-[#1E3F5A] font-bold hover:underline cursor-pointer"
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
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2 relative z-10">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    もう一度勝負する
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameStage('setup')}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl border border-[#D4CBB8] bg-[#FCF9F2] hover:bg-[#EFE8D8] text-[#1F1B18] font-bold text-xs sm:text-sm cursor-pointer transition-colors"
                  >
                    設定を変えて再戦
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
            className="w-full max-w-xl rpg-frame rounded-3xl p-5 sm:p-7 space-y-4 max-h-[90dvh] overflow-y-auto relative animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#C6A463]/40 relative z-10">
              <div className="flex items-center gap-2">
                <Download className="w-5 h-5 text-[#8C2A1C]" />
                <h3 className="font-mincho font-bold text-base sm:text-lg text-[#1F1B18]">
                  百人一首 CSV管理・スプレッドシート連携
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCsvModalOpen(false)}
                className="p-1 rounded-lg text-[#6B635B] hover:text-[#1F1B18] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs relative z-10">
              <div className="p-3.5 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-2">
                <div className="font-bold text-[#8C2A1C]">百首CSVエクスポート</div>
                <p className="text-[#5C544B] leading-relaxed">
                  現在登録されている{allPoems.length}
                  首のデータ（上の句・下の句・読み・作者・決まり字・修辞法・形態素解析）をGoogleスプレッドシート互換のCSV形式でダウンロードします。
                </p>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-4 py-2 rounded-lg bg-[#1E3F5A] text-[#FCF9F2] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#152B3D]"
                >
                  <Download className="w-4 h-4" />
                  <span>CSVファイルをダウンロード</span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-2">
                <div className="font-bold text-[#8C2A1C]">CSVインポート（読み込み）</div>
                <p className="text-[#5C544B] leading-relaxed">
                  CSVファイルを選択するか、下のテキスト枠にCSVテキストを貼り付けて取り込みます。
                </p>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="block w-full text-xs text-[#5C544B] file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#EFE8D8] file:text-[#1F1B18] hover:file:bg-[#E5DEC9] cursor-pointer"
                />
                <textarea
                  value={csvPasteText}
                  onChange={e => setCsvPasteText(e.target.value)}
                  placeholder="CSVのヘッダーおよび行データを貼り付け..."
                  rows={4}
                  className="w-full p-2.5 rounded-lg border border-[#D4CBB8] bg-[#F5F0E6] text-xs font-mono text-[#1F1B18] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleImportCsv}
                  className="px-4 py-2 rounded-lg bg-[#B83B2A] text-[#FCF9F2] font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#9E3021]"
                >
                  <Upload className="w-4 h-4" />
                  <span>このCSVを取り込む</span>
                </button>
              </div>

              {csvFeedback && (
                <div className="p-3 rounded-xl bg-[#EEF6F1] border border-[#2F5D46] text-[#2F5D46] font-bold text-center">
                  {csvFeedback}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Full Poem Detail Fullscreen Window (見やすい線区切り品詞分解＋解説) */}
      {detailPoem && (() => {
        const isMastered = progress.masteredIds.includes(detailPoem.id);
        const isFavorite = progress.favoriteIds.includes(detailPoem.id);

        // 上の句・下の句の境界を文字数ベースで自動分割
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
            return { bar: 'bg-[#8C2A1C]', badge: 'bg-[#FDF2F0] text-[#8C2A1C] border-[#B83B2A]/40' };
          }
          if (pos.includes('助')) {
            return { bar: 'bg-[#1E3F5A]', badge: 'bg-[#F0F4F8] text-[#1E3F5A] border-[#1E3F5A]/35' };
          }
          if (pos.includes('動') || pos.includes('形')) {
            return { bar: 'bg-[#B46914]', badge: 'bg-[#FEF8EC] text-[#92400E] border-[#B46914]/40' };
          }
          return { bar: 'bg-[#2F5D46]', badge: 'bg-[#EEF6F1] text-[#2F5D46] border-[#2F5D46]/35' };
        };

        const renderRuledColumn = (
          label: string,
          subLabel: string,
          rows: Array<{ tk: HyakuninMorpheme; idx: number }>
        ) => (
          <div className="rounded-2xl border border-[#C6A463]/65 bg-[#FCF9F2] overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 bg-[#EFE8D8]/85 border-b border-[#C6A463]/55 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mincho font-bold text-sm text-[#8C2A1C]">{label}</span>
                <span className="text-[11px] text-[#6B635B]">{subLabel}</span>
              </div>
              <span className="text-[11px] font-mono text-[#6B635B]">{rows.length}語</span>
            </div>

            {/* Column Headers */}
            <div className="grid grid-cols-[88px_125px_1fr] sm:grid-cols-[106px_165px_1fr] bg-[#F5F0E6] border-b border-[#D4CBB8] text-[10px] sm:text-[11px] font-bold">
              <div className="px-3 py-1.5 text-[#1F1B18]">単語</div>
              <div className="px-3 py-1.5 text-[#8C2A1C] border-l border-[#D4CBB8]">品詞・活用</div>
              <div className="px-3 py-1.5 text-[#1E3F5A] border-l border-[#D4CBB8]">意味・働き</div>
            </div>

            {/* Ruled Word Rows */}
            <div className="divide-y divide-[#D4CBB8]">
              {rows.map(({ tk, idx }) => {
                const isRevealed = revealedTokens.has(idx);
                const posStyle = getPosAccentStyle(tk.pos);
                const hasConj = Boolean(tk.conjType || tk.conjForm);

                return (
                  <div
                    key={idx}
                    className="grid grid-cols-[88px_125px_1fr] sm:grid-cols-[106px_165px_1fr] items-stretch hover:bg-[#FAF6EE] transition-colors"
                  >
                    {/* Col 1: Word Surface */}
                    <div className="relative px-3 py-3 flex items-center gap-2">
                      <span className={`w-1 self-stretch rounded-full shrink-0 ${posStyle.bar}`} />
                      <span className="font-mincho text-lg sm:text-xl font-bold text-[#1F1B18] leading-snug break-all">
                        {tk.surface}
                      </span>
                    </div>

                    {/* Col 2: POS & Conjugation (Red Lane) */}
                    <div className="border-l border-[#B32E3C]/25 bg-[#FDF7F6] dark:bg-[#2B1D1B] px-2.5 py-2.5 flex flex-col justify-center gap-1">
                      <span className={`self-start px-1.5 py-0.5 rounded border text-[11px] font-bold leading-tight ${posStyle.badge}`}>
                        {tk.pos}
                      </span>
                      {hasConj && (
                        <div className="text-[11px] leading-snug text-[#8C2A1C] dark:text-[#F5948A] font-medium space-y-0.5">
                          {tk.conjType && <div>活用：{tk.conjType}</div>}
                          {tk.conjForm && <div className="font-bold">形：{tk.conjForm}</div>}
                        </div>
                      )}
                    </div>

                    {/* Col 3: Meaning / Function (Indigo Lane) */}
                    <button
                      type="button"
                      onClick={() => toggleTokenPeek(idx)}
                      className="border-l border-[#1E4463]/25 bg-[#F7FAFC] dark:bg-[#17232E] px-3 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span
                        className={`text-xs sm:text-sm font-medium text-[#1E4463] dark:text-[#89C2EE] leading-relaxed transition-all ${
                          redSheetMode && !isRevealed
                            ? 'blur-xs select-none opacity-35'
                            : ''
                        }`}
                      >
                        {tk.meaning}
                      </span>
                      {redSheetMode && !isRevealed && (
                        <span className="text-[10px] font-bold text-[#B83B2A] shrink-0">表示</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        );

        return createPortal(
          <div className="fixed inset-0 z-[100] w-screen h-[100dvh] bg-[#FAF6EE] dark:bg-[#191512] text-[#1F1B18] flex flex-col overflow-hidden animate-wa-page-slide">
            {/* Fullscreen Sticky Header */}
            <header className="shrink-0 rpg-header-bar px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={() => setDetailPoemId(null)}
                  className="rpg-btn-wood min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>一覧へ</span>
                </button>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className="font-bold text-[#8C2A1C] text-sm">第{detailPoem.id}首</span>
                  <span className="font-sans font-bold text-[#1E3F5A]">
                    決まり字「{detailPoem.kimariji}」
                  </span>
                  <span className="font-sans font-bold text-[#5C544B] px-1.5 py-0.5 rounded-sm bg-[#EFE8D8]">
                    {detailPoem.seasonTag}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => speakText(`${detailPoem.kamiNoKu}、${detailPoem.shimoNoKu}`)}
                  className="rpg-btn-wood min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#5C544B] flex items-center gap-1 cursor-pointer"
                  title="朗読を聞く"
                >
                  <Volume2 className="w-4 h-4 text-[#8C2A1C]" />
                  <span className="hidden sm:inline">朗読</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRedSheetMode(r => !r);
                    setRevealedTokens(new Set());
                  }}
                  className={`rpg-btn-wood min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    redSheetMode ? '!bg-[#FDF2F0] !border-[#B83B2A] text-[#B83B2A]' : 'text-[#5C544B]'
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
                      ? 'bg-[#FEF8EC] border-[#B46914] text-[#B46914]'
                      : 'bg-[#FCF9F2] border-[#DDD4C0] text-[#5C544B] hover:text-[#B46914]'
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
                      ? 'bg-[#EEF6F1] border-[#2F5D46] text-[#2F5D46]'
                      : 'bg-[#FCF9F2] border-[#DDD4C0] text-[#5C544B] hover:text-[#2F5D46]'
                  }`}
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 ${isMastered ? 'fill-current' : ''}`} />
                  <span className="hidden sm:inline">{isMastered ? '習得済み' : '習得にする'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailPoemId(null)}
                  className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-[#EFE8D8] flex items-center justify-center cursor-pointer text-[#5C544B]"
                  aria-label="閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Fullscreen Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5 sm:py-7">
              <div className="max-w-6xl mx-auto space-y-6 pb-10">
                {/* Author & Full Poem Heading */}
                <div className="p-5 sm:p-6 rounded-2xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-2 text-center">
                  <div className="text-xs text-[#6B635B] font-medium">{detailPoem.author}</div>
                  <div className="font-mincho text-xl sm:text-3xl font-bold text-[#1F1B18] tracking-wider leading-relaxed">
                    <span className="text-[#8C2A1C] underline underline-offset-4">
                      {detailPoem.kamiNoKu}
                    </span>
                    <span className="mx-2 text-[#9E9382]">／</span>
                    <span>{detailPoem.shimoNoKu}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-mono text-[#8C8378]">{detailPoem.reading}</div>
                </div>

                {/* ==================== 見やすい線区切り 単語分解 ==================== */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-bold text-[#8C2A1C] flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4" />
                      <span>単語ごとの品詞分解・活用形・意味（全{detailPoem.tokens.length}語）</span>
                    </h4>

                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-[11px] text-[#5C544B]">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#B46914]" />用言
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#8C2A1C]" />助動詞
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#1E3F5A]" />助詞
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#2F5D46]" />体言・他
                        </span>
                      </div>

                      <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0] text-[11px]">
                        <button
                          type="button"
                          onClick={() => setBreakdownViewMode('ruled')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer font-semibold ${
                            breakdownViewMode === 'ruled'
                              ? 'bg-[#FCF9F2] text-[#8C2A1C]'
                              : 'text-[#5C544B]'
                          }`}
                        >
                          分解表
                        </button>
                        <button
                          type="button"
                          onClick={() => setBreakdownViewMode('vertical')}
                          className={`px-2.5 py-1 rounded-md cursor-pointer font-semibold ${
                            breakdownViewMode === 'vertical'
                              ? 'bg-[#FCF9F2] text-[#8C2A1C]'
                              : 'text-[#5C544B]'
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
                    <div className="p-4 sm:p-6 rounded-2xl bg-[#FCF9F2] border border-[#D4CBB8] overflow-x-auto">
                      <div
                        className="flex flex-row-reverse items-stretch justify-start gap-2.5 min-w-max py-2 px-1"
                        style={{ writingMode: 'horizontal-tb' }}
                      >
                        {detailPoem.tokens.map((tk, idx) => {
                          const isRevealed = revealedTokens.has(idx);
                          return (
                            <div
                              key={idx}
                              className="flex flex-col items-center justify-between w-16 sm:w-20 border-r border-[#C6A463]/55 pr-2.5 pl-1 shrink-0"
                            >
                              <div
                                className="min-h-[84px] text-center font-mincho text-xs font-bold text-[#8C2A1C] leading-snug pb-2 border-b-2 border-[#B83B2A]/55 w-full flex flex-col items-center justify-end gap-0.5"
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                <span>{tk.pos}</span>
                                {tk.conjType && <span className="text-[10.5px] text-[#B83B2A]">{tk.conjType}</span>}
                                {tk.conjForm && <span className="text-[10.5px] font-extrabold">{tk.conjForm}</span>}
                              </div>

                              <div
                                className="font-mincho text-2xl font-bold text-[#1F1B18] my-4 leading-none tracking-widest"
                                style={{ writingMode: 'vertical-rl' }}
                              >
                                {tk.surface}
                              </div>

                              <button
                                type="button"
                                onClick={() => toggleTokenPeek(idx)}
                                className={`min-h-[84px] text-center font-mincho text-xs font-bold text-[#1E3F5A] leading-snug pt-2 border-t-2 border-[#1E3F5A]/55 w-full flex flex-col items-center justify-start cursor-pointer ${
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
                  <div className="p-5 rounded-2xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-2">
                    <div className="font-bold text-[#8C2A1C] flex items-center gap-1.5 text-xs">
                      <Bookmark className="w-4 h-4" />
                      <span>現代語訳・鑑賞</span>
                    </div>
                    <p className="text-sm sm:text-base text-[#1F1B18] font-mincho leading-relaxed">
                      {detailPoem.modernTranslation}
                    </p>
                    {detailPoem.commentary && (
                      <div className="pt-2.5 border-t border-[#E5DEC9] text-xs sm:text-sm text-[#5C544B] leading-relaxed">
                        <span className="font-bold text-[#1F1B18]">鑑賞・背景：</span>
                        {detailPoem.commentary}
                      </div>
                    )}
                  </div>

                  <div className="p-5 rounded-2xl bg-[#FCF9F2] border border-[#D4CBB8] space-y-2">
                    <div className="font-bold text-[#1E3F5A] flex items-center gap-1.5 text-xs">
                      <Sparkles className="w-4 h-4" />
                      <span>修辞法・表現技法（掛詞・枕詞・序詞・係り結び）</span>
                    </div>
                    {detailPoem.rhetoricalDevices && detailPoem.rhetoricalDevices.length > 0 ? (
                      <ul className="space-y-1.5 pt-1">
                        {detailPoem.rhetoricalDevices.map((dev, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 text-xs sm:text-sm text-[#1F1B18] leading-relaxed"
                          >
                            <Bookmark className="w-3.5 h-3.5 text-[#1E3F5A] shrink-0 mt-1" />
                            <span>{dev}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[#8C8378] text-xs sm:text-sm pt-1">
                        直截な心情吐露、または句切れのない流暢な平淡調の歌です。
                      </p>
                    )}
                  </div>
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between pt-4 border-t border-[#D4CBB8]">
                  <button
                    type="button"
                    onClick={handlePrevModalPoem}
                    className="rpg-btn-wood min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>前の首へ</span>
                  </button>
                  <span className="font-mono text-xs text-[#6B635B]">
                    第{detailPoem.id}首 / 全{filteredPoems.length}首
                  </span>
                  <button
                    type="button"
                    onClick={handleNextModalPoem}
                    className="rpg-btn-wood min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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
    </div>
  );
};
