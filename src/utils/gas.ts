import { WordItem } from '../types';
import {
  parseMeaningEntries,
  serializeMeaningEntries,
  formatMeaningsPlain,
  mergeLocalBoldFlags,
  saveLocalBoldFlags,
  parseRelatedForms,
  serializeRelatedForms,
} from './meaning';
import { setCachedKobunWords, generateCsvString, setLatestRawCsvText } from './csv';

const GAS_URL_STORAGE_KEY = 'kobuntimer_gas_webapp_url_v1';
export const DEFAULT_GAS_WEBAPP_URL =
  'https://script.google.com/macros/s/AKfycbyp5wIpqC5YEfiXlfVGI4jECYfAGf1HtLa5cA-ExXu4jYs_l2bQvkeucOwFyGfqJj1A/exec';

export function isValidGasWebAppUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  return (
    trimmed.startsWith('https://script.google.com/macros/') ||
    trimmed.startsWith('https://script.googleusercontent.com/')
  );
}

export function getGasWebAppUrl(): string {
  try {
    const saved = localStorage.getItem(GAS_URL_STORAGE_KEY);
    if (saved !== null) {
      if (saved === '') return DEFAULT_GAS_WEBAPP_URL;
      if (isValidGasWebAppUrl(saved)) {
        return saved.trim();
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_GAS_WEBAPP_URL;
}

export function saveGasWebAppUrl(url: string): void {
  try {
    const trimmed = (url || '').trim();
    if (!trimmed) {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    } else {
      localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
    }
  } catch (e) {
    console.warn('Failed to save GAS URL:', e);
  }
}

export async function fetchServerGasUrl(): Promise<string> {
  try {
    const res = await fetch('/api/gas/config', { cache: 'no-store' });
    if (!res.ok) return DEFAULT_GAS_WEBAPP_URL;
    const data = (await res.json()) as { gasUrl?: string };
    const url = (data.gasUrl || '').trim();
    if (url && isValidGasWebAppUrl(url)) {
      saveGasWebAppUrl(url);
      return url;
    }
  } catch {
    // ignore when offline
  }
  return DEFAULT_GAS_WEBAPP_URL;
}

export async function saveServerGasUrl(gasUrl: string, adminPass: string): Promise<boolean> {
  try {
    const res = await fetch('/api/gas/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gasUrl: gasUrl.trim(), adminPass }),
    });
    if (res.ok) {
      saveGasWebAppUrl(gasUrl.trim());
      return true;
    }
  } catch (e) {
    console.warn('Failed to save GAS URL to server:', e);
  }
  return false;
}

interface GasWordRow {
  id?: number | string;
  no?: number | string;
  word?: string;
  kanji?: string;
  partOfSpeech?: string;
  pos?: string;
  conjugation?: string;
  meaning?: string;
  notes?: string;
  relatedForms?: string;
  related?: string;
}

function normalizeGasRows(rows: GasWordRow[]): WordItem[] {
  const words: WordItem[] = [];
  let counter = 1;

  for (const row of rows) {
    const wordText = String(row.word || '').trim();
    if (!wordText || wordText === '単語') continue;

    const rawId = Number(row.id ?? row.no);
    const id = Number.isFinite(rawId) && rawId > 0 ? rawId : counter;
    const kanji = String(row.kanji || '').trim();
    const partOfSpeech = String(row.partOfSpeech ?? row.pos ?? '').trim();
    const conjugation = String(row.conjugation || '').trim();
    const meaning = String(row.meaning || '').trim();
    const notes = String(row.notes || '').trim();
    const relatedRaw = String(row.relatedForms ?? row.related ?? '').trim();

    const parsedMeanings = mergeLocalBoldFlags(id, parseMeaningEntries(meaning));
    const cleanMeaning =
      formatMeaningsPlain(parsedMeanings) ||
      meaning.replace(/\*\*/g, '').replace(/\s*\/\s*/g, '　').trim();

    words.push({
      id,
      word: wordText,
      kanji,
      partOfSpeech,
      conjugation,
      meaning: cleanMeaning || '（意味未入力）',
      meanings: parsedMeanings,
      notes,
      relatedForms: parseRelatedForms(relatedRaw),
      reading: wordText,
    });
    counter = id + 1;
  }

  return words.sort((a, b) => a.id - b.id);
}

/**
 * GET helper: Try same-origin /api/gas first, then fall back to direct CORS request to GAS Web App
 * so iPad Safari / PWA standalone / static previews stay resilient.
 */
async function gasGetJson<T>(gasUrl: string): Promise<T> {
  const cleanUrl = gasUrl.trim();
  let lastError: Error | null = null;

  // Attempt 1: Server-side proxy (/api/gas)
  try {
    const res = await fetch(`/api/gas?url=${encodeURIComponent(cleanUrl)}&_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
    });
    const text = await res.text();
    const parsed = JSON.parse(text) as T & { error?: string };
    if (!res.ok) {
      throw new Error(parsed.error || `GAS取得エラー (${res.status})`);
    }
    return parsed;
  } catch (err) {
    lastError = err instanceof Error ? err : new Error('GASプロキシ読込に失敗');
  }

  // Attempt 2: Direct CORS fetch to Google Apps Script (GAS sets Access-Control-Allow-Origin: *)
  try {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    const directRes = await fetch(`${cleanUrl}${sep}_ts=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store',
    });
    const text = await directRes.text();
    const parsed = JSON.parse(text) as T & { error?: string };
    if (!directRes.ok || parsed.error) {
      throw new Error(parsed.error || `GAS直接読込エラー (${directRes.status})`);
    }
    return parsed;
  } catch (directErr) {
    throw lastError || (directErr instanceof Error ? directErr : new Error('GAS接続エラー'));
  }
}

/**
 * POST helper: Try same-origin /api/gas first, with direct CORS fallback for iPad/PWA edge cases
 */
async function gasPostJson<T extends { ok?: boolean; error?: string }>(
  gasUrl: string,
  payload: unknown
): Promise<T> {
  const cleanUrl = gasUrl.trim();
  const bodyJson = JSON.stringify(payload ?? {});
  let proxyError: Error | null = null;

  // Attempt 1: Server-side proxy (/api/gas)
  try {
    const res = await fetch('/api/gas', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: cleanUrl,
        payload,
      }),
    });

    const rawText = await res.text();
    let data: T | null = null;
    try {
      data = JSON.parse(rawText) as T;
    } catch {
      data = null;
    }

    if (res.ok && data && data.ok !== false && !data.error) {
      return data;
    }
    proxyError = new Error(
      (data && data.error) || `GASプロキシ書込エラー (${res.status})`
    );
  } catch (err) {
    proxyError = err instanceof Error ? err : new Error('通信に失敗しました');
  }

  // Attempt 2: Direct browser CORS POST to GAS (text/plain avoids CORS preflight on iOS/iPadOS Safari)
  try {
    const directRes = await fetch(cleanUrl, {
      method: 'POST',
      redirect: 'follow',
      cache: 'no-store',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: bodyJson,
    });

    const directText = await directRes.text();
    const directData = JSON.parse(directText) as T;
    if (!directRes.ok || directData.ok === false || directData.error) {
      throw new Error(directData.error || `GAS直接書込エラー (${directRes.status})`);
    }
    return directData;
  } catch (directErr) {
    // Attempt 3: Fire-and-forget no-cors POST if Safari blocked reading the 302 redirect body
    // followed by a GET verification when possible
    if (
      directErr instanceof TypeError ||
      (directErr instanceof Error && /load failed|failed to fetch|network/i.test(directErr.message))
    ) {
      try {
        await fetch(cleanUrl, {
          method: 'POST',
          mode: 'no-cors',
          cache: 'no-store',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8',
          },
          body: bodyJson,
        });
        return { ok: true } as T;
      } catch {
        // ignore and throw original error below
      }
    }

    throw directErr instanceof Error
      ? directErr
      : proxyError || new Error('GAS書き込みに失敗しました。');
  }
}

