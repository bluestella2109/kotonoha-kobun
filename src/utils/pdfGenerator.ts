import { jsPDF } from 'jspdf';
import { WordItem } from '../types';
import { HyakuninPoem } from '../data/hyakuninIsshuData';
import { JodoshiEntry } from '../data/jodoshiData';
import { KanbunPatternEntry, OkijiEntry } from '../data/kanbunData';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from './meaning';

export type PdfExportKind = 'wordbook' | 'hyakunin' | 'jodoshi' | 'kanbun';
export type PdfLayoutMode = 'table' | 'cards' | 'flashcard' | 'quiz';
export type PdfPaperSize = 'a4' | 'b5' | 'letter';
export type PdfOrientation = 'portrait' | 'landscape';
export type PdfWritingMode = 'horizontal' | 'vertical';
export type PdfColorTheme = 'washi' | 'enji' | 'mono';
export type PdfFontScale = 'sm' | 'md' | 'lg';
export type PdfQualityMode = 'fast' | 'balanced' | 'high';
export type PdfSortOrder = 'default' | 'reverse' | 'random';
export type PdfLimitOption = 'all' | 10 | 20 | 30 | 50 | 100;
export type PdfWordBlankTarget = 'meaning' | 'word' | 'both';
export type PdfPoemBlankTarget = 'shimo' | 'translation' | 'author' | 'shimo_and_trans';

export interface PdfExportOptions {
  kind: PdfExportKind;
  kanbunSection: 'patterns' | 'okiji';
  layout: PdfLayoutMode;
  paperSize: PdfPaperSize;
  orientation: PdfOrientation;
  writingMode: PdfWritingMode;
  colorTheme: PdfColorTheme;
  fontSize: PdfFontScale;
  quality: PdfQualityMode;
  scope: 'filtered' | 'all';
  limit: PdfLimitOption;
  sortOrder: PdfSortOrder;
  randomSeed: number;
  customTitle: string;
  subtitle: string;
  fileName: string;
  includeHeader: boolean;
  includeFooter: boolean;
  includeDate: boolean;
  includeNameScore: boolean;
  includeCheckboxes: boolean;
  includeAnswerKey: boolean;
  hideAnswers: boolean;
  showWritingLines: boolean;
  // Wordbook specific
  showPos: boolean;
  showKanji: boolean;
  showNotes: boolean;
  wordBlankTarget: PdfWordBlankTarget;
  // Hyakunin specific
  highlightKimariji: boolean;
  showPoemMeta: boolean;
  showTranslation: boolean;
  poemBlankTarget: PdfPoemBlankTarget;
  // Jodoshi specific
  showConjTable: boolean;
  showJodoshiExamples: boolean;
  showJodoshiTips: boolean;
  showConnection: boolean;
  // Kanbun specific
  showKanbunExamples: boolean;
  showKanbunTip: boolean;
  hideOkurigana: boolean;
}

export interface PdfDataset {
  words?: WordItem[];
  poems?: HyakuninPoem[];
  jodoshi?: JodoshiEntry[];
  patterns?: KanbunPatternEntry[];
  okiji?: OkijiEntry[];
  scopeLabel: string;
}

export interface RenderedPdfResult {
  canvases: HTMLCanvasElement[];
  pageCount: number;
  answerKeyStartPage: number | null;
  elapsedMs: number;
  paperMm: { w: number; h: number };
}

interface ThemePalette {
  bg: string;
  surface: string;
  altRow: string;
  headerBg: string;
  headerText: string;
  accent: string;
  accentSoft: string;
  ink: string;
  subInk: string;
  muted: string;
  border: string;
  borderStrong: string;
}

const PALETTES: Record<PdfColorTheme, ThemePalette> = {
  washi: {
    bg: '#FDFBF6',
    surface: '#FFFFFF',
    altRow: '#F9F4EC',
    headerBg: '#F1E7D8',
    headerText: '#2A2020',
    accent: '#9E4B54',
    accentSoft: '#F6EAEB',
    ink: '#211A19',
    subInk: '#4A3B36',
    muted: '#73625C',
    border: '#D9CBBF',
    borderStrong: '#BFA99A',
  },
  enji: {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    altRow: '#FCF7F7',
    headerBg: '#9E4B54',
    headerText: '#FFFFFF',
    accent: '#8E3E47',
    accentSoft: '#F8ECEE',
    ink: '#1F1818',
    subInk: '#4A383A',
    muted: '#786265',
    border: '#DCC4C7',
    borderStrong: '#BA9498',
  },
  mono: {
    bg: '#FFFFFF',
    surface: '#FFFFFF',
    altRow: '#F5F5F5',
    headerBg: '#E6E6E6',
    headerText: '#111111',
    accent: '#222222',
    accentSoft: '#EFEFEF',
    ink: '#111111',
    subInk: '#333333',
    muted: '#666666',
    border: '#BBBBBB',
    borderStrong: '#777777',
  },
};

const PAPER_MM: Record<PdfPaperSize, { w: number; h: number }> = {
  a4: { w: 210, h: 297 },
  b5: { w: 182, h: 257 },
  letter: { w: 215.9, h: 279.4 },
};

const CONJ_LABELS: Array<{ key: keyof JodoshiEntry['conjugations']; label: string }> = [
  { key: 'mizen', label: '未然' },
  { key: 'renyo', label: '連用' },
  { key: 'shushi', label: '終止' },
  { key: 'rentai', label: '連体' },
  { key: 'izen', label: '已然' },
  { key: 'meirei', label: '命令' },
];

const SERIF_FONT =
  '"Shippori Mincho", "Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif';
const SANS_FONT =
  '"Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic", system-ui, sans-serif';
const MONO_FONT = '"SF Mono", ui-monospace, "Cascadia Mono", monospace';

export function getPaperDimensionsMm(
  paperSize: PdfPaperSize,
  orientation: PdfOrientation
): { w: number; h: number } {
  const base = PAPER_MM[paperSize];
  return orientation === 'landscape' ? { w: base.h, h: base.w } : { w: base.w, h: base.h };
}

function getScaleAndQuality(quality: PdfQualityMode): { scale: number; jpegQ: number } {
  if (quality === 'fast') return { scale: 1.35, jpegQ: 0.78 };
  if (quality === 'high') return { scale: 2.2, jpegQ: 0.94 };
  return { scale: 1.75, jpegQ: 0.88 };
}

function getFontFactor(scale: PdfFontScale): number {
  if (scale === 'sm') return 0.88;
  if (scale === 'lg') return 1.14;
  return 1.0;
}

function getWordMeaningText(w: WordItem): string {
  const entries =
    w.meanings && w.meanings.length > 0 ? w.meanings : parseMeaningEntries(w.meaning || '');
  return formatMeaningsPlain(entries) || stripMeaningMarkers(w.meaning || '') || '—';
}

/** Deterministic fast shuffle for reproducible preview & download */
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const out = [...arr];
  let s = Math.max(1, seed | 0);
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function applyOrderAndLimit<T>(
  items: T[],
  sortOrder: PdfSortOrder,
  limit: PdfLimitOption,
  seed: number
): T[] {
  let list = [...items];
  if (sortOrder === 'reverse') list.reverse();
  else if (sortOrder === 'random') list = seededShuffle(list, seed);
  if (limit !== 'all') list = list.slice(0, limit);
  return list;
}

/** Strip internal Kanbun markup to clean readable text with optional okurigana hiding */
export function stripKanbunMarkupPlain(markup: string, hideOkurigana: boolean): string {
  if (!markup) return '';
  let text = markup;
  if (hideOkurigana) {
    text = text.replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').replace(/[_\^][^\s]+/g, '');
  } else {
    text = text.replace(/\|/g, '').replace(/\{([^}]+)\}/g, '$1');
  }
  return text.replace(/\s+/g, ' ').trim();
}

/** Fast Kanbun token parser for rendering kanji + okurigana + kaeriten cleanly on canvas */
interface KanbunDrawToken {
  kanji: string;
  okurigana: string;
  kaeriten: string;
}

function parseKanbunTokens(markup: string): KanbunDrawToken[] {
  // Supports existing simple markup like "不[ザ]レバ|二..." or "{漢}(かな)<レ>"
  const tokens: KanbunDrawToken[] = [];
  const raw = (markup || '').replace(/\|/g, '');
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === ' ' || ch === '　') {
      i++;
      continue;
    }
    if (ch === '[') {
      const end = raw.indexOf(']', i);
      if (end > i) {
        if (tokens.length > 0) tokens[tokens.length - 1].okurigana += raw.slice(i + 1, end);
        i = end + 1;
        continue;
      }
    }
    if (ch === '(' || ch === '（') {
      const closeChar = ch === '(' ? ')' : '）';
      const end = raw.indexOf(closeChar, i);
      if (end > i) {
        if (tokens.length > 0) tokens[tokens.length - 1].okurigana += raw.slice(i + 1, end);
        i = end + 1;
        continue;
      }
    }
    if (ch === '<' || ch === '_') {
      const end = ch === '<' ? raw.indexOf('>', i) : i + 2;
      if (end > i) {
        const mark = ch === '<' ? raw.slice(i + 1, end) : raw.slice(i + 1, end);
        if (tokens.length > 0) tokens[tokens.length - 1].kaeriten += mark;
        i = ch === '<' ? end + 1 : end;
        continue;
      }
    }
    if (ch === '^') {
      if (tokens.length > 0 && i + 1 < raw.length) {
        tokens[tokens.length - 1].okurigana += raw[i + 1];
      }
      i += 2;
      continue;
    }
    if (ch === '{' || ch === '}') {
      i++;
      continue;
    }
    tokens.push({ kanji: ch, okurigana: '', kaeriten: '' });
    i++;
  }
  return tokens;
}

const KINSOKU_NO_START = new Set(
  '。、」）』】〉》〕］｝・ー―…‥！？ぁぃぅぇぉゃゅょっァィゥェォャュョッゎヮ.,)]}?!:;'.split(
    ''
  )
);
const KINSOKU_NO_END = new Set('「『（【〈《〔［｛([{'.split(''));

