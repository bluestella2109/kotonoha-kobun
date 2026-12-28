import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Feather,
  RotateCcw,
  ScrollText,
  Sparkles,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import { WordItem } from '../types';
import { JodoshiEntry } from '../data/jodoshiData';
import { HyakuninPoem } from '../data/hyakuninIsshuData';
import { KanbunPatternEntry, OkijiEntry } from '../data/kanbunData';
import {
  buildUnifiedMistakeList,
  MISTAKE_NOTEBOOK_UPDATED_EVENT,
  MistakeSubject,
  resolveSubjectMistake,
  UnifiedMistakeItem,
} from '../utils/mistakeNotebook';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from '../utils/meaning';

interface MistakeNotebookModalProps {
  open: boolean;
  onClose: () => void;
  words: WordItem[];
  jodoshiEntries: JodoshiEntry[];
  hyakuninPoems: HyakuninPoem[];
  kanbunPatterns: KanbunPatternEntry[];
  okijiList: OkijiEntry[];
  initialFilter?: 'all' | MistakeSubject;
  onJumpToSubject?: (subject: MistakeSubject) => void;
}

interface RetryQuestion {
  item: UnifiedMistakeItem;
  choices: Array<{ label: string; isCorrect: boolean }>;
}

const SUBJECT_META: Record<
  MistakeSubject,
  { label: string; icon: React.ComponentType<{ className?: string }>; badgeClass: string }
> = {
  wordbook: {
    label: '古文単語',
    icon: BookOpen,
    badgeClass: 'bg-[#F7ECEB] dark:bg-[#3A2326] text-[#8E3E47] dark:text-[#F0B8BE]',
  },
  jodoshi: {
    label: '助動詞',
    icon: ScrollText,
    badgeClass: 'bg-[#F5EFE2] dark:bg-[#30281E] text-[#7A5324] dark:text-[#E8C48B]',
  },
  hyakunin: {
    label: '百人一首',
    icon: Feather,
    badgeClass: 'bg-[#EEF5F1] dark:bg-[#1C2C24] text-[#355A47] dark:text-[#96D0AE]',
  },
  kanbun: {
    label: '漢文',
    icon: Compass,
    badgeClass: 'bg-[#EFEAF4] dark:bg-[#2A2233] text-[#5B4173] dark:text-[#CDB5E8]',
  },
};

function getWordMeaningPlain(w: WordItem): string {
  const entries =
    w.meanings && w.meanings.length > 0 ? w.meanings : parseMeaningEntries(w.meaning || '');
  return formatMeaningsPlain(entries) || stripMeaningMarkers(w.meaning || '') || '—';
}

function buildRetryDeck(
  targets: UnifiedMistakeItem[],
  words: WordItem[],
  jodoshiEntries: JodoshiEntry[],
  hyakuninPoems: HyakuninPoem[],
  kanbunPatterns: KanbunPatternEntry[],
  okijiList: OkijiEntry[]
): RetryQuestion[] {
  const shuffled = [...targets].sort(() => Math.random() - 0.5);
  return shuffled.map(item => {
    let pool: string[] = [];
    if (item.subject === 'wordbook') {
      pool = words.map(getWordMeaningPlain);
    } else if (item.subject === 'jodoshi') {
      pool = jodoshiEntries.map(e => e.meanings.map(m => m.label).join('・'));
    } else if (item.subject === 'hyakunin') {
      pool = hyakuninPoems.map(p => p.shimoNoKu);
    } else if (item.subType === 'okiji') {
      pool = okijiList.map(o => o.readingRule);
    } else {
      pool = kanbunPatterns.map(p => `${p.reading}（${p.meanings.join('・')}）`);
    }

    const distractors = Array.from(new Set(pool.filter(s => s && s !== item.answer)))
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    const choices = [
      { label: item.answer, isCorrect: true },
      ...distractors.map(label => ({ label, isCorrect: false })),
    ].sort(() => Math.random() - 0.5);

    return { item, choices };
  });
}

