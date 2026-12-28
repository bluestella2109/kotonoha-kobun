import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  XCircle,
  Star,
  Flame,
  Trophy,
  RotateCcw,
  Sparkles,
  Layers,
  Grid2x2,
  Compass,
  X,
  Lightbulb,
  Target,
  Clock,
  PenLine,
  ScrollText,
  HelpCircle,
  Maximize2,
  Minimize2,
  Check,
  RotateCw,
  FileCheck2,
  Play,
  Menu,
  FileDown,
  LayoutGrid,
  Table2,
  Search,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react';
import {
  JODOSHI_ENTRIES,
  JodoshiEntry,
  JodoshiExample,
  JodoshiMeaningItem,
  JodoshiProgress,
  JODOSHI_PROGRESS_UPDATED_EVENT,
  loadJodoshiProgress,
  toggleJodoshiMastered,
  toggleJodoshiReview,
  gradeJodoshiWrittenAnswer,
} from '../data/jodoshiData';
import {
  CONJUGATION_ROWS,
  VerticalConjugationCell,
  VerticalConjugationTable,
  UnderlinedSentence,
  JodoshiMeaningLines,
} from './JodoshiSharedViews';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { SiteLogo } from './SiteLogo';
import { StampCelebrationOverlay, StampCelebrationData } from './StampCelebrationOverlay';
import { UmeBlossomSvg } from './JapaneseDecorations';
import {
  playQuizPinponSound,
  playQuizBubuuSound,
  playHyoshigiSound,
  playDojoFanfareSound,
  playCardFlipSound,
} from '../utils/audio';
import { recordLearningSession } from '../utils/history';
import { TimerSettings } from '../types';
import { PdfExportModal } from './PdfExportModal';

interface JodoshiScreenProps {
  settings: TimerSettings;
  entries?: JodoshiEntry[];
  onBackToHome: () => void;
  onToggleMenu?: () => void;
  onOpenWordbook: () => void;
  onStartJodoshiTimer?: (entries: JodoshiEntry[], label: string) => void;
  onOpenSeriousTest?: () => void;
  isSyncingJodoshi?: boolean;
  onSyncJodoshi?: () => void;
}

type JodoshiViewTab = 'chart' | 'dojo';
type JodoshiChartStyle = 'cards' | 'table';
type JodoshiDojoStage = 'select' | 'setup' | 'play';
type ChartFilterId = 'all' | '未然形' | '連用形' | '終止形' | '体言・その他';
type JodoshiDojoMode =
  | 'sentence_written'
  | 'meaning'
  | 'connection'
  | 'conjugation'
  | 'identification'
  | 'flashcard';

interface SpanGroup<T> {
  key: string;
  label: string;
  span: number;
  items: T[];
}

function computeContiguousSpans<T>(
  items: T[],
  getKey: (item: T) => string,
  getLabel: (item: T) => string
): SpanGroup<T>[] {
  const groups: SpanGroup<T>[] = [];
  for (const item of items) {
    const k = getKey(item);
    const lbl = getLabel(item);
    const last = groups[groups.length - 1];
    if (last && last.key === k) {
      last.span += 1;
      last.items.push(item);
    } else {
      groups.push({ key: k, label: lbl, span: 1, items: [item] });
    }
  }
  return groups;
}

interface WrittenQuestionItem {
  entry: JodoshiEntry;
  example: JodoshiExample;
}

interface WrittenGradeState {
  meaningInput: string;
  baseFormInput: string;
  conjugationFormInput: string;
  meaningOk: boolean;
  baseFormOk: boolean;
  conjugationFormOk: boolean;
  allOk: boolean;
}

interface DojoQuizQuestion {
  entry: JodoshiEntry;
  promptBadge: string;
  promptTitle: string;
  underlineText?: string;
  underlineIndex?: number;
  promptSub?: string;
  visualConjugationPreview?: string;
  choices: Array<{
    label: string;
    sub?: string;
    isCorrect: boolean;
  }>;
  explanation: string;
}

interface IdentificationPrompt {
  id: string;
  sentence: string;
  target: string;
  underlineIndex?: number;
  questionText: string;
  correctLabel: string;
  distractors: string[];
  entryId: number;
  tip: string;
}

const IDENTIFICATION_BANK: IdentificationPrompt[] = [
  {
    id: 'id_nu_1',
    sentence: '花の色はうつりにけりないたづらに',
    target: 'に',
    underlineIndex: 7,
    questionText: '傍線部「に」の正しい識別はどれか？',
    correctLabel: '完了の助動詞「ぬ」の連用形',
    distractors: [
      '断定の助動詞「なり」の連用形',
      '格助詞「に」',
      '打消の助動詞「ず」の連体形',
    ],
    entryId: 15,
    tip: '「うつり（連用形）＋に＋けり（連用形接続）」！直前が動詞の連用形＋直後が「けり・たり」なら完了「ぬ」の連用形「に」！',
  },
  {
    id: 'id_nu_2',
    sentence: '人の心も知らぬ世の中なり',
    target: 'ぬ',
    questionText: '傍線部「ぬ」の正しい識別はどれか？',
    correctLabel: '打消の助動詞「ず」の連体形',
    distractors: [
      '完了の助動詞「ぬ」の終止形',
      '完了の助動詞「ぬ」の連体形',
      'ナ変動詞の活用語尾',
    ],
    entryId: 6,
    tip: '「知ら（四段・未然形）＋ぬ（連体形）＋世の中（体言）」。未然形につく「ぬ」は打消「ず」の連体形！',
  },
  {
    id: 'id_nari_1',
    sentence: '秋の野に虫の音しげく聞こゆなり',
    target: 'なり',
    questionText: '傍線部「なり」の正しい識別はどれか？',
    correctLabel: '伝聞・推定の助動詞「なり」（終止形接続）',
    distractors: [
      '断定の助動詞「なり」（体言・連体形接続）',
      '存在の助動詞「なり」',
      '形容動詞の活用語尾',
    ],
    entryId: 24,
    tip: '「聞こゆ（下二段・終止形）＋なり」！直前が終止形＋聴覚を表す語（「音」「聞こゆ」）なら伝聞・推定「なり」！',
  },
  {
    id: 'id_nari_2',
    sentence: 'これこそ都の人のすみかなりけれ',
    target: 'なり',
    questionText: '傍線部「なり」の正しい識別はどれか？',
    correctLabel: '断定の助動詞「なり」（体言接続）',
    distractors: [
      '伝聞・推定の助動詞「なり」',
      '完了・存続の助動詞「たり」',
      '過去の助動詞「けり」の一部',
    ],
    entryId: 25,
    tip: '「すみか（体言＝名詞）＋なり＋けれ」！体言・連体形につく「なり」は断定（または所在）！',
  },
  {
    id: 'id_tari_1',
    sentence: '堂々たる姿にて参上せり',
    target: 'たる',
    questionText: '傍線部「たる」の正しい識別はどれか？',
    correctLabel: '断定の助動詞「たり」（体言接続・連体形）',
    distractors: [
      '完了の助動詞「たり」（連用形接続）',
      '存続の助動詞「たり」（連用形接続）',
      '完了の助動詞「り」の連体形',
    ],
    entryId: 26,
    tip: '漢語名詞「堂々（体言）」＋「たる」＝断定「たり」の連体形（「堂々としている・〜である」）。',
  },
  {
    id: 'id_tari_2',
    sentence: '桜の花の咲きにたるを見て詠める',
    target: 'たる',
    questionText: '傍線部「たる」の正しい識別はどれか？',
    correctLabel: '完了・存続の助動詞「たり」（連用形接続・連体形）',
    distractors: [
      '断定の助動詞「たり」（体言接続）',
      '過去の助動詞「き」の連体形',
      '推量の助動詞「べし」の連体形',
    ],
    entryId: 16,
    tip: '「に（完了「ぬ」連用形）＋たる」！直前が連用形なら完了・存続「たり」！',
  },
  {
    id: 'id_ri_1',
    sentence: '昨日まで咲けりし花も散りにけり',
    target: 'り',
    underlineIndex: 6,
    questionText: '傍線部「り」の接続と意味の正しい組み合わせはどれか？',
    correctLabel: '四段動詞の已然形に接続・完了／存続「り」',
    distractors: [
      '四段動詞の未然形に接続・受身「る」',
      '活用語の連用形に接続・過去「けり」',
      '活用語の終止形に接続・推定「めり」',
    ],
    entryId: 27,
    tip: '「咲け（四段已然形）＋り（存続の助動詞「り」連用形）＋し」！サ変未然形「せ」・四段已然形（エ段）につくのが「り」！',
  },
  {
    id: 'id_ru_raru',
    sentence: '古郷のことなど自然に思ひ出でらる',
    target: 'らる',
    questionText: '傍線部「らる」の接続と文脈上の意味はどれか？',
    correctLabel: '下二段動詞の未然形に接続・自発',
    distractors: [
      '四段動詞の未然形に接続・受身',
      '活用語の終止形に接続・推定',
      '下二段動詞の未然形に接続・使役',
    ],
    entryId: 2,
    tip: '「思ひ出づ（下二段＝四・ナ・ラ以外）の未然形＋らる」！しかも心情語＋「自然に」で自発！',
  },
  {
    id: 'id_su_1',
    sentence: '帝、右大将に文を書かせたまふ',
    target: 'せ',
    questionText: '傍線部「せ」について「使役」か「尊敬」か、正しいものはどれか？',
    correctLabel: '尊敬（下に「たまふ」を伴い「お書きになる」または最高敬語）',
    distractors: [
      '打消の助動詞「ず」の未然形',
      '過去の助動詞「き」の未然形',
      'サ変動詞「す」の未然形のみ',
    ],
    entryId: 3,
    tip: '「書か（四段未然）＋せ（す連用形）＋たまふ」！「せ＋たまふ」は敬意を高める重要構文！',
  },
  {
    id: 'id_ki_1',
    sentence: '去年ここに来（こ）しことを思ひ出づ',
    target: 'し',
    questionText: '傍線部「し」の正しい識別はどれか？',
    correctLabel: '過去の助動詞「き」の連体形（カ変未然形「こ」に接続）',
    distractors: [
      'サ変動詞「す」の連用形',
      '過去の助動詞「けり」の連体形',
      '形容詞の終止形語尾',
    ],
    entryId: 12,
    tip: 'カ変「来（く）」には「き」の「し・しか」が未然形「こ」にも連用形「き」にもつく（コシ・キカ変）！',
  },
  {
    id: 'id_mashi',
    sentence: '鏡に影の見えましかば、いかばかり嬉しからまし',
    target: 'まし',
    questionText: '「〜ましかば…まし」構文の「まし」の正しい意味はどれか？',
    correctLabel: '反実仮想（もし〜だったなら…だろうに）',
    distractors: [
      '打消推量（〜ないだろう）',
      '単純な過去（〜た）',
      '命令（〜せよ）',
    ],
    entryId: 9,
    tip: '「〜ましかば（またはせば）…まし」は「もし〜としたら、〜だろうに」の鉄板・反実仮想構文！',
  },
  {
    id: 'id_maji',
    sentence: 'さる心なきことはすまじきものなり',
    target: 'まじき',
    questionText: '傍線部「まじき」の文脈に合う意味はどれか？',
    correctLabel: '不適当・禁止（〜しないがよい・〜してはならない）',
    distractors: [
      '過去推量（〜ただろう）',
      '希望（〜たい）',
      '断定（〜である）',
    ],
    entryId: 23,
    tip: '「べき」の打消が「まじき」！「してはいけない・しないほうがよい（不適当・禁止）」と訳そう。',
  },
];

function formatSplitForText(raw: string): string {
  if (!raw.includes('/')) return raw;
  const idx = raw.indexOf('/');
  const left = raw.slice(0, idx) || '（空欄）';
  const right = raw.slice(idx + 1) || '（空欄）';
  return `右欄：${left} ／ 左欄：${right}`;
}

function toVertDisplay(raw: string): string {
  return (raw || '').replace(/\(/g, '（').replace(/\)/g, '）');
}

function splitChunkCleanly(text: string, maxLen: number): string[] {
  const clean = toVertDisplay(text || '').trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length) {
    if (clean.length - cursor <= maxLen) {
      chunks.push(clean.slice(cursor));
      break;
    }
    const windowStr = clean.slice(cursor, cursor + maxLen);
    let cut = -1;
    for (let i = windowStr.length - 1; i >= Math.floor(maxLen * 0.45); i--) {
      const ch = windowStr[i];
      if (ch === '、' || ch === '・' || ch === '）' || ch === ' ' || ch === '　') {
        cut = i + 1;
        break;
      }
    }
    if (cut <= 0) cut = maxLen;
    chunks.push(clean.slice(cursor, cursor + cut));
    cursor += cut;
  }
  return chunks;
}

interface MeaningVerticalStrip {
  headNumber?: string;
  headLabel?: string;
  glossText: string;
  isHead: boolean;
  isBold: boolean;
}

function splitMeaningToVerticalStrips(
  m: JodoshiMeaningItem,
  maxHeadChars = 13,
  maxContChars = 12
): MeaningVerticalStrip[] {
  const numStr = m.number || '';
  const labelStr = toVertDisplay(m.label || '');
  const fullGloss = m.gloss ? `（${toVertDisplay(m.gloss)}）` : '';

  if (!fullGloss) {
    return [
      {
        headNumber: numStr,
        headLabel: labelStr,
        glossText: '',
        isHead: true,
        isBold: Boolean(m.isBold),
      },
    ];
  }

  const headUsed = numStr.length + labelStr.length;
  const availOnHead = Math.max(4, maxHeadChars - headUsed);

  if (fullGloss.length <= availOnHead) {
    return [
      {
        headNumber: numStr,
        headLabel: labelStr,
        glossText: fullGloss,
        isHead: true,
        isBold: Boolean(m.isBold),
      },
    ];
  }

  // Fit clean prefix onto head column if at least 4 chars fit, otherwise push whole gloss to indented column(s)
  let headGloss = '';
  let restGloss = fullGloss;
  if (availOnHead >= 5) {
    const windowStr = fullGloss.slice(0, availOnHead);
    let cut = availOnHead;
    for (let i = windowStr.length - 1; i >= 3; i--) {
      if (windowStr[i] === '、' || windowStr[i] === '・') {
        cut = i + 1;
        break;
      }
    }
    headGloss = fullGloss.slice(0, cut);
    restGloss = fullGloss.slice(cut);
  }

  const strips: MeaningVerticalStrip[] = [
    {
      headNumber: numStr,
      headLabel: labelStr,
      glossText: headGloss,
      isHead: true,
      isBold: Boolean(m.isBold),
    },
  ];

  const restChunks = splitChunkCleanly(restGloss, maxContChars);
  for (const chunk of restChunks) {
    strips.push({
      glossText: chunk,
      isHead: false,
      isBold: Boolean(m.isBold),
    });
  }

  return strips;
}

