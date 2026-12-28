import { WordItem } from '../types';
import { JodoshiEntry } from '../data/jodoshiData';
import { HyakuninPoem } from '../data/hyakuninIsshuData';
import { KanbunPatternEntry, OkijiEntry } from '../data/kanbunData';
import { getGamificationStats, recordWordHit, recordWordMiss } from './gamification';
import {
  loadJodoshiProgress,
  toggleJodoshiReview,
} from '../data/jodoshiData';
import { formatMeaningsPlain, parseMeaningEntries, stripMeaningMarkers } from './meaning';

export type MistakeSubject = 'wordbook' | 'jodoshi' | 'hyakunin' | 'kanbun';

export interface StoredSubjectMistake {
  key: string; // e.g. "hyakunin:12" or "kanbun:p:5" or "kanbun:o:3"
  subject: 'hyakunin' | 'kanbun';
  itemId: number;
  subType?: 'pattern' | 'okiji';
  missCount: number;
  lastMissedAt: number;
}

export interface UnifiedMistakeItem {
  key: string;
  subject: MistakeSubject;
  itemId: number;
  subType?: 'pattern' | 'okiji';
  prompt: string;
  promptSub?: string;
  answer: string;
  explanation?: string;
  missCount: number;
  lastMissedAt?: number;
}

const EXTRA_MISTAKES_KEY = 'kobuntimer_mistake_notebook_v1';
export const MISTAKE_NOTEBOOK_UPDATED_EVENT = 'kobuntimer:mistake-updated';

function emitMistakeUpdated() {
  window.dispatchEvent(new CustomEvent(MISTAKE_NOTEBOOK_UPDATED_EVENT));
}

