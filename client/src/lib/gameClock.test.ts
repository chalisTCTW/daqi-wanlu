import { describe, expect, it } from 'vitest';
import { gameClockMs, migrateLegacyDeadline, migrateLegacyTimestamp } from './gameClock';
import { initGameForFaction, normalizeLoadedGame, PEACE_TRUCE_DURATION_MS } from '../contexts/GameContext';
import { GAME_CONSTANTS } from '../../../shared/gameData';

const WALL = 1_800_000_000_000;

describe('遊戲時鐘', () => {
  it('以戰局經過秒數計算，不受現實時間影響', () => {
    expect(gameClockMs({ elapsedSeconds: 90 })).toBe(90_000);
    expect(gameClockMs({})).toBe(0);
  });

  it('舊存檔的現實時間截止點換算為剩餘的遊戲時間', () => {
    expect(migrateLegacyDeadline(WALL + 60_000, 5_000, WALL)).toBe(65_000);
    expect(migrateLegacyDeadline(WALL - 60_000, 5_000, WALL)).toBe(5_000);
    expect(migrateLegacyDeadline(40_000, 5_000, WALL)).toBe(40_000);
    expect(migrateLegacyTimestamp(WALL - 60_000, 100_000, WALL)).toBe(40_000);
    expect(migrateLegacyTimestamp(WALL - 600_000, 100_000, WALL)).toBe(1);
  });

  it('讀取舊存檔時，休戰期與借道成立時間改用遊戲時鐘', () => {
    const base = initGameForFaction('xiao', 'danjiang');
    const clockMs = 10 * GAME_CONSTANTS.TIME_PER_MONTH * 1000;
    const legacyTruce = Date.now() + PEACE_TRUCE_DURATION_MS;
    const saved = {
      ...base,
      elapsedSeconds: clockMs / 1000,
      factions: { ...base.factions, xiao: { ...base.factions.xiao, peaceCooldownUntil: { an: legacyTruce } } },
      passageEstablishedAt: { 'xiao:an': Date.now() - 1000 },
    };
    const loaded = normalizeLoadedGame(saved);
    const truce = loaded.factions.xiao.peaceCooldownUntil!.an;
    expect(truce).toBeGreaterThan(clockMs + PEACE_TRUCE_DURATION_MS - 5_000);
    expect(truce).toBeLessThanOrEqual(clockMs + PEACE_TRUCE_DURATION_MS);
    expect(loaded.passageEstablishedAt!['xiao:an']).toBeLessThanOrEqual(clockMs);
    expect(loaded.passageEstablishedAt!['xiao:an']).toBeGreaterThan(clockMs - 5_000);
  });
});
