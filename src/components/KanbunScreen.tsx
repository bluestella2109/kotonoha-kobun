import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Grid2x2,
  LayoutGrid,
  Maximize2,
  Menu,
  Minimize2,
  RotateCw,
  ScrollText,
  Search,
  Sparkles,
  Table2,
  X,
  FileDown,
  ChevronDown,
  SlidersHorizontal,
} from 'lucide-react';
import {
  KANBUN_CATEGORIES,
  KanbunCategory,
  KanbunPatternEntry,
  OkijiEntry,
} from '../data/kanbunData';
import { KanbunGlyphText } from './KanbunGlyphText';
import { ThemeSwitcherBar } from './ThemeSwitcherBar';
import { SiteLogo } from './SiteLogo';
import { PdfExportModal } from './PdfExportModal';
import { KanbunDrillPanel } from './KanbunDrillPanel';

interface KanbunScreenProps {
  patterns: KanbunPatternEntry[];
  okijiList: OkijiEntry[];
  onSyncKanbun?: () => Promise<void> | void;
  isSyncingKanbun?: boolean;
  onBackToHome: () => void;
  onOpenWordbook: () => void;
  onOpenHyakunin?: () => void;
  onToggleMenu?: () => void;
}

type KanbunTab = 'patterns' | 'okiji';
type KanbunViewMode = 'cards' | 'table';

function computeCategorySpans(entries: KanbunPatternEntry[]) {
  const spans: Array<{ key: string; label: string; span: number }> = [];
  for (const item of entries) {
    const prev = spans[spans.length - 1];
    if (prev && prev.key === item.category) {
      prev.span += 1;
    } else {
      spans.push({ key: item.category, label: item.category, span: 1 });
    }
  }
  return spans;
}

function splitVerticalChunks(text: string, maxChars: number): string[] {
  const clean = (text || '')
    .replace(/\(/g, '（')
    .replace(/\)/g, '）')
    .replace(/\//g, '・')
    .trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length) {
    if (clean.length - cursor <= maxChars) {
      chunks.push(clean.slice(cursor));
      break;
    }
    const win = clean.slice(cursor, cursor + maxChars);
    let cut = -1;
    for (let i = win.length - 1; i >= Math.floor(maxChars * 0.45); i--) {
      const ch = win[i];
      if (ch === '。' || ch === '、' || ch === '・' || ch === '）' || ch === ' ') {
        cut = i + 1;
        break;
      }
    }
    if (cut <= 0) cut = maxChars;
    chunks.push(clean.slice(cursor, cursor + cut));
    cursor += cut;
  }
  return chunks;
}

