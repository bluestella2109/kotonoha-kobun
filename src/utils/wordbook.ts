import { recordMemoryReview } from './forgettingCurve';
import { markWordDiscovered } from './codex';

const BOOKMARKS_STORAGE_KEY = 'kobuntimer_word_bookmarks_v1';
const MASTERED_STORAGE_KEY = 'kobuntimer_word_mastered_v1';

export function getWordBookmarks(): Set<number> {
  try {
    const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    if (raw) {
      const parsed: number[] = JSON.parse(raw);
      const rawMastered = localStorage.getItem(MASTERED_STORAGE_KEY);
      const masteredSet = rawMastered ? new Set<number>(JSON.parse(rawMastered)) : null;
      if (masteredSet && masteredSet.size > 0) {
        return new Set(parsed.filter(id => !masteredSet.has(id)));
      }
      return new Set(parsed);
    }
  } catch (e) {
    console.warn('Failed to load bookmarks', e);
  }
  return new Set();
}

export function saveWordBookmarks(set: Set<number>): void {
  try {
    localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save bookmarks', e);
  }
}

export function getMasteredWords(): Set<number> {
  try {
    const raw = localStorage.getItem(MASTERED_STORAGE_KEY);
    if (raw) {
      const parsed: number[] = JSON.parse(raw);
      return new Set(parsed);
    }
  } catch (e) {
    console.warn('Failed to load mastered words', e);
  }
  return new Set();
}

export function saveMasteredWords(set: Set<number>): void {
  try {
    localStorage.setItem(MASTERED_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.warn('Failed to save mastered words', e);
  }
}

/**
 * 要復習をトグルする。
 * 要復習と習得済みは排他的（どちらか一方のみ選択可能）なため、
 * 要復習を有効にする際は習得済みから自動的に除外する。
 */
export function toggleWordBookmark(id: number): boolean {
  const bookmarks = getWordBookmarks();
  const mastered = getMasteredWords();
  let newState = false;

  if (bookmarks.has(id)) {
    bookmarks.delete(id);
    newState = false;
  } else {
    bookmarks.add(id);
    if (mastered.has(id)) {
      mastered.delete(id);
      saveMasteredWords(mastered);
    }
    newState = true;
    recordMemoryReview(id, 'miss');
    markWordDiscovered(id);
  }

  saveWordBookmarks(bookmarks);
  return newState;
}

/**
 * 習得済みをトグルする。
 * 要復習と習得済みは排他的（どちらか一方のみ選択可能）なため、
 * 習得済みを有効にする際は要復習から自動的に除外する。
 */
export function toggleWordMastered(id: number): boolean {
  const mastered = getMasteredWords();
  const bookmarks = getWordBookmarks();
  let newState = false;

  if (mastered.has(id)) {
    mastered.delete(id);
    newState = false;
  } else {
    mastered.add(id);
    if (bookmarks.has(id)) {
      bookmarks.delete(id);
      saveWordBookmarks(bookmarks);
    }
    newState = true;
    recordMemoryReview(id, 'hit');
    markWordDiscovered(id);
  }

  saveMasteredWords(mastered);
  return newState;
}

export function clearWordbookData(): void {
  localStorage.removeItem(BOOKMARKS_STORAGE_KEY);
  localStorage.removeItem(MASTERED_STORAGE_KEY);
}