/** CJK character-aware text wrapper with Japanese kinsoku (禁則処理) */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 99
): string[] {
  if (!text) return [];
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (let i = 0; i < para.length; i++) {
      const ch = para[i];
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        // Avoid leaving an opening bracket at line end or starting next line with punctuation
        if (KINSOKU_NO_START.has(ch) && current.length > 0 && ctx.measureText(test).width < maxWidth * 1.14) {
          lines.push(test);
          current = '';
        } else if (current.length > 1 && KINSOKU_NO_END.has(current[current.length - 1])) {
          const carry = current[current.length - 1];
          lines.push(current.slice(0, -1));
          current = carry + ch;
        } else {
          lines.push(current);
          current = ch;
        }
        if (lines.length >= maxLines) {
          lines[lines.length - 1] =
            lines[lines.length - 1].slice(0, Math.max(1, lines[lines.length - 1].length - 1)) +
            '…';
          return lines;
        }
      } else {
        current = test;
      }
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) return lines;
    }
  }
  return lines;
}

/* =========================== VERTICAL JAPANESE TYPOGRAPHY =========================== */

const VERTICAL_CHAR_MAP: Record<string, string> = {
  'ー': '｜',
  '―': '｜',
  '—': '｜',
  '–': '｜',
  '−': '｜',
  '-': '｜',
  '…': '⋮',
  '‥': '︰',
  '〜': '∫',
  '～': '∫',
  '「': '﹁',
  '」': '﹂',
  '『': '﹃',
  '』': '﹄',
  '（': '︵',
  '）': '︶',
  '(': '︵',
  ')': '︶',
  '【': '︻',
  '】': '︼',
  '〈': '︿',
  '〉': '﹀',
  '《': '︽',
  '》': '︾',
  '〔': '︹',
  '〕': '︺',
  '［': '﹇',
  '］': '﹈',
  '／': '╲',
  '・': '・',
  '：': '︰',
  ':': '︰',
};

const VERTICAL_TOPRIGHT_PUNCT = new Set(['。', '、', '.', ',']);
const VERTICAL_SMALL_KANA = new Set(
  'ぁぃぅぇぉゃゅょっァィゥェォャュョッゎヮ'.split('')
);

function drawVerticalBlankLine(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  bottomY: number,
  color: string
) {
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, bottomY);
  ctx.stroke();
  ctx.restore();
}

function drawVerticalGlyph(
  ctx: CanvasRenderingContext2D,
  ch: string,
  cx: number,
  cy: number,
  fontSize: number,
  fontFamily: string,
  weight: number | string,
  color: string
) {
  const mapped = VERTICAL_CHAR_MAP[ch] || ch;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (VERTICAL_TOPRIGHT_PUNCT.has(ch)) {
    ctx.fillText(mapped, cx + fontSize * 0.52, cy - fontSize * 0.48);
    return;
  }
  if (VERTICAL_SMALL_KANA.has(ch)) {
    ctx.fillText(mapped, cx + fontSize * 0.11, cy - fontSize * 0.08);
    return;
  }
  if (mapped === '｜' || mapped === '∫') {
    ctx.fillText(mapped, cx, cy);
    return;
  }
  ctx.fillText(mapped, cx, cy);
}

/**
 * Draws vertical Japanese text flowing top-to-bottom, right-to-left.
 * Returns number of columns consumed.
 */
function drawVerticalColumns(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  topY: number,
  maxColH: number,
  maxCols: number,
  fontSize: number,
  colGap: number,
  fontFamily: string,
  weight: number | string,
  color: string,
  opts?: { highlightPrefixLen?: number; highlightColor?: string; stepRatio?: number }
): number {
  if (!text) return 0;
  const stepY = fontSize * (opts?.stepRatio ?? 1.12);
  const charsPerCol = Math.max(1, Math.floor(maxColH / stepY));
  const highlightLen = opts?.highlightPrefixLen ?? 0;

  let col = 0;
  let row = 0;
  let i = 0;
  const clean = text.replace(/\r/g, '');

  while (i < clean.length && col < maxCols) {
    const ch = clean[i];
    if (ch === '\n') {
      col++;
      row = 0;
      i++;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      row += 0.5;
      i++;
      continue;
    }
    // Check overflow with gentle kinsoku for punctuation at column bottom
    if (row >= charsPerCol) {
      if (KINSOKU_NO_START.has(ch) && row < charsPerCol + 0.85) {
        // Tuck punctuation at end of current column
      } else {
        col++;
        row = 0;
        if (col >= maxCols) break;
      }
    }

    const cx = rightX - col * colGap;
    const cy = topY + fontSize * 0.55 + row * stepY;
    const isHl = highlightLen > 0 && i < highlightLen;
    drawVerticalGlyph(
      ctx,
      ch,
      cx,
      cy,
      fontSize,
      fontFamily,
      weight,
      isHl && opts?.highlightColor ? opts.highlightColor : color
    );
    if (isHl && opts?.highlightColor) {
      // Subtle traditional side line (傍線) to the right of kimariji
      ctx.strokeStyle = opts.highlightColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx + fontSize * 0.62, cy - fontSize * 0.44);
      ctx.lineTo(cx + fontSize * 0.62, cy + fontSize * 0.44);
      ctx.stroke();
    }
    row += 1;
    i++;
  }
  return Math.min(maxCols, col + 1);
}

