// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  createOfflineBackup,
  deleteOfflineGame,
  getOfflineProfile,
  listOfflineSaves,
  loadOfflineGame,
  restoreOfflineBackup,
  saveOfflineGame,
  saveOfflineProfile,
} from './offlineStorage';

describe('完整離線資料層', () => {
  afterEach(() => localStorage.clear());

  it('以本機玩家資料永久保留風雲史錄與靈蘊解鎖進度', () => {
    expect(saveOfflineProfile({
      nickname: '離線玩家',
      characterCodex: {
        't-jiang-yi': {
          unlockedAt: 1,
          stories: { letter: { unlockedAt: 2 }, battle: { unlockedAt: 3 } },
          spiritUnlockedAt: 4,
        },
      },
    })).toBe(true);

    expect(getOfflineProfile()).toMatchObject({
      nickname: '離線玩家',
      characterCodex: {
        't-jiang-yi': { spiritUnlockedAt: 4 },
      },
    });
  });

  it('保存、列出、讀取及刪除手動存檔，並讓自動存檔固定覆寫單一項目', () => {
    const manual = saveOfflineGame({
      saveName: '倉見初局', era: '天命青龍', factionId: 'xiao', gameData: '{"gameYear":1400}', isAutoSave: false,
    });
    expect(manual).not.toBeNull();
    const firstAuto = saveOfflineGame({
      saveName: '自動存檔', era: '天命青龍', factionId: 'xiao', gameData: '{"gameYear":1401}', isAutoSave: true,
    });
    const secondAuto = saveOfflineGame({
      saveName: '自動存檔', era: '天命青龍', factionId: 'xiao', gameData: '{"gameYear":1402}', isAutoSave: true,
    });

    expect(firstAuto?.id).toBe(secondAuto?.id);
    expect(listOfflineSaves()).toHaveLength(2);
    expect(loadOfflineGame(secondAuto!.id)?.gameData).toContain('1402');
    expect(deleteOfflineGame(manual!.id)).toBe(true);
    expect(listOfflineSaves()).toHaveLength(1);
  });

  it('可建立並還原版本化本機備份，拒絕不相容資料', () => {
    saveOfflineProfile({ nickname: '備份玩家', characterCodex: {} });
    saveOfflineGame({ saveName: '備份戰局', era: '天命青龍', factionId: 'xiao', gameData: '{}', isAutoSave: false });
    const backup = createOfflineBackup();
    localStorage.clear();

    expect(restoreOfflineBackup(backup)).toMatchObject({ ok: true, importedSaves: 1 });
    expect(getOfflineProfile().nickname).toBe('備份玩家');
    expect(listOfflineSaves()).toHaveLength(1);
    expect(restoreOfflineBackup({ format: 'other' })).toMatchObject({ ok: false });
  });
});
