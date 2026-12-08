import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  FileCheck2,
  Clock,
  CheckCircle2,
  XCircle,
  Flag,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ArrowLeftRight,
  Eye,
  Volume2,
  VolumeX,
  ClipboardCheck,
  AlertCircle,
} from 'lucide-react';
import { WordItem, TimerSettings, KOBUN_CHAPTERS } from '../types';
import {
  formatMeaningsPlain,
  getResolvedMeanings,
  hasBoldMeaning,
  parseMeaningEntries,
} from '../utils/meaning';
import { recordLearningSession, formatDurationHuman } from '../utils/history';
import { recordWordHit, recordWordMiss, getGamificationStats } from '../utils/gamification';
import { getForgettingCurveSummary } from '../utils/forgettingCurve';
import { getWordBookmarks, getMasteredWords } from '../utils/wordbook';
import { playQuizPinponSound, playQuizBubuuSound } from '../utils/audio';
import { PartOfSpeechBadge } from './PartOfSpeechBadge';
import { MeaningDisplay } from './MeaningDisplay';
import { WordWithRelatedDisplay } from './WordWithRelatedDisplay';
import { getWordKnowledge } from '../utils/wordKnowledge';
import { SiteLogo } from './SiteLogo';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { WordSetQuickBar } from './WordSetQuickBar';
import {
  SavedWordSet,
  WORD_SETS_UPDATED_EVENT,
  getSavedWordSets,
  resolveWordSetWords,
} from '../utils/wordSets';

export type TestDirection = 'word_to_meaning' | 'meaning_to_word' | 'mixed';
export type TestAnswerStyle = 'choice' | 'written';
export type TestScopeMode = 'range' | 'wordset' | 'all' | 'bold' | 'review' | 'chapter';
export type TestTimeLimit = 'none' | 'total_300' | 'total_600' | 'per_15';
export type TestGradingMode = 'batch' | 'immediate';

interface ExamQuestion {
  index: number;
  word: WordItem;
  direction: 'word_to_meaning' | 'meaning_to_word';
  promptText: string;
  subHint?: string;
  options: Array<{ id: number; label: string; sub?: string }>;
  expectedLabels: string[];
  correctChoiceId: number;
}

interface GradedItem {
  question: ExamQuestion;
  userAnswerLabel: string;
  userChoiceId: number | null;
  isCorrect: boolean;
  answered: boolean;
}

interface SeriousTestScreenProps {
  words: WordItem[];
  settings: TimerSettings;
  activeWordSetId?: string | null;
  onApplyWordSet?: (set: SavedWordSet, target?: 'apply_only' | 'timer' | 'test' | 'dojo') => void;
  onExit: () => void;
}

function normalizeAnswerText(raw: string): string {
  return raw
    .trim()
    .replace(/\*\*/g, '')
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩・、。,.\s　]/g, '')
    .replace(/[〜～\-ー]/g, '')
    .replace(/[（）()【】\[\]「」『』]/g, '')
    .toLowerCase();
}

function splitAcceptableTokens(word: WordItem, dir: 'word_to_meaning' | 'meaning_to_word'): string[] {
  if (dir === 'meaning_to_word') {
    const tokens = new Set<string>();
    const add = (s?: string) => {
      if (!s) return;
      const cleaned = s.trim();
      if (!cleaned) return;
      tokens.add(normalizeAnswerText(cleaned));
      cleaned.split(/[・／/、,，\s]+/).forEach(part => {
        const norm = normalizeAnswerText(part);
        if (norm.length >= 1) tokens.add(norm);
      });
    };
    add(word.word);
    add(word.kanji);
    return Array.from(tokens).filter(Boolean);
  }

  const tokens = new Set<string>();
  const entries =
    word.meanings && word.meanings.length > 0
      ? word.meanings
      : parseMeaningEntries(word.meaning || '');
  entries.forEach(entry => {
    const plain = entry.text.replace(/\*\*/g, '').trim();
    if (!plain) return;
    tokens.add(normalizeAnswerText(plain));
    plain.split(/[・／/、,，。；;]+/).forEach(part => {
      const strippedParen = part.replace(/[（(][^）)]*[）)]/g, '').trim();
      const normA = normalizeAnswerText(part);
      const normB = normalizeAnswerText(strippedParen);
      if (normA.length >= 2) tokens.add(normA);
      if (normB.length >= 2) tokens.add(normB);
    });
  });
  const fullPlain = formatMeaningsPlain(entries);
  if (fullPlain) tokens.add(normalizeAnswerText(fullPlain));
  return Array.from(tokens).filter(Boolean);
}

function getChoiceLabel(word: WordItem, dir: 'word_to_meaning' | 'meaning_to_word'): string {
  if (dir === 'meaning_to_word') {
    return word.kanji ? `${word.word}（${word.kanji}）` : word.word;
  }
  const entries = getResolvedMeanings(word);
  if (entries.length > 0) {
    return formatMeaningsPlain(entries.slice(0, 2));
  }
  return formatMeaningsPlain(word.meanings || []) || word.meaning || '—';
}

function getPromptMeaningsText(word: WordItem): string {
  const entries =
    word.meanings && word.meanings.length > 0
      ? word.meanings
      : parseMeaningEntries(word.meaning || '');
  if (entries.length > 0) {
    const circled = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];
    return entries
      .map((e, idx) => `${circled[idx] || `${idx + 1}.`}${e.text.replace(/\*\*/g, '')}`)
      .join('　');
  }
  return word.meaning.replace(/\*\*/g, '') || '—';
}