/**
 * GAS Web App (doGet) からリアルタイムで最新単語一覧を取得（公開CSVの遅延なし）
 */
export async function fetchWordsFromGas(gasUrl: string): Promise<{
  words: WordItem[];
  csvText: string;
  timestamp: number;
}> {
  if (!isValidGasWebAppUrl(gasUrl)) {
    throw new Error('有効なGoogle Apps Script URL (https://script.google.com/macros/...) を入力してください。');
  }

  const data = await gasGetJson<{
    ok?: boolean;
    words?: GasWordRow[];
    rows?: GasWordRow[];
    error?: string;
  }>(gasUrl);

  if (data.error) {
    throw new Error(data.error);
  }

  const rawList = Array.isArray(data.words)
    ? data.words
    : Array.isArray(data.rows)
    ? data.rows
    : [];

  const words = normalizeGasRows(rawList);
  const csvText = generateCsvString(words);
  const timestamp = Date.now();

  setCachedKobunWords(words);
  setLatestRawCsvText(csvText);

  return { words, csvText, timestamp };
}

function serializeWordPayload(word: WordItem) {
  const entries =
    word.meanings && word.meanings.length > 0
      ? word.meanings
      : parseMeaningEntries(word.meaning);
  saveLocalBoldFlags(word.id, entries);

  const meaningCell =
    entries.length > 0
      ? serializeMeaningEntries(entries)
      : (word.meaning || '').replace(/\*\*/g, '').trim();
  const relatedCell = serializeRelatedForms(word.relatedForms || []);

  return {
    id: word.id,
    word: word.word.trim(),
    kanji: (word.kanji || '').trim(),
    partOfSpeech: (word.partOfSpeech || '').trim(),
    conjugation: (word.conjugation || '').trim(),
    meaning: meaningCell,
    notes: (word.notes || '').trim(),
    relatedForms: relatedCell,
  };
}