function loadExtraMistakes(): Record<string, StoredSubjectMistake> {
  try {
    const raw = localStorage.getItem(EXTRA_MISTAKES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveExtraMistakes(map: Record<string, StoredSubjectMistake>) {
  try {
    localStorage.setItem(EXTRA_MISTAKES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function recordSubjectMistake(
  subject: MistakeSubject,
  itemId: number,
  subType?: 'pattern' | 'okiji'
) {
  if (subject === 'wordbook') {
    recordWordMiss(itemId);
    emitMistakeUpdated();
    return;
  }
  if (subject === 'jodoshi') {
    const p = loadJodoshiProgress();
    if (!p.reviewIds.includes(itemId)) {
      toggleJodoshiReview(itemId);
    }
    emitMistakeUpdated();
    return;
  }
  const map = loadExtraMistakes();
  const key = subject === 'kanbun' ? `kanbun:${subType || 'pattern'}:${itemId}` : `hyakunin:${itemId}`;
  const prev = map[key];
  map[key] = {
    key,
    subject,
    itemId,
    subType,
    missCount: (prev?.missCount || 0) + 1,
    lastMissedAt: Date.now(),
  };
  saveExtraMistakes(map);
  emitMistakeUpdated();
}

export function resolveSubjectMistake(
  subject: MistakeSubject,
  itemId: number,
  subType?: 'pattern' | 'okiji'
) {
  if (subject === 'wordbook') {
    recordWordHit(itemId);
    emitMistakeUpdated();
    return;
  }
  if (subject === 'jodoshi') {
    const p = loadJodoshiProgress();
    if (p.reviewIds.includes(itemId)) {
      toggleJodoshiReview(itemId);
    }
    emitMistakeUpdated();
    return;
  }
  const map = loadExtraMistakes();
  const key = subject === 'kanbun' ? `kanbun:${subType || 'pattern'}:${itemId}` : `hyakunin:${itemId}`;
  if (map[key]) {
    delete map[key];
    saveExtraMistakes(map);
    emitMistakeUpdated();
  }
}

export function getMistakeCounts(): {
  total: number;
  wordbook: number;
  jodoshi: number;
  hyakunin: number;
  kanbun: number;
} {
  const stats = getGamificationStats();
  const wordbook = Object.keys(stats.wordMissCounts).length;
  const jodoshi = loadJodoshiProgress().reviewIds.length;
  const extra = Object.values(loadExtraMistakes());
  let hyakunin = 0;
  let kanbun = 0;
  for (const m of extra) {
    if (m.subject === 'hyakunin') hyakunin++;
    else if (m.subject === 'kanbun') kanbun++;
  }
  return {
    total: wordbook + jodoshi + hyakunin + kanbun,
    wordbook,
    jodoshi,
    hyakunin,
    kanbun,
  };
}

function getWordMeaningPlain(w: WordItem): string {
  const entries =
    w.meanings && w.meanings.length > 0 ? w.meanings : parseMeaningEntries(w.meaning || '');
  return formatMeaningsPlain(entries) || stripMeaningMarkers(w.meaning || '') || '—';
}

export function buildUnifiedMistakeList(params: {
  words: WordItem[];
  jodoshiEntries: JodoshiEntry[];
  hyakuninPoems: HyakuninPoem[];
  kanbunPatterns: KanbunPatternEntry[];
  okijiList: OkijiEntry[];
}): UnifiedMistakeItem[] {
  const list: UnifiedMistakeItem[] = [];
  const stats = getGamificationStats();
  const wordMap = new Map(params.words.map(w => [w.id, w]));

  for (const [idStr, count] of Object.entries(stats.wordMissCounts)) {
    const id = Number(idStr);
    const w = wordMap.get(id);
    if (!w) continue;
    list.push({
      key: `wordbook:${id}`,
      subject: 'wordbook',
      itemId: id,
      prompt: w.word,
      promptSub: [w.kanji ? `（${w.kanji}）` : '', w.partOfSpeech].filter(Boolean).join(' · '),
      answer: getWordMeaningPlain(w),
      explanation: w.notes || undefined,
      missCount: count,
    });
  }

  const jodoshiProg = loadJodoshiProgress();
  const jodoshiMap = new Map(params.jodoshiEntries.map(e => [e.id, e]));
  for (const id of jodoshiProg.reviewIds) {
    const e = jodoshiMap.get(id);
    if (!e) continue;
    list.push({
      key: `jodoshi:${id}`,
      subject: 'jodoshi',
      itemId: id,
      prompt: e.word,
      promptSub: `${e.connectionGroup}接続 · ${e.conjugationType}`,
      answer: e.meanings.map(m => m.label).join('・'),
      explanation: e.mnemonic || e.identificationTip || undefined,
      missCount: 1,
    });
  }

  const extra = Object.values(loadExtraMistakes());
  const poemMap = new Map(params.hyakuninPoems.map(p => [p.id, p]));
  const patternMap = new Map(params.kanbunPatterns.map(p => [p.id, p]));
  const okijiMap = new Map(params.okijiList.map(o => [o.id, o]));

  for (const m of extra) {
    if (m.subject === 'hyakunin') {
      const p = poemMap.get(m.itemId);
      if (!p) continue;
      list.push({
        key: m.key,
        subject: 'hyakunin',
        itemId: p.id,
        prompt: p.kamiNoKu,
        promptSub: `第${p.id}首 · ${p.author}（決まり字：${p.kimariji}）`,
        answer: p.shimoNoKu,
        explanation: p.modernTranslation,
        missCount: m.missCount,
        lastMissedAt: m.lastMissedAt,
      });
    } else if (m.subject === 'kanbun') {
      if (m.subType === 'okiji') {
        const o = okijiMap.get(m.itemId);
        if (!o) continue;
        list.push({
          key: m.key,
          subject: 'kanbun',
          itemId: o.id,
          subType: 'okiji',
          prompt: `置き字「${o.kanji.replace('（参考）', '')}」`,
          promptSub: o.roleBadge,
          answer: o.readingRule,
          explanation: `${o.exampleReading} — ${o.translation}`,
          missCount: m.missCount,
          lastMissedAt: m.lastMissedAt,
        });
      } else {
        const pat = patternMap.get(m.itemId);
        if (!pat) continue;
        list.push({
          key: m.key,
          subject: 'kanbun',
          itemId: pat.id,
          subType: 'pattern',
          prompt: pat.titlePlain,
          promptSub: pat.category,
          answer: `${pat.reading}（${pat.meanings.join('・')}）`,
          explanation: pat.tip || pat.exampleReading || undefined,
          missCount: m.missCount,
          lastMissedAt: m.lastMissedAt,
        });
      }
    }
  }

  return list.sort((a, b) => b.missCount - a.missCount || (b.lastMissedAt || 0) - (a.lastMissedAt || 0));
}
