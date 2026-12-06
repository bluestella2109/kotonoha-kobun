import { MeaningEntry, RelatedWordEntry } from '../types';

export const CIRCLED_NUMBERS = [
  '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
];

const LOCAL_BOLD_STORAGE_KEY = 'kobuntimer_meaning_bold_v2';
const LEGACY_BOLD_STORAGE_KEY = 'kobuntimer_meaning_bold_v1';

export function getCircledNumber(index: number): string {
  if (index >= 0 && index < CIRCLED_NUMBERS.length) {
    return CIRCLED_NUMBERS[index];
  }
  return `(${index + 1})`;
}

const CIRCLED_SPLIT_REGEX = /(?=\*{0,2}[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳])/;
const LEADING_CIRCLED_REGEX = /^\s*(\*{0,2})\s*[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]\s*/;

export function stripMeaningMarkers(raw: string): string {
  return (raw || '')
    .replace(/\*\*/g, '')
    .replace(/\s*\/\s*/g, '　')
    .replace(/^\/+|\/+$/g, '')
    .trim();
}

function stripBoldWrapper(raw: string): { clean: string; isBold: boolean } {
  let s = raw.trim();
  s = s.replace(/^\/+\s*/, '').replace(/\s*\/+$/, '').trim();
  let isBold = /\*\*/.test(s);

  const leadingMatch = s.match(LEADING_CIRCLED_REGEX);
  if (leadingMatch) {
    if (leadingMatch[1] === '**') {
      isBold = true;
    }
    s = s.slice(leadingMatch[0].length).trim();
  }

  // Strip ALL literal '**' and '/' so markers never leak into UI display text
  s = s.replace(/\*\*/g, '').replace(/\//g, '').trim();

  return { clean: s, isBold };
}

// 生の意味テキスト（例: "①好む。/**②風流を好む。風流好みだ。**/③色事を好む。色好みだ。"）を
// 番号付き MeaningEntry 配列へ解析し、'**' と '/' を意味本文から完全に除去する
export function parseMeaningEntries(rawText?: string): MeaningEntry[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed || trimmed === '（意味未入力）') {
    return [];
  }

  const normalizedLines = trimmed.replace(/\r\n/g, '\n').split(/\n+/);
  const chunks: string[] = [];

  for (const line of normalizedLines) {
    // Split on '/' delimiter AND circled numbers
    const slashParts = line.split(/\s*\/\s*/);
    for (const part of slashParts) {
      if (/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/.test(part)) {
        chunks.push(...part.split(CIRCLED_SPLIT_REGEX));
      } else if (part.trim()) {
        chunks.push(part);
      }
    }
  }

  const entries: MeaningEntry[] = [];
  for (const chunk of chunks) {
    const { clean, isBold } = stripBoldWrapper(chunk);
    if (clean) {
      entries.push({ text: clean, isBold });
    }
  }

  if (entries.length === 0 && trimmed) {
    const fallbackClean = stripMeaningMarkers(trimmed);
    if (fallbackClean) {
      entries.push({ text: fallbackClean, isBold: /\*\*/.test(trimmed) });
    }
  }

  return entries;
}

