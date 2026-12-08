import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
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
} from 'lucide-react';
import {
  JODOSHI_ENTRIES,
  JodoshiEntry,
  JodoshiExample,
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
  HorizontalConjugationTable,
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

interface JodoshiScreenProps {
  settings: TimerSettings;
  onBackToHome: () => void;
  onOpenWordbook: () => void;
  onStartJodoshiTimer?: (entries: JodoshiEntry[], label: string) => void;
}

type JodoshiViewTab = 'chart' | 'dojo';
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

export const JodoshiScreen: React.FC<JodoshiScreenProps> = ({
  settings,
  onBackToHome,
  onOpenWordbook,
  onStartJodoshiTimer,
}) => {
  const [activeTab, setActiveTab] = useState<JodoshiViewTab>('chart');
  const [connFilter, setConnFilter] = useState<ChartFilterId>('all');
  const [showChartExamplesPanel, setShowChartExamplesPanel] = useState(false);
  const [isRedSheet, setIsRedSheet] = useState(false);
  const [revealedCells, setRevealedCells] = useState<Set<string>>(new Set());
  const [selectedVerb, setSelectedVerb] = useState<JodoshiEntry | null>(null);
  const [progress, setProgress] = useState<JodoshiProgress>(() => loadJodoshiProgress());

  useEffect(() => {
    const sync = () => setProgress(loadJodoshiProgress());
    window.addEventListener(JODOSHI_PROGRESS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(JODOSHI_PROGRESS_UPDATED_EVENT, sync);
  }, []);

  const chartScrollRef = useRef<HTMLDivElement | null>(null);

  // Dojo states (Default main mode = 'sentence_written' descriptive input from underlined examples)
  const [dojoMode, setDojoMode] = useState<JodoshiDojoMode>('sentence_written');
  const [dojoRangeStart, setDojoRangeStart] = useState<number>(1);
  const [dojoRangeEnd, setDojoRangeEnd] = useState<number>(28);
  const [dojoReviewOnly, setDojoReviewOnly] = useState<boolean>(false);
  const [writtenLimit, setWrittenLimit] = useState<'10' | '20' | 'all'>('10');

  const [quizSeed, setQuizSeed] = useState(1);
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

  const filteredChartEntries = useMemo(() => {
    if (connFilter === 'all') return JODOSHI_ENTRIES;
    if (connFilter === '体言・その他') {
      return JODOSHI_ENTRIES.filter(
        e =>
          e.connectionGroup === '体言・連体形' ||
          e.connectionGroup === '体言' ||
          e.connectionGroup === 'その他'
      );
    }
    return JODOSHI_ENTRIES.filter(e => e.connectionGroup === connFilter);
  }, [connFilter]);

  // Reverse order inside LTR table so column #1 ('る') sits immediately to the left of the RIGHT-side sticky header, matching IMG_0076!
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
    const el = chartScrollRef.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
  }, []);

  useEffect(() => {
    if (activeTab !== 'chart') return;
    const id = requestAnimationFrame(() => {
      scrollToRightEdge();
    });
    return () => cancelAnimationFrame(id);
  }, [activeTab, connFilter, scrollToRightEdge]);

  const panChart = (deltaPx: number) => {
    const el = chartScrollRef.current;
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

  // ==================== DOJO POOL (No.RANGE + REVIEW) & DECKS ====================
  const dojoPool = useMemo(() => {
    const safeStart = Math.max(1, Math.min(dojoRangeStart, dojoRangeEnd));
    const safeEnd = Math.min(28, Math.max(dojoRangeStart, dojoRangeEnd));
    let pool = JODOSHI_ENTRIES.filter(e => e.id >= safeStart && e.id <= safeEnd);
    if (dojoReviewOnly) {
      const revs = pool.filter(e => reviewSet.has(e.id));
      if (revs.length > 0) pool = revs;
    }
    return pool.length > 0 ? pool : JODOSHI_ENTRIES;
  }, [dojoRangeStart, dojoRangeEnd, dojoReviewOnly, reviewSet]);

  const writtenDeck = useMemo<WrittenQuestionItem[]>(() => {
    if (dojoMode !== 'sentence_written') return [];
    const allExamples: WrittenQuestionItem[] = dojoPool.flatMap(entry =>
      entry.examples.map(example => ({ entry, example }))
    );
    const shuffled = [...allExamples].sort(() => Math.random() - 0.5);
    if (writtenLimit === 'all') return shuffled;
    const cap = writtenLimit === '20' ? 20 : 10;
    return shuffled.slice(0, Math.min(cap, shuffled.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dojoMode, dojoPool, writtenLimit, quizSeed]);

  const quizDeck = useMemo<DojoQuizQuestion[]>(() => {
    if (dojoMode === 'flashcard' || dojoMode === 'sentence_written') return [];

    if (dojoMode === 'identification') {
      const rangeIds = new Set(dojoPool.map(e => e.id));
      const matchedBank = IDENTIFICATION_BANK.filter(i => rangeIds.has(i.entryId));
      const bankToUse = matchedBank.length >= 3 ? matchedBank : IDENTIFICATION_BANK;
      const shuffled = [...bankToUse].sort(() => Math.random() - 0.5).slice(0, 10);
      return shuffled.map(item => {
        const entry = JODOSHI_ENTRIES.find(e => e.id === item.entryId) || JODOSHI_ENTRIES[0];
        const choices = [
          { label: item.correctLabel, isCorrect: true },
          ...item.distractors.map(d => ({ label: d, isCorrect: false })),
        ].sort(() => Math.random() - 0.5);
        return {
          entry,
          promptBadge: '助動詞 総合識別',
          promptTitle: item.sentence,
          promptSub: `【${item.target}】 ${item.questionText}`,
          choices,
          explanation: item.tip,
        };
      });
    }

    const poolShuffled = [...dojoPool].sort(() => Math.random() - 0.5);
    const selected = poolShuffled.slice(0, Math.min(12, poolShuffled.length));

    return selected.map(entry => {
      if (dojoMode === 'meaning') {
        const correctStr = entry.meanings
          .map(m => `${m.number}${m.label}${m.gloss ? `（${m.gloss}）` : ''}`)
          .join('\n');

        const uniqueMeanings = new Map<string, string>();
        for (const other of JODOSHI_ENTRIES) {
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

      if (dojoMode === 'connection') {
        const correctConn = entry.connectionDetail;
        const distinctConns = Array.from(
          new Set(JODOSHI_ENTRIES.map(e => e.connectionDetail))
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
          new Set(JODOSHI_ENTRIES.map(e => e.conjugationType))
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
          JODOSHI_ENTRIES.flatMap(e =>
            CONJUGATION_ROWS.map(r => e.conjugations[r.key]).filter(v => v !== '◯')
          )
        )
      ).filter(v => v !== rawAns);

      const distractors = allFormValues.sort(() => Math.random() - 0.5).slice(0, 3);
      const choices = [
        {
          label: formatSplitForText(rawAns),
          sub: rawAns.includes('/') ? '（※スラッシュ左＝右欄、右＝左欄）' : undefined,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dojoMode, dojoPool, quizSeed]);

  const activeDeckLength =
    dojoMode === 'sentence_written' ? writtenDeck.length : quizDeck.length;
  const currentWrittenItem = writtenDeck[quizIndex] || null;
  const currentQuestion = quizDeck[quizIndex] || null;
  const currentFlashEntry = dojoPool[flashIndex % Math.max(1, dojoPool.length)] || null;

  const resetDojoRun = (nextMode?: JodoshiDojoMode) => {
    if (nextMode) setDojoMode(nextMode);
    playCardFlipSound(0.35);
    setQuizSeed(s => s + 1);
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
  };

  const applyRangePreset = (start: number, end: number, reviewOnly = false) => {
    setDojoRangeStart(start);
    setDojoRangeEnd(end);
    setDojoReviewOnly(reviewOnly);
    setTimeout(() => resetDojoRun(), 0);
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
      });
      if (correctCount >= Math.ceil(activeDeckLength * 0.75)) {
        playDojoFanfareSound(settings.soundVolume);
        setStamp({
          id: Date.now(),
          sealText: '免許',
          label: '助動詞道場 修了！',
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
    if (activeTab === 'dojo' && dojoMode === 'sentence_written' && !writtenGrade && !quizFinished) {
      const id = requestAnimationFrame(() => {
        meaningInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [activeTab, dojoMode, quizIndex, writtenGrade, quizFinished]);

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col select-none relative z-10">
      <StampCelebrationOverlay stamp={stamp} onDone={() => setStamp(null)} />

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>ホーム</span>
            </button>
            <SiteLogo className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-mincho text-base sm:text-xl font-bold text-[#1F1B18] truncate">
                古文助動詞 活用表＆専用道場
              </h1>
              <p className="hidden sm:block text-[11px] text-[#6B635B]">
                全28助動詞の縦書き活用一覧表・全語例文・記述識別演習＆タイマー稽古
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>

            {onStartJodoshiTimer && (
              <button
                type="button"
                onClick={() => {
                  const list = activeTab === 'chart' ? filteredChartEntries : dojoPool;
                  const lbl =
                    activeTab === 'chart'
                      ? connFilter === 'all'
                        ? '全28助動詞'
                        : `${connFilter}接続`
                      : `No.${dojoRangeStart}〜${dojoRangeEnd}`;
                  onStartJodoshiTimer(list, lbl);
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="現在選択している範囲でタイマー稽古を開始"
              >
                <Clock className="w-4 h-4" />
                <span>タイマー稽古へ</span>
              </button>
            )}

            {activeTab === 'chart' && (
              <button
                type="button"
                onClick={() => {
                  setIsRedSheet(r => !r);
                  setRevealedCells(new Set());
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  isRedSheet
                    ? 'bg-[#FDF2F0] border-[#B83B2A] text-[#B83B2A]'
                    : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
                }`}
              >
                {isRedSheet ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>赤シート</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWordbook}
              className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-xs font-medium text-[#1E3F5A] flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">単語帳へ</span>
            </button>
          </div>
        </div>

        {/* Mode Tabs: Vertical Textbook Chart vs Dedicated Practice Dojo */}
        <div className="max-w-7xl mx-auto mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[#EFE8D8] border border-[#DDD4C0]">
            <button
              type="button"
              onClick={() => setActiveTab('chart')}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'chart'
                  ? 'bg-[#B83B2A] text-[#FCF9F2] shadow-xs'
                  : 'text-[#5C544B] hover:text-[#1F1B18]'
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
              <span>縦書き活用表（全28語）</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('dojo');
                resetDojoRun();
              }}
              className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'dojo'
                  ? 'bg-[#1E3F5A] text-[#FCF9F2] shadow-xs'
                  : 'text-[#5C544B] hover:text-[#1F1B18]'
              }`}
            >
              <Target className="w-4 h-4" />
              <span>助動詞 練習道場</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-[#5C544B]">
            <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#2F5D46]/35 text-[#2F5D46] font-bold">
              習得 {masteredSet.size}/28
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] border border-[#B46914]/35 text-[#92400E] font-bold">
              要復習 {reviewSet.size}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col gap-4">
        {activeTab === 'chart' ? (
          /* ================= 1. VERTICAL TEXTBOOK CONJUGATION CHART ================= */
          <div className="space-y-3 animate-wa-rise">
            {/* Filter & Scroll Navigation Controls */}
            <div className="wa-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                {(
                  [
                    { id: 'all', label: 'すべて (28)' },
                    { id: '未然形', label: '未然形接続 (11)' },
                    { id: '連用形', label: '連用形接続 (7)' },
                    { id: '終止形', label: '終止形接続 (6)' },
                    { id: '体言・その他', label: '体言・その他 (4)' },
                  ] as Array<{ id: ChartFilterId; label: string }>
                ).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setConnFilter(tab.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg border font-semibold cursor-pointer transition-colors ${
                      connFilter === tab.id
                        ? 'bg-[#B83B2A] border-[#B83B2A] text-[#FCF9F2]'
                        : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <button
                  type="button"
                  onClick={() => setShowChartExamplesPanel(s => !s)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg border font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showChartExamplesPanel
                      ? 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                      : 'bg-[#F0F4F8] border-[#1E3F5A]/40 text-[#1E3F5A] hover:bg-[#E2EAF2]'
                  }`}
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>{showChartExamplesPanel ? '例文一覧を閉じる' : '収録例文を一覧表示'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => panChart(-320)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>左へ（連用・終止・体言）</span>
                </button>
                <button
                  type="button"
                  onClick={scrollToRightEdge}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <span>右端へ（未然形・る〜）</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="text-[11px] text-[#5C544B] px-1 flex flex-wrap items-center justify-between gap-2">
              <span>
                ※ 右→左の縦書き配列。種類・意味は1項目ごとに改行し、スラッシュ区切り活用は左が右列・右が左列（空欄保持）で表示しています。
              </span>
              <span className="font-semibold text-[#8C2A1C]">
                各助動詞をクリックすると詳しい活用（左から未然→連用→…）と複数の例文が見られます
              </span>
            </div>

            {/* Vertical Scrollable Chart Table (Right sticky row header, columns flowing right-to-left) */}
            <div
              ref={chartScrollRef}
              className="w-full overflow-x-auto rounded-2xl border-2 border-[#B8AFA0] bg-[#FCF9F2] shadow-sm"
            >
              <table className="border-collapse text-[#1F1B18] min-w-full" style={{ direction: 'ltr' }}>
                <thead>
                  {/* Row 1: 接続 (Merged Groups) */}
                  <tr>
                    {connectionSpans.map((grp, idx) => (
                      <th
                        key={`${grp.key}-${idx}`}
                        colSpan={grp.span}
                        className="border border-[#BFB5A2] bg-[#EAE2D0] dark:bg-[#2B241C] px-2 py-2.5 text-center font-mincho font-bold text-xs sm:text-sm tracking-[0.25em] whitespace-nowrap"
                      >
                        {grp.label}
                      </th>
                    ))}
                    <th
                      rowSpan={2}
                      className="sticky right-0 z-20 border border-[#A89E8B] bg-[#DDD3BD] dark:bg-[#342C23] w-11 min-w-[44px] px-1.5 py-3 text-center align-middle"
                    >
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="wa-vertical-rl font-mincho font-bold text-xs tracking-wider">
                          助動詞の種類
                        </span>
                        <span className="wa-vertical-rl font-mincho font-bold text-xs tracking-wider border-l border-[#BFB5A2] pl-1">
                          接続
                        </span>
                      </div>
                    </th>
                  </tr>

                  {/* Row 2: 助動詞の種類 — Split EVERY item onto its own vertical line */}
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
                          className="border border-[#BFB5A2] bg-[#F3EDE0] dark:bg-[#241E18] px-2 py-2.5 text-center align-middle"
                        >
                          <div className="inline-flex justify-center">
                            <div className="wa-vertical-rl font-mincho font-bold text-xs sm:text-[13px] leading-relaxed text-left">
                              {kindItems.map((item, li) => (
                                <div key={li} className="whitespace-nowrap px-0.5">
                                  {item}
                                </div>
                              ))}
                            </div>
                          </div>
                        </th>
                      );
                    })}
                  </tr>

                  {/* Row 3: Dusty-rose 助動詞名（基本形）バンド */}
                  <tr className="border-b-2 border-[#9E9382]">
                    {displayChartEntries.map(entry => {
                      const isMastered = masteredSet.has(entry.id);
                      const isReview = reviewSet.has(entry.id);
                      return (
                        <th
                          key={entry.id}
                          className="border border-[#BFB5A2] wa-jodoshi-rose px-1.5 py-2.5 align-middle min-w-[66px] sm:min-w-[74px]"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedVerb(entry)}
                            className="w-full flex flex-col items-center justify-center gap-1 cursor-pointer hover:opacity-80 group"
                            title={`${entry.word} の詳細と例文を見る`}
                          >
                            <span className="wa-vertical-rl font-mincho font-bold text-sm sm:text-base text-[#1F1B18] group-hover:text-[#B83B2A]">
                              {entry.word}
                            </span>
                            {(isMastered || isReview) && (
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isMastered ? 'bg-[#2F5D46]' : 'bg-[#B46914]'
                                }`}
                              />
                            )}
                          </button>
                        </th>
                      );
                    })}
                    <th className="sticky right-0 z-20 border border-[#A89E8B] bg-[#E3D4CD] dark:bg-[#412826] px-1 py-2.5 text-center align-middle">
                      <span className="wa-vertical-rl font-mincho font-bold text-xs">基本形</span>
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {/* Row 4: 意味 — Strictly 1 meaning per vertical line + larger legible typography */}
                  <tr className="border-b-2 border-[#9E9382]">
                    {displayChartEntries.map(entry => {
                      const cellKey = `${entry.id}-meanings`;
                      const hidden = isRedSheet && !revealedCells.has(cellKey);
                      return (
                        <td
                          key={entry.id}
                          onClick={() => toggleRevealCell(cellKey)}
                          className={`border border-[#BFB5A2] px-2 py-3.5 align-top min-h-[19rem] sm:min-h-[22rem] min-w-[66px] sm:min-w-[74px] transition-colors ${
                            isRedSheet ? 'cursor-pointer' : ''
                          } ${hidden ? 'bg-[#FDF2F0] dark:bg-[#3A201E]' : 'bg-[#FCF9F2]'}`}
                        >
                          {hidden ? (
                            <div className="w-full h-56 flex items-center justify-center">
                              <span className="wa-vertical-rl text-xs font-bold text-[#B83B2A]">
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
                              className={`flex justify-center ${
                                !isRedSheet ? 'cursor-pointer' : ''
                              }`}
                            >
                              <div className="wa-vertical-rl text-left leading-relaxed text-[#1F1B18]">
                                {entry.meanings.map((m, mi) => (
                                  <div
                                    key={mi}
                                    className="px-0.5 py-0.5 whitespace-nowrap"
                                  >
                                    <strong className="font-bold text-xs sm:text-[14px] text-[#8C2A1C]">
                                      {m.number}
                                      {m.label}
                                    </strong>
                                    {m.gloss && (
                                      <span className="text-[#4F473E] dark:text-[#C2B8AA] text-[11px] sm:text-xs ml-0.5">
                                        （{m.gloss}）
                                      </span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <th className="sticky right-0 z-20 border border-[#A89E8B] bg-[#EFE8D8] dark:bg-[#2C251E] px-1 py-3 align-middle">
                      <span className="wa-vertical-rl font-mincho font-bold text-xs tracking-[0.4em]">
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
                        className="border border-[#BFB5A2] wa-jodoshi-rose px-1 py-2.5 text-center align-middle cursor-pointer hover:brightness-95"
                      >
                        <div className="flex items-center justify-center">
                          <span className="wa-vertical-rl font-mincho font-bold text-xs sm:text-sm text-[#8C2A1C] dark:text-[#F6B4AA]">
                            {entry.word}
                          </span>
                        </div>
                      </td>
                    ))}
                    <th className="sticky right-0 z-20 border border-[#A89E8B] bg-[#E3D4CD] dark:bg-[#412826] px-1 py-2.5 align-middle">
                      <span className="wa-vertical-rl font-mincho font-bold text-xs">基本形</span>
                    </th>
                  </tr>

                  {/* Rows 6–11: 未然形〜命令形 */}
                  {CONJUGATION_ROWS.map((rowDef, rIdx) => (
                    <tr
                      key={rowDef.key}
                      className={
                        rIdx === CONJUGATION_ROWS.length - 1
                          ? 'border-b-2 border-[#9E9382]'
                          : ''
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
                            className={`border border-[#BFB5A2] px-1 py-2 align-middle min-h-[54px] h-16 cursor-pointer transition-colors ${
                              hidden
                                ? 'bg-[#FDF2F0] dark:bg-[#3A201E]'
                                : 'bg-[#FCF9F2] hover:bg-[#F5F0E6]'
                            }`}
                          >
                            {hidden ? (
                              <div className="w-full h-full flex items-center justify-center">
                                <span className="text-[10px] font-bold text-[#B83B2A]">？</span>
                              </div>
                            ) : (
                              <VerticalConjugationCell value={val} />
                            )}
                          </td>
                        );
                      })}
                      <th className="sticky right-0 z-20 border border-[#A89E8B] bg-[#EAE2D0] dark:bg-[#2B241C] px-1 py-2 align-middle">
                        <span className="wa-vertical-rl font-mincho font-bold text-xs">
                          {rowDef.label}
                        </span>
                      </th>
                    </tr>
                  ))}

                  {/* Row 12: 活用の型 */}
                  <tr className="border-b-2 border-[#9E9382]">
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
                          className={`border border-[#BFB5A2] px-1 py-2.5 align-middle h-20 cursor-pointer ${
                            hidden ? 'bg-[#FDF2F0]' : 'bg-[#F8F4EA] dark:bg-[#231E18]'
                          }`}
                        >
                          <div className="flex items-center justify-center">
                            {hidden ? (
                              <span className="text-[10px] font-bold text-[#B83B2A]">？</span>
                            ) : (
                              <span className="wa-vertical-rl font-mincho font-semibold text-xs">
                                {entry.conjugationType}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <th className="sticky right-0 z-20 border border-[#A89E8B] bg-[#DDD3BD] dark:bg-[#342C23] px-1 py-2.5 align-middle">
                      <span className="wa-vertical-rl font-mincho font-bold text-xs">活用の型</span>
                    </th>
                  </tr>

                  {/* Row 13: 接続詳細 */}
                  <tr>
                    {displayChartEntries.map(entry => {
                      const cellKey = `${entry.id}-conn`;
                      const hidden = isRedSheet && !revealedCells.has(cellKey);
                      return (
                        <td
                          key={entry.id}
                          onClick={() => {
                            if (isRedSheet) toggleRevealCell(cellKey);
                            else setSelectedVerb(entry);
                          }}
                          className={`border border-[#BFB5A2] px-1 py-2.5 align-middle h-40 cursor-pointer ${
                            hidden ? 'bg-[#FDF2F0]' : 'bg-[#F5F0E6] dark:bg-[#1E1A15]'
                          }`}
                        >
                          <div className="flex items-center justify-center h-full">
                            {hidden ? (
                              <span className="wa-vertical-rl text-[10px] font-bold text-[#B83B2A]">
                                タップ
                              </span>
                            ) : (
                              <span className="wa-vertical-rl font-mincho text-[11px] leading-snug text-[#3F3831]">
                                {entry.connectionDetail}
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <th className="sticky right-0 z-20 border border-[#A89E8B] bg-[#DDD3BD] dark:bg-[#342C23] px-1 py-2.5 align-middle">
                      <span className="wa-vertical-rl font-mincho font-bold text-xs tracking-[0.35em]">
                        接続
                      </span>
                    </th>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Optional Expandable Examples Showcase right on Chart View */}
            {showChartExamplesPanel && (
              <section className="wa-card rounded-2xl p-4 sm:p-6 space-y-4 animate-wa-rise">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-[#E5DEC9] pb-3">
                  <div>
                    <h2 className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18]">
                      表示中の助動詞・古典例文集（{filteredChartEntries.length}語）
                    </h2>
                    <p className="text-xs text-[#5C544B]">
                      各助動詞につき複数の例文と、アンダーライン部の「意味・基本形・活用形」解説を掲載しています。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('dojo');
                      resetDojoRun('sentence_written');
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    <span>例文記述問題に挑戦する</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredChartEntries.map(entry => (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[#E5DEC9] pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[#6B635B]">No.{entry.id}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedVerb(entry)}
                            className="font-mincho text-lg font-bold text-[#B83B2A] hover:underline cursor-pointer"
                          >
                            {entry.word}
                          </button>
                          <span className="px-2 py-0.5 rounded bg-[#EAE2D0] text-[10px] font-bold">
                            {entry.connectionGroup}接続
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedVerb(entry)}
                          className="text-[11px] font-semibold text-[#1E3F5A] hover:underline cursor-pointer"
                        >
                          活用詳細 →
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {entry.examples.map((ex, ei) => (
                          <div
                            key={ex.id}
                            className="p-2.5 rounded-lg bg-[#FCF9F2] border border-[#E5DEC9] space-y-1 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="text-[10px] font-mono text-[#6B635B]">
                                例{ei + 1}
                                {ex.source ? `（${ex.source}）` : ''}
                              </span>
                              <div className="flex items-center gap-1">
                                <span className="px-1.5 py-0.5 rounded bg-[#FDF2F0] border border-[#B83B2A]/30 text-[#8C2A1C] text-[10px] font-bold">
                                  意味：{ex.contextMeaning}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-[#F0F4F8] border border-[#1E3F5A]/25 text-[#1E3F5A] text-[10px] font-bold">
                                  {ex.conjugationForm}
                                </span>
                              </div>
                            </div>
                            <p className="font-mincho text-sm sm:text-base font-semibold text-[#1F1B18] leading-relaxed">
                              <UnderlinedSentence
                                sentence={ex.sentence}
                                underlineText={ex.underlineText}
                                underlineIndex={ex.underlineIndex}
                              />
                            </p>
                            <p className="text-[11px] text-[#5C544B]">訳：{ex.translation}</p>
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
          /* ================= 2. DEDICATED AUXILIARY VERBS LEARNING MODE ================= */
          <div className="space-y-4 animate-wa-rise max-w-3xl mx-auto w-full">
            {/* Dojo Sub-Mode Switcher + Explicit Range Filter */}
            <div className="wa-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'sentence_written', label: '例文・記述演習（メイン）', icon: PenLine },
                    { id: 'meaning', label: '意味当て', icon: Sparkles },
                    { id: 'connection', label: '接続当て', icon: Compass },
                    { id: 'conjugation', label: '活用・型クイズ', icon: Grid2x2 },
                    { id: 'identification', label: '総合識別テスト', icon: Target },
                    { id: 'flashcard', label: '縦書きめくり札', icon: Layers },
                  ] as Array<{
                    id: JodoshiDojoMode;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map(item => {
                  const Icon = item.icon;
                  const active = dojoMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => resetDojoRun(item.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? item.id === 'sentence_written'
                            ? 'bg-[#B83B2A] border-[#B83B2A] text-[#FCF9F2]'
                            : 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                          : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B] hover:text-[#1F1B18]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Explicit Range Picker + Presets */}
              <div className="pt-2.5 border-t border-[#E5DEC9] space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#5C544B]">出題範囲：</span>
                    {[
                      { label: '全28語 (1〜28)', start: 1, end: 28, rev: false },
                      { label: '未然形 (1〜11)', start: 1, end: 11, rev: false },
                      { label: '連用形 (12〜18)', start: 12, end: 18, rev: false },
                      { label: '終止形 (19〜24)', start: 19, end: 24, rev: false },
                      { label: '体言・他 (25〜28)', start: 25, end: 28, rev: false },
                      { label: `要復習 (${reviewSet.size})`, start: 1, end: 28, rev: true },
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
                              ? 'bg-[#B83B2A] border-[#B83B2A] text-[#FCF9F2]'
                              : 'bg-[#FCF9F2] border-[#DDD4C0] text-[#5C544B] hover:border-[#B83B2A]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {onStartJodoshiTimer && (
                    <button
                      type="button"
                      onClick={() =>
                        onStartJodoshiTimer(
                          dojoPool,
                          `No.${dojoRangeStart}〜${dojoRangeEnd}`
                        )
                      }
                      className="min-h-[32px] px-3 py-1 rounded-lg bg-[#FDF2F0] hover:bg-[#FCE6E2] border border-[#B83B2A]/45 text-[#8C2A1C] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>この範囲をタイマーで稽古</span>
                    </button>
                  )}
                </div>

                {/* Custom No. Start ~ End Dropdowns + Question Count */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F0E6] border border-[#DDD4C0] rounded-xl px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold text-[#1F1B18]">番号範囲指定：</span>
                    <select
                      aria-label="開始助動詞番号"
                      value={dojoRangeStart}
                      onChange={e => {
                        const nextS = Number(e.target.value);
                        setDojoRangeStart(nextS);
                        if (nextS > dojoRangeEnd) setDojoRangeEnd(nextS);
                        setDojoReviewOnly(false);
                        setTimeout(() => resetDojoRun(), 0);
                      }}
                      className="px-2 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] text-xs font-medium text-[#1F1B18]"
                    >
                      {JODOSHI_ENTRIES.map(v => (
                        <option key={v.id} value={v.id}>
                          No.{v.id} {v.word}
                        </option>
                      ))}
                    </select>
                    <span className="text-[#6B635B] font-bold">〜</span>
                    <select
                      aria-label="終了助動詞番号"
                      value={dojoRangeEnd}
                      onChange={e => {
                        const nextE = Number(e.target.value);
                        setDojoRangeEnd(nextE);
                        if (nextE < dojoRangeStart) setDojoRangeStart(nextE);
                        setDojoReviewOnly(false);
                        setTimeout(() => resetDojoRun(), 0);
                      }}
                      className="px-2 py-1 rounded-lg border border-[#CFC5B0] bg-[#FCF9F2] text-xs font-medium text-[#1F1B18]"
                    >
                      {JODOSHI_ENTRIES.map(v => (
                        <option key={v.id} value={v.id}>
                          No.{v.id} {v.word}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] font-mono text-[#5C544B]">
                      （対象 {dojoPool.length}語）
                    </span>
                  </div>

                  {dojoMode === 'sentence_written' && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-[#5C544B] mr-1">出題数：</span>
                      {(['10', '20', 'all'] as const).map(cnt => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => {
                            setWrittenLimit(cnt);
                            setTimeout(() => resetDojoRun(), 0);
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold cursor-pointer ${
                            writtenLimit === cnt
                              ? 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2]'
                              : 'bg-[#FCF9F2] border-[#CFC5B0] text-[#5C544B]'
                          }`}
                        >
                          {cnt === 'all' ? '全例文' : `${cnt}問`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {dojoMode === 'flashcard' ? (
              /* Vertical Flip Flashcard for Auxiliary Verbs */
              currentFlashEntry && (
                <div className="space-y-4 max-w-lg mx-auto w-full">
                  <div className="flex items-center justify-between text-xs text-[#5C544B] px-1">
                    <span className="font-mono font-semibold">
                      札 {(flashIndex % dojoPool.length) + 1} / {dojoPool.length}
                    </span>
                    <span>タップして活用表（未然→命令）・意味・例文を確認 ↻</span>
                  </div>

                  <div
                    onClick={() => {
                      if (settings.soundEnabled) playCardFlipSound(settings.soundVolume);
                      setIsFlashFlipped(f => !f);
                    }}
                    className="perspective-1000 w-full cursor-pointer"
                  >
                    <div
                      className={`relative w-full min-h-[430px] transition-transform duration-500 transform-style-3d ${
                        isFlashFlipped ? 'rotate-y-180' : ''
                      }`}
                    >
                      {/* FRONT */}
                      <div className="absolute inset-0 backface-hidden wa-card rounded-2xl p-6 flex flex-col items-center justify-between text-center">
                        <div className="w-full flex items-center justify-between text-xs font-mono text-[#6B635B]">
                          <span>No.{currentFlashEntry.id}</span>
                          <span className="px-2 py-0.5 rounded bg-[#EAE2D0] text-[#1F1B18] font-bold">
                            {currentFlashEntry.connectionGroup}接続
                          </span>
                        </div>

                        <div className="py-4 flex flex-col items-center gap-3">
                          <div className="wa-vertical-rl font-mincho text-5xl font-bold text-[#1F1B18] tracking-widest">
                            {currentFlashEntry.word}
                          </div>
                          <div className="text-xs text-[#5C544B]">
                            活用の型：{currentFlashEntry.conjugationType}
                          </div>
                        </div>

                        <div className="text-xs text-[#8C8378] font-mincho">
                          タップして活用・意味・例文・覚え方を表示 ↻
                        </div>
                      </div>

                      {/* BACK */}
                      <div className="absolute inset-0 backface-hidden rotate-y-180 wa-card rounded-2xl p-5 flex flex-col justify-between gap-3 overflow-y-auto">
                        <div className="flex items-center justify-between border-b border-[#E5DEC9] pb-2 text-xs">
                          <span className="font-mincho font-bold text-base text-[#B83B2A]">
                            {currentFlashEntry.word}（{currentFlashEntry.conjugationType}）
                          </span>
                          <span className="text-[#5C544B]">{currentFlashEntry.connectionDetail}</span>
                        </div>

                        {/* Left-to-right table: 基本形 → 未然 → 連用 → 終止 → 連体 → 已然 → 命令 */}
                        <HorizontalConjugationTable entry={currentFlashEntry} compact />

                        <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                          <JodoshiMeaningLines meanings={currentFlashEntry.meanings} size="sm" />
                        </div>

                        {currentFlashEntry.examples[0] && (
                          <div className="p-2.5 rounded-xl bg-[#FCF9F2] border border-[#DDD4C0] text-left space-y-1 text-xs">
                            <div className="text-[10px] font-bold text-[#1E3F5A]">代表例文</div>
                            <div className="font-mincho text-sm font-semibold">
                              <UnderlinedSentence
                                sentence={currentFlashEntry.examples[0].sentence}
                                underlineText={currentFlashEntry.examples[0].underlineText}
                                underlineIndex={currentFlashEntry.examples[0].underlineIndex}
                              />
                            </div>
                            <div className="text-[11px] text-[#5C544B]">
                              訳：{currentFlashEntry.examples[0].translation}
                            </div>
                          </div>
                        )}

                        <div className="p-2.5 rounded-xl bg-[#FEF8EC] dark:bg-[#2B2418] border border-[#E5DEC9] text-[11px] text-[#6B4A12] dark:text-[#EBB862] text-left leading-snug">
                          <strong>覚え方：</strong>
                          {currentFlashEntry.mnemonic}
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
                        setFlashIndex(i => (i + 1) % dojoPool.length);
                      }}
                      className="min-h-[48px] rounded-xl border border-[#B46914] bg-[#FEF3C7] text-[#92400E] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-4 h-4 fill-[#B46914]" />
                      <span>要復習・次へ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!masteredSet.has(currentFlashEntry.id)) {
                          handleToggleMasteredVerb(currentFlashEntry.id);
                        }
                        setIsFlashFlipped(false);
                        setFlashIndex(i => (i + 1) % dojoPool.length);
                      }}
                      className="min-h-[48px] rounded-xl bg-[#2F5D46] hover:bg-[#234735] text-[#FCF9F2] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>覚えた！次へ</span>
                    </button>
                  </div>
                </div>
              )
            ) : quizFinished ? (
              /* Quiz Finished Summary */
              <div className="wa-card rounded-2xl p-6 sm:p-8 text-center space-y-5 max-w-md mx-auto">
                <div className="relative inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#1E3F5A] text-[#FCF9F2] shadow-sm">
                  <Trophy className="w-8 h-8" />
                  <UmeBlossomSvg className="w-6 h-6 absolute -top-2 -right-2 animate-wa-ume" />
                </div>

                <div>
                  <h2 className="font-mincho text-2xl font-bold text-[#1F1B18]">助動詞道場 完了</h2>
                  <p className="text-xs text-[#5C544B] mt-1">
                    正答率 {Math.round((correctCount / Math.max(1, activeDeckLength)) * 100)}% ・ 最高 {bestCombo} 連勝
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                    <div className="text-[11px] text-[#5C544B]">全項目正解数</div>
                    <div className="font-mono text-2xl font-bold text-[#2F5D46] tabular-nums">
                      {correctCount} / {activeDeckLength}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9]">
                    <div className="text-[11px] text-[#5C544B]">最高連勝</div>
                    <div className="font-mono text-2xl font-bold text-[#B83B2A] tabular-nums">
                      {bestCombo} 連勝
                    </div>
                  </div>
                </div>

                {missedIds.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#FDF2F0] border border-[#B83B2A]/30 text-left space-y-2">
                    <div className="text-xs font-bold text-[#8C2A1C]">
                      要確認の助動詞（タップで詳細＆活用表）
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {missedIds.map(mid => {
                        const item = JODOSHI_ENTRIES.find(e => e.id === mid);
                        if (!item) return null;
                        return (
                          <button
                            key={mid}
                            type="button"
                            onClick={() => setSelectedVerb(item)}
                            className="px-2.5 py-1 rounded-lg bg-[#FCF9F2] border border-[#CFC5B0] text-xs font-mincho font-bold hover:border-[#B83B2A] cursor-pointer"
                          >
                            {item.word}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => resetDojoRun()}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#1E3F5A] text-[#FCF9F2] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>もう一度挑戦</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('chart')}
                    className="flex-1 min-h-[44px] rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-bold text-[#1F1B18] cursor-pointer"
                  >
                    縦書き表に戻る
                  </button>
                </div>
              </div>
            ) : dojoMode === 'sentence_written' && currentWrittenItem ? (
              /* ================= MAIN MODE: UNDERLINED SENTENCE DESCRIPTIVE INPUT ================= */
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs px-1">
                  <div className="flex items-center gap-2 font-mono">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FCF9F2] border border-[#DDD4C0]">
                      {quizIndex + 1} / {writtenDeck.length} 問
                    </span>
                    <span className="font-semibold text-[#2F5D46]">全正解 {correctCount}</span>
                    {combo >= 2 && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#B83B2A] text-[#FCF9F2] font-bold flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5" />
                        <span>{combo}連勝</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#5C544B] font-mono">
                    出題範囲 No.{dojoRangeStart}〜{dojoRangeEnd}
                  </span>
                </div>

                <div className="wa-card rounded-2xl p-5 sm:p-7 space-y-5">
                  <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FDF2F0] border border-[#B83B2A]/30 text-[#8C2A1C] font-bold">
                      例文・記述問題（下線部の助動詞を分析）
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWrittenHint(h => !h)}
                      className="px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[11px] font-semibold text-[#5C544B] flex items-center gap-1 cursor-pointer"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>{showWrittenHint ? 'ヒントを隠す' : '現代語訳ヒント'}</span>
                    </button>
                  </div>

                  {/* Classical Sentence with Underlined Auxiliary Verb */}
                  <div className="p-4 sm:p-5 rounded-xl bg-[#F5F0E6] border-l-4 border-[#B83B2A] space-y-2">
                    {currentWrittenItem.example.source && (
                      <div className="text-[11px] text-[#6B635B] font-mincho">
                        出典・種別：{currentWrittenItem.example.source}
                      </div>
                    )}
                    <p className="font-mincho text-xl sm:text-2xl font-bold leading-relaxed text-[#1F1B18]">
                      <UnderlinedSentence
                        sentence={currentWrittenItem.example.sentence}
                        underlineText={currentWrittenItem.example.underlineText}
                        underlineIndex={currentWrittenItem.example.underlineIndex}
                      />
                    </p>
                    <p className="text-xs text-[#5C544B]">
                      下線部「<strong className="text-[#8C2A1C]">{currentWrittenItem.example.underlineText}</strong>」の
                      <strong>意味</strong>・<strong>基本形</strong>・<strong>活用形</strong>をすべて記述してください。
                    </p>
                    {showWrittenHint && !writtenGrade && (
                      <div className="pt-2 border-t border-[#DDD4C0] text-xs text-[#1E3F5A]">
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
                          className="text-xs font-bold text-[#1F1B18] flex items-center justify-between"
                        >
                          <span>① 文脈での意味</span>
                          {writtenGrade && (
                            <span
                              className={`text-[11px] font-bold ${
                                writtenGrade.meaningOk ? 'text-[#2F5D46]' : 'text-[#B83B2A]'
                              }`}
                            >
                              {writtenGrade.meaningOk ? '○ 正解' : '✕ 不正解'}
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
                                ? 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F]'
                                : 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]'
                              : 'bg-[#FCF9F2] border-[#CFC5B0] focus:border-[#1E3F5A]'
                          }`}
                        />
                        {writtenGrade && !writtenGrade.meaningOk && (
                          <div className="text-[11px] font-bold text-[#2F5D46]">
                            正解：{currentWrittenItem.example.contextMeaning}
                          </div>
                        )}
                      </div>

                      {/* 2. Base Form */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="jodoshi-base-input"
                          className="text-xs font-bold text-[#1F1B18] flex items-center justify-between"
                        >
                          <span>② 基本形（終止形）</span>
                          {writtenGrade && (
                            <span
                              className={`text-[11px] font-bold ${
                                writtenGrade.baseFormOk ? 'text-[#2F5D46]' : 'text-[#B83B2A]'
                              }`}
                            >
                              {writtenGrade.baseFormOk ? '○ 正解' : '✕ 不正解'}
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
                                ? 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F]'
                                : 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]'
                              : 'bg-[#FCF9F2] border-[#CFC5B0] focus:border-[#1E3F5A]'
                          }`}
                        />
                        {writtenGrade && !writtenGrade.baseFormOk && (
                          <div className="text-[11px] font-bold text-[#2F5D46]">
                            正解：{currentWrittenItem.entry.word}
                          </div>
                        )}
                      </div>

                      {/* 3. Conjugation Form */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor="jodoshi-conj-input"
                          className="text-xs font-bold text-[#1F1B18] flex items-center justify-between"
                        >
                          <span>③ 活用形</span>
                          {writtenGrade && (
                            <span
                              className={`text-[11px] font-bold ${
                                writtenGrade.conjugationFormOk
                                  ? 'text-[#2F5D46]'
                                  : 'text-[#B83B2A]'
                              }`}
                            >
                              {writtenGrade.conjugationFormOk ? '○ 正解' : '✕ 不正解'}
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
                                ? 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F]'
                                : 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]'
                              : 'bg-[#FCF9F2] border-[#CFC5B0] focus:border-[#1E3F5A]'
                          }`}
                        />
                        {writtenGrade && !writtenGrade.conjugationFormOk && (
                          <div className="text-[11px] font-bold text-[#2F5D46]">
                            正解：{currentWrittenItem.example.conjugationForm}
                          </div>
                        )}
                      </div>
                    </div>

                    {!writtenGrade && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-[#6B635B]">
                          ※ 活用形は「未然形」でも「未然」でも正解になります
                        </span>
                        <button
                          type="submit"
                          disabled={
                            !meaningInput.trim() ||
                            !baseFormInput.trim() ||
                            !conjugationFormInput.trim()
                          }
                          className="min-h-[44px] px-6 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 text-[#FCF9F2] text-sm font-bold cursor-pointer shadow-xs"
                        >
                          解答・採点する
                        </button>
                      </div>
                    )}
                  </form>

                  {/* Graded Result & Grammar Explanation */}
                  {writtenGrade && (
                    <div className="space-y-3 pt-2 border-t border-[#E5DEC9] animate-tanzaku-unfold">
                      <div
                        className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                          writtenGrade.allOk
                            ? 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F]'
                            : 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-bold text-sm">
                          {writtenGrade.allOk ? (
                            <CheckCircle className="w-5 h-5 text-[#2F5D46]" />
                          ) : (
                            <XCircle className="w-5 h-5 text-[#B83B2A]" />
                          )}
                          <span>
                            {writtenGrade.allOk
                              ? '見事！3項目すべて正解です'
                              : '模範解答を確認して定着させましょう'}
                          </span>
                        </div>
                        <div className="text-xs font-mono font-bold">
                          模範：{currentWrittenItem.example.contextMeaning} ／{' '}
                          {currentWrittenItem.entry.word} ／{' '}
                          {currentWrittenItem.example.conjugationForm}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#FEF8EC] dark:bg-[#2B2418] border border-[#E5DEC9] text-xs space-y-2">
                        <div className="text-[#1F1B18] font-medium">
                          <strong>現代語訳：</strong>
                          {currentWrittenItem.example.translation}
                        </div>
                        <div className="flex items-start gap-2 text-[#5C4218] dark:text-[#F0CA7A]">
                          <Lightbulb className="w-4 h-4 text-[#B46914] shrink-0 mt-0.5" />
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
                          className="min-h-[42px] px-3.5 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-semibold cursor-pointer"
                        >
                          「{currentWrittenItem.entry.word}」全活用（未然→命令）を見る
                        </button>
                        <button
                          type="button"
                          onClick={handleNextQuestion}
                          className="min-h-[44px] px-6 rounded-xl bg-[#1F1B18] hover:bg-[#332C27] text-[#FCF9F2] text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          {quizIndex + 1 >= writtenDeck.length ? '結果を見る →' : '次の問題へ →'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Active 4-Choice Quiz Question (Secondary modes) */
              currentQuestion && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs px-1">
                    <div className="flex items-center gap-2 font-mono">
                      <span className="px-2.5 py-1 rounded-lg bg-[#FCF9F2] border border-[#DDD4C0]">
                        {quizIndex + 1} / {quizDeck.length} 問
                      </span>
                      <span className="font-semibold text-[#2F5D46]">正解 {correctCount}</span>
                      {combo >= 2 && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#B83B2A] text-[#FCF9F2] font-bold flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5" />
                          <span>{combo}連勝</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="wa-card rounded-2xl p-5 sm:p-7 space-y-4">
                    <div className="flex items-center justify-between text-xs text-[#6B635B]">
                      <span className="px-2 py-0.5 rounded bg-[#EAE2D0] text-[#1F1B18] font-bold">
                        {currentQuestion.promptBadge}
                      </span>
                    </div>

                    <div className="text-center space-y-2 py-2">
                      {dojoMode === 'identification' ? (
                        <div className="p-4 rounded-xl bg-[#F5F0E6] border-l-4 border-[#B83B2A] font-mincho text-lg sm:text-2xl font-bold leading-relaxed text-[#1F1B18]">
                          {currentQuestion.promptTitle}
                        </div>
                      ) : (
                        <div className="flex justify-center">
                          <span className="wa-vertical-rl font-mincho text-4xl sm:text-5xl font-bold text-[#1F1B18] tracking-widest py-1">
                            {currentQuestion.promptTitle}
                          </span>
                        </div>
                      )}
                      {currentQuestion.promptSub && (
                        <div className="text-xs sm:text-sm font-semibold text-[#5C544B]">
                          {currentQuestion.promptSub}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {currentQuestion.choices.map((choice, cIdx) => {
                        const revealed = pickedChoice !== null;
                        const isPicked = pickedChoice === cIdx;
                        let cls =
                          'bg-[#FCF9F2] border-[#DDD4C0] hover:border-[#1E3F5A] text-[#1F1B18]';
                        if (revealed) {
                          if (choice.isCorrect) {
                            cls = 'bg-[#ECFDF5] border-[#2F5D46] text-[#1E3A2F] font-bold';
                          } else if (isPicked) {
                            cls = 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]';
                          } else {
                            cls = 'bg-[#F5F0E6] border-[#E5DEC9] opacity-60';
                          }
                        }

                        return (
                          <button
                            key={cIdx}
                            type="button"
                            disabled={revealed}
                            onClick={() => handleSelectChoice(cIdx)}
                            className={`min-h-[58px] p-3.5 rounded-xl border text-left text-xs sm:text-sm leading-relaxed transition-all cursor-pointer flex items-start justify-between gap-2 ${cls}`}
                          >
                            <div className="space-y-0.5 whitespace-pre-line">
                              <div>
                                <span className="font-mono text-[10px] opacity-65 mr-1.5">
                                  {cIdx + 1}.
                                </span>
                                <span>{choice.label}</span>
                              </div>
                              {choice.sub && (
                                <div className="text-[10px] text-[#6B635B]">{choice.sub}</div>
                              )}
                            </div>
                            {revealed && choice.isCorrect && (
                              <CheckCircle className="w-4 h-4 text-[#2F5D46] shrink-0 mt-0.5" />
                            )}
                            {revealed && !choice.isCorrect && isPicked && (
                              <XCircle className="w-4 h-4 text-[#B83B2A] shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {pickedChoice !== null && (
                      <div className="space-y-3 pt-2 animate-tanzaku-unfold">
                        <div className="p-3.5 rounded-xl bg-[#FEF8EC] dark:bg-[#2B2418] border border-[#E5DEC9] text-xs space-y-2">
                          <div className="flex items-start gap-2">
                            <Lightbulb className="w-4 h-4 text-[#B46914] shrink-0 mt-0.5" />
                            <div className="space-y-1 text-[#5C4218] dark:text-[#F0CA7A]">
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
                                <span className="text-[11px] font-bold text-[#6B635B]">
                                  縦書き表での配置：
                                </span>
                                <div className="w-16 h-14 border border-[#CFC5B0] rounded-lg bg-[#FCF9F2] p-1">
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
                            className="min-h-[42px] px-3.5 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-semibold cursor-pointer"
                          >
                            「{currentQuestion.entry.word}」全活用（未然→命令）を見る
                          </button>
                          <button
                            type="button"
                            onClick={handleNextQuestion}
                            className="min-h-[44px] px-6 rounded-xl bg-[#1F1B18] hover:bg-[#332C27] text-[#FCF9F2] text-xs sm:text-sm font-bold cursor-pointer"
                          >
                            {quizIndex + 1 >= quizDeck.length ? '結果を見る →' : '次の問題へ →'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </main>

      {/* Auxiliary Verb Detail Modal (③ LEFT-TO-RIGHT: 基本形 → 未然 → 連用 → 終止 → 連体 → 已然 → 命令 + ① Meaning per line + ② All Examples) */}
      {selectedVerb && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1614]/60 backdrop-blur-xs"
          onClick={() => setSelectedVerb(null)}
        >
          <div
            className="w-full max-w-2xl wa-card rounded-2xl p-6 space-y-4 animate-tanzaku-unfold max-h-[88dvh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E5DEC9]">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-[#6B635B]">No.{selectedVerb.id}</span>
                  <span className="px-2 py-0.5 rounded bg-[#EAE2D0] text-[#1F1B18] font-bold">
                    {selectedVerb.connectionGroup}接続
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] font-bold">
                    {selectedVerb.conjugationType}
                  </span>
                </div>
                <h2 className="font-mincho text-3xl font-bold text-[#1F1B18]">
                  {selectedVerb.word}
                </h2>
                <p className="text-xs text-[#5C544B]">接続：{selectedVerb.connectionDetail}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVerb(null)}
                className="p-2 rounded-lg hover:bg-[#EFE8D8] text-[#5C544B] cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* ③ Left-to-right 6-form table: 基本形 | 未然形 | 連用形 | 終止形 | 連体形 | 已然形 | 命令形 */}
            <HorizontalConjugationTable entry={selectedVerb} />

            {/* ① Meanings: 1 per line with larger legible font */}
            <div className="p-4 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-2">
              <div className="font-mincho font-bold text-sm text-[#1F1B18]">意味</div>
              <JodoshiMeaningLines meanings={selectedVerb.meanings} size="md" />
            </div>

            {/* ② Multiple Classical Examples with Underlined Auxiliary Verb */}
            <div className="p-4 rounded-xl bg-[#FCF9F2] border border-[#DDD4C0] space-y-2.5">
              <div className="font-mincho font-bold text-sm text-[#1E3F5A] flex items-center gap-1.5">
                <ScrollText className="w-4 h-4" />
                <span>古文例文（全{selectedVerb.examples.length}例）</span>
              </div>
              <div className="space-y-2.5">
                {selectedVerb.examples.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E5DEC9] space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[11px] text-[#6B635B]">
                        例文 {idx + 1}
                        {ex.source ? `｜${ex.source}` : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#FDF2F0] border border-[#B83B2A]/35 text-[#8C2A1C] font-bold text-[11px]">
                          意味：{ex.contextMeaning}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#F0F4F8] border border-[#1E3F5A]/30 text-[#1E3F5A] font-bold text-[11px]">
                          {ex.conjugationForm}
                        </span>
                      </div>
                    </div>
                    <p className="font-mincho text-base sm:text-lg font-bold text-[#1F1B18] leading-relaxed">
                      <UnderlinedSentence
                        sentence={ex.sentence}
                        underlineText={ex.underlineText}
                        underlineIndex={ex.underlineIndex}
                      />
                    </p>
                    <p className="text-xs text-[#3F3831]">
                      <strong>訳：</strong>
                      {ex.translation}
                    </p>
                    <p className="text-[11px] text-[#5C544B] leading-relaxed">
                      <strong>文法：</strong>
                      {ex.grammarNote}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Mnemonic & Identification Tip */}
            <div className="p-4 rounded-xl bg-[#FEF8EC] dark:bg-[#2B2418] border border-[#E5DEC9] space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <Lightbulb className="w-4 h-4 text-[#B46914] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-[#92400E] dark:text-[#F0CA7A]">
                    覚え方・語呂メモ
                  </div>
                  <p className="text-[#5C4218] dark:text-[#EBB862] leading-relaxed">
                    {selectedVerb.mnemonic}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-[#E5DEC9]/70 text-[#5C544B] leading-relaxed">
                <strong className="text-[#1E3F5A]">識別・訳し分けポイント：</strong>
                {selectedVerb.identificationTip}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1 flex-wrap">
              {onStartJodoshiTimer && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedVerb;
                    setSelectedVerb(null);
                    onStartJodoshiTimer([target], `No.${target.id} ${target.word}`);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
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
                    ? 'bg-[#FEF3C7] border-[#B46914] text-[#92400E]'
                    : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B]'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${reviewSet.has(selectedVerb.id) ? 'fill-[#B46914]' : ''}`}
                />
                <span>{reviewSet.has(selectedVerb.id) ? '要復習 (解除)' : '要復習にする'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleMasteredVerb(selectedVerb.id)}
                className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  masteredSet.has(selectedVerb.id)
                    ? 'bg-[#2F5D46] border-[#2F5D46] text-[#FCF9F2]'
                    : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#5C544B]'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                <span>{masteredSet.has(selectedVerb.id) ? '習得済み' : '習得済みにする'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
