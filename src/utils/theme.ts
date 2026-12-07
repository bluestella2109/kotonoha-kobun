import { useState, useEffect, useCallback } from 'react';

export type SeasonThemeId = 'sakura' | 'aoba' | 'momiji' | 'yukiume';
export type ColorMode = 'light' | 'dark';
export type EffectsIntensity = 'lively' | 'calm';

export interface ThemePreferences {
  season: SeasonThemeId;
  colorMode: ColorMode;
  effectsIntensity: EffectsIntensity;
}

export interface SeasonThemeMeta {
  id: SeasonThemeId;
  name: string;
  shortName: string;
  sealChar: string;
  desc: string;
  heroBadge: string;
  heroTitlePrefix: string;
  heroAlt: string;
  accentLight: string;
  accentDark: string;
  secondaryLight: string;
  secondaryDark: string;
  petalColors: string[];
  darkPetalColors: string[];
}

export const SEASON_THEMES: Record<SeasonThemeId, SeasonThemeMeta> = {
  sakura: {
    id: 'sakura',
    name: '春・桜',
    shortName: '桜',
    sealChar: '桜',
    desc: '薄紅の桜花びらが舞う華やかな春の道場',
    heroBadge: '春陽の庭 ｜ 桜吹雪の稽古場',
    heroTitlePrefix: '桜舞う、',
    heroAlt: '満開の桜の木と金箔の雲が描かれた春の和風背景',
    accentLight: '#C93B5B',
    accentDark: '#F2748F',
    secondaryLight: '#6E8F4E',
    secondaryDark: '#95C470',
    petalColors: ['#E87A90', '#F4A7B9', '#C93B5B', '#FADCE4'],
    darkPetalColors: ['#F2748F', '#F7A8B8', '#FFCCD8', '#E25E7C'],
  },
  aoba: {
    id: 'aoba',
    name: '夏・青葉',
    shortName: '青葉',
    sealChar: '葉',
    desc: '新緑の青葉と涼風がそよぐ爽やかな夏の道場',
    heroBadge: '翠風の庭 ｜ 青葉涼風の稽古場',
    heroTitlePrefix: '青葉薫る、',
    heroAlt: '新緑の青葉の木と金箔の雲が描かれた夏の和風背景',
    accentLight: '#1F6F5B',
    accentDark: '#49B596',
    secondaryLight: '#2C6B9E',
    secondaryDark: '#6DB3E8',
    petalColors: ['#2E8B6E', '#57B38E', '#84C99A', '#236855'],
    darkPetalColors: ['#49B596', '#72D1B2', '#A6E8CE', '#38997E'],
  },
  momiji: {
    id: 'momiji',
    name: '秋・紅葉',
    shortName: '紅葉',
    sealChar: '楓',
    desc: '深紅の楓と黄金の銀杏が彩る風雅な秋の道場',
    heroBadge: '錦秋の庭 ｜ 紅葉散る稽古場',
    heroTitlePrefix: '紅葉映える、',
    heroAlt: '深紅と黄金の紅葉の木と金箔の雲が描かれた秋の和風背景',
    accentLight: '#B83823',
    accentDark: '#F06D52',
    secondaryLight: '#C68B1C',
    secondaryDark: '#E6B349',
    petalColors: ['#B83823', '#D95A2B', '#D49B27', '#E67A3C'],
    darkPetalColors: ['#F06D52', '#F5924C', '#F2C15A', '#E8573B'],
  },
  yukiume: {
    id: 'yukiume',
    name: '冬・雪梅',
    shortName: '雪梅',
    sealChar: '梅',
    desc: '凛と咲く紅梅と細雪が静かに舞う冬の道場',
    heroBadge: '冬麗の庭 ｜ 雪梅凛々の稽古場',
    heroTitlePrefix: '雪梅凛と、',
    heroAlt: '紅梅と金箔の雲が描かれた冬の和風背景',
    accentLight: '#B32E3C',
    accentDark: '#ED6A78',
    secondaryLight: '#3B6E8C',
    secondaryDark: '#7DB5D8',
    petalColors: ['#D96B78', '#B83B2A', '#E38D98', '#DCEAF4'],
    darkPetalColors: ['#ED6A78', '#F29CA6', '#E5F2FC', '#C8E0F2'],
  },
};

