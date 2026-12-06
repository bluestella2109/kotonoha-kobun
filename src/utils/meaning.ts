import { MeaningEntry, RelatedWordEntry } from '../types';

export const CIRCLED_NUMBERS = [
  '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
];

export function getCircledNumber(index: number): string {
  if (index >= 0 && index < CIRCLED_NUMBERS.length) {
    return CIRCLED_NUMBERS[index];
  }
  return `(${index + 1})`;
}

const CIRCLED_SPLIT_REGEX = /(?=\*{0,2}[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳])/;
const LEADING_CIRCLED_REGEX = /^\s*(\*{0,2})\s*[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]\s*/;

function stripBoldWrapper(raw: string): { clean: string; isBold: boolean } {
  let s = raw.trim();
  let isBold = false;

  if (s.startsWith('**') && s.endsWith('**') && s.length >= 4) {
    isBold = true;
    s = s.slice(2, -2).trim();
  }

  const leadingMatch = s.match(LEADING_CIRCLED_REGEX);
  if (leadingMatch) {
    if (leadingMatch[1] === '**') {
      isBold = true;
    }
    s = s.slice(leadingMatch[0].length).trim();
  }

  if (s.startsWith('**') && s.endsWith('**') && s.length >= 4) {
    isBold = true;
    s = s.slice(2, -2).trim();
  }
  if (s.endsWith('**')) {
    isBold = true;
    s = s.slice(0, -2).trim();
  }
  if (s.startsWith('**')) {
    isBold = true;
    s = s.slice(2).trim();
  }

  return { clean: s, isBold };
}

/**
 * 生の意味テキスト（例: "①趣深い **②おもしろい**" または改行区切り）を
 * 番号付き MeaningEntry 配列へ解析する
 */
export function parseMeaningEntries(rawText?: string): MeaningEntry[] {
  const trimmed = (rawText || '').trim();
  if (!trimmed || trimmed === '（意味未入力）') {
    return [];
  }

  // First normalize newlines as potential separators if circled numbers aren't present
  const hasCircled = /[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/.test(trimmed);
  const chunks = hasCircled
    ? trimmed
        .replace(/\r\n/g, '\n')
        .split(/\n+/)
        .flatMap(line => line.split(CIRCLED_SPLIT_REGEX))
    : trimmed.replace(/\r\n/g, '\n').split(/\n+/);

  const entries: MeaningEntry[] = [];
  for (const chunk of chunks) {
    const { clean, isBold } = stripBoldWrapper(chunk);
    if (clean) {
      entries.push({ text: clean, isBold });
    }
  }

  if (entries.length === 0 && trimmed) {
    entries.push({ text: trimmed, isBold: false });
  }

  return entries;
}

/**
 * MeaningEntry配列をスプレッドシート保存用文字列（太字は **①...** で保持）へ変換
 */
export function serializeMeaningEntries(entries: MeaningEntry[]): string {
  const valid = entries.filter(e => e.text.trim().length > 0);
  if (valid.length === 0) return '';

  return valid
    .map((entry, idx) => {
      const prefix = getCircledNumber(idx);
      const body = `${prefix}${entry.text.trim()}`;
      return entry.isBold ? `**${body}**` : body;
    })
    .join('　');
}

/**
 * 検索・読み上げ確認用のプレーン表記（** なし、丸付き番号あり）
 */
export function formatMeaningsPlain(entries: MeaningEntry[]): string {
  const valid = entries.filter(e => e.text.trim().length > 0);
  if (valid.length === 0) return '';
  return valid
    .map((entry, idx) => `${getCircledNumber(idx)}${entry.text.trim()}`)
    .join('　');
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

  // JSON fallback if someone stored JSON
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
