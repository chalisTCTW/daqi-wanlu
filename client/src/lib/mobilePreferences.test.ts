// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { FONT_SCALE_STORAGE_KEY, MOBILE_UI_SCALE_STORAGE_KEY, MUSIC_VOLUME_STORAGE_KEY, readFontScale, readMobileUiScale, readMusicVolume, readStoredNumber } from './mobilePreferences';

describe('手機設定偏好', () => {
  afterEach(() => localStorage.clear());

  it('沒有使用者偏好時保留既有的 50% 音量與 100% 字體預設', () => {
    expect(readMusicVolume()).toBe(0.5);
    expect(readFontScale()).toBe(100);
    expect(readMobileUiScale()).toBe(100);
  });

  it('將不合理的設定值限制於安全範圍，並忽略無效字串', () => {
    localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, '4');
    expect(readMusicVolume()).toBe(1);
    localStorage.setItem(FONT_SCALE_STORAGE_KEY, '40');
    expect(readFontScale()).toBe(85);
    localStorage.setItem(FONT_SCALE_STORAGE_KEY, 'not-a-number');
    expect(readFontScale()).toBe(100);
    localStorage.setItem(MOBILE_UI_SCALE_STORAGE_KEY, '150');
    expect(readMobileUiScale()).toBe(110);
    localStorage.setItem(MOBILE_UI_SCALE_STORAGE_KEY, '20');
    expect(readMobileUiScale()).toBe(80);
    expect(readStoredNumber('unknown', 12, 0, 20)).toBe(12);
  });
});
