import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  FileText,
  LayoutGrid,
  Loader2,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Table2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { WordItem } from '../types';
import { HyakuninPoem } from '../data/hyakuninIsshuData';
import { JodoshiEntry } from '../data/jodoshiData';
import { KanbunPatternEntry, OkijiEntry } from '../data/kanbunData';
import {
  applyOrderAndLimit,
  buildPdfCanvases,
  exportCanvasesToPdfBlob,
  getDefaultPdfTitle,
  getTodaySlug,
  PdfColorTheme,
  PdfDataset,
  PdfExportKind,
  PdfExportOptions,
  PdfFontScale,
  PdfLayoutMode,
  PdfLimitOption,
  PdfOrientation,
  PdfPaperSize,
  PdfPoemBlankTarget,
  PdfQualityMode,
  PdfSortOrder,
  PdfWordBlankTarget,
  PdfWritingMode,
  RenderedPdfResult,
  triggerPdfBlobDownload,
} from '../utils/pdfGenerator';

export type { PdfExportKind };

export type PdfExportModalProps = {
  open: boolean;
  onClose: () => void;
} & (
  | {
      kind: 'wordbook';
      filteredWords: WordItem[];
      allWords: WordItem[];
      filterSummary?: string;
    }
  | {
      kind: 'hyakunin';
      filteredPoems: HyakuninPoem[];
      allPoems: HyakuninPoem[];
      filterSummary?: string;
    }
  | {
      kind: 'jodoshi';
      filteredEntries: JodoshiEntry[];
      allEntries: JodoshiEntry[];
      filterSummary?: string;
    }
  | {
      kind: 'kanbun';
      tab: 'patterns' | 'okiji';
      filteredPatterns: KanbunPatternEntry[];
      allPatterns: KanbunPatternEntry[];
      okijiList: OkijiEntry[];
      filterSummary?: string;
    }
);

const LAYOUT_LABELS: Record<PdfLayoutMode, string> = {
  table: '一覧表',
  cards: '2列カード',
  flashcard: '単語カード(切取線)',
  quiz: 'テスト用紙',
};

const THEME_LABELS: Record<PdfColorTheme, string> = {
  washi: '和紙クリーム',
  enji: '淡いえんじ',
  mono: '白黒(節約)',
};

const QUALITY_LABELS: Record<PdfQualityMode, string> = {
  fast: '超高速・軽量',
  balanced: '標準バランス',
  high: '高画質',
};

