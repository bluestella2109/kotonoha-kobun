const CUSTOM_LOGO_STORAGE_KEY = 'kobuntimer_custom_logo_v2';
const LEGACY_LOGO_STORAGE_KEY = 'kobuntimer_custom_logo_v1';
export const DEFAULT_LOGO_PATH = '/assets/aistudio/__b87fe961.png';

export function getSiteLogoSrc(): string {
  try {
    localStorage.removeItem(LEGACY_LOGO_STORAGE_KEY);
    const custom = localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY);
    if (custom && custom.startsWith('data:image/')) {
      return custom;
    }
  } catch {
    // ignore storage access issues
  }
  return DEFAULT_LOGO_PATH;
}

export function saveCustomSiteLogo(dataUrl: string): void {
  try {
    localStorage.removeItem(LEGACY_LOGO_STORAGE_KEY);
    if (!dataUrl) {
      localStorage.removeItem(CUSTOM_LOGO_STORAGE_KEY);
    } else {
      localStorage.setItem(CUSTOM_LOGO_STORAGE_KEY, dataUrl);
    }
    window.dispatchEvent(new CustomEvent('kobuntimer:logo-updated'));
  } catch (e) {
    console.warn('Failed to save custom logo:', e);
  }
}

export function hasCustomSiteLogo(): boolean {
  try {
    return Boolean(localStorage.getItem(CUSTOM_LOGO_STORAGE_KEY));
  } catch {
    return false;
  }
}