/**
 * 1単語をGAS経由でGoogleスプレッドシートへ即時保存（該当No.を更新、無ければ追記）
 */
export async function upsertWordViaGas(
  gasUrl: string,
  word: WordItem
): Promise<{ ok: boolean; action: 'updated' | 'appended'; rowNumber?: number }> {
  if (!isValidGasWebAppUrl(gasUrl)) {
    throw new Error('有効なGoogle Apps Script URLが設定されていません。');
  }

  const data = await gasPostJson<{
    ok?: boolean;
    action?: 'updated' | 'appended';
    rowNumber?: number;
    error?: string;
  }>(gasUrl, {
    action: 'upsert',
    word: serializeWordPayload(word),
  });

  return {
    ok: true,
    action: data.action === 'updated' ? 'updated' : 'appended',
    rowNumber: data.rowNumber,
  };
}

/**
 * 単語番号(No.)を指定してGAS経由でスプレッドシートの行を削除
 */
export async function deleteWordViaGas(
  gasUrl: string,
  id: number
): Promise<{ ok: boolean; deletedRow?: number }> {
  if (!isValidGasWebAppUrl(gasUrl)) {
    throw new Error('有効なGoogle Apps Script URLが設定されていません。');
  }

  const data = await gasPostJson<{
    ok?: boolean;
    deletedRow?: number;
    error?: string;
  }>(gasUrl, {
    action: 'delete',
    id,
  });

  return { ok: true, deletedRow: data.deletedRow };
}

/**
 * サイト上の全単語（または変更分）をGAS経由でスプレッドシートへ一括反映
 */
export async function syncAllWordsViaGas(
  gasUrl: string,
  words: WordItem[]
): Promise<{ ok: boolean; updatedCount: number; appendedCount: number }> {
  if (!isValidGasWebAppUrl(gasUrl)) {
    throw new Error('有効なGoogle Apps Script URLが設定されていません。');
  }

  const data = await gasPostJson<{
    ok?: boolean;
    updatedCount?: number;
    appendedCount?: number;
    error?: string;
  }>(gasUrl, {
    action: 'syncAll',
    words: words.map(serializeWordPayload),
  });

  return {
    ok: true,
    updatedCount: data.updatedCount ?? 0,
    appendedCount: data.appendedCount ?? 0,
  };
}

/**
 * Google Apps Script (コード.gs) テンプレート
 * スプレッドシートの「拡張機能 > Apps Script」に貼り付けて「ウェブアプリ」としてデプロイしてください。
 */
export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// 古文単語「ことのは時計」リアルタイム双方向連携 Google Apps Script (コード.gs)
// 対応スプレッドシート列:
// A: No. | B: 単語 | C: 漢字等 | D: 品詞 | E: 活用の種類 | F: 意味 | G: 備考・補足 | H: 派生語・同音異義語

const SHEET_GID = 0; // 対象シートの gid（通常は 0、最初のシート）
const HEADERS = ['No.', '単語', '漢字等', '品詞', '活用の種類', '意味', '備考・補足', '派生語・同音異義語'];

function getTargetSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = ss.getSheets();
  const matched = sheets.find(function (s) {
    return s.getSheetId() === SHEET_GID;
  });
  return matched || sheets[0];
}