export const MistakeNotebookModal: React.FC<MistakeNotebookModalProps> = ({
  open,
  onClose,
  words,
  jodoshiEntries,
  hyakuninPoems,
  kanbunPatterns,
  okijiList,
  initialFilter = 'all',
  onJumpToSubject,
}) => {
  const [filter, setFilter] = useState<'all' | MistakeSubject>(initialFilter);
  const [tick, setTick] = useState(0);
  const [mode, setMode] = useState<'list' | 'quiz' | 'result'>('list');
  const [deck, setDeck] = useState<RetryQuestion[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [correctKeys, setCorrectKeys] = useState<string[]>([]);
  const [missedItems, setMissedItems] = useState<UnifiedMistakeItem[]>([]);

  useEffect(() => {
    if (open) {
      setFilter(initialFilter);
      setMode('list');
      setTick(t => t + 1);
    }
  }, [open, initialFilter]);

  useEffect(() => {
    const onSync = () => setTick(t => t + 1);
    window.addEventListener(MISTAKE_NOTEBOOK_UPDATED_EVENT, onSync);
    return () => window.removeEventListener(MISTAKE_NOTEBOOK_UPDATED_EVENT, onSync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const allMistakes = useMemo(
    () =>
      buildUnifiedMistakeList({
        words,
        jodoshiEntries,
        hyakuninPoems,
        kanbunPatterns,
        okijiList,
      }),
    [words, jodoshiEntries, hyakuninPoems, kanbunPatterns, okijiList, tick]
  );

  const visibleMistakes = useMemo(
    () => (filter === 'all' ? allMistakes : allMistakes.filter(m => m.subject === filter)),
    [allMistakes, filter]
  );

  const counts = useMemo(
    () => ({
      all: allMistakes.length,
      wordbook: allMistakes.filter(m => m.subject === 'wordbook').length,
      jodoshi: allMistakes.filter(m => m.subject === 'jodoshi').length,
      hyakunin: allMistakes.filter(m => m.subject === 'hyakunin').length,
      kanbun: allMistakes.filter(m => m.subject === 'kanbun').length,
    }),
    [allMistakes]
  );

  const startRetryQuiz = (targets: UnifiedMistakeItem[]) => {
    if (targets.length === 0) return;
    setDeck(buildRetryDeck(targets, words, jodoshiEntries, hyakuninPoems, kanbunPatterns, okijiList));
    setQIndex(0);
    setSelectedChoice(null);
    setCorrectKeys([]);
    setMissedItems([]);
    setMode('quiz');
  };

  const handleAnswer = (choiceIdx: number) => {
    if (selectedChoice !== null) return;
    setSelectedChoice(choiceIdx);
    const q = deck[qIndex];
    const isCorrect = q.choices[choiceIdx]?.isCorrect;
    if (isCorrect) {
      setCorrectKeys(prev => [...prev, q.item.key]);
      resolveSubjectMistake(q.item.subject, q.item.itemId, q.item.subType);
    } else {
      setMissedItems(prev => [...prev, q.item]);
    }
  };

  const handleNextQuestion = () => {
    if (qIndex + 1 >= deck.length) {
      setMode('result');
    } else {
      setQIndex(i => i + 1);
      setSelectedChoice(null);
    }
  };

  if (!open) return null;

  const currentQ = mode === 'quiz' ? deck[qIndex] : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-2 sm:p-5 bg-[#161010]/70 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mistake-notebook-title"
        className="w-full max-w-3xl max-h-[90dvh] rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-2xl flex flex-col overflow-hidden animate-wa-rise"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <header className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-[var(--wa-border)] bg-[var(--wa-surface-alt)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="mistake-notebook-title"
                className="font-mincho text-base sm:text-lg font-bold truncate"
              >
                間違いノート
              </h2>
              <p className="text-[11px] text-[var(--wa-ink-muted)] truncate">
                {mode === 'quiz'
                  ? `解き直しテスト ${qIndex + 1} / ${deck.length}`
                  : '苦手な項目をまとめて確認・その場で解き直し'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mode === 'list' && visibleMistakes.length > 0 && (
              <button
                type="button"
                onClick={() => startRetryQuiz(visibleMistakes)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>今すぐ解き直す</span>
              </button>
            )}
            {mode !== 'list' && (
              <button
                type="button"
                onClick={() => setMode('list')}
                className="min-h-[36px] px-3 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-xs font-semibold cursor-pointer"
              >
                一覧に戻る
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="閉じる"
              className="w-9 h-9 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Subject Filter Strip */}
        {mode === 'list' && (
          <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-[var(--wa-border-subtle)] flex items-center gap-1.5 overflow-x-auto text-xs">
            {(
              [
                { id: 'all', label: `すべて (${counts.all})` },
                { id: 'wordbook', label: `単語 (${counts.wordbook})` },
                { id: 'jodoshi', label: `助動詞 (${counts.jodoshi})` },
                { id: 'hyakunin', label: `百人一首 (${counts.hyakunin})` },
                { id: 'kanbun', label: `漢文 (${counts.kanbun})` },
              ] as Array<{ id: 'all' | MistakeSubject; label: string }>
            ).map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-full border font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
          {mode === 'list' && (
            <>
              {visibleMistakes.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <CheckCircle2 className="w-11 h-11 text-[#3F6351] dark:text-[#86CE9F] mx-auto" />
                  <h3 className="font-mincho text-lg font-bold">
                    未克服の間違いはありません
                  </h3>
                  <p className="text-xs text-[var(--wa-ink-muted)] max-w-sm mx-auto leading-relaxed">
                    クイズ・漢文ドリル・百人一首・助動詞の「要復習」で間違えた問題が自動的にここへ集まります。
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleMistakes.map(item => {
                    const meta = SUBJECT_META[item.subject];
                    const Icon = meta.icon;
                    return (
                      <article
                        key={item.key}
                        className="rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)]/70 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${meta.badgeClass}`}
                            >
                              <Icon className="w-3 h-3" />
                              {meta.label}
                            </span>
                            {item.missCount > 1 && (
                              <span className="text-[10px] font-mono font-bold text-[#9E4B54]">
                                {item.missCount}回ミス
                              </span>
                            )}
                            {item.promptSub && (
                              <span className="text-[11px] text-[var(--wa-ink-muted)] truncate">
                                {item.promptSub}
                              </span>
                            )}
                          </div>
                          <div className="font-mincho text-lg font-bold text-[var(--wa-ink)] leading-snug">
                            {item.prompt}
                          </div>
                          <div className="text-xs sm:text-[13px] text-[var(--wa-ink-sub)] font-medium leading-relaxed">
                            答え：{item.answer}
                          </div>
                          {item.explanation && (
                            <p className="text-[11px] text-[var(--wa-ink-muted)] leading-relaxed line-clamp-2">
                              {item.explanation}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {onJumpToSubject && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onJumpToSubject(item.subject);
                              }}
                              className="min-h-[34px] px-2.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[11px] font-semibold text-[var(--wa-ink-sub)] hover:text-[var(--wa-ink)] cursor-pointer"
                            >
                              開く
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              resolveSubjectMistake(item.subject, item.itemId, item.subType)
                            }
                            className="min-h-[34px] px-3 rounded-lg bg-[#EEF5F1] dark:bg-[#1C2C24] border border-[#3F6351]/35 text-[#355A47] dark:text-[#96D0AE] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>克服済</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {mode === 'quiz' && currentQ && (
            <div className="max-w-xl mx-auto space-y-5 py-2">
              <div className="w-full h-1.5 rounded-full bg-[var(--wa-surface-alt)] overflow-hidden">
                <div
                  className="h-full bg-[var(--wa-season-accent)] transition-all duration-200"
                  style={{ width: `${Math.round(((qIndex + 1) / deck.length) * 100)}%` }}
                />
              </div>

              <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] p-5 sm:p-7 text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--wa-surface)] border border-[var(--wa-border)] text-[var(--wa-season-accent)]">
                  {SUBJECT_META[currentQ.item.subject].label}
                </div>
                <div className="font-mincho text-2xl sm:text-3xl font-bold text-[var(--wa-ink)] leading-snug pt-1">
                  {currentQ.item.prompt}
                </div>
                {currentQ.item.promptSub && (
                  <p className="text-xs text-[var(--wa-ink-muted)]">{currentQ.item.promptSub}</p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {currentQ.choices.map((ch, ci) => {
                  const answered = selectedChoice !== null;
                  const picked = selectedChoice === ci;
                  let cls =
                    'bg-[var(--wa-surface)] border-[var(--wa-border)] hover:border-[var(--wa-season-accent)] text-[var(--wa-ink)]';
                  if (answered) {
                    if (ch.isCorrect) {
                      cls =
                        'bg-[#EEF5F1] dark:bg-[#1C2C24] border-[#3F6351] text-[#264736] dark:text-[#9FE0B8] font-bold';
                    } else if (picked) {
                      cls =
                        'bg-[#FDF0F0] dark:bg-[#3A2224] border-[#9E4B54] text-[#8E323C] dark:text-[#F4B4BC]';
                    } else {
                      cls = 'bg-[var(--wa-surface-alt)] border-[var(--wa-border-subtle)] opacity-55';
                    }
                  }
                  return (
                    <button
                      key={ci}
                      type="button"
                      disabled={answered}
                      onClick={() => handleAnswer(ci)}
                      className={`min-h-[48px] px-4 py-3 rounded-xl border text-left text-xs sm:text-sm flex items-center justify-between gap-2 cursor-pointer transition-colors ${cls}`}
                    >
                      <span className="leading-snug">{ch.label}</span>
                      {answered && ch.isCorrect && (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#3F6351] dark:text-[#9FE0B8]" />
                      )}
                      {answered && picked && !ch.isCorrect && (
                        <XCircle className="w-4 h-4 shrink-0 text-[#9E4B54]" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedChoice !== null && (
                <div className="space-y-3 pt-1">
                  {currentQ.item.explanation && (
                    <div className="rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] px-4 py-2.5 text-xs text-[var(--wa-ink-sub)] leading-relaxed">
                      <strong className="text-[var(--wa-ink)]">解説：</strong>
                      {currentQ.item.explanation}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="w-full min-h-[46px] rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>{qIndex + 1 >= deck.length ? '結果を見る' : '次の問題へ'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'result' && (
            <div className="max-w-md mx-auto py-8 text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-[var(--wa-season-soft)] text-[var(--wa-season-accent)] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="font-mincho text-2xl font-bold">解き直し完了</h3>
                <p className="text-sm text-[var(--wa-ink-muted)]">
                  <strong className="font-mono text-[var(--wa-season-accent)] text-lg">
                    {correctKeys.length} / {deck.length}
                  </strong>{' '}
                  問クリア！（正解した問題はノートから自動整理されました）
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                {missedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => startRetryQuiz(missedItems)}
                    className="min-h-[44px] px-5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>ミスした{missedItems.length}問をやり直す</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="min-h-[44px] px-5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] text-xs font-semibold cursor-pointer"
                >
                  間違いノートへ戻る
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