/** Authentic vertical Kanbun renderer with okurigana (bottom-right) and kaeriten (bottom-left) */
function drawVerticalKanbun(
  ctx: CanvasRenderingContext2D,
  markup: string,
  centerX: number,
  topY: number,
  maxH: number,
  fontSize: number,
  pal: ThemePalette,
  hideOkurigana: boolean
) {
  const tokens = parseKanbunTokens(markup);
  if (tokens.length === 0) return;
  const colStep = fontSize * 2.0;
  const rowStep = fontSize * 1.48;
  const maxRows = Math.max(1, Math.floor(maxH / rowStep));
  const totalCols = Math.ceil(tokens.length / maxRows);
  const startRightX = centerX + ((totalCols - 1) * colStep) / 2;

  tokens.forEach((t, idx) => {
    const col = Math.floor(idx / maxRows);
    const row = idx % maxRows;
    const cx = startRightX - col * colStep;
    const cy = topY + fontSize * 0.65 + row * rowStep;

    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${fontSize}px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.kanji, cx, cy);

    if (!hideOkurigana && t.okurigana) {
      ctx.fillStyle = pal.accent;
      ctx.font = `600 ${Math.round(fontSize * 0.44)}px ${SANS_FONT}`;
      ctx.textAlign = 'left';
      const okuri = t.okurigana.slice(0, 3);
      for (let k = 0; k < okuri.length; k++) {
        ctx.fillText(okuri[k], cx + fontSize * 0.56, cy + fontSize * 0.14 + k * fontSize * 0.44);
      }
    }
    if (!hideOkurigana && t.kaeriten) {
      ctx.fillStyle = pal.accent;
      ctx.font = `700 ${Math.round(fontSize * 0.42)}px ${SANS_FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(t.kaeriten.slice(0, 2), cx - fontSize * 0.48, cy + fontSize * 0.58);
    }
  });
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function getTodayFormatted(): string {
  const now = new Date();
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
}

export function getTodaySlug(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function getDefaultPdfTitle(
  kind: PdfExportKind,
  kanbunSection: 'patterns' | 'okiji',
  hideAnswers: boolean
): string {
  if (kind === 'wordbook') return hideAnswers ? '古文単語帳 確認テスト' : '古文単語帳 一覧';
  if (kind === 'hyakunin') return hideAnswers ? '小倉百人一首 確認テスト' : '小倉百人一首 一覧';
  if (kind === 'jodoshi') return hideAnswers ? '古文助動詞 確認テスト' : '古文助動詞 整理シート';
  if (kanbunSection === 'okiji') return hideAnswers ? '漢文 置き字 確認シート' : '漢文 置き字 一覧';
  return hideAnswers ? '漢文 重要句法 確認テスト' : '漢文 重要句法 一覧';
}

class PdfPageBuilder {
  public canvases: HTMLCanvasElement[] = [];
  public ctx!: CanvasRenderingContext2D;
  public readonly logicalW: number;
  public readonly logicalH: number;
  public readonly scale: number;
  public readonly marginX: number;
  public readonly marginTop: number;
  public readonly marginBottom: number;
  public readonly contentW: number;
  public readonly pal: ThemePalette;
  public readonly ff: number;
  public y = 0;

  constructor(
    private options: PdfExportOptions,
    private scopeLabel: string,
    private itemCountLabel: string
  ) {
    const dim = getPaperDimensionsMm(options.paperSize, options.orientation);
    // Use 4 px per mm logical coordinate space (~840x1188 for A4)
    this.logicalW = Math.round(dim.w * 4);
    this.logicalH = Math.round(dim.h * 4);
    this.scale = getScaleAndQuality(options.quality).scale;
    this.marginX = 44;
    this.marginTop = 38;
    this.marginBottom = options.includeFooter ? 46 : 30;
    this.contentW = this.logicalW - this.marginX * 2;
    this.pal = PALETTES[options.colorTheme];
    this.ff = getFontFactor(options.fontSize);
    this.newPage(true);
  }

  public get maxY(): number {
    return this.logicalH - this.marginBottom;
  }

  public newPage(isFirst = false, sectionTitleOverride?: string) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(this.logicalW * this.scale);
    canvas.height = Math.round(this.logicalH * this.scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(this.scale, this.scale);

    // Paper background
    ctx.fillStyle = this.pal.bg;
    ctx.fillRect(0, 0, this.logicalW, this.logicalH);

    // Subtle decorative corner frame on washi theme
    if (this.options.colorTheme === 'washi') {
      ctx.strokeStyle = this.pal.border;
      ctx.lineWidth = 0.8;
      ctx.strokeRect(18, 18, this.logicalW - 36, this.logicalH - 36);
    }

    this.canvases.push(canvas);
    this.ctx = ctx;
    this.y = this.marginTop;

    if (this.options.includeHeader) {
      this.drawHeader(isFirst, sectionTitleOverride);
    }
  }

  private drawHeader(isFirst: boolean, overrideTitle?: string) {
    const ctx = this.ctx;
    const title = overrideTitle || this.options.customTitle.trim() || '学習シート';

    if (isFirst || overrideTitle) {
      ctx.fillStyle = this.pal.accent;
      ctx.font = `700 ${Math.round(9.5 * this.ff)}px ${SANS_FONT}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('ことのは時計 · 学習プリント', this.marginX, this.y);

      const titleY = this.y + 15;
      ctx.fillStyle = this.pal.ink;
      ctx.font = `700 ${Math.round(21 * this.ff)}px ${SERIF_FONT}`;
      ctx.fillText(title, this.marginX, titleY);

      // Right metadata block
      ctx.textAlign = 'right';
      ctx.fillStyle = this.pal.muted;
      ctx.font = `500 ${Math.round(9.5 * this.ff)}px ${SANS_FONT}`;
      let ry = this.y + 2;
      ctx.fillText(`対象：${this.scopeLabel}（${this.itemCountLabel}）`, this.logicalW - this.marginX, ry);
      if (this.options.includeDate) {
        ry += 14;
        ctx.fillText(`出力日：${getTodayFormatted()}`, this.logicalW - this.marginX, ry);
      }
      ctx.textAlign = 'left';

      let bottomY = titleY + Math.round(26 * this.ff);
      if (this.options.subtitle.trim() && isFirst) {
        ctx.fillStyle = this.pal.subInk;
        ctx.font = `400 ${Math.round(10 * this.ff)}px ${SANS_FONT}`;
        ctx.fillText(this.options.subtitle.trim(), this.marginX, bottomY);
        bottomY += 15;
      }

      // Accent rule
      ctx.strokeStyle = this.pal.accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(this.marginX, bottomY + 3);
      ctx.lineTo(this.logicalW - this.marginX, bottomY + 3);
      ctx.stroke();

      this.y = bottomY + 14;

      // Optional Student Name / Date / Score strip
      if (this.options.includeNameScore && isFirst && !overrideTitle) {
        const boxH = 30;
        drawRoundRect(ctx, this.marginX, this.y, this.contentW, boxH, 4);
        ctx.fillStyle = this.pal.surface;
        ctx.fill();
        ctx.strokeStyle = this.pal.borderStrong;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = this.pal.subInk;
        ctx.font = `600 ${Math.round(10 * this.ff)}px ${SANS_FONT}`;
        ctx.textBaseline = 'middle';
        const cy = this.y + boxH / 2;
        ctx.fillText('年　　組　　番', this.marginX + 12, cy);
        ctx.fillText('氏名：', this.marginX + 130, cy);
        ctx.strokeStyle = this.pal.border;
        ctx.beginPath();
        ctx.moveTo(this.marginX + 168, cy + 8);
        ctx.lineTo(this.marginX + this.contentW - 150, cy + 8);
        ctx.stroke();
        ctx.fillText('得点：　　　 / 100', this.logicalW - this.marginX - 135, cy);
        ctx.textBaseline = 'top';
        this.y += boxH + 12;
      }
    } else {
      // Compact continuation header on pages 2+
      ctx.fillStyle = this.pal.muted;
      ctx.font = `600 ${Math.round(9.5 * this.ff)}px ${SANS_FONT}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(title, this.marginX, this.y);
      ctx.textAlign = 'right';
      ctx.fillText(this.scopeLabel, this.logicalW - this.marginX, this.y);
      ctx.textAlign = 'left';

      ctx.strokeStyle = this.pal.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(this.marginX, this.y + 15);
      ctx.lineTo(this.logicalW - this.marginX, this.y + 15);
      ctx.stroke();
      this.y += 24;
    }
  }

  public ensureSpace(neededH: number, onNewPage?: () => void) {
    if (this.y + neededH > this.maxY) {
      this.newPage(false);
      onNewPage?.();
    }
  }

  public finalizeFooters() {
    if (!this.options.includeFooter) return;
    const total = this.canvases.length;
    const title = this.options.customTitle.trim() || '学習プリント';
    for (let i = 0; i < total; i++) {
      const ctx = this.canvases[i].getContext('2d')!;
      ctx.save();
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      const fy = this.logicalH - 28;
      ctx.strokeStyle = this.pal.border;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(this.marginX, fy - 6);
      ctx.lineTo(this.logicalW - this.marginX, fy - 6);
      ctx.stroke();

      ctx.fillStyle = this.pal.muted;
      ctx.font = `500 ${Math.round(9 * this.ff)}px ${SANS_FONT}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(`ことのは時計 — ${title}`, this.marginX, fy);
      ctx.textAlign = 'right';
      ctx.font = `600 ${Math.round(9.5 * this.ff)}px ${MONO_FONT}`;
      ctx.fillText(`${i + 1} / ${total}`, this.logicalW - this.marginX, fy);
      ctx.restore();
    }
  }
}

function drawCheckbox(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, borderColor: string) {
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x, y, size, size);
}

function drawBlankLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  color: string
) {
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.restore();
}