function getGradeSeal(pct: number): { seal: string; label: string; colorClass: string } {
  if (pct >= 90) return { seal: '秀', label: '合格（最優秀）', colorClass: 'bg-[#2F5D46] text-[#FCF9F2] border-[#1F4231]' };
  if (pct >= 80) return { seal: '優', label: '合格（優秀）', colorClass: 'bg-[#1E3F5A] text-[#FCF9F2] border-[#142C40]' };
  if (pct >= 70) return { seal: '良', label: '合格（良好）', colorClass: 'bg-[#B46914] text-[#FCF9F2] border-[#8C500E]' };
  if (pct >= 60) return { seal: '可', label: '合格（基礎到達）', colorClass: 'bg-[#5C544B] text-[#FCF9F2] border-[#3F3831]' };
  return { seal: '再', label: '要復習（再試験推奨）', colorClass: 'bg-[#B83B2A] text-[#FCF9F2] border-[#8C2A1C]' };
}

export const SeriousTestScreen: React.FC<SeriousTestScreenProps> = ({
  words,
  settings,
  activeWordSetId = null,
  onApplyWordSet,
  onExit,
}) => {
  // Configuration state
  const [savedWordSets, setSavedWordSets] = useState<SavedWordSet[]>(() => getSavedWordSets());
  const [selectedWordSetId, setSelectedWordSetId] = useState<string | null>(() => {
    if (activeWordSetId) return activeWordSetId;
    return null;
  });
  const [stage, setStage] = useState<'setup' | 'active' | 'summary'>('setup');
  const [direction, setDirection] = useState<TestDirection>('word_to_meaning');
  const [answerStyle, setAnswerStyle] = useState<TestAnswerStyle>('choice');
  const [scopeMode, setScopeMode] = useState<TestScopeMode>(() =>
    activeWordSetId ? 'wordset' : 'range'
  );
  const [selectedChapterId, setSelectedChapterId] = useState<string>('ch1');
  const [questionCount, setQuestionCount] = useState<number>(20);
  const [timeLimit, setTimeLimit] = useState<TestTimeLimit>('none');
  const [gradingMode, setGradingMode] = useState<TestGradingMode>('batch');
  const [showKanjiHint, setShowKanjiHint] = useState<boolean>(true);
  const [examSoundOn, setExamSoundOn] = useState<boolean>(false);

  useEffect(() => {
    const sync = () => setSavedWordSets(getSavedWordSets());
    window.addEventListener(WORD_SETS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(WORD_SETS_UPDATED_EVENT, sync);
  }, []);

  useEffect(() => {
    if (activeWordSetId) {
      setSelectedWordSetId(activeWordSetId);
      setScopeMode('wordset');
    }
  }, [activeWordSetId]);

  // Active exam state
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [choiceAnswers, setChoiceAnswers] = useState<Record<number, number | null>>({});
  const [writtenAnswers, setWrittenAnswers] = useState<Record<number, string>>({});
  const [flaggedIndices, setFlaggedIndices] = useState<Set<number>>(new Set());
  const [immediateChecked, setImmediateChecked] = useState<Record<number, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [perQRemainSec, setPerQRemainSec] = useState<number>(15);
  const [confirmExitOpen, setConfirmExitOpen] = useState<boolean>(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);

  // Summary state
  const [gradedItems, setGradedItems] = useState<GradedItem[]>([]);
  const [summaryFilter, setSummaryFilter] = useState<'all' | 'wrong'>('all');

  const writtenInputRef = useRef<HTMLInputElement | null>(null);
  const hasRecordedSessionRef = useRef<boolean>(false);

  const boldCount = useMemo(() => words.filter(hasBoldMeaning).length, [words]);

  const poolWords = useMemo(() => {
    if (words.length === 0) return [];
    if (scopeMode === 'wordset') {
      const targetSet =
        savedWordSets.find(s => s.id === selectedWordSetId) || savedWordSets[0] || null;
      if (targetSet) {
        const resolved = resolveWordSetWords(targetSet, words);
        if (resolved.length > 0) return resolved;
      }
    }
    if (scopeMode === 'range') {
      const ranged = words.filter(w => w.id >= settings.rangeStart && w.id <= settings.rangeEnd);
      return ranged.length >= 4 ? ranged : words;
    }
    if (scopeMode === 'bold') {
      const b = words.filter(hasBoldMeaning);
      return b.length > 0 ? b : words;
    }
    if (scopeMode === 'chapter') {
      const ch = KOBUN_CHAPTERS.find(c => c.id === selectedChapterId);
      if (ch) {
        const cw = words.filter(w => w.id >= ch.start && w.id <= ch.end);
        if (cw.length > 0) return cw;
      }
      return words;
    }
    if (scopeMode === 'review') {
      const summary = getForgettingCurveSummary({
        words,
        bookmarks: getWordBookmarks(),
        mastered: getMasteredWords(),
        missCounts: getGamificationStats().wordMissCounts,
      });
      return summary.dueWords.length >= 4 ? summary.dueWords : summary.todayReview10;
    }
    return words;
  }, [words, scopeMode, savedWordSets, selectedWordSetId, settings.rangeStart, settings.rangeEnd, selectedChapterId]);

  const effectiveMaxQuestions = poolWords.length;

  const buildQuestions = useCallback(
    (sourceWords: WordItem[], count: number): ExamQuestion[] => {
      const shuffled = [...sourceWords];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      const selected = shuffled.slice(0, Math.min(count, shuffled.length));
      const distractorPool = words.length >= 4 ? words : sourceWords;

      return selected.map((target, index) => {
        const resolvedDir: 'word_to_meaning' | 'meaning_to_word' =
          direction === 'mixed'
            ? index % 2 === 0
              ? 'word_to_meaning'
              : 'meaning_to_word'
            : direction;

        const others = distractorPool
          .filter(w => w.id !== target.id)
          .sort(() => Math.random() - 0.5)
          .slice(0, 3);

        const rawChoices = [target, ...others].sort(() => Math.random() - 0.5);

        return {
          index,
          word: target,
          direction: resolvedDir,
          promptText:
            resolvedDir === 'word_to_meaning' ? target.word : getPromptMeaningsText(target),
          subHint:
            resolvedDir === 'word_to_meaning'
              ? [
                  showKanjiHint && target.kanji ? `【${target.kanji}】` : '',
                  target.partOfSpeech || '',
                  target.conjugation || '',
                ]
                  .filter(Boolean)
                  .join(' ・ ')
              : target.partOfSpeech
              ? `品詞：${target.partOfSpeech}${target.conjugation ? `（${target.conjugation}）` : ''}`
              : undefined,
          options: rawChoices.map(opt => ({
            id: opt.id,
            label: getChoiceLabel(opt, resolvedDir),
            sub:
              resolvedDir === 'word_to_meaning'
                ? undefined
                : opt.partOfSpeech || undefined,
          })),
          expectedLabels: splitAcceptableTokens(target, resolvedDir),
          correctChoiceId: target.id,
        };
      });
    },
    [words, direction, showKanjiHint]
  );

  const startExam = useCallback(
    (overrideWords?: WordItem[]) => {
      const basePool = overrideWords && overrideWords.length > 0 ? overrideWords : poolWords;
      if (basePool.length === 0) return;
      const targetCount =
        overrideWords && overrideWords.length > 0
          ? overrideWords.length
          : questionCount === 0
          ? basePool.length
          : Math.min(questionCount, basePool.length);

      const built = buildQuestions(basePool, targetCount);
      setQuestions(built);
      setCurrentIdx(0);
      setChoiceAnswers({});
      setWrittenAnswers({});
      setFlaggedIndices(new Set());
      setImmediateChecked({});
      setElapsedSec(0);
      setPerQRemainSec(15);
      setGradedItems([]);
      setSummaryFilter('all');
      setConfirmExitOpen(false);
      setConfirmSubmitOpen(false);
      hasRecordedSessionRef.current = false;
      setStage('active');
    },
    [poolWords, questionCount, buildQuestions]
  );

  const gradeSingleQuestion = useCallback(
    (q: ExamQuestion, choiceId: number | null | undefined, writtenText: string | undefined): GradedItem => {
      if (answerStyle === 'choice') {
        const chosen = choiceId ?? null;
        const chosenOpt = q.options.find(o => o.id === chosen);
        return {
          question: q,
          userChoiceId: chosen,
          userAnswerLabel: chosenOpt ? chosenOpt.label : '未解答',
          isCorrect: chosen === q.correctChoiceId,
          answered: chosen !== null,
        };
      }

      const rawInput = (writtenText || '').trim();
      if (!rawInput) {
        return {
          question: q,
          userChoiceId: null,
          userAnswerLabel: '未記入',
          isCorrect: false,
          answered: false,
        };
      }
      const normInput = normalizeAnswerText(rawInput);
      const isMatch =
        normInput.length > 0 &&
        q.expectedLabels.some(
          expected =>
            expected === normInput ||
            (normInput.length >= 2 && expected.includes(normInput)) ||
            (expected.length >= 2 && normInput.includes(expected))
        );
      return {
        question: q,
        userChoiceId: null,
        userAnswerLabel: rawInput,
        isCorrect: isMatch,
        answered: true,
      };
    },
    [answerStyle]
  );

  const finishAndGradeExam = useCallback(() => {
    if (questions.length === 0) return;
    const results = questions.map(q =>
      gradeSingleQuestion(q, choiceAnswers[q.index], writtenAnswers[q.index])
    );
    setGradedItems(results);
    setConfirmSubmitOpen(false);
    setStage('summary');

    if (!hasRecordedSessionRef.current) {
      hasRecordedSessionRef.current = true;
      results.forEach(item => {
        if (item.isCorrect) {
          recordWordHit(item.question.word.id);
        } else {
          recordWordMiss(item.question.word.id);
        }
      });
      const ids = results.map(r => r.question.word.id);
      recordLearningSession({
        durationSeconds: Math.max(5, elapsedSec),
        wordsCount: results.length,
        rangeStart: Math.min(...ids),
        rangeEnd: Math.max(...ids),
        displayMode: 'word_and_timer',
        completed: true,
      });
    }
  }, [questions, choiceAnswers, writtenAnswers, gradeSingleQuestion, elapsedSec]);

  // Exam timer tick
  useEffect(() => {
    if (stage !== 'active') return;
    const id = window.setInterval(() => {
      setElapsedSec(prev => {
        const next = prev + 1;
        if (timeLimit === 'total_300' && next >= 300) {
          finishAndGradeExam();
        } else if (timeLimit === 'total_600' && next >= 600) {
          finishAndGradeExam();
        }
        return next;
      });
      if (timeLimit === 'per_15') {
        setPerQRemainSec(prev => {
          if (prev <= 1) {
            setCurrentIdx(c => {
              if (c + 1 >= questions.length) {
                finishAndGradeExam();
                return c;
              }
              return c + 1;
            });
            return 15;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, timeLimit, questions.length, finishAndGradeExam]);

  useEffect(() => {
    if (stage === 'active' && answerStyle === 'written') {
      writtenInputRef.current?.focus();
    }
  }, [stage, currentIdx, answerStyle]);

  const currentQuestion = questions[currentIdx] || null;
  const isCurrentChecked = currentQuestion ? Boolean(immediateChecked[currentQuestion.index]) : false;

  const handleSelectChoice = useCallback(
    (optionId: number) => {
      if (!currentQuestion) return;
      if (gradingMode === 'immediate' && immediateChecked[currentQuestion.index]) return;

      setChoiceAnswers(prev => ({ ...prev, [currentQuestion.index]: optionId }));

      if (gradingMode === 'immediate') {
        setImmediateChecked(prev => ({ ...prev, [currentQuestion.index]: true }));
        if (examSoundOn && settings.soundEnabled) {
          if (optionId === currentQuestion.correctChoiceId) {
            playQuizPinponSound(settings.soundVolume);
          } else {
            playQuizBubuuSound(settings.soundVolume);
          }
        }
      }
    },
    [currentQuestion, gradingMode, immediateChecked, examSoundOn, settings.soundEnabled, settings.soundVolume]
  );

  const handleSubmitWrittenImmediate = useCallback(() => {
    if (!currentQuestion) return;
    if (gradingMode === 'immediate') {
      if (immediateChecked[currentQuestion.index]) {
        if (currentIdx + 1 < questions.length) {
          setCurrentIdx(c => c + 1);
          setPerQRemainSec(15);
        } else {
          finishAndGradeExam();
        }
        return;
      }
      setImmediateChecked(prev => ({ ...prev, [currentQuestion.index]: true }));
      const check = gradeSingleQuestion(
        currentQuestion,
        null,
        writtenAnswers[currentQuestion.index]
      );
      if (examSoundOn && settings.soundEnabled) {
        if (check.isCorrect) {
          playQuizPinponSound(settings.soundVolume);
        } else {
          playQuizBubuuSound(settings.soundVolume);
        }
      }
    } else {
      if (currentIdx + 1 < questions.length) {
        setCurrentIdx(c => c + 1);
        setPerQRemainSec(15);
      } else {
        setConfirmSubmitOpen(true);
      }
    }
  }, [
    currentQuestion,
    gradingMode,
    immediateChecked,
    currentIdx,
    questions.length,
    finishAndGradeExam,
    gradeSingleQuestion,
    writtenAnswers,
    examSoundOn,
    settings.soundEnabled,
    settings.soundVolume,
  ]);

  // Keyboard shortcuts during active choice test (1-4)
  useEffect(() => {
    if (stage !== 'active' || answerStyle !== 'choice' || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmExitOpen || confirmSubmitOpen) return;
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (idx >= 0 && currentQuestion.options[idx]) {
        e.preventDefault();
        handleSelectChoice(currentQuestion.options[idx].id);
      } else if (e.code === 'ArrowRight' && currentIdx + 1 < questions.length) {
        setCurrentIdx(c => c + 1);
        setPerQRemainSec(15);
      } else if (e.code === 'ArrowLeft' && currentIdx > 0 && timeLimit !== 'per_15') {
        setCurrentIdx(c => c - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    stage,
    answerStyle,
    currentQuestion,
    confirmExitOpen,
    confirmSubmitOpen,
    handleSelectChoice,
    currentIdx,
    questions.length,
    timeLimit,
  ]);

  const answeredCount = useMemo(() => {
    return questions.filter(q =>
      answerStyle === 'choice'
        ? choiceAnswers[q.index] !== undefined && choiceAnswers[q.index] !== null
        : Boolean((writtenAnswers[q.index] || '').trim())
    ).length;
  }, [questions, answerStyle, choiceAnswers, writtenAnswers]);

  const toggleFlag = (idx: number) => {
    setFlaggedIndices(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const remainingTotalDisplay = useMemo(() => {
    if (timeLimit === 'total_300') {
      const rem = Math.max(0, 300 - elapsedSec);
      return `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
    }
    if (timeLimit === 'total_600') {
      const rem = Math.max(0, 600 - elapsedSec);
      return `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`;
    }
    if (timeLimit === 'per_15') {
      return `残り ${perQRemainSec}秒`;
    }
    return `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;
  }, [timeLimit, elapsedSec, perQRemainSec]);

  const summaryStats = useMemo(() => {
    const total = gradedItems.length;
    const correct = gradedItems.filter(g => g.isCorrect).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const w2m = gradedItems.filter(g => g.question.direction === 'word_to_meaning');
    const m2w = gradedItems.filter(g => g.question.direction === 'meaning_to_word');
    const wrongWords = gradedItems.filter(g => !g.isCorrect).map(g => g.question.word);
    return {
      total,
      correct,
      pct,
      w2mTotal: w2m.length,
      w2mCorrect: w2m.filter(g => g.isCorrect).length,
      m2wTotal: m2w.length,
      m2wCorrect: m2w.filter(g => g.isCorrect).length,
      wrongWords,
      grade: getGradeSeal(pct),
    };
  }, [gradedItems]);

  return (
    <div className="min-h-screen washi-canvas text-[#1F1B18] flex flex-col relative z-10">
      {/* Calm Scholarly Exam Header */}
      <header className="sticky top-0 z-30 bg-[#FCF9F2]/95 backdrop-blur-md border-b border-[#D4CBB8] px-3 sm:px-6 py-2.5 sm:py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (stage === 'active') setConfirmExitOpen(true);
                else onExit();
              }}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{stage === 'active' ? '中断' : 'ホーム'}</span>
            </button>
            <SiteLogo className="w-7 h-7" />
            <div className="min-w-0">
              <h1 className="font-mincho text-sm sm:text-lg font-bold text-[#1F1B18] truncate">
                本格確認テスト（古→現・現→古）
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {stage === 'setup' && (
              <div className="hidden md:block">
                <ThemeSwitcherBar compact />
              </div>
            )}

            {stage === 'active' && (
              <>
                <button
                  type="button"
                  onClick={() => setExamSoundOn(s => !s)}
                  className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[#CFC5B0] bg-[#F5F0E6] text-[11px] font-medium text-[#5C544B] flex items-center gap-1 cursor-pointer"
                  title="試験中の効果音切替"
                >
                  {examSoundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{examSoundOn ? '音あり' : '無音試験'}</span>
                </button>
                <div className="px-3 py-1.5 rounded-lg bg-[#1F1B18] text-[#FCF9F2] font-mono text-xs font-bold tabular-nums flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{remainingTotalDisplay}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8">
        {/* ==================== SETUP SCREEN ==================== */}
        {stage === 'setup' && (
          <div className="wa-card rounded-2xl p-5 sm:p-8 space-y-6 animate-wa-rise">
            <div className="border-b border-[#E5DEC9] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-mincho tracking-[0.22em] text-[#8C2A1C] font-bold">
                  実力検定・確認試験室
                </div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[#1F1B18] mt-0.5">
                  試験要項を設定する
                </h2>
                <p className="text-xs text-[#5C544B] mt-1">
                  ゲーム演出を排した、集中型の確認テストです。「語→意味（古→現）」と「意味→語（現→古）」に対応しています。
                </p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] text-xs font-mono text-[#1F1B18] shrink-0">
                対象候補：<span className="font-bold">{effectiveMaxQuestions}語</span>
              </div>
            </div>

            {/* 1. Direction (古→現 / 現→古 / 混合) */}
            <div className="space-y-2">
              <label className="text-xs font-mincho font-bold text-[#1F1B18] flex items-center gap-1.5">
                <ArrowLeftRight className="w-3.5 h-3.5 text-[#B83B2A]" />
                <span>出題方向（古→現・現→古）</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'word_to_meaning' as TestDirection,
                    title: '語 → 意味（古→現）',
                    desc: '見出し語から訳・意味を答える',
                  },
                  {
                    id: 'meaning_to_word' as TestDirection,
                    title: '意味 → 語（現→古）',
                    desc: '訳・意味から見出し語を答える',
                  },
                  {
                    id: 'mixed' as TestDirection,
                    title: '混合出題（古→現＋現→古）',
                    desc: '両方向を交互・ランダムに出題',
                  },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDirection(opt.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      direction === opt.id
                        ? 'bg-[#FDF2F0] border-[#B83B2A] ring-1 ring-[#B83B2A]/35'
                        : 'bg-[#F5F0E6] border-[#DDD4C0] hover:bg-[#EFE8D8]'
                    }`}
                  >
                    <div className="text-xs sm:text-sm font-bold text-[#1F1B18]">{opt.title}</div>
                    <div className="text-[11px] text-[#5C544B] mt-0.5">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Answer Style & Grading Timing */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-mincho font-bold text-[#1F1B18]">解答形式</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'choice' as TestAnswerStyle, label: '四択マークシート' },
                    { id: 'written' as TestAnswerStyle, label: '記述・タイピング' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnswerStyle(opt.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        answerStyle === opt.id
                          ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                          : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#1F1B18] hover:bg-[#EFE8D8]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-mincho font-bold text-[#1F1B18]">採点方式</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'batch' as TestGradingMode, label: '本番一括採点' },
                    { id: 'immediate' as TestGradingMode, label: '1問ごとに確認' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGradingMode(opt.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        gradingMode === opt.id
                          ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                          : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#1F1B18] hover:bg-[#EFE8D8]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Scope */}
            <div className="space-y-2.5">
              <label className="text-xs font-mincho font-bold text-[#1F1B18]">出題範囲</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'range' as TestScopeMode, label: `設定範囲 (${settings.rangeStart}〜${settings.rangeEnd})` },
                  { id: 'wordset' as TestScopeMode, label: `マイ単語セット (${savedWordSets.length})` },
                  { id: 'all' as TestScopeMode, label: `全単語 (${words.length}語)` },
                  { id: 'chapter' as TestScopeMode, label: '章別指定' },
                  { id: 'bold' as TestScopeMode, label: `太字重要語のみ (${boldCount}語)` },
                  { id: 'review' as TestScopeMode, label: '要復習・苦手優先' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={opt.id === 'bold' && boldCount === 0}
                    onClick={() => setScopeMode(opt.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                      scopeMode === opt.id
                        ? 'bg-[#B83B2A] text-[#FCF9F2] border-[#B83B2A]'
                        : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#1F1B18] hover:bg-[#EFE8D8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {scopeMode === 'wordset' && (
                <WordSetQuickBar
                  allWords={words}
                  currentRangeStart={settings.rangeStart}
                  currentRangeEnd={settings.rangeEnd}
                  activeWordSetId={selectedWordSetId}
                  onApplyWordSet={set => {
                    setSelectedWordSetId(set.id);
                    setScopeMode('wordset');
                    onApplyWordSet?.(set, 'apply_only');
                  }}
                  allowCreate
                  title="出題に使うマイ単語セット"
                />
              )}

              {scopeMode === 'chapter' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {KOBUN_CHAPTERS.map(ch => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChapterId(ch.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        selectedChapterId === ch.id
                          ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                          : 'bg-[#FCF9F2] border-[#DDD4C0] text-[#5C544B]'
                      }`}
                    >
                      {ch.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Count & Time Limit */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-mincho font-bold text-[#1F1B18]">出題数</label>
                <div className="flex flex-wrap gap-1.5">
                  {[10, 20, 30, 50, 0].map(cnt => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-mono font-bold cursor-pointer ${
                        questionCount === cnt
                          ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18]'
                          : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B]'
                      }`}
                    >
                      {cnt === 0 ? '全問' : `${cnt}問`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-mincho font-bold text-[#1F1B18]">制限時間</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'none' as TestTimeLimit, label: '無制限' },
                    { id: 'total_300' as TestTimeLimit, label: '総合5分' },
                    { id: 'total_600' as TestTimeLimit, label: '総合10分' },
                    { id: 'per_15' as TestTimeLimit, label: '1問15秒' },
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTimeLimit(opt.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        timeLimit === opt.id
                          ? 'bg-[#1F1B18] text-[#FCF9F2] border-[#1F1B18]'
                          : 'bg-[#F5F0E6] border-[#DDD4C0] text-[#5C544B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Extra Exam Options */}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showKanjiHint}
                  onChange={e => setShowKanjiHint(e.target.checked)}
                  className="w-4 h-4 accent-[#B83B2A]"
                />
                <span>語→意味の問題で漢字・品詞を併記する</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={examSoundOn}
                  onChange={e => setExamSoundOn(e.target.checked)}
                  className="w-4 h-4 accent-[#B83B2A]"
                />
                <span>1問ごと確認時に効果音（ピンポーン／ブブー）を鳴らす</span>
              </label>
            </div>

            <div className="pt-4 border-t border-[#E5DEC9]">
              <button
                type="button"
                disabled={poolWords.length < (answerStyle === 'choice' ? 4 : 1)}
                onClick={() => startExam()}
                className="w-full min-h-[52px] py-3.5 px-6 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] disabled:opacity-45 text-[#FCF9F2] font-bold text-base flex items-center justify-center gap-2.5 shadow-md cursor-pointer transition-colors"
              >
                <FileCheck2 className="w-5 h-5" />
                <span className="font-mincho tracking-wider">試験を開始する</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================== ACTIVE EXAM ==================== */}
        {stage === 'active' && currentQuestion && (
          <div className="space-y-4">
            {/* Progress & Question Number Strip */}
            <div className="wa-card rounded-2xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sm text-[#1F1B18]">
                    問 {currentIdx + 1} / {questions.length}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#F5F0E6] border border-[#DDD4C0] text-[11px] font-bold text-[#1E3F5A]">
                    {currentQuestion.direction === 'word_to_meaning'
                      ? '語 → 意味（古→現）'
                      : '意味 → 語（現→古）'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-[#5C544B]">
                    解答済 {answeredCount}/{questions.length}
                  </span>
                  {gradingMode === 'batch' && (
                    <button
                      type="button"
                      onClick={() => toggleFlag(currentIdx)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                        flaggedIndices.has(currentIdx)
                          ? 'bg-[#FEF8EC] border-[#B46914] text-[#92400E]'
                          : 'bg-[#FCF9F2] border-[#DDD4C0] text-[#5C544B]'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{flaggedIndices.has(currentIdx) ? '見直し中' : '見直し付箋'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Question Jump Strip (Batch mode without per-question lock) */}
              {gradingMode === 'batch' && timeLimit !== 'per_15' && (
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {questions.map(q => {
                    const isAns =
                      answerStyle === 'choice'
                        ? choiceAnswers[q.index] !== undefined && choiceAnswers[q.index] !== null
                        : Boolean((writtenAnswers[q.index] || '').trim());
                    const isFlag = flaggedIndices.has(q.index);
                    const isCurrent = q.index === currentIdx;
                    return (
                      <button
                        key={q.index}
                        type="button"
                        onClick={() => setCurrentIdx(q.index)}
                        className={`min-w-[30px] h-[30px] px-1.5 rounded-md text-[11px] font-mono font-bold border cursor-pointer shrink-0 transition-colors ${
                          isCurrent
                            ? 'bg-[#B83B2A] text-[#FCF9F2] border-[#B83B2A]'
                            : isFlag
                            ? 'bg-[#FEF8EC] text-[#92400E] border-[#B46914]'
                            : isAns
                            ? 'bg-[#1E3F5A] text-[#FCF9F2] border-[#1E3F5A]'
                            : 'bg-[#F5F0E6] text-[#5C544B] border-[#DDD4C0]'
                        }`}
                      >
                        {q.index + 1}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Question Card */}
            <div className="wa-card rounded-2xl p-5 sm:p-8 space-y-6">
              <div className="space-y-3 border-b border-[#E5DEC9] pb-5">
                <div className="flex items-center justify-between text-[11px] text-[#6B635B] font-mono">
                  <span>問題番号 No.{currentQuestion.word.id}</span>
                  {currentQuestion.direction === 'meaning_to_word' &&
                    currentQuestion.word.partOfSpeech && (
                      <PartOfSpeechBadge
                        partOfSpeech={currentQuestion.word.partOfSpeech}
                        conjugation={currentQuestion.word.conjugation}
                        size="sm"
                      />
                    )}
                </div>

                {currentQuestion.direction === 'word_to_meaning' ? (
                  <WordWithRelatedDisplay
                    word={currentQuestion.word}
                    showKanji={showKanjiHint}
                    showConjugation
                    showMeanings={false}
                    includeMeaningArea={false}
                    size="lg"
                    centered={false}
                  />
                ) : currentQuestion.word.relatedForms &&
                  currentQuestion.word.relatedForms.length > 0 ? (
                  <div className="w-full overflow-x-auto">
                    <div
                      className="grid divide-x divide-[#D4CBB8] items-stretch"
                      style={{
                        gridTemplateColumns: `repeat(${
                          1 + currentQuestion.word.relatedForms.length
                        }, minmax(160px, 1fr))`,
                      }}
                    >
                      <div className="pr-3 space-y-1.5">
                        <span className="inline-block px-2 py-0.5 rounded bg-[#EFE8D8] border border-[#D4CBB8] text-[#5C544B] text-[10px] font-semibold">
                          見出し語の意味
                        </span>
                        <MeaningDisplay
                          meaning={currentQuestion.word.meaning}
                          meanings={currentQuestion.word.meanings}
                        />
                      </div>
                      {currentQuestion.word.relatedForms.map((rel, rIdx) => (
                        <div key={rIdx} className="pl-3 pr-2 space-y-1.5">
                          <span className="inline-block px-2 py-0.5 rounded bg-[#1E3F5A] text-[#FCF9F2] text-[10px] font-semibold">
                            {rel.relationType || '関連語'}の意味
                          </span>
                          <MeaningDisplay meaning="" meanings={rel.meanings} />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="font-mincho font-bold text-[#1F1B18] leading-snug text-lg sm:text-2xl py-2">
                      {currentQuestion.promptText}
                    </div>
                    {currentQuestion.subHint && (
                      <div className="text-xs text-[#5C544B]">{currentQuestion.subHint}</div>
                    )}
                  </>
                )}
              </div>

              {/* Answer Input Area */}
              {answerStyle === 'choice' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQuestion.options.map((opt, oIdx) => {
                    const selectedId = choiceAnswers[currentQuestion.index];
                    const isSelected = selectedId === opt.id;
                    const isCorrectOpt = opt.id === currentQuestion.correctChoiceId;
                    let cls =
                      'bg-[#FCF9F2] border-[#CFC5B0] text-[#1F1B18] hover:bg-[#EFE8D8]';

                    if (isCurrentChecked) {
                      if (isCorrectOpt) {
                        cls = 'bg-[#ECFDF5] border-[#2F5D46] text-[#1F4231] ring-1 ring-[#2F5D46]';
                      } else if (isSelected) {
                        cls = 'bg-[#FDF2F0] border-[#B83B2A] text-[#8C2A1C]';
                      } else {
                        cls = 'bg-[#F5F0E6] border-[#E5DEC9] text-[#8C8378] opacity-70';
                      }
                    } else if (isSelected) {
                      cls = 'bg-[#1E3F5A] border-[#1E3F5A] text-[#FCF9F2] shadow-sm';
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isCurrentChecked}
                        onClick={() => handleSelectChoice(opt.id)}
                        className={`min-h-[60px] p-4 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-3 ${cls}`}
                      >
                        <span
                          className={`w-7 h-7 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 border ${
                            isSelected && !isCurrentChecked
                              ? 'bg-[#FCF9F2]/20 border-[#FCF9F2]/40 text-[#FCF9F2]'
                              : 'bg-[#F5F0E6] border-[#CFC5B0] text-[#1F1B18]'
                          }`}
                        >
                          {String.fromCharCode(65 + oIdx)}
                        </span>
                        <span className="font-semibold text-sm leading-snug">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-[#5C544B]">
                    {currentQuestion.direction === 'word_to_meaning'
                      ? '意味・現代語訳を入力してください'
                      : '該当する語句（見出し語または漢字）を入力してください'}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      ref={writtenInputRef}
                      type="text"
                      value={writtenAnswers[currentQuestion.index] || ''}
                      disabled={isCurrentChecked}
                      onChange={e =>
                        setWrittenAnswers(prev => ({
                          ...prev,
                          [currentQuestion.index]: e.target.value,
                        }))
                      }
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSubmitWrittenImmediate();
                        }
                      }}
                      placeholder={
                        currentQuestion.direction === 'word_to_meaning'
                          ? '解答を入力（例：風情がある）'
                          : '解答を入力'
                      }
                      className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-[#CFC5B0] bg-[#FCF9F2] text-base font-medium text-[#1F1B18] focus:outline-none focus:border-[#1E3F5A]"
                    />
                    {gradingMode === 'immediate' && !isCurrentChecked && (
                      <button
                        type="button"
                        onClick={handleSubmitWrittenImmediate}
                        className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1E3F5A] text-[#FCF9F2] text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        解答を確認
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Immediate Check Feedback */}
              {isCurrentChecked && (
                <div className="p-4 rounded-xl bg-[#F5F0E6] border border-[#D4CBB8] space-y-3 animate-wa-rise">
                  {(() => {
                    const res = gradeSingleQuestion(
                      currentQuestion,
                      choiceAnswers[currentQuestion.index],
                      writtenAnswers[currentQuestion.index]
                    );
                    const k = getWordKnowledge(currentQuestion.word, words);
                    return (
                      <>
                        <div className="flex items-center gap-2 text-xs font-bold">
                          {res.isCorrect ? (
                            <span className="text-[#2F5D46] flex items-center gap-1">
                              <CheckCircle2 className="w-4 h-4" />
                              正解
                            </span>
                          ) : (
                            <span className="text-[#B83B2A] flex items-center gap-1">
                              <XCircle className="w-4 h-4" />
                              不正解
                            </span>
                          )}
                        </div>
                        <WordWithRelatedDisplay
                          word={currentQuestion.word}
                          showMeanings
                          includeMeaningArea
                          showNotes
                          mnemonic={k.mnemonic}
                          compactMeaning
                          centered={false}
                          size="sm"
                        />
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Exam Navigation Footer */}
              <div className="pt-4 border-t border-[#E5DEC9] flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0 || timeLimit === 'per_15'}
                  onClick={() => setCurrentIdx(c => Math.max(0, c - 1))}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>前の問題</span>
                </button>

                <div className="flex items-center gap-2">
                  {currentIdx + 1 < questions.length ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentIdx(c => c + 1);
                        setPerQRemainSec(15);
                      }}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#1E3F5A] hover:bg-[#173248] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>次の問題</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (gradingMode === 'immediate') finishAndGradeExam();
                        else setConfirmSubmitOpen(true);
                      }}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      <span>答案を提出・採点する</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== EXAM SUMMARY SHEET ==================== */}
        {stage === 'summary' && (
          <div className="space-y-5 animate-wa-rise">
            <div className="wa-card rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5DEC9] pb-5">
                <div className="flex items-center gap-4">
                  <div
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 font-mincho font-bold text-3xl sm:text-4xl flex items-center justify-center shrink-0 shadow-md ${summaryStats.grade.colorClass}`}
                  >
                    {summaryStats.grade.seal}
                  </div>
                  <div>
                    <div className="text-xs font-mincho font-bold text-[#5C544B]">
                      {summaryStats.grade.label}
                    </div>
                    <div className="font-mono text-3xl sm:text-4xl font-bold text-[#1F1B18] tabular-nums">
                      {summaryStats.pct}
                      <span className="text-base font-normal ml-1">点</span>
                      <span className="text-sm font-normal text-[#5C544B] ml-3">
                        （{summaryStats.correct} / {summaryStats.total} 問正解）
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs shrink-0">
                  <div className="px-3 py-2 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0]">
                    <div className="text-[10px] text-[#6B635B]">所要時間</div>
                    <div className="font-mono font-bold text-[#1F1B18]">
                      {formatDurationHuman(elapsedSec)}
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0]">
                    <div className="text-[10px] text-[#6B635B]">平均解答時間</div>
                    <div className="font-mono font-bold text-[#1F1B18]">
                      {summaryStats.total > 0 ? (elapsedSec / summaryStats.total).toFixed(1) : '0.0'}秒/問
                    </div>
                  </div>
                </div>
              </div>

              {/* Direction Breakdown */}
              {(summaryStats.w2mTotal > 0 || summaryStats.m2wTotal > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {summaryStats.w2mTotal > 0 && (
                    <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] flex items-center justify-between">
                      <span className="font-bold text-[#1F1B18]">語 → 意味（古→現）正答率</span>
                      <span className="font-mono font-bold text-[#1E3F5A]">
                        {summaryStats.w2mCorrect}/{summaryStats.w2mTotal}（
                        {Math.round((summaryStats.w2mCorrect / summaryStats.w2mTotal) * 100)}%）
                      </span>
                    </div>
                  )}
                  {summaryStats.m2wTotal > 0 && (
                    <div className="p-3 rounded-xl bg-[#F5F0E6] border border-[#DDD4C0] flex items-center justify-between">
                      <span className="font-bold text-[#1F1B18]">意味 → 語（現→古）正答率</span>
                      <span className="font-mono font-bold text-[#2F5D46]">
                        {summaryStats.m2wCorrect}/{summaryStats.m2wTotal}（
                        {Math.round((summaryStats.m2wCorrect / summaryStats.m2wTotal) * 100)}%）
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Summary Actions */}
              <div className="flex flex-wrap gap-2.5">
                {summaryStats.wrongWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => startExam(summaryStats.wrongWords)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B83B2A] hover:bg-[#9E3021] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>間違えた問題だけ再テスト（{summaryStats.wrongWords.length}問）</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStage('setup')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E3F5A] hover:bg-[#173248] text-[#FCF9F2] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>設定を変えてもう一回</span>
                </button>
                <button
                  type="button"
                  onClick={onExit}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] hover:bg-[#EFE8D8] text-[#1F1B18] text-xs font-semibold cursor-pointer"
                >
                  ホームへ戻る
                </button>
              </div>
            </div>

            {/* Answer Review Sheet */}
            <div className="wa-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-mincho text-base font-bold text-[#1F1B18] flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#1E3F5A]" />
                  <span>答案明細・解説</span>
                </h3>
                <div className="inline-flex p-0.5 rounded-lg bg-[#EFE8D8] border border-[#DDD4C0] text-xs">
                  <button
                    type="button"
                    onClick={() => setSummaryFilter('all')}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      summaryFilter === 'all' ? 'bg-[#FCF9F2] text-[#1F1B18] shadow-xs' : 'text-[#5C544B]'
                    }`}
                  >
                    全問 ({gradedItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryFilter('wrong')}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      summaryFilter === 'wrong' ? 'bg-[#FCF9F2] text-[#B83B2A] shadow-xs' : 'text-[#5C544B]'
                    }`}
                  >
                    誤答のみ ({summaryStats.wrongWords.length})
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {gradedItems
                  .filter(item => summaryFilter === 'all' || !item.isCorrect)
                  .map(item => {
                    const k = getWordKnowledge(item.question.word, words);
                    return (
                      <div
                        key={item.question.index}
                        className={`p-3.5 rounded-xl border space-y-2.5 ${
                          item.isCorrect
                            ? 'bg-[#FCF9F2] border-[#E5DEC9]'
                            : 'bg-[#FDF2F0] border-[#B83B2A]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-[#6B635B]">
                              Q{item.question.index + 1} (No.{item.question.word.id})
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F5F0E6] border border-[#DDD4C0] text-[#5C544B]">
                              {item.question.direction === 'word_to_meaning' ? '古→現' : '現→古'}
                            </span>
                          </div>

                          <span
                            className={`text-xs font-bold flex items-center gap-1 shrink-0 ${
                              item.isCorrect ? 'text-[#2F5D46]' : 'text-[#B83B2A]'
                            }`}
                          >
                            {item.isCorrect ? (
                              <>
                                <CheckCircle2 className="w-4 h-4" />
                                <span>正解</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="w-4 h-4" />
                                <span>不正解</span>
                              </>
                            )}
                          </span>
                        </div>

                        <div className="text-xs text-[#5C544B]">
                          <span>あなたの解答：</span>
                          <span className={item.isCorrect ? 'font-bold text-[#2F5D46]' : 'font-bold text-[#B83B2A]'}>
                            {item.userAnswerLabel}
                          </span>
                        </div>

                        <div className="pt-2 border-t border-[#E5DEC9]/70">
                          <WordWithRelatedDisplay
                            word={item.question.word}
                            showMeanings
                            includeMeaningArea
                            showNotes
                            mnemonic={k.mnemonic}
                            compactMeaning
                            centered={false}
                            size="sm"
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Confirm Exit Modal */}
      {confirmExitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1614]/60 backdrop-blur-xs">
          <div className="w-full max-w-sm wa-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 font-mincho font-bold text-base text-[#1F1B18]">
              <AlertCircle className="w-5 h-5 text-[#B83B2A]" />
              <span>試験を中断しますか？</span>
            </div>
            <p className="text-xs text-[#5C544B] leading-relaxed">
              現在の回答状況は採点されず破棄されます。そのままホームへ戻りますか？
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-semibold cursor-pointer"
              >
                試験を続ける
              </button>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[40px] px-4 rounded-xl bg-[#B83B2A] text-[#FCF9F2] text-xs font-bold cursor-pointer"
              >
                中断して戻る
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Submit Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1614]/60 backdrop-blur-xs">
          <div className="w-full max-w-sm wa-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 font-mincho font-bold text-base text-[#1F1B18]">
              <ClipboardCheck className="w-5 h-5 text-[#B83B2A]" />
              <span>答案を提出しますか？</span>
            </div>
            <p className="text-xs text-[#5C544B] leading-relaxed">
              解答済み：<span className="font-bold">{answeredCount} / {questions.length}問</span>
              {answeredCount < questions.length && '（未解答の問題があります）'}
              {flaggedIndices.size > 0 && `・見直し付箋 ${flaggedIndices.size}問`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#CFC5B0] bg-[#F5F0E6] text-xs font-semibold cursor-pointer"
              >
                見直す
              </button>
              <button
                type="button"
                onClick={finishAndGradeExam}
                className="min-h-[40px] px-4 rounded-xl bg-[#B83B2A] text-[#FCF9F2] text-xs font-bold cursor-pointer"
              >
                提出して採点する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
