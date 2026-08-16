import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearPendingSaveLoad,
  consumeInterruptedSaveLoad,
  markPendingSaveLoad,
  parseLoadableGameSnapshot,
} from './saveLoadGuard';

function createStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => data.delete(key),
    setItem: (key, value) => { data.set(key, String(value)); },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { sessionStorage: createStorage() },
  });
});

describe('saveLoadGuard', () => {
  it('接受既有含 phase 的快照，拒絕毀損或缺少 phase 的資料', () => {
    expect(parseLoadableGameSnapshot('{"phase":"playing","era":"danjiang"}')).toMatchObject({ phase: 'playing' });
    expect(() => parseLoadableGameSnapshot('{')).toThrow('讀取檔案失敗');
    expect(() => parseLoadableGameSnapshot({ era: 'danjiang' })).toThrow('讀取檔案失敗');
  });

  it('中斷旗標只能消費一次，消費後會回到未中斷狀態', () => {
    markPendingSaveLoad();
    expect(consumeInterruptedSaveLoad()).toBe(true);
    expect(consumeInterruptedSaveLoad()).toBe(false);
  });

  it('成功載入時可清除中斷旗標', () => {
    markPendingSaveLoad();
    clearPendingSaveLoad();
    expect(consumeInterruptedSaveLoad()).toBe(false);
  });
});