function drawKanbunInline(
  ctx: CanvasRenderingContext2D,
  markup: string,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  pal: ThemePalette,
  hideOkurigana: boolean
): number {
  const tokens = parseKanbunTokens(markup);
  const stepX = fontSize * 1.48;
  let cx = x;
  let cy = y;
  const lineH = fontSize * 1.85;

  for (const t of tokens) {
    if (cx + stepX > x + maxWidth && cx > x) {
      cx = x;
      cy += lineH;
    }
    ctx.fillStyle = pal.ink;
    ctx.font = `700 ${fontSize}px ${SERIF_FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(t.kanji, cx, cy);

    if (!hideOkurigana && t.okurigana) {
      ctx.fillStyle = pal.accent;
      ctx.font = `600 ${Math.round(fontSize * 0.48)}px ${SANS_FONT}`;
      ctx.fillText(t.okurigana.slice(0, 3), cx + fontSize * 0.98, cy + fontSize * 0.12);
    }
    if (!hideOkurigana && t.kaeriten) {
      ctx.fillStyle = pal.accent;
      ctx.font = `700 ${Math.round(fontSize * 0.46)}px ${SANS_FONT}`;
      ctx.fillText(t.kaeriten.slice(0, 2), cx - 1, cy + fontSize * 0.95);
    }
    cx += stepX;
  }
  return cy + lineH - y;
}

/* =========================== WORDBOOK RENDERERS =========================== */

function renderWordbookVerticalPages(
  b: PdfPageBuilder,
  words: WordItem[],
  opts: PdfExportOptions
) {
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const blankWord = blankMode && (opts.wordBlankTarget === 'word' || opts.wordBlankTarget === 'both');
  const blankMeaning =
    blankMode && (opts.wordBlankTarget === 'meaning' || opts.wordBlankTarget === 'both');

  const cols = opts.orientation === 'landscape' ? 5 : 4;
  const rowsPerPage = opts.orientation === 'landscape' ? 2 : 3;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const availH = b.maxY - b.y - 4;
  const cardH = Math.max(175, Math.min(285, (availH - gap * (rowsPerPage - 1)) / rowsPerPage));

  words.forEach((w, idx) => {
    const slot = idx % (cols * rowsPerPage);
    if (idx > 0 && slot === 0) b.newPage(false);
    // Right-to-left card ordering for authentic vertical Japanese reading flow
    const rawCol = slot % cols;
    const col = cols - 1 - rawCol;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gap);
    const y = b.y + row * (cardH + gap);
    const ctx = b.ctx;

    ctx.save();
    if (opts.layout === 'flashcard') ctx.setLineDash([5, 4]);
    drawRoundRect(ctx, x, y, cardW, cardH, 6);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = opts.layout === 'flashcard' ? pal.borderStrong : pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Top tiny metadata band
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let hx = x + 8;
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, hx, y + 7, 8.5, pal.borderStrong);
      hx += 12;
    }
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(8.2 * ff)}px ${MONO_FONT}`;
    ctx.fillText(`#${w.id}`, hx, y + 7);
    if (opts.showPos && w.partOfSpeech) {
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${Math.round(7.4 * ff)}px ${SANS_FONT}`;
      ctx.fillText(w.partOfSpeech.slice(0, 6), x + cardW - 8, y + 8);
      ctx.textAlign = 'left';
    }

    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 21);
    ctx.lineTo(x + cardW - 8, y + 21);
    ctx.stroke();

    const bodyTop = y + 30;
    const bodyH = cardH - 40;
    const wordColX = x + cardW - 24;

    if (blankWord) {
      drawVerticalBlankLine(ctx, wordColX, bodyTop + 6, bodyTop + bodyH * 0.72, pal.borderStrong);
    } else {
      drawVerticalColumns(
        ctx,
        w.word,
        wordColX,
        bodyTop,
        bodyH,
        1,
        Math.round(17 * ff),
        22,
        SERIF_FONT,
        700,
        pal.ink,
        { stepRatio: 1.15 }
      );
      if (opts.showKanji && w.kanji) {
        drawVerticalColumns(
          ctx,
          w.kanji,
          wordColX - 18,
          bodyTop + 4,
          bodyH - 6,
          1,
          Math.round(9 * ff),
          13,
          SANS_FONT,
          500,
          pal.muted,
          { stepRatio: 1.12 }
        );
      }
    }

    // Vertical hairline divider between headword and meaning
    const divX = wordColX - (opts.showKanji && w.kanji && !blankWord ? 30 : 18);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(divX, bodyTop + 2);
    ctx.lineTo(divX, y + cardH - 12);
    ctx.stroke();

    if (blankMeaning) {
      drawVerticalBlankLine(ctx, divX - 18, bodyTop + 6, y + cardH - 16, pal.borderStrong);
      if (opts.showWritingLines && divX - 38 > x + 10) {
        drawVerticalBlankLine(ctx, divX - 38, bodyTop + 6, y + cardH - 16, pal.border);
      }
    } else {
      const meaningFont = Math.round(9.4 * ff);
      const colGap = Math.round(13.5 * ff);
      const maxCols = Math.max(1, Math.floor((divX - (x + 12)) / colGap));
      drawVerticalColumns(
        ctx,
        getWordMeaningText(w),
        divX - 14,
        bodyTop,
        bodyH,
        maxCols,
        meaningFont,
        colGap,
        SANS_FONT,
        500,
        pal.subInk,
        { stepRatio: 1.12 }
      );
    }
  });
}

function renderWordbookPages(b: PdfPageBuilder, words: WordItem[], opts: PdfExportOptions) {
  if (opts.writingMode === 'vertical') {
    renderWordbookVerticalPages(b, words, opts);
    return;
  }
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const blankWord = blankMode && (opts.wordBlankTarget === 'word' || opts.wordBlankTarget === 'both');
  const blankMeaning =
    blankMode && (opts.wordBlankTarget === 'meaning' || opts.wordBlankTarget === 'both');

  if (opts.layout === 'flashcard') {
    const cols = opts.orientation === 'landscape' ? 3 : 2;
    const rowsPerPage = opts.orientation === 'landscape' ? 3 : 4;
    const gap = 12;
    const cardW = (contentW - gap * (cols - 1)) / cols;
    const availH = b.maxY - b.y - 6;
    const cardH = Math.max(115, (availH - gap * (rowsPerPage - 1)) / rowsPerPage);

    words.forEach((w, idx) => {
      const slot = idx % (cols * rowsPerPage);
      if (idx > 0 && slot === 0) b.newPage(false);
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const x = marginX + col * (cardW + gap);
      const y = b.y + row * (cardH + gap);
      const ctx = b.ctx;

      // Dashed cut guide
      ctx.save();
      ctx.setLineDash([5, 4]);
      drawRoundRect(ctx, x, y, cardW, cardH, 6);
      ctx.fillStyle = pal.surface;
      ctx.fill();
      ctx.strokeStyle = pal.borderStrong;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Top metadata
      ctx.fillStyle = pal.accent;
      ctx.font = `700 ${Math.round(9 * ff)}px ${MONO_FONT}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      const numLabel = `No.${w.id}`;
      if (opts.includeCheckboxes) {
        drawCheckbox(ctx, x + 10, y + 10, 10, pal.borderStrong);
        ctx.fillText(numLabel, x + 25, y + 10);
      } else {
        ctx.fillText(numLabel, x + 10, y + 10);
      }

      if (opts.showPos && w.partOfSpeech) {
        ctx.textAlign = 'right';
        ctx.fillStyle = pal.muted;
        ctx.font = `500 ${Math.round(8.5 * ff)}px ${SANS_FONT}`;
        ctx.fillText(w.partOfSpeech, x + cardW - 10, y + 10);
        ctx.textAlign = 'left';
      }

      // Word
      ctx.fillStyle = pal.ink;
      ctx.font = `700 ${Math.round(18 * ff)}px ${SERIF_FONT}`;
      ctx.textAlign = 'center';
      if (blankWord) {
        drawBlankLine(ctx, x + 24, y + cardH * 0.44, cardW - 48, pal.borderStrong);
      } else {
        ctx.fillText(w.word, x + cardW / 2, y + 29);
        if (opts.showKanji && w.kanji) {
          ctx.fillStyle = pal.muted;
          ctx.font = `400 ${Math.round(9.5 * ff)}px ${SANS_FONT}`;
          ctx.fillText(`（${w.kanji}）`, x + cardW / 2, y + 29 + Math.round(21 * ff));
        }
      }

      // Divider
      const divY = y + Math.round(cardH * 0.56);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x + 12, divY);
      ctx.lineTo(x + cardW - 12, divY);
      ctx.stroke();

      // Meaning
      ctx.textAlign = 'left';
      if (blankMeaning) {
        drawBlankLine(ctx, x + 14, divY + 22, cardW - 28, pal.borderStrong);
        if (opts.showWritingLines) {
          drawBlankLine(ctx, x + 14, divY + 40, cardW - 28, pal.border);
        }
      } else {
        ctx.fillStyle = pal.subInk;
        ctx.font = `500 ${Math.round(9.5 * ff)}px ${SANS_FONT}`;
        const lines = wrapText(ctx, getWordMeaningText(w), cardW - 24, 3);
        lines.forEach((ln, li) => {
          ctx.fillText(ln, x + 12, divY + 8 + li * Math.round(13 * ff));
        });
      }
    });
    return;
  }

  if (opts.layout === 'cards') {
    const cols = 2;
    const gap = 12;
    const cardW = (contentW - gap) / cols;
    let colIdx = 0;
    let rowMaxH = 0;

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const ctx = b.ctx;
      ctx.font = `500 ${Math.round(9.5 * ff)}px ${SANS_FONT}`;
      const meaningLines = blankMeaning ? [] : wrapText(ctx, getWordMeaningText(w), cardW - 24, 3);
      const noteLines =
        opts.showNotes && !blankMode && w.notes
          ? wrapText(ctx, `備考：${w.notes}`, cardW - 24, 2)
          : [];
      const cardH =
        46 +
        (blankMeaning ? (opts.showWritingLines ? 34 : 22) : meaningLines.length * Math.round(13.5 * ff)) +
        (noteLines.length > 0 ? noteLines.length * Math.round(11.5 * ff) + 6 : 0) +
        14;

      if (colIdx === 0 && b.y + cardH > b.maxY) {
        b.newPage(false);
      }
      const x = marginX + colIdx * (cardW + gap);
      const y = b.y;
      const c = b.ctx;

      drawRoundRect(c, x, y, cardW, cardH, 6);
      c.fillStyle = pal.surface;
      c.fill();
      c.strokeStyle = pal.border;
      c.lineWidth = 1;
      c.stroke();

      c.textBaseline = 'top';
      c.textAlign = 'left';
      let ty = y + 9;
      if (opts.includeCheckboxes) {
        drawCheckbox(c, x + 10, ty + 1, 9, pal.borderStrong);
      }
      c.fillStyle = pal.accent;
      c.font = `700 ${Math.round(9 * ff)}px ${MONO_FONT}`;
      c.fillText(`#${w.id}`, x + (opts.includeCheckboxes ? 24 : 10), ty);

      if (opts.showPos && w.partOfSpeech) {
        c.textAlign = 'right';
        c.fillStyle = pal.muted;
        c.font = `500 ${Math.round(8.5 * ff)}px ${SANS_FONT}`;
        c.fillText(
          `${w.partOfSpeech}${w.conjugation ? `・${w.conjugation}` : ''}`,
          x + cardW - 10,
          ty
        );
        c.textAlign = 'left';
      }

      ty += 16;
      if (blankWord) {
        drawBlankLine(c, x + 12, ty + 12, cardW * 0.6, pal.borderStrong);
      } else {
        c.fillStyle = pal.ink;
        c.font = `700 ${Math.round(13.5 * ff)}px ${SERIF_FONT}`;
        c.fillText(w.word, x + 12, ty);
        if (opts.showKanji && w.kanji) {
          const ww = c.measureText(w.word).width;
          c.fillStyle = pal.muted;
          c.font = `400 ${Math.round(9.5 * ff)}px ${SANS_FONT}`;
          c.fillText(`（${w.kanji}）`, x + 16 + ww, ty + 3);
        }
      }

      ty += Math.round(21 * ff);
      if (blankMeaning) {
        drawBlankLine(c, x + 12, ty + 12, cardW - 24, pal.borderStrong);
        if (opts.showWritingLines) drawBlankLine(c, x + 12, ty + 26, cardW - 24, pal.border);
      } else {
        c.fillStyle = pal.subInk;
        c.font = `500 ${Math.round(9.5 * ff)}px ${SANS_FONT}`;
        meaningLines.forEach((ln, li) => {
          c.fillText(ln, x + 12, ty + li * Math.round(13.5 * ff));
        });
        ty += meaningLines.length * Math.round(13.5 * ff) + 4;
        if (noteLines.length > 0) {
          c.fillStyle = pal.muted;
          c.font = `400 ${Math.round(8.5 * ff)}px ${SANS_FONT}`;
          noteLines.forEach((ln, li) => {
            c.fillText(ln, x + 12, ty + li * Math.round(11.5 * ff));
          });
        }
      }

      rowMaxH = Math.max(rowMaxH, cardH);
      colIdx++;
      if (colIdx >= cols) {
        colIdx = 0;
        b.y += rowMaxH + gap;
        rowMaxH = 0;
      }
    }
    return;
  }

  // Table / Quiz worksheet layout
  const chkW = opts.includeCheckboxes ? 24 : 0;
  const noW = 38;
  const wordW = Math.round(contentW * 0.24);
  const posW = opts.showPos ? Math.round(contentW * 0.16) : 0;
  const notesW = opts.showNotes && !blankMode ? Math.round(contentW * 0.22) : 0;
  const meaningW = contentW - chkW - noW - wordW - posW - notesW;

  const drawTableHead = () => {
    const ctx = b.ctx;
    const h = 24;
    ctx.fillStyle = pal.headerBg;
    ctx.fillRect(marginX, b.y, contentW, h);
    ctx.strokeStyle = pal.borderStrong;
    ctx.lineWidth = 1;
    ctx.strokeRect(marginX, b.y, contentW, h);

    ctx.fillStyle = pal.headerText;
    ctx.font = `700 ${Math.round(9.5 * ff)}px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    const cy = b.y + h / 2;
    let x = marginX;
    if (opts.includeCheckboxes) {
      ctx.textAlign = 'center';
      ctx.fillText('✓', x + chkW / 2, cy);
      x += chkW;
    }
    ctx.textAlign = 'center';
    ctx.fillText('No.', x + noW / 2, cy);
    x += noW;
    ctx.textAlign = 'left';
    ctx.fillText(blankWord ? '古語（記入欄）' : '古語・漢字', x + 7, cy);
    x += wordW;
    if (opts.showPos) {
      ctx.fillText('品詞・活用', x + 7, cy);
      x += posW;
    }
    ctx.fillText(blankMeaning ? '意味（記入欄）' : '意味', x + 7, cy);
    x += meaningW;
    if (opts.showNotes && !blankMode) {
      ctx.fillText('覚え方・備考', x + 7, cy);
    }
    ctx.textBaseline = 'top';
    b.y += h;
  };

  drawTableHead();

  words.forEach((w, idx) => {
    const ctxProbe = b.ctx;
    ctxProbe.font = `500 ${Math.round(9.8 * ff)}px ${SANS_FONT}`;
    const mLines = blankMeaning ? [] : wrapText(ctxProbe, getWordMeaningText(w), meaningW - 14, 4);
    ctxProbe.font = `400 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
    const nLines =
      opts.showNotes && !blankMode && w.notes
        ? wrapText(ctxProbe, w.notes, notesW - 14, 4)
        : [];
    const wordLines = opts.showKanji && w.kanji && !blankWord ? 2 : 1;
    const minQuizH = opts.showWritingLines ? 34 : 26;
    const textH = Math.max(
      wordLines === 2 ? Math.round(28 * ff) : Math.round(18 * ff),
      blankMeaning ? minQuizH : mLines.length * Math.round(13.5 * ff),
      nLines.length * Math.round(12 * ff)
    );
    const rowH = Math.max(25, textH + 10);

    b.ensureSpace(rowH, drawTableHead);
    const ctx = b.ctx;
    const y = b.y;

    ctx.fillStyle = idx % 2 === 1 ? pal.altRow : pal.surface;
    ctx.fillRect(marginX, y, contentW, rowH);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(marginX, y, contentW, rowH);

    // Vertical column borders
    let cx = marginX;
    const drawVLine = (px: number) => {
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + rowH);
      ctx.stroke();
    };

    ctx.textBaseline = 'top';
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, cx + (chkW - 9) / 2, y + (rowH - 9) / 2, 9, pal.borderStrong);
      cx += chkW;
      drawVLine(cx);
    }
    ctx.fillStyle = pal.muted;
    ctx.font = `600 ${Math.round(9 * ff)}px ${MONO_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(w.id), cx + noW / 2, y + 7);
    cx += noW;
    drawVLine(cx);

    ctx.textAlign = 'left';
    if (blankWord) {
      drawBlankLine(ctx, cx + 8, y + rowH - 9, wordW - 16, pal.borderStrong);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `700 ${Math.round(11.5 * ff)}px ${SERIF_FONT}`;
      ctx.fillText(w.word, cx + 7, y + 5);
      if (opts.showKanji && w.kanji) {
        ctx.fillStyle = pal.muted;
        ctx.font = `400 ${Math.round(8.5 * ff)}px ${SANS_FONT}`;
        ctx.fillText(`（${w.kanji}）`, cx + 7, y + 6 + Math.round(13.5 * ff));
      }
    }
    cx += wordW;
    drawVLine(cx);

    if (opts.showPos) {
      ctx.fillStyle = pal.subInk;
      ctx.font = `400 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
      ctx.fillText(w.partOfSpeech || '—', cx + 7, y + 6);
      if (w.conjugation) {
        ctx.fillStyle = pal.muted;
        ctx.fillText(w.conjugation, cx + 7, y + 6 + Math.round(12 * ff));
      }
      cx += posW;
      drawVLine(cx);
    }

    if (blankMeaning) {
      drawBlankLine(ctx, cx + 8, y + rowH - 9, meaningW - 16, pal.borderStrong);
      if (opts.showWritingLines && rowH >= 32) {
        drawBlankLine(ctx, cx + 8, y + rowH - 20, meaningW - 16, pal.border);
      }
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `500 ${Math.round(9.8 * ff)}px ${SANS_FONT}`;
      mLines.forEach((ln, li) => {
        ctx.fillText(ln, cx + 7, y + 5 + li * Math.round(13.5 * ff));
      });
    }
    cx += meaningW;

    if (opts.showNotes && !blankMode) {
      drawVLine(cx);
      ctx.fillStyle = pal.subInk;
      ctx.font = `400 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
      if (nLines.length > 0) {
        nLines.forEach((ln, li) => {
          ctx.fillText(ln, cx + 7, y + 6 + li * Math.round(12 * ff));
        });
      } else {
        ctx.fillText('—', cx + 7, y + 6);
      }
    }

    b.y += rowH;
  });
}

/* =========================== HYAKUNIN RENDERERS =========================== */

function renderHyakuninVerticalPages(
  b: PdfPageBuilder,
  poems: HyakuninPoem[],
  opts: PdfExportOptions
) {
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const blankShimo =
    blankMode && (opts.poemBlankTarget === 'shimo' || opts.poemBlankTarget === 'shimo_and_trans');
  const blankTrans =
    blankMode &&
    (opts.poemBlankTarget === 'translation' || opts.poemBlankTarget === 'shimo_and_trans');
  const blankAuthor = blankMode && opts.poemBlankTarget === 'author';

  const cols = opts.orientation === 'landscape' ? 5 : 4;
  const rowsPerPage = opts.orientation === 'landscape' ? 2 : 2;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const availH = b.maxY - b.y - 4;
  const cardH = Math.max(240, (availH - gap * (rowsPerPage - 1)) / rowsPerPage);

  poems.forEach((poem, idx) => {
    const slot = idx % (cols * rowsPerPage);
    if (idx > 0 && slot === 0) b.newPage(false);
    // Right-to-left tanzaku flow
    const rawCol = slot % cols;
    const col = cols - 1 - rawCol;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gap);
    const y = b.y + row * (cardH + gap);
    const ctx = b.ctx;

    ctx.save();
    if (opts.layout === 'flashcard') ctx.setLineDash([5, 4]);
    drawRoundRect(ctx, x, y, cardW, cardH, 5);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = opts.layout === 'flashcard' ? pal.borderStrong : pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Subtle inner tanzaku border frame
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.5;
    ctx.strokeRect(x + 4, y + 4, cardW - 8, cardH - 8);

    // Top metadata line
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let tx = x + 9;
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, tx, y + 9, 8.5, pal.borderStrong);
      tx += 12;
    }
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(8.2 * ff)}px ${MONO_FONT}`;
    ctx.fillText(`第${poem.id}首`, tx, y + 8);
    if (opts.showPoemMeta && poem.seasonTag) {
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${Math.round(7.4 * ff)}px ${SANS_FONT}`;
      ctx.fillText(poem.seasonTag, x + cardW - 9, y + 9);
      ctx.textAlign = 'left';
    }

    const bodyTop = y + 28;
    const bodyH = cardH - 42;
    const poemFont = Math.round(13 * ff);

    // Right column: Kami-no-ku with optional vertical enji kimariji highlight
    const kamiX = x + cardW - 22;
    drawVerticalColumns(
      ctx,
      poem.kamiNoKu,
      kamiX,
      bodyTop,
      bodyH,
      1,
      poemFont,
      18,
      SERIF_FONT,
      700,
      pal.ink,
      {
        highlightPrefixLen: opts.highlightKimariji && !blankMode ? poem.kimariji.length : 0,
        highlightColor: pal.accent,
        stepRatio: 1.14,
      }
    );

    // Second column: Shimo-no-ku
    const shimoX = kamiX - Math.round(23 * ff);
    if (blankShimo) {
      drawVerticalBlankLine(ctx, shimoX, bodyTop + 14, y + cardH - 18, pal.borderStrong);
    } else {
      drawVerticalColumns(
        ctx,
        poem.shimoNoKu,
        shimoX,
        bodyTop + 12,
        bodyH - 12,
        1,
        poemFont,
        18,
        SERIF_FONT,
        700,
        pal.ink,
        { stepRatio: 1.14 }
      );
    }

    // Optional translation columns to the left
    const transRightX = shimoX - Math.round(24 * ff);
    const authorX = x + 15;
    if (opts.showTranslation) {
      if (blankTrans) {
        drawVerticalBlankLine(ctx, transRightX, bodyTop + 16, y + cardH - 18, pal.border);
      } else {
        const transSpace = Math.max(0, transRightX - (authorX + 12));
        const colGap = Math.round(12 * ff);
        const maxCols = Math.max(1, Math.floor(transSpace / colGap));
        drawVerticalColumns(
          ctx,
          poem.modernTranslation,
          transRightX,
          bodyTop + 6,
          bodyH - 10,
          maxCols,
          Math.round(8.2 * ff),
          colGap,
          SANS_FONT,
          400,
          pal.subInk,
          { stepRatio: 1.1 }
        );
      }
    }

    // Leftmost column: Author signature aligned lower
    if (opts.showPoemMeta) {
      if (blankAuthor) {
        drawVerticalBlankLine(ctx, authorX, bodyTop + bodyH * 0.45, y + cardH - 16, pal.borderStrong);
      } else {
        drawVerticalColumns(
          ctx,
          poem.author,
          authorX,
          bodyTop + Math.round(bodyH * 0.25),
          bodyH * 0.72,
          1,
          Math.round(8.6 * ff),
          12,
          SERIF_FONT,
          600,
          pal.muted,
          { stepRatio: 1.12 }
        );
      }
    }
  });
}

function renderHyakuninPages(b: PdfPageBuilder, poems: HyakuninPoem[], opts: PdfExportOptions) {
  if (opts.writingMode === 'vertical') {
    renderHyakuninVerticalPages(b, poems, opts);
    return;
  }
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const blankShimo =
    blankMode && (opts.poemBlankTarget === 'shimo' || opts.poemBlankTarget === 'shimo_and_trans');
  const blankTrans =
    blankMode &&
    (opts.poemBlankTarget === 'translation' || opts.poemBlankTarget === 'shimo_and_trans');
  const blankAuthor = blankMode && opts.poemBlankTarget === 'author';

  const cols = opts.layout === 'table' ? 1 : opts.layout === 'flashcard' && opts.orientation === 'landscape' ? 3 : 2;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  let colIdx = 0;
  let rowMaxH = 0;

  poems.forEach((poem, idx) => {
    const probe = b.ctx;
    probe.font = `400 ${Math.round(9 * ff)}px ${SANS_FONT}`;
    const transLines =
      opts.showTranslation && !blankTrans
        ? wrapText(probe, `訳：${poem.modernTranslation}`, cardW - 22, 3)
        : [];
    const baseH =
      opts.layout === 'table'
        ? 56 + (opts.showTranslation ? transLines.length * Math.round(12 * ff) : 0)
        : 86 + (opts.showTranslation ? (blankTrans ? 24 : transLines.length * Math.round(12 * ff) + 6) : 0);

    if (colIdx === 0 && b.y + baseH > b.maxY) {
      b.newPage(false);
    }
    const x = marginX + colIdx * (cardW + gap);
    const y = b.y;
    const ctx = b.ctx;

    ctx.save();
    if (opts.layout === 'flashcard') ctx.setLineDash([5, 4]);
    drawRoundRect(ctx, x, y, cardW, baseH, 5);
    ctx.fillStyle = idx % 2 === 1 && opts.layout === 'table' ? pal.altRow : pal.surface;
    ctx.fill();
    ctx.strokeStyle = opts.layout === 'flashcard' ? pal.borderStrong : pal.border;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();

    // Header row
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let tx = x + 10;
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, tx, y + 8, 9, pal.borderStrong);
      tx += 14;
    }
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(9 * ff)}px ${MONO_FONT}`;
    ctx.fillText(
      `第${poem.id}首${opts.showPoemMeta && poem.seasonTag ? ` · ${poem.seasonTag}` : ''}`,
      tx,
      y + 8
    );

    if (opts.showPoemMeta) {
      ctx.textAlign = 'right';
      ctx.fillStyle = pal.subInk;
      ctx.font = `500 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
      if (blankAuthor) {
        ctx.fillText('作者：（　　　　　）', x + cardW - 10, y + 8);
      } else {
        ctx.fillText(poem.author, x + cardW - 10, y + 8);
      }
      ctx.textAlign = 'left';
    }

    // Divider
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 23);
    ctx.lineTo(x + cardW - 10, y + 23);
    ctx.stroke();

    // Kami no ku with optional kimariji highlight
    const ky = y + 29;
    ctx.font = `700 ${Math.round(11.5 * ff)}px ${SERIF_FONT}`;
    if (opts.highlightKimariji && poem.kimariji && !blankMode) {
      const prefix = poem.kamiNoKu.slice(0, poem.kimariji.length);
      const rest = poem.kamiNoKu.slice(poem.kimariji.length);
      ctx.fillStyle = pal.accent;
      ctx.fillText(prefix, x + 10, ky);
      const pw = ctx.measureText(prefix).width;
      ctx.fillRect(x + 10, ky + Math.round(13.5 * ff), pw, 1.5);
      ctx.fillStyle = pal.ink;
      ctx.fillText(rest, x + 10 + pw, ky);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.fillText(poem.kamiNoKu, x + 10, ky);
    }

    // Shimo no ku
    const sy = ky + Math.round(17 * ff);
    if (blankShimo) {
      drawBlankLine(ctx, x + 22, sy + 11, cardW - 34, pal.borderStrong);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `700 ${Math.round(11.5 * ff)}px ${SERIF_FONT}`;
      ctx.fillText(poem.shimoNoKu, x + 20, sy);
    }

    // Kimariji meta
    let by = sy + Math.round(17 * ff);
    if (opts.showPoemMeta && poem.kimariji && !blankMode) {
      ctx.fillStyle = pal.muted;
      ctx.font = `500 ${Math.round(8.2 * ff)}px ${SANS_FONT}`;
      ctx.fillText(`決まり字：「${poem.kimariji}」`, x + 10, by);
      by += 13;
    }

    // Translation
    if (opts.showTranslation) {
      if (blankTrans) {
        ctx.fillStyle = pal.muted;
        ctx.font = `500 ${Math.round(8 * ff)}px ${SANS_FONT}`;
        ctx.fillText('現代語訳：', x + 10, by);
        drawBlankLine(ctx, x + 55, by + 10, cardW - 66, pal.borderStrong);
      } else {
        ctx.fillStyle = pal.subInk;
        ctx.font = `400 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
        transLines.forEach((ln, li) => {
          ctx.fillText(ln, x + 10, by + li * Math.round(12 * ff));
        });
      }
    }

    rowMaxH = Math.max(rowMaxH, baseH);
    colIdx++;
    if (colIdx >= cols) {
      colIdx = 0;
      b.y += rowMaxH + gap;
      rowMaxH = 0;
    }
  });
}

