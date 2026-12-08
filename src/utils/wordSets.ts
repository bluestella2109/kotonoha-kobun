import { WordItem } from '../types';

export type SavedWordSetKind = 'range' | 'ids';

export interface SavedWordSet {
  id: string;
  name: string;
  kind: SavedWordSetKind;
  rangeStart: number;
  rangeEnd: number;
  wordIds?: number[];
  createdAt: number;
  updatedAt: number;
}

const WORD_SETS_STORAGE_KEY = 'kobuntimer_custom_word_sets_v1';
export const WORD_SETS_UPDATED_EVENT = 'kobuntimer:wordsets-updated';

function emitWordSetsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WORD_SETS_UPDATED_EVENT));
  }
}

function normalizeWordIds(ids: number[] | undefined): number[] | undefined {
  if (!Array.isArray(ids) || ids.length === 0) return undefined;
  const unique = Array.from(
    new Set(ids.map(n => Math.floor(Number(n))).filter(n => Number.isFinite(n) && n > 0))
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique : undefined;
}

export function getSavedWordSets(): SavedWordSet[] {
  try {
    const raw = localStorage.getItem(WORD_SETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedWordSet => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string'))
      .map(item => ({
        id: item.id,
        name: item.name.trim() || '無題の単語セット',
        kind: (item.kind === 'ids' && Array.isArray(item.wordIds) && item.wordIds.length > 0 ? 'ids' : 'range') as SavedWordSetKind,
        rangeStart: Math.max(1, Number(item.rangeStart) || 1),
        rangeEnd: Math.max(Math.max(1, Number(item.rangeStart) || 1), Number(item.rangeEnd) || 1),
        wordIds: normalizeWordIds(item.wordIds),
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Number(item.createdAt) || Date.now(),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function persistWordSets(sets: SavedWordSet[]) {
  try {
    localStorage.setItem(WORD_SETS_STORAGE_KEY, JSON.stringify(sets));
  } catch (err) {
    console.warn('Failed to save custom word sets:', err);
  }
  emitWordSetsUpdated();
}

export function createWordSet(params: {
  name: string;
  kind: SavedWordSetKind;
  rangeStart: number;
  rangeEnd: number;
  wordIds?: number[];
}): SavedWordSet {
  const existing = getSavedWordSets();
  const cleanIds = normalizeWordIds(params.wordIds);
  const start =
    params.kind === 'ids' && cleanIds && cleanIds.length > 0
      ? cleanIds[0]
      : Math.max(1, Math.floor(params.rangeStart));
  const end =
    params.kind === 'ids' && cleanIds && cleanIds.length > 0
      ? cleanIds[cleanIds.length - 1]
      : Math.max(start, Math.floor(params.rangeEnd));
  const now = Date.now();
  const nextItem: SavedWordSet = {
    id: `wset_${now}_${Math.random().toString(36).slice(2, 8)}`,
    name: params.name.trim() || `単語セット ${existing.length + 1}`,
    kind: params.kind === 'ids' && cleanIds ? 'ids' : 'range',
    rangeStart: start,
    rangeEnd: end,
    ...(params.kind === 'ids' && cleanIds ? { wordIds: cleanIds } : {}),
    createdAt: now,
    updatedAt: now,
  };
  persistWordSets([nextItem, ...existing]);
  return nextItem;
}

export function updateWordSet(
  id: string,
  patch: Partial<Pick<SavedWordSet, 'name' | 'kind' | 'rangeStart' | 'rangeEnd' | 'wordIds'>>
): SavedWordSet[] {
  const existing = getSavedWordSets();
  const now = Date.now();
  const updated = existing.map(item => {
    if (item.id !== id) return item;
    const nextKind = patch.kind ?? item.kind;
    const nextIds = patch.wordIds !== undefined ? normalizeWordIds(patch.wordIds) : item.wordIds;
    const start = Math.max(1, Math.floor(patch.rangeStart ?? item.rangeStart));
    const end = Math.max(start, Math.floor(patch.rangeEnd ?? item.rangeEnd));
    return {
      ...item,
      name: patch.name !== undefined ? patch.name.trim() || item.name : item.name,
      kind: (nextKind === 'ids' && nextIds && nextIds.length > 0 ? 'ids' : 'range') as SavedWordSetKind,
      rangeStart: start,
      rangeEnd: end,
      wordIds: nextKind === 'ids' ? nextIds : undefined,
      updatedAt: now,
    };
  });
  persistWordSets(updated);
  return updated;
}

export function deleteWordSet(id: string): SavedWordSet[] {
  const existing = getSavedWordSets();
  const filtered = existing.filter(item => item.id !== id);
  persistWordSets(filtered);
  return filtered;
}

export function resolveWordSetWords(set: SavedWordSet, allWords: WordItem[]): WordItem[] {
  if (set.kind === 'ids' && set.wordIds && set.wordIds.length > 0) {
    const idSet = new Set(set.wordIds);
    return allWords.filter(w => idSet.has(w.id));
  }
  return allWords.filter(w => w.id >= set.rangeStart && w.id <= set.rangeEnd);
}

export function formatWordSetSummary(set: SavedWordSet, allWords: WordItem[]): string {
  const matched = resolveWordSetWords(set, allWords).length;
  if (set.kind === 'ids' && set.wordIds && set.wordIds.length > 0) {
    return `指定 ${set.wordIds.length}語（収録${matched}語）`;
  }
  return `No.${set.rangeStart}〜${set.rangeEnd}（${matched}語）`;
}