export const JodoshiScreen: React.FC<JodoshiScreenProps> = ({
  settings,
  entries = JODOSHI_ENTRIES,
  onBackToHome,
  onToggleMenu,
  onOpenWordbook,
  onStartJodoshiTimer,
  onOpenSeriousTest,
  isSyncingJodoshi = false,
  onSyncJodoshi,
}) => {
  const maxEntryId = useMemo(
    () => (entries.length > 0 ? Math.max(...entries.map(e => e.id)) : 28),
    [entries]
  );

  const [activeTab, setActiveTab] = useState<JodoshiViewTab>('chart');
  const [chartStyle, setChartStyle] = useState<JodoshiChartStyle>('cards');
  const [chartSearchQuery, setChartSearchQuery] = useState('');
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [dojoStage, setDojoStage] = useState<JodoshiDojoStage>('select');
  const [connFilter, setConnFilter] = useState<ChartFilterId>('all');
  const [showChartExamplesPanel, setShowChartExamplesPanel] = useState(false);
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);
  const [isRedSheet, setIsRedSheet] = useState(false);
  const [revealedCells, setRevealedCells] = useState<Set<string>>(new Set());
  const [selectedVerb, setSelectedVerb] = useState<JodoshiEntry | null>(null);
  const [selectedVerbIds, setSelectedVerbIds] = useState<number[]>([]);
  const [dojoSelectMode, setDojoSelectMode] = useState<'range' | 'individual'>('range');
  const [progress, setProgress] = useState<JodoshiProgress>(() => loadJodoshiProgress());

  useEffect(() => {
    const sync = () => setProgress(loadJodoshiProgress());
    window.addEventListener(JODOSHI_PROGRESS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(JODOSHI_PROGRESS_UPDATED_EVENT, sync);
  }, []);

  useEffect(() => {
    if (!isChartFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedVerb) setSelectedVerb(null);
        else setIsChartFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isChartFullscreen, selectedVerb]);

  const chartScrollRef = useRef<HTMLDivElement | null>(null);
  const fullscreenChartScrollRef = useRef<HTMLDivElement | null>(null);

  // Dojo states (Default main mode = 'sentence_written' descriptive input from underlined examples)
  const [dojoMode, setDojoMode] = useState<JodoshiDojoMode>('sentence_written');
  const [dojoRangeStart, setDojoRangeStart] = useState<number>(1);
  const [dojoRangeEnd, setDojoRangeEnd] = useState<number>(maxEntryId);
  const [dojoReviewOnly, setDojoReviewOnly] = useState<boolean>(false);
  const [writtenLimit, setWrittenLimit] = useState<'10' | '20' | 'all'>('10');

  useEffect(() => {
    setDojoRangeEnd(prev => (prev > maxEntryId ? maxEntryId : prev));
  }, [maxEntryId]);

  // Frozen session snapshot decks so background sheet polling or state changes NEVER alter or advance questions mid-session
  const [sessionWrittenDeck, setSessionWrittenDeck] = useState<WrittenQuestionItem[]>([]);
  const [sessionQuizDeck, setSessionQuizDeck] = useState<DojoQuizQuestion[]>([]);
  const [sessionFlashDeck, setSessionFlashDeck] = useState<JodoshiEntry[]>([]);
  const [sessionRangeLabel, setSessionRangeLabel] = useState<string>('');

  const [quizIndex, setQuizIndex] = useState(0);
  const [pickedChoice, setPickedChoice] = useState<number | null>(null);

  // Written input states for 'sentence_written' main mode
  const [meaningInput, setMeaningInput] = useState('');
  const [baseFormInput, setBaseFormInput] = useState('');
  const [conjugationFormInput, setConjugationFormInput] = useState('');
  const [showWrittenHint, setShowWrittenHint] = useState(false);
  const [writtenGrade, setWrittenGrade] = useState<WrittenGradeState | null>(null);

  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [missedIds, setMissedIds] = useState<number[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);
  const [stamp, setStamp] = useState<StampCelebrationData | null>(null);

  // Flashcard states
  const [flashIndex, setFlashIndex] = useState(0);
  const [isFlashFlipped, setIsFlashFlipped] = useState(false);

  const sessionStartRef = useRef<number>(Date.now());
  const meaningInputRef = useRef<HTMLInputElement | null>(null);
  const baseFormInputRef = useRef<HTMLInputElement | null>(null);
  const conjFormInputRef = useRef<HTMLInputElement | null>(null);

  const masteredSet = useMemo(() => new Set(progress.masteredIds), [progress.masteredIds]);
  const reviewSet = useMemo(() => new Set(progress.reviewIds), [progress.reviewIds]);

  const handleToggleMasteredVerb = useCallback((id: number) => {
    setProgress(toggleJodoshiMastered(id));
  }, []);

  const handleToggleReviewVerb = useCallback((id: number) => {
    setProgress(toggleJodoshiReview(id));
  }, []);

  const selectedVerbIdSet = useMemo(() => new Set(selectedVerbIds), [selectedVerbIds]);

  const toggleVerbSelection = useCallback((id: number) => {
    setSelectedVerbIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  }, []);

  const selectedEntries = useMemo(
    () => entries.filter(e => selectedVerbIdSet.has(e.id)),
    [entries, selectedVerbIdSet]
  );

  const filteredChartEntries = useMemo(() => {
    const q = chartSearchQuery.trim().toLowerCase();
    return entries.filter(e => {
      if (connFilter === '体言・その他') {
        if (
          e.connectionGroup !== '体言・連体形' &&
          e.connectionGroup !== '体言' &&
          e.connectionGroup !== 'その他'
        ) {
          return false;
        }
      } else if (connFilter !== 'all' && e.connectionGroup !== connFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(e.id) === q ||
        e.word.toLowerCase().includes(q) ||
        e.connectionDetail.toLowerCase().includes(q) ||
        e.conjugationType.toLowerCase().includes(q) ||
        e.mnemonic.toLowerCase().includes(q) ||
        e.meanings.some(
          m => m.label.toLowerCase().includes(q) || (m.gloss || '').toLowerCase().includes(q)
        )
      );
    });
  }, [entries, connFilter, chartSearchQuery]);

  // Reverse order inside LTR table so column #1 ('る') sits immediately to the left of the RIGHT-side sticky header
  const displayChartEntries = useMemo(
    () => [...filteredChartEntries].reverse(),
    [filteredChartEntries]
  );

  const connectionSpans = useMemo(
    () =>
      computeContiguousSpans(
        displayChartEntries,
        e => e.connectionGroup,
        e => e.connectionGroup
      ),
    [displayChartEntries]
  );

  const kindSpans = useMemo(
    () =>
      computeContiguousSpans(
        displayChartEntries,
        e => `${e.connectionGroup}__${e.kindGroupId}`,
        e => e.kindGroupLabel
      ),
    [displayChartEntries]
  );

  const scrollToRightEdge = useCallback(() => {
    [chartScrollRef.current, fullscreenChartScrollRef.current].forEach(el => {
      if (el) el.scrollLeft = el.scrollWidth;
    });
  }, []);

  useEffect(() => {
    if (activeTab !== 'chart' && !isChartFullscreen) return;
    const id = requestAnimationFrame(() => {
      scrollToRightEdge();
    });
    return () => cancelAnimationFrame(id);
  }, [activeTab, isChartFullscreen, connFilter, scrollToRightEdge]);

  const panChart = (deltaPx: number) => {
    const el = isChartFullscreen ? fullscreenChartScrollRef.current : chartScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: deltaPx, behavior: 'smooth' });
  };

  const toggleRevealCell = (key: string) => {
    if (!isRedSheet) return;
    setRevealedCells(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // ==================== DOJO POOL (No.RANGE / INDIVIDUAL + REVIEW) & DECKS ====================
  const dojoPool = useMemo(() => {
    if (dojoSelectMode === 'individual' && selectedVerbIds.length > 0) {
      const picked = entries.filter(e => selectedVerbIdSet.has(e.id));
      if (picked.length > 0) return picked;
    }
    const safeStart = Math.max(1, Math.min(dojoRangeStart, dojoRangeEnd));
    const safeEnd = Math.min(maxEntryId, Math.max(dojoRangeStart, dojoRangeEnd));
    let pool = entries.filter(e => e.id >= safeStart && e.id <= safeEnd);
    if (dojoReviewOnly) {
      const revs = pool.filter(e => reviewSet.has(e.id));
      if (revs.length > 0) pool = revs;
    }
    return pool.length > 0 ? pool : entries;
  }, [
    entries,
    dojoSelectMode,
    selectedVerbIds.length,
    selectedVerbIdSet,
    dojoRangeStart,
    dojoRangeEnd,
    maxEntryId,
    dojoReviewOnly,
    reviewSet,
  ]);

  const buildWrittenDeck = useCallback(
    (pool: JodoshiEntry[]): WrittenQuestionItem[] => {
      const allExamples: WrittenQuestionItem[] = pool.flatMap(entry =>
        entry.examples.map(example => ({ entry, example }))
      );
      const shuffled = [...allExamples].sort(() => Math.random() - 0.5);
      if (writtenLimit === 'all') return shuffled;
      const cap = writtenLimit === '20' ? 20 : 10;
      return shuffled.slice(0, Math.min(cap, shuffled.length));
    },
    [writtenLimit]
  );

  const buildQuizDeck = useCallback(
    (mode: JodoshiDojoMode, pool: JodoshiEntry[]): DojoQuizQuestion[] => {
      if (mode === 'flashcard' || mode === 'sentence_written') return [];

      if (mode === 'identification') {
        const rangeIds = new Set(pool.map(e => e.id));
        const matchedBank = IDENTIFICATION_BANK.filter(i => rangeIds.has(i.entryId));
        const bankToUse = matchedBank.length >= 3 ? matchedBank : IDENTIFICATION_BANK;
        const shuffled = [...bankToUse].sort(() => Math.random() - 0.5).slice(0, 10);
        return shuffled.map(item => {
          const entry = entries.find(e => e.id === item.entryId) || entries[0];
          const choices = [
            { label: item.correctLabel, isCorrect: true },
            ...item.distractors.map(d => ({ label: d, isCorrect: false })),
          ].sort(() => Math.random() - 0.5);
          return {
            entry,
            promptBadge: '助動詞 総合識別',
            promptTitle: item.sentence,
            underlineText: item.target,
            underlineIndex: item.underlineIndex,
            promptSub: `傍線部「${item.target}」 — ${item.questionText}`,
            choices,
            explanation: item.tip,
          };
        });
      }

      const poolShuffled = [...pool].sort(() => Math.random() - 0.5);
      const selected = poolShuffled.slice(0, Math.min(12, poolShuffled.length));

      return selected.map(entry => {
        if (mode === 'meaning') {
          const correctStr = entry.meanings
            .map(m => `${m.number}${m.label}${m.gloss ? `（${m.gloss}）` : ''}`)
            .join('\n');

          const uniqueMeanings = new Map<string, string>();
          for (const other of entries) {
            if (other.id === entry.id) continue;
            const str = other.meanings
              .map(m => `${m.number}${m.label}${m.gloss ? `（${m.gloss}）` : ''}`)
              .join('\n');
            if (str !== correctStr && !uniqueMeanings.has(str)) {
              uniqueMeanings.set(str, other.word);
            }
          }
          const distractors = Array.from(uniqueMeanings.keys())
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);

          const choices = [
            { label: correctStr, isCorrect: true },
            ...distractors.map(d => ({ label: d, isCorrect: false })),
          ].sort(() => Math.random() - 0.5);

          return {
            entry,
            promptBadge: `No.${entry.id} ｜ ${entry.connectionGroup}接続`,
            promptTitle: entry.word,
            promptSub: 'この助動詞の意味の組み合わせとして正しいものはどれか？',
            choices,
            explanation: entry.mnemonic,
          };
        }

        if (mode === 'connection') {
          const correctConn = entry.connectionDetail;
          const distinctConns = Array.from(
            new Set(entries.map(e => e.connectionDetail))
          ).filter(c => c !== correctConn);
          const distractors = distinctConns.sort(() => Math.random() - 0.5).slice(0, 3);
          const choices = [
            { label: correctConn, isCorrect: true },
            ...distractors.map(d => ({ label: d, isCorrect: false })),
          ].sort(() => Math.random() - 0.5);

          return {
            entry,
            promptBadge: `No.${entry.id} ｜ ${entry.meanings[0]?.label || ''}`,
            promptTitle: entry.word,
            promptSub: 'この助動詞の正確な「接続」はどれか？',
            choices,
            explanation: `${entry.mnemonic}（分類：${entry.connectionGroup}接続）`,
          };
        }

        const askType = Math.random() < 0.35;
        if (askType) {
          const correctType = entry.conjugationType;
          const distinctTypes = Array.from(
            new Set(entries.map(e => e.conjugationType))
          ).filter(t => t !== correctType);
          const distractors = distinctTypes.sort(() => Math.random() - 0.5).slice(0, 3);
          const choices = [
            { label: correctType, isCorrect: true },
            ...distractors.map(d => ({ label: d, isCorrect: false })),
          ].sort(() => Math.random() - 0.5);

          return {
            entry,
            promptBadge: `No.${entry.id} ｜ ${entry.connectionGroup}接続`,
            promptTitle: entry.word,
            promptSub: 'この助動詞の「活用の型」はどれか？',
            choices,
            explanation: `${entry.word}は【${entry.conjugationType}】：${CONJUGATION_ROWS.map(
              r => `${r.label}=${entry.conjugations[r.key]}`
            ).join('・')}`,
          };
        }

        const candidateRows = CONJUGATION_ROWS.filter(r => entry.conjugations[r.key] !== '◯');
        const pickedRow =
          candidateRows[Math.floor(Math.random() * candidateRows.length)] || CONJUGATION_ROWS[2];
        const rawAns = entry.conjugations[pickedRow.key];

        const allFormValues = Array.from(
          new Set(
            entries.flatMap(e =>
              CONJUGATION_ROWS.map(r => e.conjugations[r.key]).filter(v => v !== '◯')
            )
          )
        ).filter(v => v !== rawAns);

        const distractors = allFormValues.sort(() => Math.random() - 0.5).slice(0, 3);
        const choices = [
          {
            label: formatSplitForText(rawAns),
            sub: rawAns.includes('/') ? '（スラッシュ左＝右欄、右＝左欄）' : undefined,
            isCorrect: true,
          },
          ...distractors.map(d => ({
            label: formatSplitForText(d),
            isCorrect: false,
          })),
        ].sort(() => Math.random() - 0.5);

        return {
          entry,
          promptBadge: `No.${entry.id} ｜ ${entry.conjugationType}`,
          promptTitle: entry.word,
          promptSub: `「${entry.word}」の【${pickedRow.label}】はどれか？`,
          visualConjugationPreview: rawAns,
          choices,
          explanation: `${entry.word}（${entry.conjugationType}）の${pickedRow.label}は「${formatSplitForText(rawAns)}」。${entry.mnemonic}`,
        };
      });
    },
    [entries]
  );

  const writtenDeck = sessionWrittenDeck;
  const quizDeck = sessionQuizDeck;
  const activeFlashPool = sessionFlashDeck.length > 0 ? sessionFlashDeck : dojoPool;
  const activeDeckLength =
    dojoMode === 'sentence_written' ? writtenDeck.length : quizDeck.length;
  const currentWrittenItem = writtenDeck[quizIndex] || null;
  const currentQuestion = quizDeck[quizIndex] || null;
  const currentFlashEntry =
    activeFlashPool[flashIndex % Math.max(1, activeFlashPool.length)] || null;

  const startDojoSession = (targetMode: JodoshiDojoMode = dojoMode) => {
    setDojoMode(targetMode);
    playCardFlipSound(0.35);

    const snapshotPool = [...dojoPool];
    const lbl =
      dojoSelectMode === 'individual' && selectedVerbIds.length > 0
        ? `個別選択（${snapshotPool.length}語）`
        : dojoReviewOnly
        ? `要復習（${snapshotPool.length}語）`
        : `No.${dojoRangeStart}〜${dojoRangeEnd}`;
    setSessionRangeLabel(lbl);

    if (targetMode === 'sentence_written') {
      setSessionWrittenDeck(buildWrittenDeck(snapshotPool));
      setSessionQuizDeck([]);
      setSessionFlashDeck([]);
    } else if (targetMode === 'flashcard') {
      setSessionWrittenDeck([]);
      setSessionQuizDeck([]);
      setSessionFlashDeck(snapshotPool);
    } else {
      setSessionWrittenDeck([]);
      setSessionQuizDeck(buildQuizDeck(targetMode, snapshotPool));
      setSessionFlashDeck([]);
    }

    setQuizIndex(0);
    setPickedChoice(null);
    setMeaningInput('');
    setBaseFormInput('');
    setConjugationFormInput('');
    setShowWrittenHint(false);
    setWrittenGrade(null);
    setCorrectCount(0);
    setCombo(0);
    setBestCombo(0);
    setMissedIds([]);
    setQuizFinished(false);
    setFlashIndex(0);
    setIsFlashFlipped(false);
    sessionStartRef.current = Date.now();
    setDojoStage('play');
  };

  const applyRangePreset = (start: number, end: number, reviewOnly = false) => {
    setDojoSelectMode('range');
    setDojoRangeStart(start);
    setDojoRangeEnd(end);
    setDojoReviewOnly(reviewOnly);
  };

  const handleSubmitWritten = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWrittenItem || writtenGrade) return;

    const result = gradeJodoshiWrittenAnswer(
      currentWrittenItem.example,
      meaningInput,
      baseFormInput,
      conjugationFormInput
    );

    setWrittenGrade({
      meaningInput,
      baseFormInput,
      conjugationFormInput,
      ...result,
    });

    if (result.allOk) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setBestCombo(b => Math.max(b, nextCombo));
      setCorrectCount(c => c + 1);
      playQuizPinponSound(settings.soundVolume);
      if (nextCombo >= 3 && nextCombo % 3 === 0) {
        playHyoshigiSound(settings.soundVolume, 2);
        setStamp({
          id: Date.now(),
          sealText: nextCombo >= 6 ? '達人' : '見事',
          label: `${nextCombo}連続 全項目正解！`,
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
      }
    } else {
      setCombo(0);
      setMissedIds(prev =>
        prev.includes(currentWrittenItem.entry.id)
          ? prev
          : [...prev, currentWrittenItem.entry.id]
      );
      playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleSelectChoice = (idx: number) => {
    if (pickedChoice !== null || !currentQuestion) return;
    setPickedChoice(idx);
    const chosen = currentQuestion.choices[idx];
    if (chosen?.isCorrect) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      setBestCombo(b => Math.max(b, nextCombo));
      setCorrectCount(c => c + 1);
      playQuizPinponSound(settings.soundVolume);

      if (nextCombo >= 3 && nextCombo % 3 === 0) {
        playHyoshigiSound(settings.soundVolume, 2);
        setStamp({
          id: Date.now(),
          sealText: nextCombo >= 6 ? '達人' : '見事',
          label: `${nextCombo}連続 助動詞正解！`,
          tone: nextCombo >= 6 ? 'gold' : 'crimson',
        });
      }
    } else {
      setCombo(0);
      setMissedIds(prev =>
        prev.includes(currentQuestion.entry.id) ? prev : [...prev, currentQuestion.entry.id]
      );
      playQuizBubuuSound(settings.soundVolume);
    }
  };

  const handleNextQuestion = () => {
    playCardFlipSound(0.35);
    if (quizIndex + 1 >= activeDeckLength) {
      setQuizFinished(true);
      const elapsedSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000));
      recordLearningSession({
        durationSeconds: elapsedSec,
        wordsCount: activeDeckLength,
        rangeStart: dojoRangeStart,
        rangeEnd: dojoRangeEnd,
        displayMode: settings.displayMode,
        completed: true,
        correctCount,
        totalQuestions: activeDeckLength,
      });
      if (correctCount >= Math.ceil(activeDeckLength * 0.75)) {
        playDojoFanfareSound(settings.soundVolume);
        setStamp({
          id: Date.now(),
          sealText: '免許',
          label: '助動詞練習 修了！',
          subLabel: `${correctCount}/${activeDeckLength} 問正解`,
          tone: 'gold',
        });
      }
      return;
    }
    setQuizIndex(i => i + 1);
    setPickedChoice(null);
    setMeaningInput('');
    setBaseFormInput('');
    setConjugationFormInput('');
    setShowWrittenHint(false);
    setWrittenGrade(null);
  };

  useEffect(() => {
    if (
      activeTab === 'dojo' &&
      dojoStage === 'play' &&
      dojoMode === 'sentence_written' &&
      !writtenGrade &&
      !quizFinished
    ) {
      const id = requestAnimationFrame(() => {
        meaningInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [activeTab, dojoStage, dojoMode, quizIndex, writtenGrade, quizFinished]);

  const countByGroup = useMemo(() => {
    return {
      all: entries.length,
      未然形: entries.filter(e => e.connectionGroup === '未然形').length,
      連用形: entries.filter(e => e.connectionGroup === '連用形').length,
      終止形: entries.filter(e => e.connectionGroup === '終止形').length,
      other: entries.filter(
        e =>
          e.connectionGroup === '体言・連体形' ||
          e.connectionGroup === '体言' ||
          e.connectionGroup === 'その他'
      ).length,
    };
  }, [entries]);

  const renderChartTable = (isFullscreenMode = false) => (
    <div
      ref={isFullscreenMode ? fullscreenChartScrollRef : chartScrollRef}
      className={`w-full overflow-x-auto rounded-2xl border-2 border-[#B8AFA0] dark:border-[#4A3F37] wa-jodoshi-cell-bg shadow-sm ${
        isFullscreenMode ? 'flex-1 min-h-0 overflow-y-auto' : ''
      }`}
    >
      <table className="border-collapse text-[#1F1B18] dark:text-[#F2ECE1] min-w-full w-max" style={{ direction: 'ltr' }}>
        <thead>
          {/* Row 1: 接続 (Merged Groups — larger Gothic font for clear legibility) */}
          <tr>
            {connectionSpans.map((grp, idx) => (
              <th
                key={`${grp.key}-${idx}`}
                colSpan={grp.span}
                className="border border-[#BFB5A2] dark:border-[#4A3F37] wa-jodoshi-head-bg px-2 py-1.5 text-center font-sans font-bold text-xs sm:text-sm tracking-[0.12em] whitespace-nowrap"
              >
                {grp.label}
              </th>
            ))}
            <th
              rowSpan={2}
              className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-1 text-center align-middle"
            >
              <div className="inline-flex flex-row-reverse items-center justify-center gap-0.5 leading-none">
                <span className="wa-vertical-nowrap block font-mincho font-bold text-[10px] tracking-wider border-l border-[#BFB5A2] dark:border-[#55493E] pl-0.5">
                  接続
                </span>
                <span className="wa-vertical-nowrap block font-mincho font-bold text-[10px] tracking-wider">
                  助動詞の種類
                </span>
              </div>
            </th>
          </tr>

          {/* Row 2: 助動詞の種類 — Native vertical-rl blocks flowing right-to-left (WebKit-safe, zero overlap) */}
          <tr>
            {kindSpans.map((grp, idx) => {
              const kindItems = grp.label
                .split(/[\n・]+/)
                .map(s => s.trim())
                .filter(Boolean);
              return (
                <th
                  key={`${grp.key}-${idx}`}
                  colSpan={grp.span}
                  className="border border-[#BFB5A2] dark:border-[#4A3F37] wa-jodoshi-subhead-bg px-1 py-1.5 text-center align-middle"
                >
                  <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto px-0.5 font-mincho font-bold text-[10px] sm:text-[11px] leading-[1.2]">
                    {kindItems.map((item, li) => (
                      <div key={li} className="w-[14px] sm:w-[15px] shrink-0 flex flex-col items-center">
                        <span className="wa-vertical-nowrap inline-block">{toVertDisplay(item)}</span>
                      </div>
                    ))}
                  </div>
                </th>
              );
            })}
          </tr>

          {/* Row 3: Dusty-rose 助動詞名（基本形）バンド + 統一高さチェックボックス行 */}
          <tr className="border-b-2 border-[#9E9382] dark:border-[#5C4E42]">
            {displayChartEntries.map(entry => {
              const isMastered = masteredSet.has(entry.id);
              const isReview = reviewSet.has(entry.id);
              const isChecked = selectedVerbIdSet.has(entry.id);
              return (
                <th
                  key={entry.id}
                  className={`border border-[#BFB5A2] dark:border-[#4A3F37] px-1 py-1.5 text-center align-top min-w-[46px] transition-colors ${
                    isChecked
                      ? 'bg-[#FCE3DF] dark:bg-[#5E322E] ring-1 ring-inset ring-[#B83B2A]'
                      : 'wa-jodoshi-rose'
                  }`}
                >
                  <div className="flex flex-col items-center justify-start">
                    {/* Fixed uniform checkbox row across all columns */}
                    <div className="h-5 w-full flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          toggleVerbSelection(entry.id);
                        }}
                        title={isChecked ? `${entry.word} の選択を解除` : `${entry.word} を個別選択に追加`}
                        className={`w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[#B83B2A] border-[#B83B2A] text-[#FCF9F2]'
                            : 'bg-[#FCF9F2]/90 dark:bg-[#2E2621] border-[#A89E8B] dark:border-[#6A5E52] text-transparent hover:border-[#B83B2A]'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    {/* Base form displayed consistently */}
                    <button
                      type="button"
                      onClick={() => setSelectedVerb(entry)}
                      className="mt-1 w-full cursor-pointer hover:opacity-80 group flex flex-col items-center justify-start text-center"
                      title={`${entry.word} の詳細と例文を見る`}
                    >
                      <VerticalConjugationCell value={entry.word} compact />
                      <span className="h-2 mt-0.5 flex items-center justify-center">
                        {(isMastered || isReview) && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isMastered ? 'bg-[#2F5D46]' : 'bg-[#B46914]'
                            }`}
                          />
                        )}
                      </span>
                    </button>
                  </div>
                </th>
              );
            })}
            <th className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-rose-head-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-1.5 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                基本形
              </span>
            </th>
          </tr>
        </thead>

        <tbody>
          {/* Row 4: 意味 — Explicit vertical strips right-to-left with hanging indent; column width auto-adapts with ZERO overlap */}
          <tr className="border-b-2 border-[#9E9382] dark:border-[#5C4E42]">
            {displayChartEntries.map(entry => {
              const cellKey = `${entry.id}-meanings`;
              const hidden = isRedSheet && !revealedCells.has(cellKey);
              const allStrips = entry.meanings.flatMap(m => splitMeaningToVerticalStrips(m, 11, 10));
              return (
                <td
                  key={entry.id}
                  onClick={() => toggleRevealCell(cellKey)}
                  className={`border border-[#BFB5A2] dark:border-[#4A3F37] px-1.5 py-1.5 text-center align-top min-w-[46px] transition-colors ${
                    isRedSheet ? 'cursor-pointer' : ''
                  } ${hidden ? 'bg-[#FDF2F0] dark:bg-[#3A201E]' : 'wa-jodoshi-cell-bg'}`}
                >
                  {hidden ? (
                    <div className="py-10 text-center">
                      <span className="wa-vertical-nowrap inline-block text-[10px] font-bold text-[#B83B2A]">
                        タップ表示
                      </span>
                    </div>
                  ) : (
                    <div
                      onClick={e => {
                        if (!isRedSheet) {
                          e.stopPropagation();
                          setSelectedVerb(entry);
                        }
                      }}
                      className={`inline-flex flex-row-reverse items-start justify-center gap-[3px] mx-auto px-0.5 text-[#1F1B18] dark:text-[#F2ECE1] ${
                        !isRedSheet ? 'cursor-pointer' : ''
                      }`}
                    >
                      {allStrips.map((strip, si) => (
                        <div
                          key={si}
                          className={`w-[15px] sm:w-[16px] shrink-0 flex flex-col items-center leading-[1.28] ${
                            strip.isHead ? '' : 'pt-[1.05em]'
                          }`}
                        >
                          <span className="wa-vertical-nowrap inline-block text-left">
                            {strip.isHead && (
                              <strong
                                className={`text-[10px] sm:text-[11px] ${
                                  strip.isBold
                                    ? 'font-extrabold text-[#B83B2A] dark:text-[#FF9E8E] underline decoration-[#B83B2A]/45'
                                    : 'font-bold text-[#8C2A1C] dark:text-[#F09A8C]'
                                }`}
                              >
                                {strip.headNumber}
                                {strip.headLabel}
                              </strong>
                            )}
                            {strip.glossText && (
                              <span
                                className={`text-[9.5px] sm:text-[10px] ${
                                  strip.isBold
                                    ? 'font-semibold text-[#1F1B18] dark:text-[#F5EFE6]'
                                    : 'text-[#4F473E] dark:text-[#C2B8AA]'
                                }`}
                              >
                                {strip.glossText}
                              </span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-subhead-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-1.5 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px] tracking-[0.35em]">
                意味
              </span>
            </th>
          </tr>

          {/* Row 5: 基本形 (Rose highlight band right above 未然形) */}
          <tr>
            {displayChartEntries.map(entry => (
              <td
                key={entry.id}
                onClick={() => setSelectedVerb(entry)}
                className="border border-[#BFB5A2] dark:border-[#4A3F37] wa-jodoshi-rose px-1 py-1 text-center align-middle cursor-pointer hover:brightness-95"
              >
                <VerticalConjugationCell value={entry.word} compact />
              </td>
            ))}
            <th className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-rose-head-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-1 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                基本形
              </span>
            </th>
          </tr>

          {/* Rows 6–11: 未然形〜命令形 */}
          {CONJUGATION_ROWS.map((rowDef, rIdx) => (
            <tr
              key={rowDef.key}
              className={
                rIdx === CONJUGATION_ROWS.length - 1 ? 'border-b-2 border-[#9E9382] dark:border-[#5C4E42]' : ''
              }
            >
              {displayChartEntries.map(entry => {
                const cellKey = `${entry.id}-${rowDef.key}`;
                const hidden = isRedSheet && !revealedCells.has(cellKey);
                const val = entry.conjugations[rowDef.key];
                return (
                  <td
                    key={entry.id}
                    onClick={() => {
                      if (isRedSheet) toggleRevealCell(cellKey);
                      else setSelectedVerb(entry);
                    }}
                    className={`border border-[#BFB5A2] dark:border-[#4A3F37] px-1 py-0.5 text-center align-middle min-h-[26px] cursor-pointer transition-colors ${
                      hidden
                        ? 'bg-[#FDF2F0] dark:bg-[#3A201E]'
                        : 'wa-jodoshi-cell-bg hover:bg-[#F5F0E6] dark:hover:bg-[#2E2720]'
                    }`}
                  >
                    {hidden ? (
                      <span className="text-[10px] font-bold text-[#B83B2A]">？</span>
                    ) : (
                      <VerticalConjugationCell value={val} compact />
                    )}
                  </td>
                );
              })}
              <th className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-0.5 text-center align-middle">
                <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                  {rowDef.label}
                </span>
              </th>
            </tr>
          ))}

          {/* Row 12: 活用の型 */}
          <tr className="border-b-2 border-[#9E9382] dark:border-[#5C4E42]">
            {displayChartEntries.map(entry => {
              const cellKey = `${entry.id}-type`;
              const hidden = isRedSheet && !revealedCells.has(cellKey);
              return (
                <td
                  key={entry.id}
                  onClick={() => {
                    if (isRedSheet) toggleRevealCell(cellKey);
                    else setSelectedVerb(entry);
                  }}
                  className={`border border-[#BFB5A2] dark:border-[#4A3F37] px-1 py-1 text-center align-middle cursor-pointer ${
                    hidden ? 'bg-[#FDF2F0] dark:bg-[#3A201E]' : 'wa-jodoshi-subhead-bg'
                  }`}
                >
                  {hidden ? (
                    <span className="text-[10px] font-bold text-[#B83B2A]">？</span>
                  ) : (
                    <span className="wa-vertical-nowrap inline-block font-mincho font-semibold text-[10px] leading-tight">
                      {toVertDisplay(entry.conjugationType)}
                    </span>
                  )}
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-1 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                活用の型
              </span>
            </th>
          </tr>

          {/* Row 13: 接続詳細 — Explicit vertical strips right-to-left */}
          <tr>
            {displayChartEntries.map(entry => {
              const cellKey = `${entry.id}-conn`;
              const hidden = isRedSheet && !revealedCells.has(cellKey);
              const connChunks = splitChunkCleanly(entry.connectionDetail, 8);
              return (
                <td
                  key={entry.id}
                  onClick={() => {
                    if (isRedSheet) toggleRevealCell(cellKey);
                    else setSelectedVerb(entry);
                  }}
                  className={`border border-[#BFB5A2] dark:border-[#4A3F37] px-1 py-1 text-center align-top cursor-pointer ${
                    hidden ? 'bg-[#FDF2F0] dark:bg-[#3A201E]' : 'wa-jodoshi-subhead-bg'
                  }`}
                >
                  {hidden ? (
                    <span className="wa-vertical-nowrap inline-block text-[10px] font-bold text-[#B83B2A]">
                      タップ
                    </span>
                  ) : (
                    <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto px-0.5 font-mincho text-[9px] sm:text-[9.5px] leading-[1.24] text-[#3F3831] dark:text-[#D5CCC0]">
                      {connChunks.map((chunk, ci) => (
                        <div key={ci} className="w-[13px] sm:w-[14px] shrink-0 flex flex-col items-center">
                          <span className="wa-vertical-nowrap inline-block text-left">{chunk}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[#A89E8B] dark:border-[#4A3F37] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-10 min-w-[40px] px-1 py-1 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px] tracking-[0.3em]">
                接続
              </span>
            </th>
          </tr>
        </tbody>
      </table>
    </div>
  );

  const renderReadableCardList = () => {
    if (filteredChartEntries.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-[var(--wa-border-strong)] bg-[var(--wa-surface)] p-10 text-center space-y-3">
          <p className="font-mincho text-base font-bold text-[var(--wa-ink)]">
            一致する助動詞が見つかりませんでした
          </p>
          <p className="text-xs text-[var(--wa-ink-muted)]">
            検索語句や接続の絞り込みを解除してお試しください。
          </p>
          <button
            type="button"
            onClick={() => {
              setConnFilter('all');
              setChartSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] text-xs font-bold cursor-pointer"
          >
            絞り込みをリセット
          </button>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredChartEntries.map(entry => {
          const isMastered = masteredSet.has(entry.id);
          const isReview = reviewSet.has(entry.id);
          const isChecked = selectedVerbIdSet.has(entry.id);
          const meaningKey = `${entry.id}-meanings`;
          const meanHidden = isRedSheet && !revealedCells.has(meaningKey);

          return (
            <article
              key={entry.id}
              className={`rounded-2xl border bg-[var(--wa-surface)] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-[var(--wa-shadow-card)] transition-colors ${
                isChecked
                  ? 'border-[var(--wa-season-accent)] ring-1 ring-[var(--wa-season-accent)]/35'
                  : 'border-[var(--wa-border)] hover:border-[var(--wa-season-accent)]/60'
              }`}
            >
              <div className="space-y-3">
                {/* Card Header: Checkbox, Word, Connection & Status Actions */}
                <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-[var(--wa-border-subtle)]">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleVerbSelection(entry.id)}
                      aria-label={isChecked ? `${entry.word} の選択を解除` : `${entry.word} を選択`}
                      className={`mt-1 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        isChecked
                          ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                          : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border-strong)] text-transparent hover:border-[var(--wa-season-accent)]'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-mono text-[11px] text-[var(--wa-ink-muted)]">
                          No.{entry.id}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedVerb(entry)}
                          className="font-mincho text-2xl font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] hover:underline cursor-pointer leading-none"
                        >
                          {entry.word}
                        </button>
                        <span className="text-[11px] font-semibold text-[var(--wa-ink-muted)]">
                          {entry.conjugationType}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--wa-ink-muted)] mt-1 leading-snug">
                        <span className="font-bold text-[var(--wa-ink)]">
                          {entry.connectionGroup}接続：
                        </span>
                        {entry.connectionDetail}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleReviewVerb(entry.id)}
                      aria-label={isReview ? '要復習を解除' : '要復習に登録'}
                      className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                        isReview
                          ? 'bg-[#FAF2E6] dark:bg-[#2F2519] border-[#A86D3A]/45 text-[#A86D3A] dark:text-[#E8BA78]'
                          : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[#A86D3A]'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isReview ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleMasteredVerb(entry.id)}
                      aria-label={isMastered ? '覚えた済みを解除' : '覚えたにする'}
                      className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                        isMastered
                          ? 'bg-[#EEF3EF] dark:bg-[#192D1A] border-[#3F6351]/50 text-[#3F6351] dark:text-[#86CE9F]'
                          : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[#3F6351]'
                      }`}
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Horizontal 6-Column Conjugation Grid (easy to scan on phone/iPad/desktop) */}
                <div className="rounded-xl overflow-hidden border border-[var(--wa-border)]">
                  <div className="grid grid-cols-6 bg-[var(--wa-surface-alt)] border-b border-[var(--wa-border)] text-center">
                    {CONJUGATION_ROWS.map((r, i) => (
                      <div
                        key={r.key}
                        className={`py-1 text-[10px] font-bold text-[var(--wa-ink-muted)] ${
                          i < 5 ? 'border-r border-[var(--wa-border-subtle)]' : ''
                        }`}
                      >
                        {r.label.replace('形', '')}
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-6 bg-[var(--wa-surface)] text-center">
                    {CONJUGATION_ROWS.map((r, i) => {
                      const cellKey = `${entry.id}-${r.key}`;
                      const hidden = isRedSheet && !revealedCells.has(cellKey);
                      const raw = entry.conjugations[r.key];
                      return (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => {
                            if (isRedSheet) toggleRevealCell(cellKey);
                            else setSelectedVerb(entry);
                          }}
                          className={`py-2 px-0.5 text-xs font-mincho font-semibold leading-tight flex items-center justify-center min-h-[40px] cursor-pointer transition-colors ${
                            i < 5 ? 'border-r border-[var(--wa-border-subtle)]' : ''
                          } ${
                            hidden
                              ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] text-[var(--wa-season-accent)] font-sans font-bold'
                              : 'text-[var(--wa-ink)] hover:bg-[var(--wa-surface-alt)]/60'
                          }`}
                        >
                          {hidden ? '？' : raw === '◯' ? '—' : raw}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Meanings Block */}
                <div
                  onClick={() => {
                    if (isRedSheet) toggleRevealCell(meaningKey);
                  }}
                  className={`rounded-xl p-3 border transition-colors ${
                    meanHidden
                      ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A2226] border-[var(--wa-season-accent)]/35 cursor-pointer text-center py-5'
                      : 'bg-[var(--wa-surface-alt)]/55 border-[var(--wa-border-subtle)]'
                  }`}
                >
                  {meanHidden ? (
                    <span className="text-xs font-bold text-[var(--wa-season-accent)]">
                      タップして意味を表示
                    </span>
                  ) : (
                    <JodoshiMeaningLines
                      meanings={entry.meanings}
                      size="sm"
                      showMnemonics={false}
                      showTips={false}
                    />
                  )}
                </div>

                {/* Compact Mnemonic / Tip Note */}
                {!meanHidden && (entry.mnemonic || entry.identificationTip) && (
                  <div className="space-y-1 text-[11px] leading-relaxed text-[var(--wa-ink-muted)] px-0.5">
                    {entry.mnemonic && (
                      <p>
                        <span className="font-bold text-[#7A5324] dark:text-[#ECC884]">
                          覚え方：
                        </span>
                        {entry.mnemonic}
                      </p>
                    )}
                    {entry.identificationTip && (
                      <p>
                        <span className="font-bold text-[#3F6351] dark:text-[#8CCBA9]">
                          見分け方：
                        </span>
                        {entry.identificationTip}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Card Footer */}
              <div className="pt-2.5 border-t border-[var(--wa-border-subtle)] flex items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-[var(--wa-ink-muted)] font-mono">
                  例文 {entry.examples.length}件
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedVerb(entry)}
                  className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F4B8BE] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>詳細・例文を見る</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen washi-canvas text-[var(--wa-ink)] flex flex-col select-none relative z-10">
      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

      {/* Fullscreen Chart-Only Overlay */}
      {isChartFullscreen && (
        <div className="fixed inset-0 z-50 h-[100dvh] w-screen bg-[var(--wa-bg)] flex flex-col overflow-hidden">
          <div className="shrink-0 px-2.5 sm:px-4 py-1.5 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/95 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap text-[11px]">
              {(
                [
                  { id: 'all', label: `すべて(${countByGroup.all})` },
                  { id: '未然形', label: `未然(${countByGroup.未然形})` },
                  { id: '連用形', label: `連用(${countByGroup.連用形})` },
                  { id: '終止形', label: `終止(${countByGroup.終止形})` },
                  { id: '体言・その他', label: `体言他(${countByGroup.other})` },
                ] as Array<{ id: ChartFilterId; label: string }>
              ).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setConnFilter(tab.id)}
                  className={`px-2 py-1 rounded-md border font-semibold cursor-pointer ${
                    connFilter === tab.id
                      ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FCF9F2]'
                      : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setIsRedSheet(r => !r);
                  setRevealedCells(new Set());
                }}
                className={`px-2.5 py-1 rounded-md border font-semibold flex items-center gap-1 cursor-pointer ${
                  isRedSheet
                    ? 'bg-[var(--wa-season-soft)] border-[#9E4B54] text-[#9E4B54] dark:text-[#F09BA4]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)]'
                }`}
              >
                {isRedSheet ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>赤シート</span>
              </button>
              <button
                type="button"
                onClick={() => panChart(-320)}
                className="px-2 py-1 rounded-md border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-[var(--wa-ink)] font-semibold flex items-center gap-0.5 cursor-pointer"
                title="左へスクロール"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">左へ</span>
              </button>
              <button
                type="button"
                onClick={scrollToRightEdge}
                className="px-2 py-1 rounded-md border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-[var(--wa-ink)] font-semibold flex items-center gap-0.5 cursor-pointer"
                title="右端へ戻る"
              >
                <span className="hidden sm:inline">右端</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsChartFullscreen(false)}
                className="px-3 py-1 rounded-md bg-[#211918] text-[#FCF9F2] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>閉じる (Esc)</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-1.5 sm:p-2 overflow-hidden">
            {renderChartTable(true)}
          </div>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-[var(--wa-surface)]/92 border-b border-[var(--wa-border-subtle)] backdrop-blur-md px-3 sm:px-6 py-2">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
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
              className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink)] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ホーム</span>
            </button>
            <SiteLogo className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-mincho text-sm sm:text-lg font-bold text-[var(--wa-ink)] truncate">
                古文助動詞 活用表・練習
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>

            {onSyncJodoshi && (
              <button
                type="button"
                onClick={onSyncJodoshi}
                disabled={isSyncingJodoshi}
                className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold text-[#3F6351] dark:text-[#86CE9F] flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                title="スプレッドシート最新同期"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingJodoshi ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isSyncingJodoshi ? '同期中' : '同期'}</span>
              </button>
            )}

            {onStartJodoshiTimer && (
              <button
                type="button"
                onClick={() => {
                  if (selectedEntries.length > 0) {
                    onStartJodoshiTimer(
                      selectedEntries,
                      `個別選択（${selectedEntries.length}語）`
                    );
                    return;
                  }
                  const list = activeTab === 'chart' ? filteredChartEntries : dojoPool;
                  const lbl =
                    activeTab === 'chart'
                      ? connFilter === 'all'
                        ? `全${entries.length}助動詞`
                        : `${connFilter}接続`
                      : `No.${dojoRangeStart}〜${dojoRangeEnd}`;
                  onStartJodoshiTimer(list, lbl);
                }}
                className="min-h-[38px] px-3 py-1 rounded-xl bg-[#9E4B54] hover:bg-[#873E46] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                title="選択中または現在の範囲でタイマー練習を開始"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {selectedEntries.length > 0
                    ? `選択${selectedEntries.length}語でタイマー`
                    : 'タイマー練習へ'}
                </span>
              </button>
            )}

            {activeTab === 'chart' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsChartFullscreen(true)}
                  className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink)] text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  title="助動詞の表だけを全画面表示"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>全画面</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsRedSheet(r => !r);
                    setRevealedCells(new Set());
                  }}
                  className={`min-h-[38px] px-2.5 py-1 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                    isRedSheet
                      ? 'bg-[var(--wa-season-soft)] border-[#9E4B54] text-[#9E4B54] dark:text-[#F09BA4]'
                      : 'bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-sub)]'
                  }`}
                >
                  {isRedSheet ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>赤シート</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsPdfOpen(true)}
              className="min-h-[38px] px-2.5 py-1 rounded-xl bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              title="助動詞をPDF出力"
            >
              <FileDown className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
              <span className="hidden sm:inline">PDF出力</span>
            </button>

            <button
              type="button"
              onClick={() => setIsToolsOpen(v => !v)}
              aria-expanded={isToolsOpen}
              className={`min-h-[38px] px-2.5 py-1 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                isToolsOpen || connFilter !== 'all' || Boolean(chartSearchQuery.trim())
                  ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                  : 'bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
              }`}
              title="ツール・絞り込みを開閉"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isToolsOpen ? 'ツールを閉じる' : 'ツール'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  isToolsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* Mode Tabs: Card/Chart Guide vs Practice (collapsible extra tools inside) */}
        {isToolsOpen && (
        <div className="max-w-7xl mx-auto mt-2 flex flex-wrap items-center justify-between gap-2 animate-wa-rise">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('chart')}
                className={`min-h-[34px] px-3.5 py-1 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'chart'
                    ? 'bg-[var(--wa-season-accent)] text-[#FCF9F2] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>一覧・活用表（全{entries.length}語）</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('dojo');
                  setDojoStage('select');
                }}
                className={`min-h-[34px] px-3.5 py-1 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  activeTab === 'dojo'
                    ? 'bg-[var(--wa-season-accent)] text-[#FCF9F2] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>練習モード</span>
              </button>
            </div>

            {activeTab === 'chart' && (
              <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs">
                <button
                  type="button"
                  onClick={() => setChartStyle('cards')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    chartStyle === 'cards'
                      ? 'bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-xs'
                      : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>見やすいカード</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartStyle('table')}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    chartStyle === 'table'
                      ? 'bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-xs'
                      : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  <span>縦書き活用表</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[var(--wa-ink-sub)]">
            <span className="px-2 py-0.5 rounded-lg bg-[#EEF5F1] dark:bg-[#1B2B23] border border-[#3F6351]/35 text-[#3F6351] dark:text-[#86CE9F] font-bold">
              覚えた {masteredSet.size}/{entries.length}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-[#FBF4E8] dark:bg-[#2F261A] border border-[#A86D3A]/35 text-[#A86D3A] dark:text-[#E8BA78] font-bold">
              要復習 {reviewSet.size}
            </span>
            <button
              type="button"
              onClick={onOpenWordbook}
              className="min-h-[28px] px-2.5 py-0.5 rounded-lg bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <BookOpen className="w-3 h-3 text-[var(--wa-season-accent)]" />
              <span>単語帳</span>
            </button>
          </div>
        </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-2.5 sm:px-5 py-2.5 pb-24 sm:py-3 sm:pb-24 md:pb-4 flex flex-col gap-2.5">
        {activeTab === 'chart' ? (
          /* ================= 1. COMPACT SINGLE-SCREEN VERTICAL CHART ================= */
          <div className="space-y-2 animate-wa-rise">
            {/* Compact Filter & Selection Bar (collapsible) */}
            {isToolsOpen && (
            <div className="wa-card rounded-xl px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 flex-wrap text-[11px]">
                {(
                  [
                    { id: 'all', label: `すべて (${countByGroup.all})` },
                    { id: '未然形', label: `未然形 (${countByGroup.未然形})` },
                    { id: '連用形', label: `連用形 (${countByGroup.連用形})` },
                    { id: '終止形', label: `終止形 (${countByGroup.終止形})` },
                    { id: '体言・その他', label: `体言・他 (${countByGroup.other})` },
                  ] as Array<{ id: ChartFilterId; label: string }>
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setConnFilter(tab.id)}
                    className={`min-h-[30px] px-2.5 py-0.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                      connFilter === tab.id
                        ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FCF9F2]'
                        : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)] hover:text-[var(--wa-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--wa-ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={chartSearchQuery}
                    onChange={e => setChartSearchQuery(e.target.value)}
                    placeholder="語・意味・接続で検索..."
                    className="h-[30px] w-40 sm:w-48 pl-7 pr-6 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs text-[var(--wa-ink)] placeholder-[var(--wa-ink-muted)]/70 focus:outline-none focus:border-[var(--wa-season-accent)]"
                  />
                  {chartSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setChartSearchQuery('')}
                      aria-label="検索をクリア"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowChartExamplesPanel(s => !s)}
                  className={`min-h-[30px] px-2.5 py-0.5 rounded-lg border font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                    showChartExamplesPanel
                      ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FCF9F2]'
                      : 'bg-[var(--wa-season-soft)]/60 border-[var(--wa-season-accent)]/35 text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] hover:bg-[var(--wa-season-soft)]'
                  }`}
                >
                  <ScrollText className="w-3 h-3" />
                  <span>{showChartExamplesPanel ? '例文一覧を閉じる' : '例文一覧'}</span>
                </button>
                {chartStyle === 'table' && (
                  <>
                    <button
                      type="button"
                      onClick={() => panChart(-320)}
                      className="min-h-[30px] px-2 py-0.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] text-[var(--wa-ink)] font-semibold flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>左へ</span>
                    </button>
                    <button
                      type="button"
                      onClick={scrollToRightEdge}
                      className="min-h-[30px] px-2 py-0.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] text-[var(--wa-ink)] font-semibold flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>右端へ</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
            )}

            {selectedEntries.length > 0 && (
              <div className="rounded-xl border border-[#9E4B54]/40 bg-[var(--wa-season-soft)] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#9E4B54] dark:text-[#F09BA4]">
                    個別選択中（{selectedEntries.length}語）：
                  </span>
                  <span className="font-mincho font-semibold text-[var(--wa-ink)] truncate max-w-[340px]">
                    {selectedEntries.map(e => e.word).join('・')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedVerbIds([])}
                    className="px-2 py-0.5 rounded border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] text-[11px] font-semibold cursor-pointer"
                  >
                    選択解除
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {onStartJodoshiTimer && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartJodoshiTimer(
                          selectedEntries,
                          `個別選択（${selectedEntries.length}語）`
                        )
                      }
                      className="px-3 py-1 rounded-lg bg-[#9E4B54] text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Clock className="w-3 h-3" />
                      <span>選択語でタイマー</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDojoSelectMode('individual');
                      setActiveTab('dojo');
                      setDojoStage('setup');
                    }}
                    className="px-3 py-1 rounded-lg bg-[#5D6B7A] text-[#FCF9F2] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Target className="w-3 h-3" />
                    <span>選択語で練習</span>
                  </button>
                </div>
              </div>
            )}

            {chartStyle === 'cards' ? renderReadableCardList() : renderChartTable(false)}

            {/* Optional Expandable Examples Showcase right on Chart View */}
            {showChartExamplesPanel && (
              <section className="wa-card rounded-2xl p-4 sm:p-6 space-y-4 animate-wa-rise">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[var(--wa-border-subtle)] pb-3">
                  <div>
                    <h2 className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)]">
                      表示中の助動詞・古典例文集（{filteredChartEntries.length}語）
                    </h2>
                    <p className="text-xs text-[var(--wa-ink-sub)]">
                      各助動詞の例文と、下線部の「意味・基本形・活用形」解説を確認できます。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDojoMode('sentence_written');
                      setActiveTab('dojo');
                      setDojoStage('setup');
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#9E4B54] hover:bg-[#873E46] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>例文記述問題に挑戦する</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredChartEntries.map(entry => (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--wa-border-subtle)] pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[var(--wa-ink-muted)]">No.{entry.id}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedVerb(entry)}
                            className="font-mincho text-lg font-bold text-[#9E4B54] dark:text-[#F09BA4] hover:underline cursor-pointer"
                          >
                            {entry.word}
                          </button>
                          <span className="px-2 py-0.5 rounded bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink-sub)] text-[10px] font-bold">
                            {entry.connectionGroup}接続
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedVerb(entry)}
                          className="text-[11px] font-semibold text-[#5D6B7A] dark:text-[#B5C4D4] hover:underline cursor-pointer"
                        >
                          活用詳細を見る
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {entry.examples.map((ex, ei) => (
                          <div
                            key={ex.id}
                            className="p-2.5 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border-subtle)] space-y-1 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[10px] font-mono text-[var(--wa-ink-muted)]">
                                例{ei + 1}
                                {ex.source ? `（${ex.source}）` : ''}
                              </span>
                              <div className="flex items-center gap-1">
                                <span className="px-1.5 py-0.5 rounded bg-[var(--wa-season-soft)] border border-[#9E4B54]/30 text-[#9E4B54] dark:text-[#F09BA4] text-[10px] font-bold">
                                  意味：{ex.contextMeaning}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#EEF2F6] dark:bg-[#1F262E] border border-[#5D6B7A]/30 text-[#5D6B7A] dark:text-[#B5C4D4] text-[10px] font-bold">
                                  {ex.conjugationForm}
                                </span>
                              </div>
                            </div>
                            <p className="font-mincho text-sm sm:text-base font-semibold text-[var(--wa-ink)] leading-relaxed">
                              <UnderlinedSentence
                                sentence={ex.sentence}
                                underlineText={ex.underlineText}
                                underlineIndex={ex.underlineIndex}
                              />
                            </p>
                            <p className="text-[11px] text-[var(--wa-ink-sub)]">訳：{ex.translation}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          /* ================= 2. 3-STEP DEDICATED AUXILIARY VERBS PRACTICE ================= */
          <>
            {dojoStage === 'select' && (
              <div className="space-y-4 animate-wa-rise max-w-4xl mx-auto w-full">
                <div className="wa-card rounded-2xl p-5 sm:p-6 space-y-4 relative overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wa-border-subtle)] pb-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-mincho text-[#9E4B54] dark:text-[#F09BA4] tracking-widest mb-1">
                        <UmeBlossomSvg className="w-3.5 h-3.5" />
                        <span>助動詞の理解を深める</span>
                      </div>
                      <h2 className="font-mincho text-lg sm:text-xl font-bold text-[var(--wa-ink)]">
                        練習メニューを選択
                      </h2>
                      <p className="text-xs text-[var(--wa-ink-sub)] mt-0.5">
                        モードを選ぶと出題範囲を設定して、集中練習を始められます。
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(
                      [
                        {
                          id: 'sentence_written',
                          label: '例文・記述練習（おすすめ）',
                          desc: '下線部の「意味・基本形・活用形」を3項目入力',
                          badge: '記述練習',
                          iconBg: 'bg-[#9E4B54] text-[#FCF9F2]',
                          icon: PenLine,
                        },
                        {
                          id: 'identification',
                          label: '助動詞の見分け方クイズ',
                          desc: '「に・ぬ・る・れ・なり」などの識別を4択で解答',
                          badge: '見分け方',
                          iconBg: 'bg-[#5D6B7A] text-[#FCF9F2]',
                          icon: Target,
                        },
                        {
                          id: 'meaning',
                          label: '意味当てクイズ',
                          desc: '助動詞の意味の組み合わせを4択で素早く判定',
                          badge: '意味確認',
                          iconBg: 'bg-[#873E46] text-[#FCF9F2]',
                          icon: Sparkles,
                        },
                        {
                          id: 'connection',
                          label: '接続当てクイズ',
                          desc: '直前の語の活用形や名詞などの接続を正確に解答',
                          badge: '接続確認',
                          iconBg: 'bg-[#3F6351] text-[#FCF9F2]',
                          icon: Compass,
                        },
                        {
                          id: 'conjugation',
                          label: '活用・型クイズ',
                          desc: '活用の型や未然〜命令の各活用形を出題',
                          badge: '活用表',
                          iconBg: 'bg-[#A86D3A] text-[#FCF9F2]',
                          icon: Grid2x2,
                        },
                        {
                          id: 'flashcard',
                          label: 'めくり暗記カード',
                          desc: 'カードを裏返して意味・活用・覚え方を仕分け',
                          badge: '暗記カード',
                          iconBg: 'bg-[#211918] text-[#FCF9F2]',
                          icon: Layers,
                        },
                      ] as Array<{
                        id: JodoshiDojoMode;
                        label: string;
                        desc: string;
                        badge: string;
                        iconBg: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }>
                    ).map(item => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setDojoMode(item.id);
                            setDojoStage('setup');
                          }}
                          className="wa-tactile-choice p-4 rounded-2xl text-left cursor-pointer flex flex-col justify-between gap-2.5"
                        >
                          <div className="flex items-start justify-between gap-2 relative z-10">
                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${item.iconBg}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <span className="text-[10px] font-mono font-bold text-[#9E4B54] dark:text-[#F09BA4]">
                              {item.badge}
                            </span>
                          </div>
                          <div className="relative z-10">
                            <div className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)]">
                              {item.label}
                            </div>
                            <p className="text-[11px] text-[var(--wa-ink-sub)] mt-1 leading-relaxed">
                              {item.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {onOpenSeriousTest && (
                    <div className="pt-3 border-t border-[var(--wa-border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-[var(--wa-ink-sub)]">
                        <strong className="text-[#9E4B54] dark:text-[#F09BA4]">確認テスト：</strong>
                        時間制限・採点付きの「助動詞 例文記述テスト」を受験できます。
                      </div>
                      <button
                        type="button"
                        onClick={onOpenSeriousTest}
                        className="wa-tactile-cta wa-tactile-cta--enji min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <FileCheck2 className="w-4 h-4" />
                        <span>助動詞 確認テストへ</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {dojoStage === 'setup' && (
              <div className="wa-card rounded-2xl p-5 sm:p-6 space-y-4 max-w-3xl mx-auto w-full animate-wa-rise relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wa-border-subtle)] pb-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDojoStage('select')}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] text-[var(--wa-ink)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>メニュー選択へ</span>
                    </button>
                    <div>
                      <div className="text-[10px] font-bold text-[#9E4B54] dark:text-[#F09BA4]">出題範囲と設定</div>
                      <h2 className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)]">
                        {dojoMode === 'sentence_written'
                          ? '例文・記述練習'
                          : dojoMode === 'identification'
                          ? '助動詞の見分け方クイズ'
                          : dojoMode === 'meaning'
                          ? '意味当てクイズ'
                          : dojoMode === 'connection'
                          ? '接続当てクイズ'
                          : dojoMode === 'conjugation'
                          ? '活用・型クイズ'
                          : 'めくり暗記カード'}
                      </h2>
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums px-2.5 py-1 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-bold">
                    対象：{dojoPool.length}語
                    {dojoMode === 'sentence_written'
                      ? `（例文 ${dojoPool.reduce((acc, e) => acc + e.examples.length, 0)}問）`
                      : ''}
                  </div>
                </div>

                {/* Range Picker + Individual Selection */}
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex p-0.5 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                      <button
                        type="button"
                        onClick={() => setDojoSelectMode('range')}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                          dojoSelectMode === 'range'
                            ? 'bg-[var(--wa-surface)] text-[#9E4B54] dark:text-[#F09BA4] shadow-xs'
                            : 'text-[var(--wa-ink-sub)]'
                        }`}
                      >
                        範囲・接続で選択
                      </button>
                      <button
                        type="button"
                        onClick={() => setDojoSelectMode('individual')}
                        className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                          dojoSelectMode === 'individual'
                            ? 'bg-[var(--wa-surface)] text-[#9E4B54] dark:text-[#F09BA4] shadow-xs'
                            : 'text-[var(--wa-ink-sub)]'
                        }`}
                      >
                        個別に選択 ({selectedVerbIds.length}語)
                      </button>
                    </div>
                  </div>

                  {dojoSelectMode === 'individual' ? (
                    <div className="space-y-2 bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] rounded-xl p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--wa-ink-sub)]">
                          練習する助動詞をタップで選択（未選択時は全{entries.length}語）
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedVerbIds(entries.map(e => e.id))}
                            className="px-2 py-0.5 rounded border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] text-[11px] font-semibold cursor-pointer"
                          >
                            全選択
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedVerbIds([])}
                            className="px-2 py-0.5 rounded border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] text-[11px] font-semibold cursor-pointer"
                          >
                            解除
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                        {entries.map(item => {
                          const checked = selectedVerbIdSet.has(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => toggleVerbSelection(item.id)}
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FCF9F2]'
                                  : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:border-[#9E4B54]'
                              }`}
                            >
                              <span className="font-mono text-[10px] opacity-75">{item.id}.</span>
                              <span className="font-mincho">{item.word}</span>
                              {checked && <Check className="w-3 h-3" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[var(--wa-ink-sub)]">接続プリセット：</span>
                        {[
                          { label: `全${entries.length}語 (1〜${maxEntryId})`, start: 1, end: maxEntryId, rev: false },
                          { label: '未然形 (1〜11)', start: 1, end: 11, rev: false },
                          { label: '連用形 (12〜18)', start: 12, end: 18, rev: false },
                          { label: '終止形 (19〜24)', start: 19, end: 24, rev: false },
                          { label: `体言・他 (25〜${maxEntryId})`, start: 25, end: maxEntryId, rev: false },
                          { label: `要復習 (${reviewSet.size})`, start: 1, end: maxEntryId, rev: true },
                        ].map(preset => {
                          const isActive =
                            dojoRangeStart === preset.start &&
                            dojoRangeEnd === preset.end &&
                            dojoReviewOnly === preset.rev;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => applyRangePreset(preset.start, preset.end, preset.rev)}
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                isActive
                                  ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FCF9F2]'
                                  : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)] hover:border-[#9E4B54]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] rounded-xl px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-[var(--wa-ink)]">番号範囲指定：</span>
                          <select
                            aria-label="開始助動詞番号"
                            value={dojoRangeStart}
                            onChange={e => {
                              const nextS = Number(e.target.value);
                              setDojoRangeStart(nextS);
                              if (nextS > dojoRangeEnd) setDojoRangeEnd(nextS);
                              setDojoReviewOnly(false);
                            }}
                            className="px-2 py-1.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] text-xs font-medium text-[var(--wa-ink)]"
                          >
                            {entries.map(v => (
                              <option key={v.id} value={v.id}>
                                No.{v.id} {v.word}
                              </option>
                            ))}
                          </select>
                          <span className="text-[var(--wa-ink-muted)] font-bold">〜</span>
                          <select
                            aria-label="終了助動詞番号"
                            value={dojoRangeEnd}
                            onChange={e => {
                              const nextE = Number(e.target.value);
                              setDojoRangeEnd(nextE);
                              if (nextE < dojoRangeStart) setDojoRangeStart(nextE);
                              setDojoReviewOnly(false);
                            }}
                            className="px-2 py-1.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] text-xs font-medium text-[var(--wa-ink)]"
                          >
                            {entries.map(v => (
                              <option key={v.id} value={v.id}>
                                No.{v.id} {v.word}
                              </option>
                            ))}
                          </select>
                        </div>

                        {dojoMode === 'sentence_written' && (
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] text-[var(--wa-ink-sub)] mr-1">出題数：</span>
                            {(['10', '20', 'all'] as const).map(cnt => (
                              <button
                                key={cnt}
                                type="button"
                                onClick={() => setWrittenLimit(cnt)}
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                                  writtenLimit === cnt
                                    ? 'bg-[#9E4B54] border-[#9E4B54] text-[#FCF9F2]'
                                    : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink-sub)]'
                                }`}
                              >
                                {cnt === 'all' ? '全例文' : `${cnt}問`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-3 border-t border-[var(--wa-border-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  {onStartJodoshiTimer ? (
                    <button
                      type="button"
                      onClick={() =>
                        onStartJodoshiTimer(
                          dojoPool,
                          dojoSelectMode === 'individual' && selectedVerbIds.length > 0
                            ? `個別選択（${dojoPool.length}語）`
                            : `No.${dojoRangeStart}〜${dojoRangeEnd}`
                        )
                      }
                      className="min-h-[42px] px-4 py-2 rounded-xl border border-[#9E4B54]/40 bg-[var(--wa-season-soft)]/70 hover:bg-[var(--wa-season-soft)] text-[#9E4B54] dark:text-[#F09BA4] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      <span>この対象をタイマーで練習</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  <button
                    type="button"
                    onClick={() => startDojoSession(dojoMode)}
                    disabled={dojoPool.length === 0}
                    className="wa-tactile-cta wa-tactile-cta--enji min-h-[48px] px-6 py-2.5 rounded-xl disabled:opacity-45 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>全画面で練習を開始</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* ③ Fullscreen Active Practice Stage */}
            {dojoStage === 'play' && (
              <div className="fixed inset-0 z-50 h-[100dvh] w-full washi-canvas text-[var(--wa-ink)] overflow-y-auto flex flex-col">
                <header className="sticky top-0 z-20 bg-[var(--wa-surface)]/95 backdrop-blur-md border-b border-[var(--wa-border-subtle)] px-3 sm:px-6 py-2.5">
                  <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setDojoStage('setup')}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] text-[var(--wa-ink)] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>設定へ</span>
                      </button>
                      <span className="font-mincho text-sm sm:text-base font-bold text-[var(--wa-ink)] truncate">
                        {dojoMode === 'sentence_written'
                          ? '例文・記述練習'
                          : dojoMode === 'identification'
                          ? '助動詞の見分け方クイズ'
                          : dojoMode === 'meaning'
                          ? '意味当てクイズ'
                          : dojoMode === 'connection'
                          ? '接続当てクイズ'
                          : dojoMode === 'conjugation'
                          ? '活用・型クイズ'
                          : 'めくり暗記カード'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline text-[11px] font-mono text-[var(--wa-ink-sub)]">
                        {sessionRangeLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDojoStage('select');
                          setActiveTab('chart');
                        }}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] text-[11px] font-semibold text-[var(--wa-ink-sub)] cursor-pointer"
                      >
                        活用表へ戻る
                      </button>
                    </div>
                  </div>
                </header>

                <div className="flex-1 w-full flex flex-col items-center px-3.5 sm:px-6 py-5 sm:py-8">
                  <div className="w-full max-w-3xl mx-auto my-auto">
                  {dojoMode === 'flashcard' ? (
                    /* Streamlined Vertical Flip Flashcard for Auxiliary Verbs */
                    currentFlashEntry && (
                      <div className="space-y-4 max-w-xl mx-auto w-full">
                        <div className="flex items-center justify-between text-xs text-[var(--wa-ink-sub)] px-1">
                          <span className="font-mono font-semibold tabular-nums">
                            カード {(flashIndex % activeFlashPool.length) + 1} / {activeFlashPool.length}
                          </span>
                          <span>タップして意味・縦書き活用表・覚え方を確認</span>
                        </div>

                        <div
                          onClick={() => {
                            if (settings.soundEnabled) playCardFlipSound(settings.soundVolume);
                            setIsFlashFlipped(f => !f);
                          }}
                          className="perspective-1000 w-full cursor-pointer"
                        >
                          <div
                            className={`grid grid-cols-1 transition-transform duration-500 transform-style-3d ${
                              isFlashFlipped ? 'rotate-y-180' : ''
                            }`}
                          >
                            {/* FRONT */}
                            <div className="col-start-1 row-start-1 backface-hidden wa-deck-stack wa-card rounded-3xl p-6 min-h-[320px] flex flex-col items-center justify-between text-center">
                              <div className="w-full flex items-center justify-between text-xs font-mono text-[var(--wa-ink-muted)]">
                                <span>No.{currentFlashEntry.id}</span>
                                <span className="px-2 py-0.5 rounded bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-bold">
                                  {currentFlashEntry.connectionGroup}接続
                                </span>
                              </div>

                              <div className="py-4 text-center space-y-2.5">
                                <span className="wa-vertical-nowrap inline-block font-mincho text-5xl font-bold text-[var(--wa-ink)] tracking-widest">
                                  {currentFlashEntry.word}
                                </span>
                                <div className="text-xs text-[var(--wa-ink-sub)]">
                                  活用の型：{currentFlashEntry.conjugationType}
                                </div>
                              </div>

                              <div className="text-xs text-[var(--wa-ink-muted)] font-mincho">
                                タップして裏面を表示
                              </div>
                            </div>

                            {/* BACK */}
                            <div className="col-start-1 row-start-1 backface-hidden rotate-y-180 wa-deck-stack wa-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3">
                              <div className="flex items-center justify-between gap-2 border-b border-[var(--wa-border-subtle)] pb-2 text-xs flex-wrap">
                                <span className="font-mincho font-bold text-base text-[#9E4B54] dark:text-[#F09BA4]">
                                  {currentFlashEntry.word}（{currentFlashEntry.conjugationType}）
                                </span>
                                <span className="text-[11px] text-[var(--wa-ink-sub)]">
                                  接続：{currentFlashEntry.connectionDetail}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-[1fr_185px] gap-3 items-start text-left">
                                <div className="space-y-2.5 min-w-0">
                                  <div className="p-2.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                                    <JodoshiMeaningLines
                                      meanings={currentFlashEntry.meanings}
                                      size="sm"
                                      showMnemonics
                                    />
                                  </div>
                                  <div className="p-2.5 rounded-xl bg-[#FBF4E8] dark:bg-[#2B2418] border border-[var(--wa-border)] text-[11px] text-[#A86D3A] dark:text-[#E8BA78] leading-snug">
                                    <strong>備考・覚え方：</strong>
                                    {currentFlashEntry.mnemonic}
                                  </div>
                                </div>

                                <div className="w-full max-w-[195px] mx-auto sm:mx-0">
                                  <VerticalConjugationTable entry={currentFlashEntry} compact />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              if (!reviewSet.has(currentFlashEntry.id)) {
                                handleToggleReviewVerb(currentFlashEntry.id);
                              }
                              setIsFlashFlipped(false);
                              setFlashIndex(i => (i + 1) % activeFlashPool.length);
                            }}
                            className="min-h-[48px] rounded-2xl border border-[#A86D3A]/45 bg-[#FBF4E8] dark:bg-[#2F261A] text-[#A86D3A] dark:text-[#E8BA78] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Star className="w-4 h-4 fill-current" />
                            <span>もう一度・次へ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!masteredSet.has(currentFlashEntry.id)) {
                                handleToggleMasteredVerb(currentFlashEntry.id);
                              }
                              setIsFlashFlipped(false);
                              setFlashIndex(i => (i + 1) % activeFlashPool.length);
                            }}
                            className="wa-tactile-cta wa-tactile-cta--sage min-h-[48px] rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle className="w-4 h-4" />
                            <span>覚えた！次へ</span>
                          </button>
                        </div>

                        <div className="text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedVerb(currentFlashEntry)}
                            className="text-xs font-semibold text-[#9E4B54] dark:text-[#F09BA4] hover:underline cursor-pointer"
                          >
                            「{currentFlashEntry.word}」の例文・意味ごとの見分け方を見る
                          </button>
                        </div>
                      </div>
                    )
                  ) : quizFinished ? (
                    /* Quiz Finished Summary */
                    <div className="wa-card rounded-3xl p-6 sm:p-8 text-center space-y-5 max-w-md mx-auto w-full">
                      <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#9E4B54] text-[#FCF9F2] shadow-sm">
                        <Trophy className="w-8 h-8" />
                        <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
                      </div>

                      <div>
                        <h2 className="font-mincho text-2xl font-bold text-[var(--wa-ink)]">助動詞練習 完了</h2>
                        <p className="text-xs text-[var(--wa-ink-sub)] mt-1">
                          正答率 {Math.round((correctCount / Math.max(1, activeDeckLength)) * 100)}% ・ 最高 {bestCombo} 連続正解
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                          <div className="text-[11px] text-[var(--wa-ink-sub)]">正解数</div>
                          <div className="font-mono text-2xl font-bold text-[#3F6351] dark:text-[#86CE9F] tabular-nums">
                            {correctCount} / {activeDeckLength}
                          </div>
                        </div>
                        <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
                          <div className="text-[11px] text-[var(--wa-ink-sub)]">最高連続正解</div>
                          <div className="font-mono text-2xl font-bold text-[#9E4B54] dark:text-[#F09BA4] tabular-nums">
                            {bestCombo} 連続
                          </div>
                        </div>
                      </div>

                      {missedIds.length > 0 && (
                        <div className="p-3 rounded-xl bg-[var(--wa-season-soft)] border border-[#9E4B54]/30 text-left space-y-2">
                          <div className="text-xs font-bold text-[#9E4B54] dark:text-[#F09BA4]">
                            要確認の助動詞（タップで詳細＆活用表）
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {missedIds.map(mid => {
                              const item = entries.find(e => e.id === mid);
                              if (!item) return null;
                              return (
                                <button
                                  key={mid}
                                  type="button"
                                  onClick={() => setSelectedVerb(item)}
                                  className="px-2.5 py-1 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-mincho font-bold text-[var(--wa-ink)] hover:border-[#9E4B54] cursor-pointer"
                                >
                                  {item.word}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <button
                          type="button"
                          onClick={() => startDojoSession(dojoMode)}
                          className="wa-tactile-cta wa-tactile-cta--enji flex-1 min-h-[46px] rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>もう一度</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDojoStage('setup')}
                          className="flex-1 min-h-[46px] rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] text-xs font-bold cursor-pointer"
                        >
                          設定を変更
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDojoStage('select');
                            setActiveTab('chart');
                          }}
                          className="flex-1 min-h-[46px] rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-xs font-bold text-[var(--wa-ink)] cursor-pointer"
                        >
                          活用表へ
                        </button>
                      </div>
                    </div>
                  ) : dojoMode === 'sentence_written' && currentWrittenItem ? (
                    /* ================= MAIN MODE: UNDERLINED SENTENCE DESCRIPTIVE INPUT ================= */
                    <div className="space-y-4 w-full">
                      <div className="flex items-center justify-between text-xs px-1">
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          <span className="px-2.5 py-1 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink)]">
                            {quizIndex + 1} / {writtenDeck.length} 問
                          </span>
                          <span className="font-semibold text-[#3F6351] dark:text-[#86CE9F]">全正解 {correctCount}</span>
                          {combo >= 2 && (
                            <span className="px-2 py-0.5 rounded-lg bg-[#9E4B54] text-[#FCF9F2] font-bold flex items-center gap-1">
                              <Flame className="w-3.5 h-3.5" />
                              <span>{combo}連続</span>
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--wa-ink-sub)] font-mono">
                          {sessionRangeLabel}
                        </span>
                      </div>

                      <div className="wa-deck-stack wa-card rounded-3xl p-5 sm:p-7 space-y-5">
                        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                          <span className="px-2.5 py-1 rounded-lg bg-[var(--wa-season-soft)] border border-[#9E4B54]/30 text-[#9E4B54] dark:text-[#F09BA4] font-bold">
                            例文・記述問題（下線部の助動詞を分析）
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowWrittenHint(h => !h)}
                            className="px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface)] text-[11px] font-semibold text-[var(--wa-ink-sub)] flex items-center gap-1 cursor-pointer"
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>{showWrittenHint ? 'ヒントを隠す' : '現代語訳ヒント'}</span>
                          </button>
                        </div>

                        {/* Classical Sentence with Underlined Auxiliary Verb */}
                        <div className="p-4 sm:p-5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-2">
                          {currentWrittenItem.example.source && (
                            <div className="text-[11px] text-[var(--wa-ink-muted)] font-mincho">
                              出典・種別：{currentWrittenItem.example.source}
                            </div>
                          )}
                          <p className="font-mincho text-xl sm:text-2xl font-bold leading-relaxed text-[var(--wa-ink)]">
                            <UnderlinedSentence
                              sentence={currentWrittenItem.example.sentence}
                              underlineText={currentWrittenItem.example.underlineText}
                              underlineIndex={currentWrittenItem.example.underlineIndex}
                            />
                          </p>
                          <p className="text-xs text-[var(--wa-ink-sub)]">
                            下線部「<strong className="text-[#9E4B54] dark:text-[#F09BA4]">{currentWrittenItem.example.underlineText}</strong>」の
                            <strong>意味</strong>・<strong>基本形</strong>・<strong>活用形</strong>をすべて記述してください。
                          </p>
                          {showWrittenHint && !writtenGrade && (
                            <div className="pt-2 border-t border-[var(--wa-border-subtle)] text-xs text-[#5D6B7A] dark:text-[#B5C4D4]">
                              <strong>現代語訳ヒント：</strong>
                              {currentWrittenItem.example.translation}
                            </div>
                          )}
                        </div>

                        {/* Three Descriptive Inputs */}
                        <form onSubmit={handleSubmitWritten} className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {/* 1. Meaning */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="jodoshi-meaning-input"
                                className="text-xs font-bold text-[var(--wa-ink)] flex items-center justify-between"
                              >
                                <span>第1問 文脈での意味</span>
                                {writtenGrade && (
                                  <span
                                    className={`text-[11px] font-bold ${
                                      writtenGrade.meaningOk
                                        ? 'text-[#3F6351] dark:text-[#86CE9F]'
                                        : 'text-[#9E4B54] dark:text-[#F09BA4]'
                                    }`}
                                  >
                                    {writtenGrade.meaningOk ? '正解' : '不正解'}
                                  </span>
                                )}
                              </label>
                              <input
                                ref={meaningInputRef}
                                id="jodoshi-meaning-input"
                                type="text"
                                disabled={Boolean(writtenGrade)}
                                value={meaningInput}
                                onChange={e => setMeaningInput(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && !writtenGrade) {
                                    e.preventDefault();
                                    baseFormInputRef.current?.focus();
                                  }
                                }}
                                placeholder="例：自発、受身、打消、推量"
                                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium outline-none transition-colors ${
                                  writtenGrade
                                    ? writtenGrade.meaningOk
                                      ? 'bg-[#EEF5F1] dark:bg-[#1B2B23] border-[#3F6351] text-[#2F4F3E] dark:text-[#9FD8B4]'
                                      : 'bg-[var(--wa-season-soft)] border-[#9E4B54] text-[#873E46] dark:text-[#F09BA4]'
                                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink)] focus:border-[#9E4B54]'
                                }`}
                              />
                              {writtenGrade && !writtenGrade.meaningOk && (
                                <div className="text-[11px] font-bold text-[#3F6351] dark:text-[#86CE9F]">
                                  正解：{currentWrittenItem.example.contextMeaning}
                                </div>
                              )}
                            </div>

                            {/* 2. Base Form */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="jodoshi-base-input"
                                className="text-xs font-bold text-[var(--wa-ink)] flex items-center justify-between"
                              >
                                <span>第2問 基本形（終止形）</span>
                                {writtenGrade && (
                                  <span
                                    className={`text-[11px] font-bold ${
                                      writtenGrade.baseFormOk
                                        ? 'text-[#3F6351] dark:text-[#86CE9F]'
                                        : 'text-[#9E4B54] dark:text-[#F09BA4]'
                                    }`}
                                  >
                                    {writtenGrade.baseFormOk ? '正解' : '不正解'}
                                  </span>
                                )}
                              </label>
                              <input
                                ref={baseFormInputRef}
                                id="jodoshi-base-input"
                                type="text"
                                disabled={Boolean(writtenGrade)}
                                value={baseFormInput}
                                onChange={e => setBaseFormInput(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && !writtenGrade) {
                                    e.preventDefault();
                                    conjFormInputRef.current?.focus();
                                  }
                                }}
                                placeholder="例：る、ず、む、けり"
                                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-sm font-mincho font-bold outline-none transition-colors ${
                                  writtenGrade
                                    ? writtenGrade.baseFormOk
                                      ? 'bg-[#EEF5F1] dark:bg-[#1B2B23] border-[#3F6351] text-[#2F4F3E] dark:text-[#9FD8B4]'
                                      : 'bg-[var(--wa-season-soft)] border-[#9E4B54] text-[#873E46] dark:text-[#F09BA4]'
                                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink)] focus:border-[#9E4B54]'
                                }`}
                              />
                              {writtenGrade && !writtenGrade.baseFormOk && (
                                <div className="text-[11px] font-bold text-[#3F6351] dark:text-[#86CE9F]">
                                  正解：{currentWrittenItem.entry.word}
                                </div>
                              )}
                            </div>

                            {/* 3. Conjugation Form */}
                            <div className="space-y-1.5">
                              <label
                                htmlFor="jodoshi-conj-input"
                                className="text-xs font-bold text-[var(--wa-ink)] flex items-center justify-between"
                              >
                                <span>第3問 活用形</span>
                                {writtenGrade && (
                                  <span
                                    className={`text-[11px] font-bold ${
                                      writtenGrade.conjugationFormOk
                                        ? 'text-[#3F6351] dark:text-[#86CE9F]'
                                        : 'text-[#9E4B54] dark:text-[#F09BA4]'
                                    }`}
                                  >
                                    {writtenGrade.conjugationFormOk ? '正解' : '不正解'}
                                  </span>
                                )}
                              </label>
                              <input
                                ref={conjFormInputRef}
                                id="jodoshi-conj-input"
                                type="text"
                                disabled={Boolean(writtenGrade)}
                                value={conjugationFormInput}
                                onChange={e => setConjugationFormInput(e.target.value)}
                                placeholder="例：未然形、連用形、連体形"
                                className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-sm font-medium outline-none transition-colors ${
                                  writtenGrade
                                    ? writtenGrade.conjugationFormOk
                                      ? 'bg-[#EEF5F1] dark:bg-[#1B2B23] border-[#3F6351] text-[#2F4F3E] dark:text-[#9FD8B4]'
                                      : 'bg-[var(--wa-season-soft)] border-[#9E4B54] text-[#873E46] dark:text-[#F09BA4]'
                                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink)] focus:border-[#9E4B54]'
                                }`}
                              />
                              {writtenGrade && !writtenGrade.conjugationFormOk && (
                                <div className="text-[11px] font-bold text-[#3F6351] dark:text-[#86CE9F]">
                                  正解：{currentWrittenItem.example.conjugationForm}
                                </div>
                              )}
                            </div>
                          </div>

                          {!writtenGrade && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <span className="text-[11px] text-[var(--wa-ink-muted)]">
                                活用形は「未然形」でも「未然」でも正解になります
                              </span>
                              <button
                                type="submit"
                                disabled={
                                  !meaningInput.trim() ||
                                  !baseFormInput.trim() ||
                                  !conjugationFormInput.trim()
                                }
                                className="wa-tactile-cta wa-tactile-cta--enji min-h-[46px] px-6 py-2 rounded-2xl disabled:opacity-45 text-sm font-bold cursor-pointer"
                              >
                                解答・採点する
                              </button>
                            </div>
                          )}
                        </form>

                        {/* Graded Result & Grammar Explanation */}
                        {writtenGrade && (
                          <div className="space-y-3 pt-2 border-t border-[var(--wa-border-subtle)] animate-tanzaku-unfold">
                            <div
                              className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                                writtenGrade.allOk
                                  ? 'bg-[#EEF5F1] dark:bg-[#1B2B23] border-[#3F6351] text-[#2F4F3E] dark:text-[#9FD8B4]'
                                  : 'bg-[var(--wa-season-soft)] border-[#9E4B54] text-[#873E46] dark:text-[#F09BA4]'
                              }`}
                            >
                              <div className="flex items-center gap-2 font-bold text-sm">
                                {writtenGrade.allOk ? (
                                  <CheckCircle className="w-5 h-5 text-[#3F6351] dark:text-[#86CE9F]" />
                                ) : (
                                  <XCircle className="w-5 h-5 text-[#9E4B54] dark:text-[#F09BA4]" />
                                )}
                                <span>
                                  {writtenGrade.allOk
                                    ? 'すべて正解です！'
                                    : '模範解答を確認して定着させましょう'}
                                </span>
                              </div>
                              <div className="text-xs font-mono font-bold">
                                模範：{currentWrittenItem.example.contextMeaning} ／{' '}
                                {currentWrittenItem.entry.word} ／{' '}
                                {currentWrittenItem.example.conjugationForm}
                              </div>
                            </div>

                            <div className="p-3.5 rounded-xl bg-[#FBF4E8] dark:bg-[#2B2418] border border-[var(--wa-border)] text-xs space-y-2">
                              <div className="text-[var(--wa-ink)] font-medium">
                                <strong>現代語訳：</strong>
                                {currentWrittenItem.example.translation}
                              </div>
                              <div className="flex items-start gap-2 text-[#A86D3A] dark:text-[#E8BA78]">
                                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                                <div className="space-y-1">
                                  <p className="leading-relaxed">
                                    <strong>文法解説：</strong>
                                    {currentWrittenItem.example.grammarNote}
                                  </p>
                                  <p className="text-[11px] opacity-90">
                                    <strong>覚え方：</strong>
                                    {currentWrittenItem.entry.mnemonic}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedVerb(currentWrittenItem.entry)}
                                className="min-h-[42px] px-3.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-[var(--wa-ink)] text-xs font-semibold cursor-pointer"
                              >
                                「{currentWrittenItem.entry.word}」全活用（未然から命令）を見る
                              </button>
                              <button
                                type="button"
                                onClick={handleNextQuestion}
                                className="wa-tactile-cta wa-tactile-cta--enji min-h-[46px] px-6 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer"
                              >
                                {quizIndex + 1 >= writtenDeck.length ? '結果を見る' : '次の問題へ'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Active 4-Choice Quiz Question */
                    currentQuestion && (
                      <div className="space-y-4 w-full">
                        <div className="flex items-center justify-between text-xs px-1">
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            <span className="px-2.5 py-1 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-ink)]">
                              {quizIndex + 1} / {quizDeck.length} 問
                            </span>
                            <span className="font-semibold text-[#3F6351] dark:text-[#86CE9F]">正解 {correctCount}</span>
                            {combo >= 2 && (
                              <span className="px-2 py-0.5 rounded-lg bg-[#9E4B54] text-[#FCF9F2] font-bold flex items-center gap-1">
                                <Flame className="w-3.5 h-3.5" />
                                <span>{combo}連続</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="wa-deck-stack wa-card rounded-3xl p-5 sm:p-7 space-y-4">
                          <div className="flex items-center justify-between text-xs text-[var(--wa-ink-muted)]">
                            <span className="px-2.5 py-0.5 rounded-md bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-bold">
                              {currentQuestion.promptBadge}
                            </span>
                          </div>

                          <div className="text-center space-y-2 py-2">
                            {dojoMode === 'identification' ? (
                              <div className="p-4 sm:p-5 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] font-mincho text-lg sm:text-2xl font-bold leading-relaxed text-[var(--wa-ink)]">
                                {currentQuestion.underlineText ? (
                                  <UnderlinedSentence
                                    sentence={currentQuestion.promptTitle}
                                    underlineText={currentQuestion.underlineText}
                                    underlineIndex={currentQuestion.underlineIndex}
                                  />
                                ) : (
                                  currentQuestion.promptTitle
                                )}
                              </div>
                            ) : (
                              <div className="flex justify-center">
                                <span className="wa-vertical-rl font-mincho text-4xl sm:text-5xl font-bold text-[var(--wa-ink)] tracking-widest py-1">
                                  {currentQuestion.promptTitle}
                                </span>
                              </div>
                            )}
                            {currentQuestion.promptSub && (
                              <div className="text-xs sm:text-sm font-semibold text-[var(--wa-ink-sub)]">
                                {currentQuestion.promptSub}
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {currentQuestion.choices.map((choice, cIdx) => {
                              const revealed = pickedChoice !== null;
                              const isPicked = pickedChoice === cIdx;
                              let cls = 'wa-tactile-choice text-[var(--wa-ink)]';
                              if (revealed) {
                                if (choice.isCorrect) {
                                  cls = 'wa-tactile-choice is-correct font-bold';
                                } else if (isPicked) {
                                  cls = 'wa-tactile-choice is-wrong';
                                } else {
                                  cls = 'wa-tactile-choice opacity-55';
                                }
                              }

                              return (
                                <button
                                  key={cIdx}
                                  type="button"
                                  disabled={revealed}
                                  onClick={() => handleSelectChoice(cIdx)}
                                  className={`min-h-[58px] p-3.5 rounded-2xl text-left text-xs sm:text-sm leading-relaxed cursor-pointer flex items-start justify-between gap-2 ${cls}`}
                                >
                                  <div className="space-y-0.5 whitespace-pre-line">
                                    <div className="flex items-start gap-2">
                                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] font-mono text-[10px] text-[var(--wa-ink-muted)] shrink-0 mt-0.5">
                                        {cIdx + 1}
                                      </span>
                                      <span>{choice.label}</span>
                                    </div>
                                    {choice.sub && (
                                      <div className="text-[10px] text-[var(--wa-ink-muted)] pl-7">{choice.sub}</div>
                                    )}
                                  </div>
                                  {revealed && choice.isCorrect && (
                                    <CheckCircle className="w-4 h-4 text-[#3F6351] dark:text-[#86CE9F] shrink-0 mt-0.5" />
                                  )}
                                  {revealed && !choice.isCorrect && isPicked && (
                                    <XCircle className="w-4 h-4 text-[#9E4B54] dark:text-[#F09BA4] shrink-0 mt-0.5" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {pickedChoice !== null && (
                            <div className="space-y-3 pt-2 animate-tanzaku-unfold">
                              <div className="p-3.5 rounded-xl bg-[#FBF4E8] dark:bg-[#2B2418] border border-[var(--wa-border)] text-xs space-y-2">
                                <div className="flex items-start gap-2">
                                  <Lightbulb className="w-4 h-4 text-[#A86D3A] dark:text-[#E8BA78] shrink-0 mt-0.5" />
                                  <div className="space-y-1 text-[#A86D3A] dark:text-[#E8BA78]">
                                    <p className="leading-relaxed">{currentQuestion.explanation}</p>
                                    <p className="text-[11px] opacity-90">
                                      <strong>識別：</strong>
                                      {currentQuestion.entry.identificationTip}
                                    </p>
                                  </div>
                                </div>

                                {currentQuestion.visualConjugationPreview &&
                                  currentQuestion.visualConjugationPreview.includes('/') && (
                                    <div className="flex items-center gap-3 pt-1">
                                      <span className="text-[11px] font-bold text-[var(--wa-ink-muted)]">
                                        縦書き表での配置：
                                      </span>
                                      <div className="w-16 h-14 border border-[var(--wa-border)] rounded-lg bg-[var(--wa-surface)] p-1">
                                        <VerticalConjugationCell
                                          value={currentQuestion.visualConjugationPreview}
                                          compact
                                        />
                                      </div>
                                    </div>
                                  )}
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedVerb(currentQuestion.entry)}
                                  className="min-h-[42px] px-3.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-[var(--wa-ink)] text-xs font-semibold cursor-pointer"
                                >
                                  「{currentQuestion.entry.word}」全活用（未然から命令）を見る
                                </button>
                                <button
                                  type="button"
                                  onClick={handleNextQuestion}
                                  className="wa-tactile-cta wa-tactile-cta--enji min-h-[46px] px-6 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer"
                                >
                                  {quizIndex + 1 >= quizDeck.length ? '結果を見る' : '次の問題へ'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Auxiliary Verb Detail Modal (④ Vertical Conjugation Table + ① Meanings w/ Individual Tips + ② Examples) */}
      {selectedVerb && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#1A1614]/60 backdrop-blur-xs"
          onClick={() => setSelectedVerb(null)}
        >
          <div
            className="w-full max-w-2xl wa-card rounded-2xl p-5 sm:p-6 space-y-4 animate-tanzaku-unfold max-h-[88dvh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--wa-border-subtle)]">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-[var(--wa-ink-muted)]">No.{selectedVerb.id}</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink)] font-bold">
                    {selectedVerb.connectionGroup}接続
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#9E4B54] text-[#FCF9F2] font-bold">
                    {selectedVerb.conjugationType}
                  </span>
                </div>
                <h2 className="font-mincho text-3xl font-bold text-[var(--wa-ink)]">
                  {selectedVerb.word}
                </h2>
                <p className="text-xs text-[var(--wa-ink-sub)]">接続：{selectedVerb.connectionDetail}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVerb(null)}
                className="p-2 rounded-lg hover:bg-[var(--wa-surface-alt)] text-[var(--wa-ink-sub)] cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 2-Column Vertical Layout: Meanings (with per-meaning tips) + Strictly Vertical Conjugation Table */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_210px] gap-4 items-start">
              <div className="space-y-3 min-w-0">
                <div className="p-4 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-2">
                  <div className="font-mincho font-bold text-sm text-[var(--wa-ink)]">
                    意味・見分け方・覚え方
                  </div>
                  <JodoshiMeaningLines
                    meanings={selectedVerb.meanings}
                    size="md"
                    showTips
                    showMnemonics
                  />
                </div>

                {/* Mnemonic & Overall Identification Tip */}
                <div className="p-3.5 rounded-xl bg-[#FBF4E8] dark:bg-[#2B2418] border border-[var(--wa-border)] space-y-2 text-xs">
                  <div className="flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 text-[#A86D3A] dark:text-[#E8BA78] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-[#A86D3A] dark:text-[#E8BA78]">
                        備考・覚え方
                      </div>
                      <p className="text-[#A86D3A] dark:text-[#E8BA78] leading-relaxed">
                        {selectedVerb.mnemonic}
                      </p>
                    </div>
                  </div>
                  {selectedVerb.identificationTip && (
                    <div className="pt-2 border-t border-[var(--wa-border-subtle)] text-[var(--wa-ink-sub)] leading-relaxed">
                      <strong className="text-[#5D6B7A] dark:text-[#B5C4D4]">見分け方まとめ：</strong>
                      {selectedVerb.identificationTip}
                    </div>
                  )}
                </div>
              </div>

              <div className="w-full max-w-[220px] mx-auto md:mx-0">
                <VerticalConjugationTable entry={selectedVerb} />
              </div>
            </div>

            {/* Multiple Classical Examples with Underlined Auxiliary Verb */}
            <div className="p-4 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-2.5">
              <div className="font-mincho font-bold text-sm text-[#9E4B54] dark:text-[#F09BA4] flex items-center gap-1.5">
                <ScrollText className="w-4 h-4" />
                <span>古文例文（全{selectedVerb.examples.length}例）</span>
              </div>
              <div className="space-y-2.5">
                {selectedVerb.examples.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="p-3 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border-subtle)] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-[var(--wa-ink-muted)]">
                        例文 {idx + 1}
                        {ex.source ? `｜${ex.source}` : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[var(--wa-season-soft)] border border-[#9E4B54]/35 text-[#9E4B54] dark:text-[#F09BA4] font-bold text-[11px]">
                          意味：{ex.contextMeaning}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#EEF2F6] dark:bg-[#1F262E] border border-[#5D6B7A]/30 text-[#5D6B7A] dark:text-[#B5C4D4] font-bold text-[11px]">
                          {ex.conjugationForm}
                        </span>
                      </div>
                    </div>
                    <p className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)] leading-relaxed">
                      <UnderlinedSentence
                        sentence={ex.sentence}
                        underlineText={ex.underlineText}
                        underlineIndex={ex.underlineIndex}
                      />
                    </p>
                    <p className="text-xs text-[var(--wa-ink-sub)]">
                      <strong>訳：</strong>
                      {ex.translation}
                    </p>
                    <p className="text-[11px] text-[var(--wa-ink-muted)] leading-relaxed">
                      <strong>文法：</strong>
                      {ex.grammarNote}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setSelectedVerb(null);
                  onOpenWordbook();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:border-[#9E4B54]/60 text-[var(--wa-ink)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer mr-auto"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#9E4B54] dark:text-[#E59FA7]" />
                <span>単語帳で関連語を見る</span>
              </button>
              {onStartJodoshiTimer && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedVerb;
                    setSelectedVerb(null);
                    onStartJodoshiTimer([target], `No.${target.id} ${target.word}`);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#9E4B54] hover:bg-[#873E46] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>タイマーで確認</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleToggleReviewVerb(selectedVerb.id)}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  reviewSet.has(selectedVerb.id)
                    ? 'bg-[#FBF4E8] dark:bg-[#2F261A] border-[#A86D3A] text-[#A86D3A] dark:text-[#E8BA78]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)]'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${reviewSet.has(selectedVerb.id) ? 'fill-current' : ''}`}
                />
                <span>{reviewSet.has(selectedVerb.id) ? '要復習 (解除)' : '要復習にする'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleMasteredVerb(selectedVerb.id)}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  masteredSet.has(selectedVerb.id)
                    ? 'bg-[#3F6351] border-[#3F6351] text-[#FCF9F2]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-sub)]'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>{masteredSet.has(selectedVerb.id) ? '覚えた済み' : '覚えたにする'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <PdfExportModal
        open={isPdfOpen}
        onClose={() => setIsPdfOpen(false)}
        kind="jodoshi"
        filteredEntries={filteredChartEntries}
        allEntries={entries}
        filterSummary={connFilter === 'all' ? 'すべての助動詞' : `${connFilter}接続`}
      />
    </div>
  );
};