/* =========================== JODOSHI RENDERERS =========================== */

function renderJodoshiPages(b: PdfPageBuilder, list: JodoshiEntry[], opts: PdfExportOptions) {
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const cols = opts.layout === 'cards' && opts.orientation === 'landscape' ? 2 : 1;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  let colIdx = 0;
  let rowMaxH = 0;

  list.forEach(entry => {
    const probe = b.ctx;
    probe.font = `500 ${Math.round(9.2 * ff)}px ${SANS_FONT}`;
    const meaningPlain = entry.meanings
      .map((m, i) => `${i + 1}.${m.label}${m.gloss ? `(${m.gloss})` : ''}`)
      .join('　');
    const mLines = blankMode ? [] : wrapText(probe, meaningPlain, cardW - 24, 3);
    const exList = opts.showJodoshiExamples ? entry.examples.slice(0, 2) : [];

    const conjH = opts.showConjTable ? 40 : 0;
    const meanH = blankMode ? 24 : mLines.length * Math.round(13 * ff) + 14;
    const tipH =
      opts.showJodoshiTips && !blankMode && (entry.mnemonic || entry.identificationTip) ? 30 : 0;
    const exH = exList.length > 0 ? exList.length * Math.round(15 * ff) + 10 : 0;
    const cardH = 30 + conjH + meanH + tipH + exH + 10;

    if (colIdx === 0 && b.y + cardH > b.maxY) b.newPage(false);

    const x = marginX + colIdx * (cardW + gap);
    const y = b.y;
    const ctx = b.ctx;

    drawRoundRect(ctx, x, y, cardW, cardH, 6);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Header band
    ctx.fillStyle = pal.headerBg;
    ctx.fillRect(x, y, cardW, 25);
    ctx.strokeStyle = pal.border;
    ctx.beginPath();
    ctx.moveTo(x, y + 25);
    ctx.lineTo(x + cardW, y + 25);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    let hx = x + 10;
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, hx, y + 8, 9, pal.headerText === '#FFFFFF' ? '#FFFFFF' : pal.borderStrong);
      hx += 14;
    }
    ctx.fillStyle = pal.headerText === '#FFFFFF' ? '#FDE6E8' : pal.muted;
    ctx.font = `600 ${Math.round(9 * ff)}px ${MONO_FONT}`;
    ctx.fillText(`No.${entry.id}`, hx, y + 12.5);
    hx += 34;

    ctx.fillStyle = pal.headerText === '#FFFFFF' ? '#FFFFFF' : pal.accent;
    ctx.font = `700 ${Math.round(13.5 * ff)}px ${SERIF_FONT}`;
    ctx.fillText(entry.word, hx, y + 12.5);
    const ww = ctx.measureText(entry.word).width;

    if (opts.showConnection) {
      ctx.fillStyle = pal.headerText;
      ctx.font = `600 ${Math.round(9 * ff)}px ${SANS_FONT}`;
      ctx.fillText(`[${entry.connectionGroup}接続] ${entry.conjugationType}`, hx + ww + 10, y + 12.5);
    }

    ctx.textBaseline = 'top';
    let ty = y + 32;

    if (opts.showConjTable) {
      const cw = (cardW - 20) / 6;
      CONJ_LABELS.forEach((c, ci) => {
        const cx = x + 10 + ci * cw;
        ctx.fillStyle = pal.altRow;
        ctx.fillRect(cx, ty, cw, 15);
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 0.6;
        ctx.strokeRect(cx, ty, cw, 15);
        ctx.strokeRect(cx, ty + 15, cw, 19);

        ctx.fillStyle = pal.subInk;
        ctx.font = `700 ${Math.round(8.2 * ff)}px ${SANS_FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(c.label, cx + cw / 2, ty + 3);

        if (!blankMode) {
          ctx.fillStyle = pal.ink;
          ctx.font = `700 ${Math.round(9.5 * ff)}px ${SERIF_FONT}`;
          ctx.fillText(entry.conjugations[c.key], cx + cw / 2, ty + 19);
        }
      });
      ctx.textAlign = 'left';
      ty += conjH;
    }

    // Meanings
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(8.2 * ff)}px ${SANS_FONT}`;
    ctx.fillText('主な意味', x + 10, ty);
    ty += 12;
    if (blankMode) {
      drawBlankLine(ctx, x + 10, ty + 8, cardW - 20, pal.borderStrong);
      ty += 16;
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `500 ${Math.round(9.2 * ff)}px ${SANS_FONT}`;
      mLines.forEach((ln, li) => {
        ctx.fillText(ln, x + 10, ty + li * Math.round(13 * ff));
      });
      ty += mLines.length * Math.round(13 * ff) + 4;
    }

    // Mnemonic / tip
    if (tipH > 0) {
      ctx.fillStyle = pal.altRow;
      ctx.fillRect(x + 10, ty, cardW - 20, 26);
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 0.5;
      ctx.strokeRect(x + 10, ty, cardW - 20, 26);
      ctx.fillStyle = pal.subInk;
      ctx.font = `400 ${Math.round(8.2 * ff)}px ${SANS_FONT}`;
      if (entry.mnemonic) ctx.fillText(`覚え方：${entry.mnemonic}`.slice(0, 68), x + 14, ty + 3);
      if (entry.identificationTip) {
        ctx.fillText(`見分け：${entry.identificationTip}`.slice(0, 68), x + 14, ty + 14);
      }
      ty += 31;
    }

    // Examples
    if (exList.length > 0) {
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x + 10, ty);
      ctx.lineTo(x + cardW - 10, ty);
      ctx.stroke();
      ty += 5;
      exList.forEach((ex, ei) => {
        ctx.fillStyle = pal.ink;
        ctx.font = `600 ${Math.round(8.8 * ff)}px ${SERIF_FONT}`;
        const line = blankMode
          ? `例${ei + 1}. ${ex.sentence}`
          : `例${ei + 1}. ${ex.sentence}  — ${ex.translation} [${ex.contextMeaning}]`;
        ctx.fillText(line.slice(0, Math.floor((cardW - 20) / (8.4 * ff))), x + 10, ty);
        ty += Math.round(14.5 * ff);
      });
    }

    rowMaxH = Math.max(rowMaxH, cardH);
    colIdx++;
    if (colIdx >= cols) {
      colIdx = 0;
      b.y += rowMaxH + gap;
      rowMaxH = 0;
    }
  });
}