// MeaningEntry配列をスプレッドシート保存用文字列へ変換
// 形式例: "①好む。/**②風流を好む。風流好みだ。**/③色事を好む。色好みだ。"
export function serializeMeaningEntries(entries: MeaningEntry[]): string {
  const valid = entries
    .map(e => ({
      ...e,
      text: e.text.replace(/\*\*/g, '').replace(/\//g, '・').trim(),
    }))
    .filter(e => e.text.length > 0);

  if (valid.length === 0) return '';

  return valid
    .map((entry, idx) => {
      const body = `${getCircledNumber(idx)}${entry.text}`;
      return entry.isBold ? `**${body}**` : body;
    })
    .join('/');
}

/**
 * サイト上の画面一覧・検索・読み上げ確認用クリーン表記（'/' と '**' を表示しない）
 */
export function formatMeaningsPlain(entries: MeaningEntry[]): string {
  const valid = entries
    .map(e => ({
      ...e,
      text: e.text.replace(/\*\*/g, '').replace(/\//g, '').trim(),
    }))
    .filter(e => e.text.length > 0);

  if (valid.length === 0) return '';

  return valid
    .map((entry, idx) => `${getCircledNumber(idx)}${entry.text}`)
    .join('　');
}

/**
 * 太字チェック状態のローカル補助保存
 */
export function getLocalBoldMap(): Record<number, boolean[]> {
  try {
    localStorage.removeItem(LEGACY_BOLD_STORAGE_KEY);
    const raw = localStorage.getItem(LOCAL_BOLD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveLocalBoldFlags(wordId: number, entries: MeaningEntry[]): void {
  if (!Number.isFinite(wordId) || wordId <= 0) return;
  try {
    localStorage.removeItem(LEGACY_BOLD_STORAGE_KEY);
    const current = getLocalBoldMap();
    const flags = entries.map(e => Boolean(e.isBold));
    if (flags.some(Boolean)) {
      current[wordId] = flags;
    } else {
      delete current[wordId];
    }
    localStorage.setItem(LOCAL_BOLD_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

export function mergeLocalBoldFlags(wordId: number, entries: MeaningEntry[]): MeaningEntry[] {
  if (!entries || entries.length === 0) return entries;
  // If spreadsheet/GAS data already contains explicit ** markers, trust sheet as source of truth
  if (entries.some(e => e.isBold)) {
    return entries;
  }
  const map = getLocalBoldMap();
  const flags = map[wordId];
  if (!Array.isArray(flags)) return entries;
  return entries.map((entry, idx) => ({
    ...entry,
    isBold: Boolean(entry.isBold || flags[idx]),
  }));
}

/**
 * 派生語・同音異義語などの追加枠をスプレッドシート1セル（H列）用に読みやすくシリアライズ
 */
export function serializeRelatedForms(forms: RelatedWordEntry[]): string {
  const valid = (forms || []).filter(f => f.word.trim().length > 0);
  if (valid.length === 0) return '';

  return valid
    .map(f => {
      const rel = (f.relationType || '派生語').trim();
      const head = f.kanji.trim() ? `${f.word.trim()}（${f.kanji.trim()}）` : f.word.trim();
      const pos = (f.partOfSpeech || '').trim();
      const conj = (f.conjugation || '').trim();
      const meanStr = serializeMeaningEntries(f.meanings || []);
      const notes = (f.notes || '').trim();
      return `【${rel}】${head}｜${pos}｜${conj}｜${meanStr}｜${notes}`;
    })
    .join('\n');
}

/**
 * スプレッドシートH列の「派生語・同音異義語」セルを配列へパース
 */
export function parseRelatedForms(rawCell?: string): RelatedWordEntry[] {
  const trimmed = (rawCell || '').trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map(item => ({
          relationType: String(item.relationType || '派生語'),
          word: String(item.word || ''),
          kanji: String(item.kanji || ''),
          partOfSpeech: String(item.partOfSpeech || ''),
          conjugation: String(item.conjugation || ''),
          meanings: Array.isArray(item.meanings)
            ? item.meanings
            : parseMeaningEntries(String(item.meaning || '')),
          notes: String(item.notes || ''),
        }));
      }
    } catch {
      // fall through to line parser
    }
  }

  const lines = trimmed
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean);

  const results: RelatedWordEntry[] = [];
  for (const line of lines) {
    const match = line.match(/^【([^】]+)】(.*)$/);
    const relationType = match ? match[1].trim() : '関連語';
    const rest = match ? match[2] : line;
    const parts = rest.split('｜');

    const rawHead = (parts[0] || '').trim();
    const headKanjiMatch = rawHead.match(/^(.+?)（([^）]+)）$/);
    const word = headKanjiMatch ? headKanjiMatch[1].trim() : rawHead;
    const kanji = headKanjiMatch ? headKanjiMatch[2].trim() : '';

    const partOfSpeech = (parts[1] || '').trim();
    const conjugation = (parts[2] || '').trim();
    const meanings = parseMeaningEntries(parts[3] || '');
    const notes = parts.slice(4).join('｜').trim();

    if (word) {
      results.push({
        relationType,
        word,
        kanji,
        partOfSpeech,
        conjugation,
        meanings: meanings.length > 0 ? meanings : [{ text: '', isBold: false }],
        notes,
      });
    }
  }

  return results;
}
