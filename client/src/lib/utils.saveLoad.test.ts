import { afterEach, describe, expect, it, vi } from 'vitest';
import { serializeLatestGameSnapshot } from './utils';
import {
  clearPendingSaveLoad,
  consumeInterruptedSaveLoad,
  LOAD_FAILURE_MESSAGE,
  markPendingSaveLoad,
  parseLoadableGameSnapshot,
} from './saveLoadGuard';

describe('存檔快照 P0 守衛', () => {
  it('自動存檔在每次觸發時序列化 ref 指向的最新 state，而非首次快照', () => {
    const latestStateRef = {
      current: { phase: 'playing', gameYear: 1440, gameMonth: 4 },
    };

    const firstPayload = serializeLatestGameSnapshot(latestStateRef.current);
    latestStateRef.current = { phase: 'playing', gameYear: 1464, gameMonth: 9 };
    const latestPayload = serializeLatestGameSnapshot(latestStateRef.current);

    expect(JSON.parse(firstPayload)).toMatchObject({ gameYear: 1440, gameMonth: 4 });
    expect(JSON.parse(latestPayload)).toMatchObject({ gameYear: 1464, gameMonth: 9 });
  });

  it('可讀取既有具 phase 欄位的舊存檔快照', () => {
    expect(parseLoadableGameSnapshot('{"phase":"playing","gameYear":1436}')).toMatchObject({
      phase: 'playing',
      gameYear: 1436,
    });
  });

  it('對毀損或缺少必要欄位的快照拋出錯誤，使介面顯示固定失敗提示而非關閉選檔畫面', () => {
    expect(() => parseLoadableGameSnapshot('{')).toThrow(LOAD_FAILURE_MESSAGE);
    expect(() => parseLoadableGameSnapshot({ gameYear: 1436 })).toThrow(LOAD_FAILURE_MESSAGE);
    expect(() => parseLoadableGameSnapshot([])).toThrow(LOAD_FAILURE_MESSAGE);
  });

  it('讀檔中斷標記只會被首頁消費一次，成功進入遊戲時可主動清除', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    };
    vi.stubGlobal('window', { sessionStorage: storage });

    markPendingSaveLoad();
    expect(consumeInterruptedSaveLoad()).toBe(true);
    expect(consumeInterruptedSaveLoad()).toBe(false);

    markPendingSaveLoad();
    clearPendingSaveLoad();
    expect(consumeInterruptedSaveLoad()).toBe(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });
});
