export const MUSIC_VOLUME_STORAGE_KEY = 'daqi-music-volume';
export const MUSIC_VOLUME_CHANGE_EVENT = 'daqi:music-volume-change';
export const FONT_SCALE_STORAGE_KEY = 'daqi-font-scale';
export const MOBILE_UI_SCALE_STORAGE_KEY = 'daqi-mobile-ui-scale';

export function clampPreference(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function readStoredNumber(key: string, fallback: number, minimum: number, maximum: number): number {
  try {
    const storedValue = localStorage.getItem(key);
    if (storedValue === null) return fallback;
    const value = Number(storedValue);
    return Number.isFinite(value) ? clampPreference(value, minimum, maximum) : fallback;
  } catch {
    return fallback;
  }
}

export function readMusicVolume(): number {
  return readStoredNumber(MUSIC_VOLUME_STORAGE_KEY, 0.5, 0, 1);
}

export function readFontScale(): number {
  return readStoredNumber(FONT_SCALE_STORAGE_KEY, 100, 85, 130);
}

/** 行動戰略控制層的縮放；保留地圖尺寸與手勢，僅調整介面密度。 */
export function readMobileUiScale(): number {
  return readStoredNumber(MOBILE_UI_SCALE_STORAGE_KEY, 100, 80, 110);
}

export function saveNumberPreference(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // 儲存受限時仍保留目前工作階段的即時設定。
  }
}
