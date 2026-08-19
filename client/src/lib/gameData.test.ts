import { describe, expect, it } from 'vitest';
import { getTalentDisplayAge } from '../../../shared/gameData';

describe('人才顯示年齡', () => {
  it('會依出場年份讓固定人才隨戰局年份增加年齡', () => {
    expect(getTalentDisplayAge({ age: 14, unlockYear: 1429 }, 1429)).toBe(14);
    expect(getTalentDisplayAge({ age: 14, unlockYear: 1429 }, 1432)).toBe(17);
  });

  it('不以尚未到達出場年份倒扣年齡，且不具出場年份的人才維持其資料年齡', () => {
    expect(getTalentDisplayAge({ age: 14, unlockYear: 1429 }, 1426)).toBe(14);
    expect(getTalentDisplayAge({ age: 52 }, 1432)).toBe(52);
    expect(getTalentDisplayAge(undefined, 1432)).toBeUndefined();
  });
});