/* =========================== KANBUN RENDERERS =========================== */

function renderKanbunPatternVerticalPages(
  b: PdfPageBuilder,
  patterns: KanbunPatternEntry[],
  opts: PdfExportOptions
) {
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';

  const cols = opts.orientation === 'landscape' ? 4 : 3;
  const rowsPerPage = opts.orientation === 'landscape' ? 2 : 2;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const availH = b.maxY - b.y - 4;
  const cardH = Math.max(220, (availH - gap * (rowsPerPage - 1)) / rowsPerPage);

  patterns.forEach((item, idx) => {
    const slot = idx % (cols * rowsPerPage);
    if (idx > 0 && slot === 0) b.newPage(false);
    const rawCol = slot % cols;
    const col = cols - 1 - rawCol;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gap);
    const y = b.y + row * (cardH + gap);
    const ctx = b.ctx;

    drawRoundRect(ctx, x, y, cardW, cardH, 6);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Header
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let hx = x + 9;
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, hx, y + 8, 8.5, pal.borderStrong);
      hx += 12;
    }
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(8.2 * ff)}px ${SANS_FONT}`;
    ctx.fillText(`#${item.id} · ${item.category}`, hx, y + 8);

    // Right vertical kunten box
    const boxW = Math.min(82, cardW * 0.36);
    const boxX = x + cardW - boxW - 10;
    const boxY = y + 26;
    const boxH = cardH - (opts.showKanbunTip && item.tip && !blankMode ? 64 : 38);
    drawRoundRect(ctx, boxX, boxY, boxW, boxH, 4);
    ctx.fillStyle = pal.altRow;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    drawVerticalKanbun(
      ctx,
      item.patternMarkup,
      boxX + boxW / 2,
      boxY + 10,
      boxH - 20,
      Math.round(14.5 * ff),
      pal,
      opts.hideOkurigana || blankMode
    );

    // Vertical reading & meaning columns to the left of the kunten box
    const rx = boxX - 18;
    if (blankMode) {
      drawVerticalBlankLine(ctx, rx, boxY + 8, boxY + boxH - 8, pal.borderStrong);
      drawVerticalBlankLine(ctx, rx - 22, boxY + 8, boxY + boxH - 8, pal.border);
    } else {
      const readCols = drawVerticalColumns(
        ctx,
        `読み　${item.reading}`,
        rx,
        boxY + 4,
        boxH - 8,
        2,
        Math.round(9.4 * ff),
        14,
        SERIF_FONT,
        700,
        pal.accent,
        { stepRatio: 1.12 }
      );
      const meanStartX = rx - readCols * 14 - 8;
      const maxMeanCols = Math.max(1, Math.floor((meanStartX - (x + 12)) / 13));
      drawVerticalColumns(
        ctx,
        item.meanings.join('／'),
        meanStartX,
        boxY + 4,
        boxH - 8,
        maxMeanCols,
        Math.round(9 * ff),
        13,
        SANS_FONT,
        500,
        pal.ink,
        { stepRatio: 1.1 }
      );
    }

    if (opts.showKanbunTip && item.tip && !blankMode) {
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + cardH - 31);
      ctx.lineTo(x + cardW - 10, y + cardH - 31);
      ctx.stroke();
      ctx.fillStyle = pal.muted;
      ctx.font = `400 ${Math.round(7.6 * ff)}px ${SANS_FONT}`;
      ctx.textAlign = 'left';
      wrapText(ctx, `要点：${item.tip}`, cardW - 20, 2).forEach((ln, li) => {
        ctx.fillText(ln, x + 10, y + cardH - 26 + li * 10);
      });
    }
  });
}