const SORT_LABELS: Record<PdfSortOrder, string> = {
  default: '通常順',
  reverse: '逆順',
  random: 'ランダム',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimatePdfSizeLabel(pageCount: number, quality: PdfQualityMode): string {
  const perPageKb = quality === 'fast' ? 68 : quality === 'high' ? 195 : 118;
  return `約 ${formatBytes(Math.max(1, pageCount) * perPageKb * 1024)}`;
}

function buildInitialOptions(props: PdfExportModalProps): PdfExportOptions {
  const kanbunSection: 'patterns' | 'okiji' = props.kind === 'kanbun' ? props.tab : 'patterns';
  const defaultTitle = getDefaultPdfTitle(props.kind, kanbunSection, false);
  const today = getTodaySlug();
  return {
    kind: props.kind,
    kanbunSection,
    layout: props.kind === 'wordbook' ? 'table' : 'cards',
    paperSize: 'a4',
    orientation: 'portrait',
    writingMode: 'horizontal',
    colorTheme: 'washi',
    fontSize: 'md',
    quality: 'fast',
    scope: 'filtered',
    limit: 'all',
    sortOrder: 'default',
    randomSeed: Math.floor(Date.now() % 100000),
    customTitle: defaultTitle,
    subtitle: '',
    fileName: `ことのは時計_${defaultTitle.replace(/\s+/g, '_')}_${today}.pdf`,
    includeHeader: true,
    includeFooter: true,
    includeDate: true,
    includeNameScore: false,
    includeCheckboxes: true,
    includeAnswerKey: false,
    hideAnswers: false,
    showWritingLines: true,
    showPos: true,
    showKanji: true,
    showNotes: false,
    wordBlankTarget: 'meaning',
    highlightKimariji: true,
    showPoemMeta: true,
    showTranslation: true,
    poemBlankTarget: 'shimo',
    showConjTable: true,
    showJodoshiExamples: true,
    showJodoshiTips: true,
    showConnection: true,
    showKanbunExamples: true,
    showKanbunTip: true,
    hideOkurigana: false,
  };
}

export const PdfExportModal: React.FC<PdfExportModalProps> = props => {
  const { open, onClose, kind } = props;

  const [options, setOptions] = useState<PdfExportOptions>(() => buildInitialOptions(props));
  const [settingsTab, setSettingsTab] = useState<'style' | 'content' | 'sheet'>('style');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewZoom, setPreviewZoom] = useState(1);

  // Confirm modal state
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [doneBanner, setDoneBanner] = useState<{
    fileName: string;
    pageCount: number;
    sizeLabel: string;
    elapsedMs: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync defaults when modal opens
  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      const next = buildInitialOptions(props);
      setOptions(next);
      setPreviewPage(1);
      setIsConfirmOpen(false);
      setDoneBanner(null);
      setErrorMsg(null);
    }
    prevOpenRef.current = open;
  }, [open, props]);

  // Escape key closes confirm modal first, then main modal
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isConfirmOpen && !isExporting) setIsConfirmOpen(false);
        else if (!isExporting) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isConfirmOpen, isExporting, onClose]);

  const update = <K extends keyof PdfExportOptions>(key: K, value: PdfExportOptions[K]) => {
    setOptions(prev => {
      const next = { ...prev, [key]: value };
      if (key === 'hideAnswers' || key === 'layout' || key === 'kanbunSection') {
        const autoBlank = next.hideAnswers || next.layout === 'quiz';
        const oldAuto = getDefaultPdfTitle(prev.kind, prev.kanbunSection, prev.hideAnswers || prev.layout === 'quiz');
        if (!prev.customTitle.trim() || prev.customTitle === oldAuto) {
          const newTitle = getDefaultPdfTitle(next.kind, next.kanbunSection, autoBlank);
          next.customTitle = newTitle;
          next.fileName = `ことのは時計_${newTitle.replace(/\s+/g, '_')}_${getTodaySlug()}.pdf`;
        }
      }
      return next;
    });
    setDoneBanner(null);
  };

  const applyPreset = (preset: 'standard' | 'test' | 'cards' | 'eco') => {
    setOptions(prev => {
      const base = { ...prev };
      if (preset === 'standard') {
        base.layout = prev.kind === 'wordbook' ? 'table' : 'cards';
        base.colorTheme = 'washi';
        base.hideAnswers = false;
        base.includeAnswerKey = false;
        base.includeNameScore = false;
        base.includeCheckboxes = true;
        base.quality = 'fast';
      } else if (preset === 'test') {
        base.layout = 'quiz';
        base.hideAnswers = true;
        base.includeNameScore = true;
        base.includeAnswerKey = true;
        base.showWritingLines = true;
        base.includeCheckboxes = false;
        base.colorTheme = 'mono';
        base.quality = 'balanced';
      } else if (preset === 'cards') {
        base.layout = 'flashcard';
        base.hideAnswers = false;
        base.includeAnswerKey = false;
        base.includeNameScore = false;
        base.includeCheckboxes = true;
        base.colorTheme = 'washi';
        base.orientation = 'landscape';
      } else {
        base.colorTheme = 'mono';
        base.fontSize = 'sm';
        base.quality = 'fast';
        base.includeHeader = true;
        base.includeFooter = true;
        base.hideAnswers = false;
      }
      const autoTitle = getDefaultPdfTitle(
        base.kind,
        base.kanbunSection,
        base.hideAnswers || base.layout === 'quiz'
      );
      base.customTitle = autoTitle;
      base.fileName = `ことのは時計_${autoTitle.replace(/\s+/g, '_')}_${getTodaySlug()}.pdf`;
      return base;
    });
    setPreviewPage(1);
    setDoneBanner(null);
  };

  // Build filtered, ordered, limited dataset
  const dataset = useMemo<PdfDataset>(() => {
    const scopeLabel =
      props.kind === 'kanbun' && options.kanbunSection === 'okiji'
        ? '置き字一覧'
        : options.scope === 'all'
        ? '全件'
        : props.filterSummary || '表示中の絞り込み';

    if (props.kind === 'wordbook') {
      const src = options.scope === 'all' ? props.allWords : props.filteredWords;
      return {
        words: applyOrderAndLimit(src, options.sortOrder, options.limit, options.randomSeed),
        scopeLabel,
      };
    }
    if (props.kind === 'hyakunin') {
      const src = options.scope === 'all' ? props.allPoems : props.filteredPoems;
      return {
        poems: applyOrderAndLimit(src, options.sortOrder, options.limit, options.randomSeed),
        scopeLabel,
      };
    }
    if (props.kind === 'jodoshi') {
      const src = options.scope === 'all' ? props.allEntries : props.filteredEntries;
      return {
        jodoshi: applyOrderAndLimit(src, options.sortOrder, options.limit, options.randomSeed),
        scopeLabel,
      };
    }
    if (options.kanbunSection === 'okiji') {
      return {
        okiji: applyOrderAndLimit(props.okijiList, options.sortOrder, options.limit, options.randomSeed),
        scopeLabel,
      };
    }
    const src = options.scope === 'all' ? props.allPatterns : props.filteredPatterns;
    return {
      patterns: applyOrderAndLimit(src, options.sortOrder, options.limit, options.randomSeed),
      scopeLabel,
    };
  }, [props, options.scope, options.sortOrder, options.limit, options.randomSeed, options.kanbunSection]);

  const itemCount = useMemo(() => {
    if (kind === 'wordbook') return dataset.words?.length || 0;
    if (kind === 'hyakunin') return dataset.poems?.length || 0;
    if (kind === 'jodoshi') return dataset.jodoshi?.length || 0;
    return options.kanbunSection === 'okiji'
      ? dataset.okiji?.length || 0
      : dataset.patterns?.length || 0;
  }, [kind, dataset, options.kanbunSection]);

  const unitLabel = useMemo(() => {
    if (kind === 'wordbook') return '語';
    if (kind === 'hyakunin') return '首';
    if (kind === 'jodoshi') return '語';
    return options.kanbunSection === 'okiji' ? '字' : '句法';
  }, [kind, options.kanbunSection]);

  // Direct fast Canvas rendering (cached & reused for instant download!)
  const [rendered, setRendered] = useState<RenderedPdfResult | null>(null);
  const [fontsReadyTick, setFontsReadyTick] = useState(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const confirmThumbRef = useRef<HTMLCanvasElement | null>(null);
  const confirmAnswerThumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || typeof document === 'undefined' || !('fonts' in document)) return;
    let active = true;
    Promise.race([
      document.fonts.ready,
      new Promise<void>(resolve => window.setTimeout(resolve, 500)),
    ]).then(() => {
      if (active) setFontsReadyTick(t => t + 1);
    });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open || itemCount === 0) {
      setRendered(null);
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const res = buildPdfCanvases(options, dataset);
        setRendered(res);
        setPreviewPage(p => Math.min(Math.max(1, p), res.pageCount));
        setErrorMsg(null);
      } catch (err) {
        console.error('PDF preview render failed:', err);
        setErrorMsg('プレビュー生成に失敗しました。設定を調整してお試しください。');
      }
    }, 55);
    return () => window.clearTimeout(timer);
  }, [open, options, dataset, itemCount, fontsReadyTick]);

  // Paint active preview page canvas
  useEffect(() => {
    const dest = previewCanvasRef.current;
    if (!dest || !rendered || rendered.canvases.length === 0) return;
    const src = rendered.canvases[Math.min(rendered.canvases.length - 1, Math.max(0, previewPage - 1))];
    if (!src) return;
    dest.width = src.width;
    dest.height = src.height;
    const ctx = dest.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dest.width, dest.height);
      ctx.drawImage(src, 0, 0);
    }
  }, [rendered, previewPage]);

  // Paint thumbnails inside Confirm Modal
  useEffect(() => {
    if (!isConfirmOpen || !rendered || rendered.canvases.length === 0) return;
    const firstDest = confirmThumbRef.current;
    if (firstDest && rendered.canvases[0]) {
      const s = rendered.canvases[0];
      firstDest.width = s.width;
      firstDest.height = s.height;
      firstDest.getContext('2d')?.drawImage(s, 0, 0);
    }
    const ansDest = confirmAnswerThumbRef.current;
    if (ansDest && rendered.answerKeyStartPage) {
      const s = rendered.canvases[rendered.answerKeyStartPage - 1];
      if (s) {
        ansDest.width = s.width;
        ansDest.height = s.height;
        ansDest.getContext('2d')?.drawImage(s, 0, 0);
      }
    }
  }, [isConfirmOpen, rendered]);

  const handleConfirmDownload = async () => {
    if (itemCount === 0 || isExporting) return;
    setIsExporting(true);
    setErrorMsg(null);
    try {
      if (typeof document !== 'undefined' && 'fonts' in document) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>(resolve => window.setTimeout(resolve, 450)),
        ]);
      }
      const targetRendered = rendered || buildPdfCanvases(options, dataset);
      setExportProgress({ current: 0, total: targetRendered.pageCount });
      const result = await exportCanvasesToPdfBlob(
        targetRendered,
        options,
        (current, total) => setExportProgress({ current, total })
      );
      triggerPdfBlobDownload(result.blob, result.fileName);
      setDoneBanner({
        fileName: result.fileName,
        pageCount: targetRendered.pageCount,
        sizeLabel: formatBytes(result.sizeBytes),
        elapsedMs: targetRendered.elapsedMs + result.elapsedMs,
      });
      setIsConfirmOpen(false);
    } catch (err) {
      console.error('PDF export failed:', err);
      setErrorMsg('PDFファイルの保存中にエラーが発生しました。もう一度お試しください。');
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  if (!open) return null;

  const subjectLabel =
    kind === 'wordbook'
      ? '古文単語帳'
      : kind === 'hyakunin'
      ? '小倉百人一首'
      : kind === 'jodoshi'
      ? '古文助動詞'
      : options.kanbunSection === 'okiji'
      ? '漢文（置き字）'
      : '漢文（重要句法）';

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-1.5 sm:p-4 bg-[#181212]/72 backdrop-blur-xs"
      onClick={() => {
        if (!isExporting && !isConfirmOpen) onClose();
      }}
    >
      <div
        className="w-full max-w-6xl h-[94dvh] rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-2xl flex flex-col overflow-hidden animate-wa-rise"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 px-3.5 sm:px-5 py-2.5 border-b border-[var(--wa-border)] bg-[var(--wa-surface)] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--wa-season-accent)] text-[#FDFBF6] flex items-center justify-center shrink-0">
              <FileDown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-mincho text-base sm:text-lg font-bold text-[var(--wa-ink)] truncate">
                  PDF作成・エクスポート
                </h2>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE] text-[10px] font-bold whitespace-nowrap">
                  直接PDF保存・高速
                </span>
              </div>
              <p className="text-[11px] text-[var(--wa-ink-muted)] truncate">
                {subjectLabel} · {itemCount}
                {unitLabel}
                {rendered ? ` · 全${rendered.pageCount}ページ（${rendered.elapsedMs}ms描画）` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(s => !s)}
              className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors lg:hidden ${
                isSidebarOpen
                  ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)]'
                  : 'bg-[var(--wa-surface-alt)] border-[var(--wa-border)] text-[var(--wa-ink)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>設定</span>
            </button>

            <button
              type="button"
              onClick={() => setIsConfirmOpen(true)}
              disabled={itemCount === 0 || !rendered}
              className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] disabled:opacity-45 text-[#FDFBF6] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>確認してPDF出力</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={isExporting}
              aria-label="閉じる"
              className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] hover:bg-[var(--wa-surface-elevated)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Success / Error Banner */}
        {(doneBanner || errorMsg) && (
          <div
            className={`shrink-0 px-4 py-2 text-xs flex items-center justify-between gap-2 border-b ${
              errorMsg
                ? 'bg-[#FDF2F2] border-[#E8B4B4] text-[#8E2A2A]'
                : 'bg-[#EEF5F1] border-[#B6D4C2] text-[#28523D]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {!errorMsg && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span className="truncate font-semibold">
                {errorMsg ||
                  `「${doneBanner!.fileName}」を保存しました（${doneBanner!.pageCount}ページ・${doneBanner!.sizeLabel}・${(
                    doneBanner!.elapsedMs / 1000
                  ).toFixed(2)}秒）`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setDoneBanner(null);
                setErrorMsg(null);
              }}
              className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer shrink-0"
            >
              閉じる
            </button>
          </div>
        )}

        {/* Main Split: Rich Settings Sidebar + Live Canvas Preview */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left Settings Panel */}
          <aside
            className={`${
              isSidebarOpen ? 'flex' : 'hidden lg:flex'
            } shrink-0 lg:w-[330px] max-h-[44dvh] lg:max-h-none flex-col border-b lg:border-b-0 lg:border-r border-[var(--wa-border)] bg-[var(--wa-surface-alt)] overflow-hidden`}
          >
            {/* Quick Presets */}
            <div className="shrink-0 p-3 border-b border-[var(--wa-border-subtle)] space-y-2">
              <div className="text-[11px] font-bold text-[var(--wa-ink-muted)] flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[var(--wa-season-accent)]" />
                <span>ワンクリック設定</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                {[
                  { id: 'standard' as const, label: '標準' },
                  { id: 'test' as const, label: '小テスト' },
                  { id: 'cards' as const, label: '切取カード' },
                  { id: 'eco' as const, label: 'インク節約' },
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="py-1.5 px-1 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:border-[var(--wa-season-accent)] font-semibold text-[var(--wa-ink)] cursor-pointer transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Settings Category Tabs */}
            <div className="shrink-0 grid grid-cols-3 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)] text-xs">
              {[
                { id: 'style' as const, label: 'レイアウト' },
                { id: 'content' as const, label: '出題・内容' },
                { id: 'sheet' as const, label: '用紙・体裁' },
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsTab(t.id)}
                  className={`py-2.5 font-bold cursor-pointer border-b-2 transition-colors ${
                    settingsTab === t.id
                      ? 'border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE]'
                      : 'border-transparent text-[var(--wa-ink-muted)] hover:text-[var(--wa-ink)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Scrollable Options Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
              {settingsTab === 'style' && (
                <>
                  {/* Kanbun section switch */}
                  {kind === 'kanbun' && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-[var(--wa-ink-sub)]">対象セクション</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'patterns', label: '重要句法' },
                            { id: 'okiji', label: '置き字' },
                          ] as const
                        ).map(s => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => update('kanbunSection', s.id)}
                            className={`py-2 rounded-xl border font-semibold cursor-pointer ${
                              options.kanbunSection === s.id
                                ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                                : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Layout selector */}
                  <div className="space-y-1.5">
                    <div className="font-bold text-[var(--wa-ink-sub)]">レイアウト形式</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'table', label: '一覧表', icon: Table2 },
                          { id: 'cards', label: '2列カード', icon: LayoutGrid },
                          { id: 'flashcard', label: '切取カード', icon: Scissors },
                          { id: 'quiz', label: 'テスト用紙', icon: FileText },
                        ] as const
                      ).map(item => {
                        const Icon = item.icon;
                        const active = options.layout === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => update('layout', item.id)}
                            className={`py-2 px-2.5 rounded-xl border font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                              active
                                ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                                : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:border-[var(--wa-season-accent)]/60'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Writing Mode (横書き / 縦書き) */}
                  <div className="space-y-1.5">
                    <div className="font-bold text-[var(--wa-ink-sub)]">書字方向</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'horizontal', label: '横書き（標準）' },
                          { id: 'vertical', label: '縦書き（和本風）' },
                        ] as Array<{ id: PdfWritingMode; label: string }>
                      ).map(mode => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => update('writingMode', mode.id)}
                          className={`py-2 px-2.5 rounded-xl border font-semibold cursor-pointer transition-colors ${
                            options.writingMode === mode.id
                              ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)] hover:border-[var(--wa-season-accent)]/60'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                    {kind === 'jodoshi' && options.writingMode === 'vertical' && (
                      <p className="text-[10px] text-[var(--wa-ink-muted)] leading-snug">
                        ※ 助動詞は6段活用表の視認性を優先し、横書きレイアウトで出力されます。
                      </p>
                    )}
                  </div>

                  {/* Color theme */}
                  <div className="space-y-1.5">
                    <div className="font-bold text-[var(--wa-ink-sub)]">配色テーマ</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['washi', 'enji', 'mono'] as PdfColorTheme[]).map(t => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => update('colorTheme', t)}
                          className={`py-2 px-1.5 rounded-xl border font-semibold text-[11px] cursor-pointer ${
                            options.colorTheme === t
                              ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                          }`}
                        >
                          {THEME_LABELS[t]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font size */}
                  <div className="space-y-1.5">
                    <div className="font-bold text-[var(--wa-ink-sub)]">文字サイズ</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'sm', label: '小（凝縮）' },
                          { id: 'md', label: '標準' },
                          { id: 'lg', label: '大（見やすい）' },
                        ] as Array<{ id: PdfFontScale; label: string }>
                      ).map(f => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => update('fontSize', f.id)}
                          className={`py-2 rounded-xl border font-semibold text-[11px] cursor-pointer ${
                            options.fontSize === f.id
                              ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Speed / Quality */}
                  <div className="space-y-1.5">
                    <div className="font-bold text-[var(--wa-ink-sub)]">出力速度・画質</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['fast', 'balanced', 'high'] as PdfQualityMode[]).map(q => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => update('quality', q)}
                          className={`py-2 rounded-xl border font-semibold text-[11px] cursor-pointer ${
                            options.quality === q
                              ? 'bg-[var(--wa-season-soft)] border-[var(--wa-season-accent)] text-[var(--wa-season-accent-deep)] dark:text-[#F0B8BE]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                          }`}
                        >
                          {QUALITY_LABELS[q]}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {settingsTab === 'content' && (
                <>
                  {/* Scope */}
                  {!(kind === 'kanbun' && options.kanbunSection === 'okiji') && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-[var(--wa-ink-sub)]">出力範囲</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => update('scope', 'filtered')}
                          className={`py-2 rounded-xl border font-semibold cursor-pointer ${
                            options.scope === 'filtered'
                              ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                          }`}
                        >
                          表示中の内容
                        </button>
                        <button
                          type="button"
                          onClick={() => update('scope', 'all')}
                          className={`py-2 rounded-xl border font-semibold cursor-pointer ${
                            options.scope === 'all'
                              ? 'bg-[var(--wa-season-accent)] border-[var(--wa-season-accent)] text-[#FDFBF6]'
                              : 'bg-[var(--wa-surface)] border-[var(--wa-border)] text-[var(--wa-ink)]'
                          }`}
                        >
                          すべて全件
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Limit & Sort */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="font-bold text-[var(--wa-ink-sub)] block">最大件数</span>
                      <select
                        value={options.limit}
                        onChange={e =>
                          update(
                            'limit',
                            e.target.value === 'all'
                              ? 'all'
                              : (Number(e.target.value) as PdfLimitOption)
                          )
                        }
                        className="w-full h-9 px-2 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold text-[var(--wa-ink)]"
                      >
                        <option value="all">すべて</option>
                        <option value="10">10件</option>
                        <option value="20">20件</option>
                        <option value="30">30件</option>
                        <option value="50">50件</option>
                        <option value="100">100件</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[var(--wa-ink-sub)] block">並び順</span>
                      <select
                        value={options.sortOrder}
                        onChange={e => update('sortOrder', e.target.value as PdfSortOrder)}
                        className="w-full h-9 px-2 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold text-[var(--wa-ink)]"
                      >
                        <option value="default">通常順</option>
                        <option value="reverse">逆順</option>
                        <option value="random">シャッフル</option>
                      </select>
                    </label>
                  </div>

                  {options.sortOrder === 'random' && (
                    <button
                      type="button"
                      onClick={() => update('randomSeed', Math.floor(Math.random() * 1000000))}
                      className="w-full py-1.5 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] hover:border-[var(--wa-season-accent)] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--wa-season-accent)]" />
                      <span>並びを再シャッフル</span>
                    </button>
                  )}

                  {/* Test / Answer controls */}
                  <div className="space-y-2 pt-2 border-t border-[var(--wa-border-subtle)]">
                    <div className="font-bold text-[var(--wa-ink-sub)]">テスト・解答オプション</div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.hideAnswers || options.layout === 'quiz'}
                        disabled={options.layout === 'quiz'}
                        onChange={e => update('hideAnswers', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>答えを空欄にする（確認テスト）</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.includeAnswerKey}
                        onChange={e => update('includeAnswerKey', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>末尾ページに「解答一覧」を追加</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.showWritingLines}
                        onChange={e => update('showWritingLines', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>記入用の補助線を表示</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.includeCheckboxes}
                        onChange={e => update('includeCheckboxes', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>チェックボックス（□）を表示</span>
                    </label>
                  </div>

                  {/* Subject-specific toggles */}
                  <div className="space-y-2 pt-2 border-t border-[var(--wa-border-subtle)]">
                    <div className="font-bold text-[var(--wa-ink-sub)]">{subjectLabel}の項目</div>

                    {kind === 'wordbook' && (
                      <>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showKanji}
                            onChange={e => update('showKanji', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>漢字表記</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showPos}
                            onChange={e => update('showPos', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>品詞・活用</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showNotes}
                            onChange={e => update('showNotes', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>覚え方・備考</span>
                        </label>
                        {(options.hideAnswers || options.layout === 'quiz') && (
                          <label className="block space-y-1 pt-1">
                            <span className="text-[11px] text-[var(--wa-ink-muted)]">空欄にする項目</span>
                            <select
                              value={options.wordBlankTarget}
                              onChange={e =>
                                update('wordBlankTarget', e.target.value as PdfWordBlankTarget)
                              }
                              className="w-full h-8 px-2 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold"
                            >
                              <option value="meaning">意味を空欄</option>
                              <option value="word">古語を空欄</option>
                              <option value="both">両方空欄</option>
                            </select>
                          </label>
                        )}
                      </>
                    )}

                    {kind === 'hyakunin' && (
                      <>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.highlightKimariji}
                            onChange={e => update('highlightKimariji', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>決まり字を強調（下線・色）</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showPoemMeta}
                            onChange={e => update('showPoemMeta', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>作者・主題・決まり字</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showTranslation}
                            onChange={e => update('showTranslation', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>現代語訳</span>
                        </label>
                        {(options.hideAnswers || options.layout === 'quiz') && (
                          <label className="block space-y-1 pt-1">
                            <span className="text-[11px] text-[var(--wa-ink-muted)]">空欄にする項目</span>
                            <select
                              value={options.poemBlankTarget}
                              onChange={e =>
                                update('poemBlankTarget', e.target.value as PdfPoemBlankTarget)
                              }
                              className="w-full h-8 px-2 rounded-lg bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold"
                            >
                              <option value="shimo">下の句を空欄</option>
                              <option value="translation">現代語訳を空欄</option>
                              <option value="author">作者を空欄</option>
                              <option value="shimo_and_trans">下の句＋現代語訳</option>
                            </select>
                          </label>
                        )}
                      </>
                    )}

                    {kind === 'jodoshi' && (
                      <>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showConjTable}
                            onChange={e => update('showConjTable', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>活用表（6活用形）</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showConnection}
                            onChange={e => update('showConnection', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>接続・活用の型</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showJodoshiTips}
                            onChange={e => update('showJodoshiTips', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>覚え方・見分け方</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showJodoshiExamples}
                            onChange={e => update('showJodoshiExamples', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>例文・訳</span>
                        </label>
                      </>
                    )}

                    {kind === 'kanbun' && (
                      <>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showKanbunExamples}
                            onChange={e => update('showKanbunExamples', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>例文・読み</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.showKanbunTip}
                            onChange={e => update('showKanbunTip', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>要点メモ</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.hideOkurigana}
                            onChange={e => update('hideOkurigana', e.target.checked)}
                            className="w-4 h-4 accent-[#9E4B54]"
                          />
                          <span>返り点・送り仮名を隠す（白文練習）</span>
                        </label>
                      </>
                    )}
                  </div>
                </>
              )}

              {settingsTab === 'sheet' && (
                <>
                  {/* Paper size & orientation */}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="font-bold text-[var(--wa-ink-sub)] block">用紙サイズ</span>
                      <select
                        value={options.paperSize}
                        onChange={e => update('paperSize', e.target.value as PdfPaperSize)}
                        className="w-full h-9 px-2 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold"
                      >
                        <option value="a4">A4（標準）</option>
                        <option value="b5">B5（ノート）</option>
                        <option value="letter">Letter</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[var(--wa-ink-sub)] block">向き</span>
                      <select
                        value={options.orientation}
                        onChange={e => update('orientation', e.target.value as PdfOrientation)}
                        className="w-full h-9 px-2 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-semibold"
                      >
                        <option value="portrait">縦（ポートレート）</option>
                        <option value="landscape">横（ランドスケープ）</option>
                      </select>
                    </label>
                  </div>

                  {/* Custom title & subtitle */}
                  <label className="block space-y-1">
                    <span className="font-bold text-[var(--wa-ink-sub)]">シートのタイトル</span>
                    <input
                      type="text"
                      value={options.customTitle}
                      onChange={e => update('customTitle', e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs text-[var(--wa-ink)] focus:outline-none focus:border-[var(--wa-season-accent)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-bold text-[var(--wa-ink-sub)]">サブタイトル（任意）</span>
                    <input
                      type="text"
                      value={options.subtitle}
                      onChange={e => update('subtitle', e.target.value)}
                      placeholder="例：期末テスト対策・1学期範囲"
                      className="w-full h-9 px-3 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs text-[var(--wa-ink)] focus:outline-none focus:border-[var(--wa-season-accent)]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="font-bold text-[var(--wa-ink-sub)]">保存ファイル名</span>
                    <input
                      type="text"
                      value={options.fileName}
                      onChange={e => update('fileName', e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-xs font-mono text-[var(--wa-ink)] focus:outline-none focus:border-[var(--wa-season-accent)]"
                    />
                  </label>

                  {/* Header/Footer toggles */}
                  <div className="space-y-2 pt-2 border-t border-[var(--wa-border-subtle)]">
                    <div className="font-bold text-[var(--wa-ink-sub)]">ページ構成</div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.includeHeader}
                        onChange={e => update('includeHeader', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>ヘッダー（タイトル・件数）</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.includeDate}
                        onChange={e => update('includeDate', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>出力日を表示</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.includeNameScore}
                        onChange={e => update('includeNameScore', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>年・組・番・氏名・得点欄を表示</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={options.includeFooter}
                        onChange={e => update('includeFooter', e.target.checked)}
                        className="w-4 h-4 accent-[#9E4B54]"
                      />
                      <span>フッター・ページ番号（1 / N）</span>
                    </label>
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* Right Live Canvas Preview */}
          <div className="flex-1 min-h-0 flex flex-col bg-[#E5DDD0] dark:bg-[#171212] overflow-hidden">
            {/* Preview Toolbar */}
            <div className="shrink-0 px-3 sm:px-5 py-2 border-b border-[var(--wa-border-subtle)] bg-[var(--wa-surface)]/85 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!rendered || previewPage <= 1}
                  onClick={() => setPreviewPage(p => Math.max(1, p - 1))}
                  className="w-8 h-8 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  aria-label="前のページ"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono font-bold tabular-nums px-2">
                  {rendered ? `${previewPage} / ${rendered.pageCount} ページ` : '0 / 0'}
                </span>
                <button
                  type="button"
                  disabled={!rendered || previewPage >= rendered.pageCount}
                  onClick={() =>
                    setPreviewPage(p => (rendered ? Math.min(rendered.pageCount, p + 1) : p))
                  }
                  className="w-8 h-8 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  aria-label="次のページ"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewZoom(z => Math.max(0.6, +(z - 0.15).toFixed(2)))}
                  className="w-8 h-8 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] flex items-center justify-center cursor-pointer"
                  aria-label="縮小"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-[11px] w-11 text-center tabular-nums">
                  {Math.round(previewZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewZoom(z => Math.min(1.8, +(z + 0.15).toFixed(2)))}
                  className="w-8 h-8 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface-alt)] flex items-center justify-center cursor-pointer"
                  aria-label="拡大"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6 flex items-start justify-center">
              {itemCount === 0 ? (
                <div className="max-w-sm my-12 p-7 rounded-2xl bg-[var(--wa-surface)] border border-[var(--wa-border)] text-center text-sm text-[var(--wa-ink-muted)]">
                  出力できるデータがありません。範囲を「すべて全件」に切り替えてください。
                </div>
              ) : (
                <div
                  className="bg-white shadow-2xl rounded-sm border border-[#D4CBB8] transition-all duration-150 overflow-hidden shrink-0"
                  style={{
                    width:
                      options.orientation === 'landscape'
                        ? `${Math.round(860 * previewZoom)}px`
                        : `${Math.round(640 * previewZoom)}px`,
                    maxWidth: previewZoom <= 1 ? '100%' : 'none',
                  }}
                >
                  <canvas ref={previewCanvasRef} className="w-full h-auto block" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ================= FINAL CONFIRMATION MODAL ================= */}
      {isConfirmOpen && rendered && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-[#120D0D]/72 backdrop-blur-xs"
          onClick={() => {
            if (!isExporting) setIsConfirmOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-confirm-title"
            className="w-full max-w-xl rounded-2xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-[var(--wa-ink)] shadow-2xl overflow-hidden animate-wa-rise"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-[var(--wa-border)] bg-[var(--wa-surface-alt)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--wa-season-accent)] text-[#FDFBF6] flex items-center justify-center shrink-0">
                  <FileDown className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="pdf-confirm-title" className="font-mincho text-base font-bold">
                    PDF出力の最終確認
                  </h3>
                  <p className="text-[11px] text-[var(--wa-ink-muted)]">
                    内容をご確認のうえダウンロードしてください
                  </p>
                </div>
              </div>
              {!isExporting && (
                <button
                  type="button"
                  onClick={() => setIsConfirmOpen(false)}
                  aria-label="閉じる"
                  className="w-8 h-8 rounded-lg border border-[var(--wa-border)] bg-[var(--wa-surface)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              {/* Thumbnails */}
              <div className="flex items-center justify-center gap-3 bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] rounded-xl p-3">
                <div className="text-center space-y-1">
                  <div className="w-28 sm:w-32 bg-white rounded border border-[#CFC2B6] shadow-sm overflow-hidden">
                    <canvas ref={confirmThumbRef} className="w-full h-auto block" />
                  </div>
                  <div className="text-[10px] font-semibold text-[var(--wa-ink-muted)]">1ページ目</div>
                </div>
                {rendered.answerKeyStartPage && (
                  <div className="text-center space-y-1">
                    <div className="w-28 sm:w-32 bg-white rounded border border-[#CFC2B6] shadow-sm overflow-hidden">
                      <canvas ref={confirmAnswerThumbRef} className="w-full h-auto block" />
                    </div>
                    <div className="text-[10px] font-semibold text-[var(--wa-season-accent)]">
                      解答一覧（P.{rendered.answerKeyStartPage}〜）
                    </div>
                  </div>
                )}
              </div>

              {/* Editable Filename */}
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[var(--wa-ink-sub)]">ファイル名</span>
                <input
                  type="text"
                  value={options.fileName}
                  disabled={isExporting}
                  onChange={e => update('fileName', e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-xs font-mono text-[var(--wa-ink)] focus:outline-none focus:border-[var(--wa-season-accent)]"
                />
              </label>

              {/* Settings Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                {[
                  { k: '対象', v: `${subjectLabel}（${itemCount}${unitLabel}）` },
                  { k: 'レイアウト', v: LAYOUT_LABELS[options.layout] },
                  {
                    k: '用紙・向き',
                    v: `${options.paperSize.toUpperCase()} / ${
                      options.orientation === 'portrait' ? '縦' : '横'
                    }`,
                  },
                  { k: '配色・画質', v: `${THEME_LABELS[options.colorTheme]} / ${QUALITY_LABELS[options.quality]}` },
                  { k: '並び順', v: SORT_LABELS[options.sortOrder] },
                  {
                    k: 'ページ・容量目安',
                    v: `${rendered.pageCount}P · ${estimatePdfSizeLabel(
                      rendered.pageCount,
                      options.quality
                    )}`,
                  },
                ].map(item => (
                  <div
                    key={item.k}
                    className="rounded-lg bg-[var(--wa-surface-alt)] border border-[var(--wa-border-subtle)] px-2.5 py-2"
                  >
                    <div className="text-[10px] text-[var(--wa-ink-muted)]">{item.k}</div>
                    <div className="font-bold text-[var(--wa-ink)] truncate mt-0.5">{item.v}</div>
                  </div>
                ))}
              </div>

              {/* Active Feature Chips */}
              <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                {options.writingMode === 'vertical' && kind !== 'jodoshi' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#F5EFE2] text-[#7A5324] inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3" /> 縦書き（和本風）
                  </span>
                )}
                {(options.hideAnswers || options.layout === 'quiz') && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--wa-season-soft)] text-[var(--wa-season-accent-deep)] inline-flex items-center gap-1">
                    <Check className="w-3 h-3" /> テスト用紙（答え空欄）
                  </span>
                )}
                {options.includeAnswerKey && (
                  <span className="px-2 py-0.5 rounded-full bg-[#EEF5F1] text-[#28523D] inline-flex items-center gap-1">
                    <Check className="w-3 h-3" /> 解答一覧ページ付き
                  </span>
                )}
                {options.includeNameScore && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink-sub)]">
                    氏名・得点欄あり
                  </span>
                )}
                {options.includeCheckboxes && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--wa-surface-alt)] border border-[var(--wa-border)] text-[var(--wa-ink-sub)]">
                    チェック欄あり
                  </span>
                )}
              </div>

              {/* Progress bar while generating */}
              {isExporting && exportProgress && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--wa-season-accent)]">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      PDFを生成しています...
                    </span>
                    <span className="font-mono tabular-nums">
                      {exportProgress.current} / {exportProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--wa-surface-alt)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--wa-season-accent)] transition-all duration-150"
                      style={{
                        width: `${Math.round(
                          (exportProgress.current / Math.max(1, exportProgress.total)) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-[var(--wa-border)] bg-[var(--wa-surface-alt)] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setIsConfirmOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[var(--wa-border)] bg-[var(--wa-surface)] text-xs font-semibold text-[var(--wa-ink)] cursor-pointer disabled:opacity-45"
              >
                戻って調整
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={handleConfirmDownload}
                className="min-h-[40px] px-5 rounded-xl bg-[var(--wa-season-accent)] hover:bg-[var(--wa-season-accent-hover)] disabled:opacity-50 text-[#FDFBF6] text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>作成中...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>PDFをダウンロード</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
