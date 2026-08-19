import { describe, expect, it } from 'vitest';
import { mergeCodexProgress } from './db';

describe('帳號級風雲史錄收藏', () => {
  it('合併既有存檔時保留帳號最早收錄時間、已解鎖人物篇與完成條件', () => {
    const accountProgress = {
      't-jiang-yi': {
        unlockedAt: 100,
        stories: { 'jiang-yi-policy': { unlockedAt: 200 } },
        conditions: { 'policy-completed': true },
      },
    };
    const olderSave = {
      't-jiang-yi': {
        unlockedAt: 400,
        stories: {},
        conditions: {},
      },
      't-wei-ying': {
        unlockedAt: 500,
        stories: { 'wei-ying-court-record': { unlockedAt: 600 } },
      },
    };

    expect(mergeCodexProgress(accountProgress, olderSave)).toEqual({
      't-jiang-yi': {
        unlockedAt: 100,
        stories: { 'jiang-yi-policy': { unlockedAt: 200 } },
        conditions: { 'policy-completed': true },
      },
      't-wei-ying': {
        unlockedAt: 500,
        stories: { 'wei-ying-court-record': { unlockedAt: 600 } },
      },
    });
  });
});