export const SEASON_ORDER: SeasonThemeId[] = ['sakura', 'aoba', 'momiji', 'yukiume'];

const THEME_STORAGE_KEY = 'kobuntimer_theme_prefs_v1';
const THEME_EVENT_NAME = 'kobuntimer:theme-updated';

const DEFAULT_PREFS: ThemePreferences = {
  season: 'yukiume',
  colorMode: 'light',
  effectsIntensity: 'lively',
};

export function getThemePreferences(): ThemePreferences {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const season: SeasonThemeId =
        parsed.season && parsed.season in SEASON_THEMES ? parsed.season : DEFAULT_PREFS.season;
      const colorMode: ColorMode = parsed.colorMode === 'dark' ? 'dark' : 'light';
      const effectsIntensity: EffectsIntensity =
        parsed.effectsIntensity === 'calm' ? 'calm' : 'lively';
      return { season, colorMode, effectsIntensity };
    }
  } catch {
    // ignore
  }
  return DEFAULT_PREFS;
}

const DARK_THEME_META_COLORS: Record<SeasonThemeId, string> = {
  sakura: '#191315',
  aoba: '#101815',
  momiji: '#181310',
  yukiume: '#141210',
};

export function applyThemeToDocument(prefs: ThemePreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.season = prefs.season;
  root.dataset.effects = prefs.effectsIntensity;
  root.classList.toggle('dark', prefs.colorMode === 'dark');

  // Update browser theme-color meta for mobile/iPad status bar harmony
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      prefs.colorMode === 'dark'
        ? DARK_THEME_META_COLORS[prefs.season]
        : SEASON_THEMES[prefs.season].accentLight
    );
  }
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
  applyThemeToDocument(prefs);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_EVENT_NAME, { detail: prefs }));
  }
}

export function initThemeOnBoot(): ThemePreferences {
  const prefs = getThemePreferences();
  applyThemeToDocument(prefs);
  return prefs;
}

export function useAppTheme() {
  const [theme, setTheme] = useState<ThemePreferences>(() => getThemePreferences());

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    const handleUpdate = (ev: Event) => {
      const custom = ev as CustomEvent<ThemePreferences>;
      if (custom.detail) {
        setTheme(custom.detail);
      } else {
        setTheme(getThemePreferences());
      }
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === THEME_STORAGE_KEY) {
        const latest = getThemePreferences();
        setTheme(latest);
        applyThemeToDocument(latest);
      }
    };
    window.addEventListener(THEME_EVENT_NAME, handleUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(THEME_EVENT_NAME, handleUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setSeason = useCallback((season: SeasonThemeId) => {
    const current = getThemePreferences();
    const next: ThemePreferences = { ...current, season };
    saveThemePreferences(next);
    setTheme(next);
  }, []);

  const setColorMode = useCallback((colorMode: ColorMode) => {
    const current = getThemePreferences();
    const next: ThemePreferences = { ...current, colorMode };
    saveThemePreferences(next);
    setTheme(next);
  }, []);

  const toggleColorMode = useCallback(() => {
    const current = getThemePreferences();
    const nextMode: ColorMode = current.colorMode === 'dark' ? 'light' : 'dark';
    const next: ThemePreferences = { ...current, colorMode: nextMode };
    saveThemePreferences(next);
    setTheme(next);
  }, []);

  const setEffectsIntensity = useCallback((effectsIntensity: EffectsIntensity) => {
    const current = getThemePreferences();
    const next: ThemePreferences = { ...current, effectsIntensity };
    saveThemePreferences(next);
    setTheme(next);
  }, []);

  return {
    theme,
    seasonMeta: SEASON_THEMES[theme.season],
    isDark: theme.colorMode === 'dark',
    setSeason,
    setColorMode,
    toggleColorMode,
    setEffectsIntensity,
  };
}