function renderKanbunOkijiVerticalPages(
  b: PdfPageBuilder,
  list: OkijiEntry[],
  opts: PdfExportOptions
) {
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const cols = opts.orientation === 'landscape' ? 4 : 3;
  const rowsPerPage = 2;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const availH = b.maxY - b.y - 4;
  const cardH = Math.max(210, (availH - gap * (rowsPerPage - 1)) / rowsPerPage);

  list.forEach((entry, idx) => {
    const slot = idx % (cols * rowsPerPage);
    if (idx > 0 && slot === 0) b.newPage(false);
    const col = cols - 1 - (slot % cols);
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gap);
    const y = b.y + row * (cardH + gap);
    const ctx = b.ctx;

    drawRoundRect(ctx, x, y, cardW, cardH, 6);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Big kanji + role badge
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(20 * ff)}px ${SERIF_FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(entry.kanji.replace('（参考）', ''), x + cardW - 12, y + 10);
    ctx.fillStyle = pal.muted;
    ctx.font = `500 ${Math.round(8 * ff)}px ${SANS_FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(entry.roleBadge, x + 10, y + 14);

    // Vertical example kunten box
    const boxW = Math.min(72, cardW * 0.34);
    const boxX = x + cardW - boxW - 10;
    const boxY = y + 38;
    const boxH = cardH - 50;
    drawRoundRect(ctx, boxX, boxY, boxW, boxH, 4);
    ctx.fillStyle = pal.altRow;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    drawVerticalKanbun(
      ctx,
      entry.exampleMarkup,
      boxX + boxW / 2,
      boxY + 10,
      boxH - 20,
      Math.round(13.5 * ff),
      pal,
      opts.hideOkurigana || blankMode
    );

    const rx = boxX - 16;
    if (blankMode) {
      drawVerticalBlankLine(ctx, rx, boxY + 8, boxY + boxH - 8, pal.borderStrong);
      drawVerticalBlankLine(ctx, rx - 20, boxY + 8, boxY + boxH - 8, pal.border);
    } else {
      const maxCols = Math.max(1, Math.floor((rx - (x + 12)) / 13));
      drawVerticalColumns(
        ctx,
        `${entry.exampleReading}\n${entry.readingRule}`,
        rx,
        boxY + 4,
        boxH - 8,
        maxCols,
        Math.round(8.6 * ff),
        13,
        SANS_FONT,
        500,
        pal.subInk,
        { stepRatio: 1.1 }
      );
    }
  });
}

function renderKanbunPatternPages(
  b: PdfPageBuilder,
  patterns: KanbunPatternEntry[],
  opts: PdfExportOptions
) {
  if (opts.writingMode === 'vertical') {
    renderKanbunPatternVerticalPages(b, patterns, opts);
    return;
  }
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const cols = opts.layout === 'table' ? 1 : 2;
  const gap = 10;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  let colIdx = 0;
  let rowMaxH = 0;

  patterns.forEach(item => {
    const cardH = opts.showKanbunExamples && !blankMode ? 104 : 76;
    if (colIdx === 0 && b.y + cardH > b.maxY) b.newPage(false);

    const x = marginX + colIdx * (cardW + gap);
    const y = b.y;
    const ctx = b.ctx;

    drawRoundRect(ctx, x, y, cardW, cardH, 5);
    ctx.fillStyle = pal.surface;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let tx = x + 10;
    if (opts.includeCheckboxes) {
      drawCheckbox(ctx, tx, y + 8, 9, pal.borderStrong);
      tx += 14;
    }
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
    ctx.fillText(`#${item.id} · ${item.category}`, tx, y + 8);

    // Kanbun glyph box
    const boxW = Math.min(120, cardW * 0.34);
    drawRoundRect(ctx, x + 10, y + 24, boxW, 38, 4);
    ctx.fillStyle = pal.altRow;
    ctx.fill();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.6;
    ctx.stroke();

    drawKanbunInline(
      ctx,
      item.patternMarkup,
      x + 16,
      y + 30,
      boxW - 10,
      Math.round(13.5 * ff),
      pal,
      opts.hideOkurigana || blankMode
    );

    const rx = x + boxW + 20;
    const rw = cardW - boxW - 30;
    ctx.fillStyle = pal.muted;
    ctx.font = `600 ${Math.round(7.8 * ff)}px ${SANS_FONT}`;
    ctx.fillText('読み方', rx, y + 24);
    if (blankMode) {
      drawBlankLine(ctx, rx, y + 40, rw, pal.borderStrong);
    } else {
      ctx.fillStyle = pal.accent;
      ctx.font = `700 ${Math.round(10 * ff)}px ${SERIF_FONT}`;
      ctx.fillText(item.reading.slice(0, 26), rx, y + 34);
    }

    ctx.fillStyle = pal.muted;
    ctx.font = `600 ${Math.round(7.8 * ff)}px ${SANS_FONT}`;
    ctx.fillText('意味', rx, y + 48);
    if (blankMode) {
      drawBlankLine(ctx, rx, y + 63, rw, pal.borderStrong);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `500 ${Math.round(9 * ff)}px ${SANS_FONT}`;
      ctx.fillText(item.meanings.join('／').slice(0, 26), rx, y + 58);
    }

    if (opts.showKanbunExamples && !blankMode) {
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 73);
      ctx.lineTo(x + cardW - 10, y + 73);
      ctx.stroke();
      ctx.fillStyle = pal.subInk;
      ctx.font = `400 ${Math.round(8.2 * ff)}px ${SANS_FONT}`;
      if (item.exampleReading) {
        ctx.fillText(`例：${item.exampleReading}`.slice(0, 52), x + 10, y + 78);
      }
      if (opts.showKanbunTip && item.tip) {
        ctx.fillStyle = pal.muted;
        ctx.fillText(`要点：${item.tip}`.slice(0, 52), x + 10, y + 90);
      }
    }

    rowMaxH = Math.max(rowMaxH, cardH);
    colIdx++;
    if (colIdx >= cols) {
      colIdx = 0;
      b.y += rowMaxH + gap;
      rowMaxH = 0;
    }
  });
}