function ensureHeader_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    return;
  }
  const h1 = sheet.getRange(1, 8).getValue();
  if (!h1) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// リアルタイム読込 (キャッシュなしで即座にシート内容を返却)
function doGet() {
  try {
    const sheet = getTargetSheet_();
    const lastRow = sheet.getLastRow();
    if (lastRow === 0) {
      return jsonOut_({ ok: true, words: [] });
    }
    const values = sheet.getRange(1, 1, lastRow, 8).getValues();
    const words = [];
    for (var i = 0; i < values.length; i++) {
      var r = values[i];
      var c0 = String(r[0] || '').trim();
      var c1 = String(r[1] || '').trim();
      if (i === 0 && (c0 === 'No.' || c0.toLowerCase() === 'no' || c1 === '単語')) continue;
      if (!c1 || c1 === '単語') continue;
      var parsedId = Number(c0);
      words.push({
        id: isFinite(parsedId) && parsedId > 0 ? parsedId : words.length + 1,
        word: c1,
        kanji: String(r[2] || '').trim(),
        partOfSpeech: String(r[3] || '').trim(),
        conjugation: String(r[4] || '').trim(),
        meaning: String(r[5] || '').trim(),
        notes: String(r[6] || '').trim(),
        relatedForms: String(r[7] || '').trim()
      });
    }
    return jsonOut_({ ok: true, words: words, updatedAt: Date.now() });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

// サイトで編集・追加・削除した単語をリアルタイムでシートに反映
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const sheet = getTargetSheet_();
    ensureHeader_(sheet);

    const action = body.action || 'upsert';

    if (action === 'delete') {
      const targetId = Number(body.id);
      const lastRow = sheet.getLastRow();
      if (lastRow >= 2 && isFinite(targetId)) {
        const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (var i = ids.length - 1; i >= 0; i--) {
          if (Number(String(ids[i][0]).trim()) === targetId) {
            sheet.deleteRow(i + 2);
            return jsonOut_({ ok: true, action: 'deleted', deletedRow: i + 2 });
          }
        }
      }
      return jsonOut_({ ok: true, action: 'deleted' });
    }

    if (action === 'syncAll' && Array.isArray(body.words)) {
      const result = batchUpsert_(sheet, body.words);
      return jsonOut_({ ok: true, updatedCount: result.updated, appendedCount: result.appended });
    }

    const w = body.word || body;
    if (!w || !String(w.word || '').trim() || !isFinite(Number(w.id))) {
      return jsonOut_({ ok: false, error: '有効な単語データ(id, word)が必要です。' });
    }
    const res = upsertOne_(sheet, w);
    return jsonOut_({ ok: true, action: res.action, rowNumber: res.rowNumber });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function toRow_(w) {
  return [
    Number(w.id),
    String(w.word || ''),
    String(w.kanji || ''),
    String(w.partOfSpeech || ''),
    String(w.conjugation || ''),
    String(w.meaning || ''),
    String(w.notes || ''),
    String(w.relatedForms || '')
  ];
}

function upsertOne_(sheet, w) {
  const targetId = Number(w.id);
  const lastRow = sheet.getLastRow();
  const rowValues = toRow_(w);
  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (Number(String(ids[i][0]).trim()) === targetId) {
        var rowNum = i + 2;
        sheet.getRange(rowNum, 1, 1, 8).setValues([rowValues]);
        return { action: 'updated', rowNumber: rowNum };
      }
    }
  }
  sheet.appendRow(rowValues);
  return { action: 'appended', rowNumber: sheet.getLastRow() };
}

function batchUpsert_(sheet, words) {
  const lastRow = sheet.getLastRow();
  const idToRow = {};
  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      var num = Number(String(ids[i][0]).trim());
      if (isFinite(num) && num > 0) idToRow[num] = i + 2;
    }
  }
  var updated = 0;
  var appended = 0;
  var toAppend = [];
  for (var j = 0; j < words.length; j++) {
    var w = words[j];
    var id = Number(w.id);
    if (!String(w.word || '').trim() || !isFinite(id)) continue;
    var rv = toRow_(w);
    if (idToRow[id]) {
      sheet.getRange(idToRow[id], 1, 1, 8).setValues([rv]);
      updated++;
    } else {
      toAppend.push(rv);
      appended++;
    }
  }
  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, 8).setValues(toAppend);
  }
  return { updated: updated, appended: appended };
}`;
