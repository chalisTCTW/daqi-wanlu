import { describe, expect, it } from 'vitest';
import { isCompactLandscape, resolveStrategicLayout } from './useStrategicLayout';

describe('行動戰略佈局判定', () => {
  it('只在適合的橫向手機與小型平板寬度提供行動版預設', () => {
    expect(isCompactLandscape(896, 414)).toBe(true);
    expect(isCompactLandscape(1024, 600)).toBe(false);
    expect(isCompactLandscape(639, 360)).toBe(false);
    expect(isCompactLandscape(414, 896)).toBe(false);
  });

  it('允許玩家用手動偏好覆寫螢幕尺寸建議', () => {
    expect(resolveStrategicLayout('mobile', 1440, 900)).toBe(true);
    expect(resolveStrategicLayout('desktop', 896, 414)).toBe(false);
    expect(resolveStrategicLayout('auto', 896, 414)).toBe(true);
  });
});