function renderKanbunOkijiPages(b: PdfPageBuilder, list: OkijiEntry[], opts: PdfExportOptions) {
  if (opts.writingMode === 'vertical') {
    renderKanbunOkijiVerticalPages(b, list, opts);
    return;
  }
  const { pal, ff, contentW, marginX } = b;
  const blankMode = opts.hideAnswers || opts.layout === 'quiz';
  const rowH = 54;

  const drawHead = () => {
    const ctx = b.ctx;
    ctx.fillStyle = pal.headerBg;
    ctx.fillRect(marginX, b.y, contentW, 24);
    ctx.strokeStyle = pal.borderStrong;
    ctx.strokeRect(marginX, b.y, contentW, 24);
    ctx.fillStyle = pal.headerText;
    ctx.font = `700 ${Math.round(9.2 * ff)}px ${SANS_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText('置き字', marginX + 12, b.y + 12);
    ctx.fillText('働き・訓読ルール', marginX + 74, b.y + 12);
    ctx.fillText('例文（訓点）', marginX + contentW * 0.4, b.y + 12);
    ctx.fillText(blankMode ? '書き下し・訳（記入欄）' : '書き下し・訳・識別', marginX + contentW * 0.62, b.y + 12);
    ctx.textBaseline = 'top';
    b.y += 24;
  };

  drawHead();
  list.forEach((entry, idx) => {
    b.ensureSpace(rowH, drawHead);
    const ctx = b.ctx;
    const y = b.y;
    ctx.fillStyle = idx % 2 === 1 ? pal.altRow : pal.surface;
    ctx.fillRect(marginX, y, contentW, rowH);
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 0.7;
    ctx.strokeRect(marginX, y, contentW, rowH);

    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(18 * ff)}px ${SERIF_FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(entry.kanji.replace('（参考）', ''), marginX + 34, y + 10);
    ctx.fillStyle = pal.muted;
    ctx.font = `500 ${Math.round(7.8 * ff)}px ${SANS_FONT}`;
    ctx.fillText(entry.roleBadge, marginX + 34, y + 34);
    ctx.textAlign = 'left';

    const rw = contentW * 0.4 - 84;
    if (blankMode) {
      drawBlankLine(ctx, marginX + 74, y + 30, rw, pal.borderStrong);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `400 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
      wrapText(ctx, entry.readingRule, rw, 3).forEach((ln, li) => {
        ctx.fillText(ln, marginX + 74, y + 8 + li * 12);
      });
    }

    drawKanbunInline(
      ctx,
      entry.exampleMarkup,
      marginX + contentW * 0.4,
      y + 14,
      contentW * 0.21,
      Math.round(12.5 * ff),
      pal,
      opts.hideOkurigana || blankMode
    );

    const ax = marginX + contentW * 0.62;
    const aw = contentW * 0.38 - 10;
    if (blankMode) {
      drawBlankLine(ctx, ax, y + 20, aw, pal.borderStrong);
      drawBlankLine(ctx, ax, y + 38, aw, pal.borderStrong);
    } else {
      ctx.fillStyle = pal.ink;
      ctx.font = `700 ${Math.round(9 * ff)}px ${SERIF_FONT}`;
      ctx.fillText(entry.exampleReading.slice(0, 28), ax, y + 7);
      ctx.fillStyle = pal.subInk;
      ctx.font = `400 ${Math.round(8.5 * ff)}px ${SANS_FONT}`;
      ctx.fillText(entry.translation.slice(0, 32), ax, y + 21);
      ctx.fillStyle = pal.muted;
      ctx.font = `400 ${Math.round(7.8 * ff)}px ${SANS_FONT}`;
      ctx.fillText(`識別：${entry.cautionNote}`.slice(0, 34), ax, y + 35);
    }

    b.y += rowH;
  });
}

/* =========================== ANSWER KEY PAGE =========================== */

function renderAnswerKeyPages(
  b: PdfPageBuilder,
  opts: PdfExportOptions,
  dataset: PdfDataset
): number {
  b.newPage(false, `${opts.customTitle.trim() || '学習シート'} — 解答一覧`);
  const startPage = b.canvases.length;
  const { pal, ff, contentW, marginX } = b;

  const cols = 2;
  const gap = 14;
  const colW = (contentW - gap) / cols;

  let pairs: Array<{ label: string; answer: string }> = [];
  if (opts.kind === 'wordbook' && dataset.words) {
    pairs = dataset.words.map(w => ({
      label: `No.${w.id} ${w.word}`,
      answer: getWordMeaningText(w),
    }));
  } else if (opts.kind === 'hyakunin' && dataset.poems) {
    pairs = dataset.poems.map(p => ({
      label: `第${p.id}首（${p.author}）`,
      answer: `${p.shimoNoKu} ／ ${p.modernTranslation}`,
    }));
  } else if (opts.kind === 'jodoshi' && dataset.jodoshi) {
    pairs = dataset.jodoshi.map(e => ({
      label: `No.${e.id} ${e.word}`,
      answer: e.meanings.map(m => m.label).join('・'),
    }));
  } else if (opts.kind === 'kanbun') {
    if (opts.kanbunSection === 'okiji' && dataset.okiji) {
      pairs = dataset.okiji.map(o => ({
        label: `「${o.kanji}」`,
        answer: `${o.exampleReading} — ${o.translation}`,
      }));
    } else if (dataset.patterns) {
      pairs = dataset.patterns.map(p => ({
        label: `#${p.id} ${p.category}`,
        answer: `${p.reading} ／ ${p.meanings.join('・')}`,
      }));
    }
  }

  let col = 0;
  let yCursor = b.y;
  pairs.forEach(pair => {
    const lineH = Math.round(16 * ff);
    if (yCursor + lineH + 4 > b.maxY) {
      if (col === 0) {
        col = 1;
        yCursor = b.y;
      } else {
        b.newPage(false, `${opts.customTitle.trim() || '学習シート'} — 解答一覧（続き）`);
        col = 0;
        yCursor = b.y;
      }
    }
    const x = marginX + col * (colW + gap);
    const ctx = b.ctx;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(8.8 * ff)}px ${SANS_FONT}`;
    ctx.fillText(pair.label, x, yCursor);
    const lw = Math.min(colW * 0.42, ctx.measureText(pair.label).width + 8);
    ctx.fillStyle = pal.ink;
    ctx.font = `500 ${Math.round(8.5 * ff)}px ${SANS_FONT}`;
    ctx.fillText(pair.answer.slice(0, Math.floor((colW - lw) / (7.5 * ff))), x + lw, yCursor);
    yCursor += lineH;
  });

  return startPage;
}

/* =========================== PUBLIC API =========================== */

export function buildPdfCanvases(
  options: PdfExportOptions,
  dataset: PdfDataset
): RenderedPdfResult {
  const t0 = performance.now();

  let itemCountLabel = '0件';
  if (options.kind === 'wordbook') itemCountLabel = `${dataset.words?.length || 0}語`;
  else if (options.kind === 'hyakunin') itemCountLabel = `${dataset.poems?.length || 0}首`;
  else if (options.kind === 'jodoshi') itemCountLabel = `${dataset.jodoshi?.length || 0}語`;
  else if (options.kanbunSection === 'okiji') itemCountLabel = `${dataset.okiji?.length || 0}字`;
  else itemCountLabel = `${dataset.patterns?.length || 0}句法`;

  const builder = new PdfPageBuilder(options, dataset.scopeLabel, itemCountLabel);

  if (options.kind === 'wordbook' && dataset.words) {
    renderWordbookPages(builder, dataset.words, options);
  } else if (options.kind === 'hyakunin' && dataset.poems) {
    renderHyakuninPages(builder, dataset.poems, options);
  } else if (options.kind === 'jodoshi' && dataset.jodoshi) {
    renderJodoshiPages(builder, dataset.jodoshi, options);
  } else if (options.kind === 'kanbun') {
    if (options.kanbunSection === 'okiji' && dataset.okiji) {
      renderKanbunOkijiPages(builder, dataset.okiji, options);
    } else if (dataset.patterns) {
      renderKanbunPatternPages(builder, dataset.patterns, options);
    }
  }

  let answerKeyStartPage: number | null = null;
  if (options.includeAnswerKey) {
    answerKeyStartPage = renderAnswerKeyPages(builder, options, dataset);
  }

  builder.finalizeFooters();
  const elapsedMs = Math.max(1, Math.round(performance.now() - t0));
  return {
    canvases: builder.canvases,
    pageCount: builder.canvases.length,
    answerKeyStartPage,
    elapsedMs,
    paperMm: getPaperDimensionsMm(options.paperSize, options.orientation),
  };
}

export async function exportCanvasesToPdfBlob(
  rendered: RenderedPdfResult,
  options: PdfExportOptions,
  onProgress?: (current: number, total: number) => void
): Promise<{ blob: Blob; sizeBytes: number; elapsedMs: number; fileName: string }> {
  const t0 = performance.now();
  const { jpegQ } = getScaleAndQuality(options.quality);
  const { w, h } = rendered.paperMm;
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: [w, h],
    compress: true,
  });

  const total = rendered.canvases.length;
  for (let i = 0; i < total; i++) {
    if (i > 0) doc.addPage([w, h], options.orientation);
    const dataUrl = rendered.canvases[i].toDataURL('image/jpeg', jpegQ);
    doc.addImage(dataUrl, 'JPEG', 0, 0, w, h, undefined, 'FAST');
    onProgress?.(i + 1, total);
    // Yield occasionally on very large exports so UI progress stays smooth
    if (total > 8 && i % 4 === 3) {
      await new Promise(resolve => window.setTimeout(resolve, 0));
    }
  }

  const rawName = (options.fileName || getDefaultPdfTitle(options.kind, options.kanbunSection, options.hideAnswers))
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_');
  const fileName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
  const blob = doc.output('blob');

  return {
    blob,
    sizeBytes: blob.size,
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    fileName,
  };
}

export function triggerPdfBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