export const KanbunScreen: React.FC<KanbunScreenProps> = ({
  patterns,
  okijiList,
  onSyncKanbun,
  isSyncingKanbun = false,
  onBackToHome,
  onOpenWordbook,
  onOpenHyakunin,
  onToggleMenu,
}) => {
  const [activeTab, setActiveTab] = useState<KanbunTab>('patterns');
  const [viewMode, setViewMode] = useState<KanbunViewMode>('cards');
  const [selectedCategory, setSelectedCategory] = useState<'all' | KanbunCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchInput, setShowSearchInput] = useState(false);
  const [redSheetMode, setRedSheetMode] = useState(false);
  const [revealedCells, setRevealedCells] = useState<Set<string>>(new Set());
  const [isChartFullscreen, setIsChartFullscreen] = useState(false);
  const [selectedPattern, setSelectedPattern] = useState<KanbunPatternEntry | null>(null);
  const [selectedOkiji, setSelectedOkiji] = useState<OkijiEntry | null>(null);
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [isDrillMode, setIsDrillMode] = useState(false);

  const chartScrollRef = useRef<HTMLDivElement>(null);
  const fullscreenChartScrollRef = useRef<HTMLDivElement>(null);

  const filteredPatterns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return patterns.filter(p => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.titlePlain.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.reading.toLowerCase().includes(q) ||
        p.meanings.some(m => m.toLowerCase().includes(q)) ||
        (p.altNote || '').toLowerCase().includes(q)
      );
    });
  }, [patterns, selectedCategory, searchQuery]);

  const groupedPatterns = useMemo(() => {
    const groups: Array<{ category: string; items: KanbunPatternEntry[] }> = [];
    for (const p of filteredPatterns) {
      const existing = groups.find(g => g.category === p.category);
      if (existing) existing.items.push(p);
      else groups.push({ category: p.category, items: [p] });
    }
    return groups;
  }, [filteredPatterns]);

  // Reverse order inside LTR table so column #1 sits immediately to the left of the RIGHT-side sticky header
  const displayPatterns = useMemo(() => [...filteredPatterns].reverse(), [filteredPatterns]);
  const displayOkiji = useMemo(() => [...okijiList].reverse(), [okijiList]);

  const categorySpans = useMemo(() => computeCategorySpans(displayPatterns), [displayPatterns]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: patterns.length };
    for (const c of KANBUN_CATEGORIES) {
      map[c] = patterns.filter(p => p.category === c).length;
    }
    return map;
  }, [patterns]);

  const scrollToRightEdge = useCallback(() => {
    [chartScrollRef.current, fullscreenChartScrollRef.current].forEach(el => {
      if (el) el.scrollLeft = el.scrollWidth;
    });
  }, []);

  useEffect(() => {
    if (viewMode !== 'table' && !isChartFullscreen) return;
    const id = requestAnimationFrame(() => {
      scrollToRightEdge();
    });
    return () => cancelAnimationFrame(id);
  }, [activeTab, viewMode, isChartFullscreen, selectedCategory, searchQuery, scrollToRightEdge]);

  useEffect(() => {
    if (!isChartFullscreen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsChartFullscreen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isChartFullscreen]);

  const panChart = (deltaPx: number) => {
    const el = isChartFullscreen ? fullscreenChartScrollRef.current : chartScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: deltaPx, behavior: 'smooth' });
  };

  const toggleRevealCell = (key: string) => {
    if (!redSheetMode) return;
    setRevealedCells(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const stepSelectedPattern = (dir: -1 | 1) => {
    if (!selectedPattern || filteredPatterns.length === 0) return;
    const idx = filteredPatterns.findIndex(p => p.id === selectedPattern.id);
    if (idx < 0) return;
    const nextIdx = (idx + dir + filteredPatterns.length) % filteredPatterns.length;
    setSelectedPattern(filteredPatterns[nextIdx]);
  };

  const stepSelectedOkiji = (dir: -1 | 1) => {
    if (!selectedOkiji || okijiList.length === 0) return;
    const idx = okijiList.findIndex(o => o.id === selectedOkiji.id);
    if (idx < 0) return;
    const nextIdx = (idx + dir + okijiList.length) % okijiList.length;
    setSelectedOkiji(okijiList[nextIdx]);
  };

  /* ================= 1A. 句法カード一覧（見やすく分類されたカード表示） ================= */
  const renderPatternsCards = () => {
    if (filteredPatterns.length === 0) {
      return (
        <div className="rounded-2xl border border-dashed border-[var(--wa-border-strong)] bg-[var(--wa-surface)] p-10 text-center space-y-3">
          <p className="font-mincho text-base font-bold text-[var(--wa-ink)]">
            一致する句法が見つかりませんでした
          </p>
          <p className="text-xs text-[var(--wa-ink-muted)]">
            検索語句や分類の絞り込みを解除して、もう一度お試しください。
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] text-[#FDFBF6] text-xs font-bold cursor-pointer transition-colors"
          >
            絞り込みをリセット
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-7">
        {groupedPatterns.map(group => (
          <section key={group.category} className="space-y-3">
            <div className="flex items-baseline justify-between border-b border-[var(--wa-border-subtle)] pb-2 px-0.5">
              <div className="flex items-baseline gap-2.5">
                <h2 className="font-mincho text-lg sm:text-xl font-bold text-[var(--wa-ink)]">
                  {group.category}
                </h2>
                <span className="text-xs font-mono tabular-nums text-[var(--wa-ink-muted)]">
                  {group.items.length}句法
                </span>
              </div>
              <span className="text-[11px] text-[var(--wa-ink-muted)] hidden sm:inline">
                タップで縦書き例文と解説を表示
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {group.items.map(item => {
                const glyphHidden = redSheetMode && !revealedCells.has(`card-glyph-${item.id}`);
                const readHidden = redSheetMode && !revealedCells.has(`card-read-${item.id}`);
                const meanHidden = redSheetMode && !revealedCells.has(`card-mean-${item.id}`);

                return (
                  <article
                    key={item.id}
                    onClick={() => {
                      if (!redSheetMode) setSelectedPattern(item);
                    }}
                    className={`rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all hover:border-[var(--wa-season-accent)] hover:shadow-md ${
                      redSheetMode ? '' : 'cursor-pointer'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Header metadata */}
                      <div className="flex items-center justify-between text-xs text-[var(--wa-ink-muted)]">
                        <span className="font-mono font-semibold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                          #{item.id} · {item.category}
                        </span>
                        <button
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            setSelectedPattern(item);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--wa-ink-muted)] hover:text-[var(--wa-season-accent-deep)] dark:hover:text-[#F09BA4] cursor-pointer"
                        >
                          <span>例文と解説</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Vertical Kunten Display Box */}
                      <div
                        onClick={e => {
                          if (redSheetMode) {
                            e.stopPropagation();
                            toggleRevealCell(`card-glyph-${item.id}`);
                          }
                        }}
                        className={`rounded-xl border border-[var(--wa-border-subtle)] bg-[var(--wa-surface-alt)] px-4 py-3.5 min-h-[124px] flex flex-row-reverse items-center justify-center gap-2 overflow-x-auto ${
                          redSheetMode ? 'cursor-pointer' : ''
                        }`}
                      >
                        <KanbunGlyphText
                          markup={item.patternMarkup}
                          size="md"
                          hideOkurigana={glyphHidden}
                          allowWrap={false}
                        />
                        {item.altNote && (
                          <span className="wa-vertical-nowrap text-[10px] font-mincho text-[var(--wa-ink-muted)] pt-0.5 shrink-0">
                            {item.altNote}
                          </span>
                        )}
                      </div>

                      {/* Reading */}
                      <button
                        type="button"
                        onClick={e => {
                          if (redSheetMode) {
                            e.stopPropagation();
                            toggleRevealCell(`card-read-${item.id}`);
                          } else {
                            e.stopPropagation();
                            setSelectedPattern(item);
                          }
                        }}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="text-[10px] font-semibold text-[var(--wa-ink-muted)] mb-0.5">
                          読み方
                        </div>
                        <div
                          className={`font-mincho text-base font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] leading-snug transition-all ${
                            readHidden
                              ? 'blur-xs select-none opacity-40 bg-[var(--wa-season-soft)] rounded px-1.5 py-0.5'
                              : ''
                          }`}
                        >
                          {item.reading}
                        </div>
                      </button>

                      {/* Meanings */}
                      <button
                        type="button"
                        onClick={e => {
                          if (redSheetMode) {
                            e.stopPropagation();
                            toggleRevealCell(`card-mean-${item.id}`);
                          } else {
                            e.stopPropagation();
                            setSelectedPattern(item);
                          }
                        }}
                        className="w-full text-left border-t border-[var(--wa-border-subtle)] pt-2.5 cursor-pointer"
                      >
                        <div className="text-[10px] font-semibold text-[var(--wa-ink-muted)] mb-1">
                          意味
                        </div>
                        <div
                          className={`space-y-0.5 text-xs sm:text-[13px] text-[var(--wa-ink)] leading-relaxed transition-all ${
                            meanHidden
                              ? 'blur-xs select-none opacity-40 bg-[var(--wa-season-soft)] rounded px-1.5 py-1'
                              : ''
                          }`}
                        >
                          {item.meanings.map((m, idx) => (
                            <div key={idx}>{m}</div>
                          ))}
                        </div>
                      </button>
                    </div>

                    {item.exampleReading && (
                      <div className="pt-2.5 border-t border-[var(--wa-border-subtle)] text-[11px] text-[var(--wa-ink-muted)] truncate">
                        例：{item.exampleReading}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    );
  };

  /* ================= 1B. 置き字カード一覧 ================= */
  const renderOkijiCards = () => (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {okijiList.map(entry => {
        const ruleHidden = redSheetMode && !revealedCells.has(`card-o-rule-${entry.id}`);
        const readHidden = redSheetMode && !revealedCells.has(`card-o-read-${entry.id}`);
        return (
          <article
            key={entry.id}
            onClick={() => {
              if (!redSheetMode) setSelectedOkiji(entry);
            }}
            className={`rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-4 sm:p-5 flex flex-col justify-between gap-3.5 transition-all hover:border-[var(--wa-season-accent)] hover:shadow-md ${
              redSheetMode ? '' : 'cursor-pointer'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[var(--wa-season-soft)] border border-[var(--wa-season-accent)]/35 font-mincho text-2xl font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] flex items-center justify-center shrink-0">
                    {entry.kanji.replace('（参考）', '')}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                      {entry.roleBadge}
                    </div>
                    <h3 className="font-mincho text-base font-bold text-[var(--wa-ink)] truncate">
                      置き字「{entry.kanji}」
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    setSelectedOkiji(entry);
                  }}
                  className="text-[11px] font-semibold text-[var(--wa-ink-muted)] hover:text-[var(--wa-season-accent-deep)] shrink-0 cursor-pointer"
                >
                  詳細 →
                </button>
              </div>

              <button
                type="button"
                onClick={e => {
                  if (redSheetMode) {
                    e.stopPropagation();
                    toggleRevealCell(`card-o-rule-${entry.id}`);
                  } else {
                    e.stopPropagation();
                    setSelectedOkiji(entry);
                  }
                }}
                className="w-full text-left rounded-xl bg-[var(--wa-season-soft)] border border-[var(--wa-season-accent)]/25 p-3 cursor-pointer"
              >
                <div className="text-[10px] font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] mb-0.5">
                  訓読ルール
                </div>
                <p
                  className={`text-xs font-semibold text-[var(--wa-ink)] leading-relaxed transition-all ${
                    ruleHidden ? 'blur-xs select-none opacity-40' : ''
                  }`}
                >
                  {entry.readingRule}
                </p>
              </button>

              <div className="rounded-xl border border-[var(--wa-border-subtle)] bg-[var(--wa-surface-alt)] p-3 flex items-center justify-center overflow-x-auto">
                <KanbunGlyphText
                  markup={entry.exampleMarkup}
                  size="sm"
                  hideOkurigana={redSheetMode && !revealedCells.has(`card-o-ex-${entry.id}`)}
                  allowWrap={false}
                />
              </div>

              <button
                type="button"
                onClick={e => {
                  if (redSheetMode) {
                    e.stopPropagation();
                    toggleRevealCell(`card-o-read-${entry.id}`);
                  } else {
                    e.stopPropagation();
                    setSelectedOkiji(entry);
                  }
                }}
                className="w-full text-left space-y-1 cursor-pointer"
              >
                <div
                  className={`text-xs font-mincho font-bold text-[var(--wa-ink)] transition-all ${
                    readHidden ? 'blur-xs select-none opacity-40' : ''
                  }`}
                >
                  {entry.exampleReading}
                </div>
                <div
                  className={`text-xs text-[var(--wa-ink-muted)] transition-all ${
                    readHidden ? 'blur-xs select-none opacity-40' : ''
                  }`}
                >
                  {entry.translation}
                </div>
              </button>
            </div>

            <div className="pt-2 border-t border-[var(--wa-border-subtle)] text-[11px] text-[var(--wa-ink-muted)] leading-relaxed">
              <span className="font-bold text-[var(--wa-ink)]">識別：</span>
              {entry.cautionNote}
            </div>
          </article>
        );
      })}
    </div>
  );

  /* ================= 2A. 句法一覧 縦書きテーブル ================= */
  const renderPatternsTable = (fullscreen = false) => {
    if (filteredPatterns.length === 0) {
      return (
        <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] p-8 text-center space-y-2">
          <p className="font-mincho text-sm font-bold text-[var(--wa-ink)]">
            一致する句法が見つかりませんでした
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="px-4 py-1.5 rounded-lg bg-[var(--wa-season-accent)] text-[#FDFBF6] text-xs font-bold cursor-pointer"
          >
            絞り込みをリセット
          </button>
        </div>
      );
    }

    return (
      <div
        ref={fullscreen ? fullscreenChartScrollRef : chartScrollRef}
        className={`w-full overflow-x-auto rounded-2xl border-2 border-[var(--wa-border-strong)] wa-jodoshi-cell-bg shadow-sm ${
          fullscreen ? 'flex-1 min-h-0 overflow-y-auto' : 'max-h-[calc(100dvh-13rem)] overflow-y-auto'
        }`}
      >
        <table
          className="border-collapse text-[var(--wa-ink)] min-w-full w-max"
          style={{ direction: 'ltr' }}
        >
          <thead>
            <tr className="border-b border-[var(--wa-border-strong)]">
              {categorySpans.map((grp, idx) => (
                <th
                  key={`${grp.key}-${idx}`}
                  colSpan={grp.span}
                  className="border border-[var(--wa-border)] wa-jodoshi-head-bg px-2 py-1 text-center font-sans font-bold text-[11px] sm:text-xs tracking-[0.14em] whitespace-nowrap"
                >
                  {grp.label}
                </th>
              ))}
              <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-1 text-center align-middle">
                <span className="font-mincho font-bold text-[10px]">分類</span>
              </th>
            </tr>
          </thead>

          <tbody>
            <tr className="border-b-2 border-[var(--wa-border-strong)]">
              {displayPatterns.map((item, idx) => {
                const nextItem =
                  idx < displayPatterns.length - 1 ? displayPatterns[idx + 1] : null;
                const isGroupEdge = nextItem && nextItem.category !== item.category;
                const hidden = redSheetMode && !revealedCells.has(`p-glyph-${item.id}`);
                return (
                  <td
                    key={item.id}
                    onClick={() => {
                      if (redSheetMode) toggleRevealCell(`p-glyph-${item.id}`);
                      else setSelectedPattern(item);
                    }}
                    className={`border border-[var(--wa-border)] ${
                      isGroupEdge ? 'border-r-2 border-r-[var(--wa-season-accent)]/55' : ''
                    } wa-jodoshi-cell-bg hover:bg-[var(--wa-surface-alt)] px-1.5 py-2 text-center align-top cursor-pointer transition-colors min-w-[78px] sm:min-w-[88px]`}
                    title="タップして例文・解説を表示"
                  >
                    <div className="flex flex-row-reverse items-start justify-center gap-0.5 mx-auto">
                      <KanbunGlyphText
                        markup={item.patternMarkup}
                        size={fullscreen ? 'sm' : 'xs'}
                        hideOkurigana={hidden}
                        allowWrap={false}
                      />
                      {item.altNote && (
                        <span
                          className="wa-vertical-nowrap text-[9.5px] font-mincho text-[var(--wa-ink-muted)] pt-0.5 shrink-0"
                          title="別字"
                        >
                          {item.altNote}
                        </span>
                      )}
                    </div>
                  </td>
                );
              })}
              <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-subhead-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-2 text-center align-middle">
                <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px] tracking-[0.25em]">
                  句法
                </span>
              </th>
            </tr>

            <tr className="border-b-2 border-[var(--wa-border-strong)]">
              {displayPatterns.map((item, idx) => {
                const nextItem =
                  idx < displayPatterns.length - 1 ? displayPatterns[idx + 1] : null;
                const isGroupEdge = nextItem && nextItem.category !== item.category;
                const hidden = redSheetMode && !revealedCells.has(`p-read-${item.id}`);
                const readChunks = splitVerticalChunks(item.reading, fullscreen ? 12 : 10);
                return (
                  <td
                    key={item.id}
                    onClick={() => {
                      if (redSheetMode) toggleRevealCell(`p-read-${item.id}`);
                      else setSelectedPattern(item);
                    }}
                    className={`border border-[var(--wa-border)] ${
                      isGroupEdge ? 'border-r-2 border-r-[var(--wa-season-accent)]/55' : ''
                    } px-1 py-1.5 text-center align-top cursor-pointer transition-colors ${
                      hidden ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A201E]' : 'wa-jodoshi-rose'
                    }`}
                  >
                    {hidden ? (
                      <div className="py-5 text-center">
                        <span className="wa-vertical-nowrap inline-block text-[9.5px] font-bold text-[var(--wa-season-accent)]">
                          タップ表示
                        </span>
                      </div>
                    ) : (
                      <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto px-0.5 font-mincho text-[10px] sm:text-[10.5px] font-bold leading-[1.24] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                        {readChunks.map((chunk, ci) => (
                          <div key={ci} className="w-[13px] sm:w-[14px] shrink-0 flex flex-col items-center">
                            <span className="wa-vertical-nowrap inline-block text-left">{chunk}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                );
              })}
              <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-rose-head-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-1.5 text-center align-middle">
                <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                  読み方
                </span>
              </th>
            </tr>

            <tr className="border-b border-[var(--wa-border-strong)]">
              {displayPatterns.map((item, idx) => {
                const nextItem =
                  idx < displayPatterns.length - 1 ? displayPatterns[idx + 1] : null;
                const isGroupEdge = nextItem && nextItem.category !== item.category;
                const hidden = redSheetMode && !revealedCells.has(`p-mean-${item.id}`);
                const meaningChunks = item.meanings.flatMap(m =>
                  splitVerticalChunks(m, fullscreen ? 13 : 11)
                );
                return (
                  <td
                    key={item.id}
                    onClick={() => {
                      if (redSheetMode) toggleRevealCell(`p-mean-${item.id}`);
                      else setSelectedPattern(item);
                    }}
                    className={`border border-[var(--wa-border)] ${
                      isGroupEdge ? 'border-r-2 border-r-[var(--wa-season-accent)]/55' : ''
                    } px-1 py-1.5 text-center align-top cursor-pointer transition-colors ${
                      hidden
                        ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A201E]'
                        : 'wa-jodoshi-cell-bg hover:bg-[var(--wa-surface-alt)]'
                    }`}
                  >
                    {hidden ? (
                      <div className="py-5 text-center">
                        <span className="wa-vertical-nowrap inline-block text-[9.5px] font-bold text-[var(--wa-season-accent)]">
                          タップ表示
                        </span>
                      </div>
                    ) : (
                      <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto px-0.5 text-[9.5px] sm:text-[10px] leading-[1.24] text-[var(--wa-ink)]">
                        {meaningChunks.map((chunk, ci) => (
                          <div key={ci} className="w-[13px] sm:w-[14px] shrink-0 flex flex-col items-center">
                            <span className="wa-vertical-nowrap inline-block text-left">{chunk}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                );
              })}
              <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-subhead-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-1.5 text-center align-middle">
                <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px] tracking-[0.25em]">
                  意味
                </span>
              </th>
            </tr>

            <tr>
              {displayPatterns.map((item, idx) => {
                const nextItem =
                  idx < displayPatterns.length - 1 ? displayPatterns[idx + 1] : null;
                const isGroupEdge = nextItem && nextItem.category !== item.category;
                return (
                  <td
                    key={item.id}
                    className={`border border-[var(--wa-border)] ${
                      isGroupEdge ? 'border-r-2 border-r-[var(--wa-season-accent)]/55' : ''
                    } wa-jodoshi-subhead-bg px-1 py-1 text-center align-middle`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPattern(item)}
                      className="w-full py-0.5 rounded border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:bg-[var(--wa-surface-elevated)] text-[10px] font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] cursor-pointer whitespace-nowrap"
                    >
                      #{item.id} 例文
                    </button>
                  </td>
                );
              })}
              <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-1 text-center align-middle">
                <span className="font-mincho font-bold text-[9px]">例文</span>
              </th>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  /* ================= 2B. 置き字一覧 縦書きテーブル ================= */
  const renderOkijiTable = (fullscreen = false) => (
    <div
      ref={fullscreen ? fullscreenChartScrollRef : chartScrollRef}
      className={`w-full overflow-x-auto rounded-2xl border-2 border-[var(--wa-border-strong)] wa-jodoshi-cell-bg shadow-sm ${
        fullscreen ? 'flex-1 min-h-0 overflow-y-auto' : 'max-h-[calc(100dvh-13rem)] overflow-y-auto'
      }`}
    >
      <table
        className="border-collapse text-[var(--wa-ink)] min-w-full w-max"
        style={{ direction: 'ltr' }}
      >
        <thead>
          <tr className="border-b-2 border-[var(--wa-border-strong)]">
            {displayOkiji.map(entry => (
              <th
                key={entry.id}
                onClick={() => setSelectedOkiji(entry)}
                className="border border-[var(--wa-border)] wa-jodoshi-head-bg px-2 py-2 text-center align-middle min-w-[116px] sm:min-w-[132px] cursor-pointer hover:brightness-95"
              >
                <div className="flex flex-col items-center gap-0.5">
                  <span className="font-mincho text-2xl font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] leading-none">
                    {entry.kanji.replace('（参考）', '')}
                  </span>
                  <span className="text-[10px] font-medium text-[var(--wa-ink-muted)] leading-tight">
                    {entry.roleBadge}
                  </span>
                </div>
              </th>
            ))}
            <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-2 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                置き字
              </span>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr className="border-b border-[var(--wa-border-strong)]">
            {displayOkiji.map(entry => {
              const hidden = redSheetMode && !revealedCells.has(`o-rule-${entry.id}`);
              const chunks = splitVerticalChunks(entry.readingRule, 10);
              return (
                <td
                  key={entry.id}
                  onClick={() => {
                    if (redSheetMode) toggleRevealCell(`o-rule-${entry.id}`);
                    else setSelectedOkiji(entry);
                  }}
                  className={`border border-[var(--wa-border)] px-1.5 py-2 text-center align-top cursor-pointer ${
                    hidden ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A201E]' : 'wa-jodoshi-subhead-bg'
                  }`}
                >
                  {hidden ? (
                    <span className="wa-vertical-nowrap inline-block text-[9.5px] font-bold text-[var(--wa-season-accent)] py-4">
                      タップ表示
                    </span>
                  ) : (
                    <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto text-[10px] font-bold leading-[1.24] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                      {chunks.map((c, ci) => (
                        <div key={ci} className="w-[14px] shrink-0 flex flex-col items-center">
                          <span className="wa-vertical-nowrap inline-block text-left">{c}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-subhead-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-2 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                ルール
              </span>
            </th>
          </tr>

          <tr className="border-b-2 border-[var(--wa-border-strong)]">
            {displayOkiji.map(entry => {
              const hidden = redSheetMode && !revealedCells.has(`o-ex-${entry.id}`);
              return (
                <td
                  key={entry.id}
                  onClick={() => {
                    if (redSheetMode) toggleRevealCell(`o-ex-${entry.id}`);
                    else setSelectedOkiji(entry);
                  }}
                  className="border border-[var(--wa-border)] wa-jodoshi-cell-bg hover:bg-[var(--wa-surface-alt)] px-1.5 py-2 text-center align-top cursor-pointer"
                >
                  <KanbunGlyphText
                    markup={entry.exampleMarkup}
                    size={fullscreen ? 'sm' : 'xs'}
                    hideOkurigana={hidden}
                    allowWrap={false}
                  />
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-cell-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-2 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                例文
              </span>
            </th>
          </tr>

          <tr className="border-b border-[var(--wa-border-strong)]">
            {displayOkiji.map(entry => {
              const hidden = redSheetMode && !revealedCells.has(`o-read-${entry.id}`);
              const chunks = [
                ...splitVerticalChunks(entry.exampleReading, 10),
                ...splitVerticalChunks(entry.translation, 11),
              ];
              return (
                <td
                  key={entry.id}
                  onClick={() => {
                    if (redSheetMode) toggleRevealCell(`o-read-${entry.id}`);
                    else setSelectedOkiji(entry);
                  }}
                  className={`border border-[var(--wa-border)] px-1.5 py-2 text-center align-top cursor-pointer ${
                    hidden ? 'bg-[var(--wa-season-soft)] dark:bg-[#3A201E]' : 'wa-jodoshi-rose'
                  }`}
                >
                  {hidden ? (
                    <span className="wa-vertical-nowrap inline-block text-[9.5px] font-bold text-[var(--wa-season-accent)] py-4">
                      タップ表示
                    </span>
                  ) : (
                    <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto text-[10px] leading-[1.24] text-[#4C5C6C] dark:text-[#B5C4D4]">
                      {chunks.map((c, ci) => (
                        <div key={ci} className="w-[14px] shrink-0 flex flex-col items-center">
                          <span className="wa-vertical-nowrap inline-block text-left">{c}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-rose-head-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-2 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                読・訳
              </span>
            </th>
          </tr>

          <tr>
            {displayOkiji.map(entry => {
              const chunks = splitVerticalChunks(entry.cautionNote, 11);
              return (
                <td
                  key={entry.id}
                  onClick={() => setSelectedOkiji(entry)}
                  className="border border-[var(--wa-border)] wa-jodoshi-subhead-bg px-1.5 py-2 text-center align-top cursor-pointer"
                >
                  <div className="inline-flex flex-row-reverse items-start justify-center gap-[2px] mx-auto text-[9.5px] leading-[1.24] text-[var(--wa-ink)]">
                    {chunks.map((c, ci) => (
                      <div key={ci} className="w-[13px] shrink-0 flex flex-col items-center">
                        <span className="wa-vertical-nowrap inline-block text-left">{c}</span>
                      </div>
                    ))}
                  </div>
                </td>
              );
            })}
            <th className="sticky right-0 z-20 border border-[var(--wa-border-strong)] wa-jodoshi-head-bg wa-jodoshi-sticky-col w-9 min-w-[36px] px-1 py-2 text-center align-middle">
              <span className="wa-vertical-nowrap inline-block font-mincho font-bold text-[10px]">
                識別
              </span>
            </th>
          </tr>
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="min-h-screen washi-canvas text-[var(--wa-ink)] flex flex-col select-none relative z-10 pb-20 md:pb-6">
      {/* Fullscreen Chart Overlay */}
      {isChartFullscreen && createPortal(
        <div className="fixed inset-0 z-[100] h-[100dvh] w-screen bg-[var(--wa-canvas-bg)] text-[var(--wa-ink)] flex flex-col overflow-hidden">
          <div className="shrink-0 px-3 sm:px-5 py-2 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/95 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <button
                type="button"
                onClick={() => setActiveTab('patterns')}
                className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer transition-colors ${
                  activeTab === 'patterns'
                    ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                }`}
              >
                句法 ({patterns.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('okiji')}
                className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer transition-colors ${
                  activeTab === 'okiji'
                    ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                }`}
              >
                置き字 ({okijiList.length})
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setRedSheetMode(r => !r);
                  setRevealedCells(new Set());
                }}
                className={`px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1 cursor-pointer ${
                  redSheetMode
                    ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)]'
                }`}
              >
                {redSheetMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>赤シート</span>
              </button>
              <button
                type="button"
                onClick={() => panChart(-320)}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] font-semibold flex items-center gap-0.5 cursor-pointer"
                title="左へスクロール"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">左へ</span>
              </button>
              <button
                type="button"
                onClick={scrollToRightEdge}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] font-semibold flex items-center gap-0.5 cursor-pointer"
                title="右端へ戻る"
              >
                <span className="hidden sm:inline">右端</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsChartFullscreen(false)}
                className="px-3 py-1.5 rounded-lg bg-[#211918] text-[#FDFBF6] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>閉じる (Esc)</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col p-2 sm:p-3 overflow-hidden">
            {activeTab === 'patterns' ? renderPatternsTable(true) : renderOkijiTable(true)}
          </div>
        </div>,
        document.body
      )}

      {/* Top Sticky Header (Cream × Soft Enji) */}
      <header className="sticky top-0 z-30 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/92 backdrop-blur-md px-3 sm:px-6 py-2.5">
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
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[var(--wa-ink)] flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">ホーム</span>
            </button>
            <SiteLogo className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-mincho text-sm sm:text-lg font-bold text-[var(--wa-ink)] truncate">
                漢文 句法・置き字
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="hidden lg:block">
              <ThemeSwitcherBar compact />
            </div>

            {onSyncKanbun && (
              <button
                type="button"
                onClick={() => void onSyncKanbun()}
                disabled={isSyncingKanbun}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-semibold text-[#3F6351] dark:text-[#86CE9F] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                title="スプレッドシート最新同期"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingKanbun ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isSyncingKanbun ? '同期中' : '同期'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDrillMode(d => !d)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                isDrillMode
                  ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                  : 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)]/45 text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE] hover:bg-[var(--wa-season-accent)] hover:text-[#FDFBF6]'
              }`}
              title="漢文の句法・置き字ドリル"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isDrillMode ? '一覧へ' : '練習ドリル'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPdfOpen(true)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-ink)] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="漢文をPDF出力"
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
                isToolsOpen || selectedCategory !== 'all' || Boolean(searchQuery.trim())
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
              onClick={() => setIsChartFullscreen(true)}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-[var(--wa-ink)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              title="縦書き一覧表を全画面表示"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">全画面表</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRedSheetMode(r => !r);
                setRevealedCells(new Set());
              }}
              className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                redSheetMode
                  ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]'
                  : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
              }`}
            >
              {redSheetMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>赤シート</span>
            </button>

            {onOpenHyakunin && (
              <button
                type="button"
                onClick={onOpenHyakunin}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-medium text-[var(--wa-ink)] hidden sm:flex items-center gap-1 cursor-pointer"
              >
                <ScrollText className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
                <span>百人一首</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWordbook}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] text-xs font-medium text-[var(--wa-ink)] flex items-center gap-1 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
              <span className="hidden sm:inline">単語帳</span>
            </button>
          </div>
        </div>

        {/* Mode Tabs & View Switcher (collapsible) */}
        {isToolsOpen && (
        <div className="max-w-7xl mx-auto mt-2.5 flex flex-wrap items-center justify-between gap-2 animate-wa-rise">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)]">
              <button
                type="button"
                onClick={() => setActiveTab('patterns')}
                className={`min-h-[34px] px-3.5 py-1 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'patterns'
                    ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>重要句法 ({patterns.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('okiji')}
                className={`min-h-[34px] px-3.5 py-1 rounded-lg text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === 'okiji'
                    ? 'bg-[var(--wa-season-accent)] text-[#FDFBF6] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>置き字 ({okijiList.length})</span>
              </button>
            </div>

            <div className="inline-flex p-0.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>カード一覧</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-xs'
                    : 'text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>縦書き一覧表</span>
              </button>
            </div>
          </div>

          <div className="text-[11px] text-[var(--wa-ink-muted)] font-mono tabular-nums">
            {activeTab === 'patterns'
              ? `表示 ${filteredPatterns.length} / ${patterns.length}句法`
              : `全${okijiList.length}種 · タップで詳細`}
          </div>
        </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-24 md:pb-8 flex flex-col gap-4">
        {/* Filter & Search Bar (collapsible) */}
        {isToolsOpen && (
        <div className="rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 animate-wa-rise">
          {activeTab === 'patterns' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs flex-1 min-w-0">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                    : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                }`}
              >
                すべて ({categoryCounts.all})
              </button>
              {KANBUN_CATEGORIES.map(cat => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[30px] px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                      : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  {cat} ({categoryCounts[cat] || 0})
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs font-mincho font-bold text-[var(--wa-ink)] px-1">
              訓読せずに文の働きや語調を整える「置き字」一覧
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0 text-xs">
            {activeTab === 'patterns' && (
              <>
                {showSearchInput ? (
                  <div className="relative flex items-center">
                    <Search className="w-3.5 h-3.5 text-[var(--wa-ink-muted)] absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="句法・読み・意味..."
                      autoFocus
                      className="h-[30px] w-40 sm:w-48 pl-7 pr-6 rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs text-[var(--wa-ink)] focus:border-[var(--wa-season-accent)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setShowSearchInput(false);
                      }}
                      className="absolute right-1.5 text-[var(--wa-ink-muted)] cursor-pointer"
                      aria-label="検索を閉じる"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSearchInput(true)}
                    className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>検索</span>
                  </button>
                )}
              </>
            )}

            {viewMode === 'table' && (
              <>
                <button
                  type="button"
                  onClick={() => panChart(-320)}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-0.5 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>左へ</span>
                </button>
                <button
                  type="button"
                  onClick={scrollToRightEdge}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-0.5 cursor-pointer"
                >
                  <span>右端へ</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
        )}

        {/* Main View Area */}
        <section className="animate-wa-rise">
          {isDrillMode ? (
            <KanbunDrillPanel
              patterns={patterns}
              okijiList={okijiList}
              onExit={() => setIsDrillMode(false)}
            />
          ) : viewMode === 'cards'
            ? activeTab === 'patterns'
              ? renderPatternsCards()
              : renderOkijiCards()
            : activeTab === 'patterns'
            ? renderPatternsTable(false)
            : renderOkijiTable(false)}
        </section>
      </main>

      {/* Detail Modal for Kanbun Pattern */}
      {selectedPattern && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#1A1614]/65 backdrop-blur-xs"
          onClick={() => setSelectedPattern(null)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] p-5 sm:p-7 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--wa-border-subtle)]">
              <div>
                <div className="text-xs font-mincho font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                  {selectedPattern.category} · 句法 #{selectedPattern.id}
                </div>
                <h2 className="font-mincho text-xl sm:text-2xl font-bold text-[var(--wa-ink)] mt-0.5">
                  {selectedPattern.reading}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPattern(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-[var(--wa-surface-alt)] flex items-center justify-center cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] flex flex-col items-center justify-center overflow-x-auto">
                <div className="text-[11px] font-bold text-[var(--wa-ink-muted)] mb-2">句法（縦書き訓点）</div>
                <KanbunGlyphText markup={selectedPattern.patternMarkup} size="lg" />
                {selectedPattern.altNote && (
                  <div className="text-xs text-[var(--wa-ink-muted)] mt-2 font-mincho">
                    {selectedPattern.altNote}
                  </div>
                )}
              </div>

              {selectedPattern.exampleMarkup && (
                <div className="p-4 rounded-2xl bg-[var(--wa-canvas-bg)] border border-[var(--wa-border)] flex flex-col items-center justify-center overflow-x-auto">
                  <div className="text-[11px] font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] mb-2">
                    例文（縦書き訓点）
                  </div>
                  <KanbunGlyphText markup={selectedPattern.exampleMarkup} size="md" />
                </div>
              )}
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-[var(--wa-season-soft)] border border-[var(--wa-season-accent)]/30">
                <div className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] text-xs mb-1">
                  意味
                </div>
                <div className="space-y-0.5 text-[var(--wa-ink)] font-medium">
                  {selectedPattern.meanings.map((m, idx) => (
                    <div key={idx}>{m}</div>
                  ))}
                </div>
              </div>

              {selectedPattern.exampleReading && (
                <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-1">
                  <div className="font-bold text-[#3F6351] dark:text-[#86CE9F] text-xs">
                    例文の書き下し・訳
                  </div>
                  <div className="font-mincho font-bold text-[var(--wa-ink)]">
                    {selectedPattern.exampleReading}
                  </div>
                  {selectedPattern.exampleTranslation && (
                    <div className="text-[var(--wa-ink-muted)]">{selectedPattern.exampleTranslation}</div>
                  )}
                </div>
              )}

              {selectedPattern.tip && (
                <div className="p-3.5 rounded-xl bg-[var(--wa-canvas-bg)] border border-[var(--wa-border)]">
                  <div className="font-bold text-[var(--wa-ink-muted)] text-xs mb-0.5">学習ポイント</div>
                  <p className="text-[var(--wa-ink)] leading-relaxed">{selectedPattern.tip}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--wa-border-subtle)] text-xs">
              <button
                type="button"
                onClick={() => stepSelectedPattern(-1)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>前の句法</span>
              </button>
              <button
                type="button"
                onClick={() => stepSelectedPattern(1)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>次の句法</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Detail Modal for Okiji */}
      {selectedOkiji && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#1A1614]/65 backdrop-blur-xs"
          onClick={() => setSelectedOkiji(null)}
        >
          <div
            className="w-full max-w-xl rounded-3xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] p-5 sm:p-7 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--wa-border-subtle)]">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] font-mincho text-2xl font-bold flex items-center justify-center shrink-0">
                  {selectedOkiji.kanji.replace('（参考）', '')}
                </span>
                <div>
                  <div className="text-xs font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4]">
                    {selectedOkiji.roleBadge}
                  </div>
                  <h2 className="font-mincho text-xl font-bold text-[var(--wa-ink)]">
                    置き字「{selectedOkiji.kanji}」
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOkiji(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-[var(--wa-surface-alt)] flex items-center justify-center cursor-pointer"
                aria-label="閉じる"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] flex flex-col items-center overflow-x-auto">
              <div className="text-[11px] font-bold text-[var(--wa-ink-muted)] mb-2">例文（縦書き訓点）</div>
              <KanbunGlyphText markup={selectedOkiji.exampleMarkup} size="md" />
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-[var(--wa-season-soft)] border border-[var(--wa-season-accent)]/30">
                <div className="font-bold text-[var(--wa-season-accent-deep)] dark:text-[#F09BA4] text-xs mb-0.5">
                  訓読ルール
                </div>
                <p className="text-[var(--wa-ink)] font-medium">{selectedOkiji.readingRule}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] space-y-1">
                <div className="font-bold text-[#3F6351] dark:text-[#86CE9F] text-xs">書き下し文と現代語訳</div>
                <div className="font-mincho font-bold text-[var(--wa-ink)]">
                  {selectedOkiji.exampleReading}
                </div>
                <div className="text-[var(--wa-ink-muted)]">{selectedOkiji.translation}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF2E6] dark:bg-[#2F2519] border border-[#C2A477]/45">
                <div className="font-bold text-[#8C5B32] dark:text-[#E8BA78] text-xs mb-0.5">
                  読まれる場合との区別
                </div>
                <p className="text-[var(--wa-ink)] leading-relaxed">{selectedOkiji.cautionNote}</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--wa-border-subtle)] text-xs">
              <button
                type="button"
                onClick={() => stepSelectedOkiji(-1)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>前の置き字</span>
              </button>
              <button
                type="button"
                onClick={() => stepSelectedOkiji(1)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>次の置き字</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <PdfExportModal
        open={isPdfOpen}
        onClose={() => setIsPdfOpen(false)}
        kind="kanbun"
        tab={activeTab}
        filteredPatterns={filteredPatterns}
        allPatterns={patterns}
        okijiList={okijiList}
        filterSummary={
          selectedCategory === 'all' ? 'すべての句法' : selectedCategory
        }
      />
    </div>
  );
};
