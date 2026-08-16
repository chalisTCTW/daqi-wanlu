import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS } from '../../../shared/gameData';
import { reducer, type GameState } from './GameContext';

function startDanjiang(): GameState {
  return reducer(
    { era: 'danjiang', tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId: 'xiao', era: 'danjiang' },
  );
}

describe('Phase 78 全域戰局快照隔離', () => {
  it('月度結算不會修改載入前的完整快照', () => {
    const loadedState = startDanjiang();
    const beforeTick = structuredClone(loadedState);

    const next = reducer(loadedState, {
      type: 'TICK',
      deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH,
    });

    expect(next).not.toBe(loadedState);
    expect(next.factions).not.toBe(loadedState.factions);
    expect(next.cities).not.toBe(loadedState.cities);
    expect(next.elapsedSeconds).toBe(GAME_CONSTANTS.TIME_PER_MONTH);
    expect(next.gameMonth).not.toBe(beforeTick.gameMonth);
    expect(loadedState).toEqual(beforeTick);
  });

  it('通知確認只作用於目前快照，不得回退已推進的年月', () => {
    const loadedState = startDanjiang();
    loadedState.pendingDiplomacyNotification = {
      fromFactionId: 'an',
      fromFactionName: '安氏丹陽',
      toFactionId: 'xiao',
      diploType: 'war',
      message: '測試通知',
    };

    const advanced = reducer(loadedState, {
      type: 'TICK',
      deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH,
    });
    const dismissed = reducer(advanced, { type: 'DISMISS_DIPLOMACY_NOTIFICATION' });

    expect(dismissed.gameYear).toBe(advanced.gameYear);
    expect(dismissed.gameMonth).toBe(advanced.gameMonth);
    expect(dismissed.elapsedSeconds).toBe(advanced.elapsedSeconds);
    expect(dismissed.pendingDiplomacyNotification).toBeUndefined();
    expect(loadedState.pendingDiplomacyNotification?.message).toBe('測試通知');
  });
});

describe('Phase 82 單一戰局時間線與阻塞事件檢查點', () => {
  it('開啟介面只遞增時間線版本，不得改變當下年月', () => {
    const state = startDanjiang();
    const opened = reducer(state, { type: 'OPEN_CAPITAL_PANEL', tab: 'jifu' });

    expect(opened.timelineRevision).toBe((state.timelineRevision ?? 0) + 1);
    expect(opened.gameYear).toBe(state.gameYear);
    expect(opened.gameMonth).toBe(state.gameMonth);
    expect(opened.elapsedSeconds).toBe(state.elapsedSeconds);
  });

  it('同一阻塞通知檢查點只能成功確認一次', () => {
    const state = startDanjiang();
    const notification = {
      fromFactionId: 'an',
      fromFactionName: '安氏丹陽',
      toFactionId: 'xiao',
      diploType: 'war' as const,
      message: '通知冪等測試',
    };
    const notificationKey = `pendingDiplomacyNotification:${JSON.stringify(notification)}`;
    const checkpointed = {
      ...state,
      pendingDiplomacyNotification: notification,
      pendingEventCheckpoint: {
        id: 'event-1-1',
        revision: 1,
        sequence: 1,
        year: state.gameYear,
        month: state.gameMonth,
        notificationKey,
      },
    };

    const confirmed = reducer(checkpointed, { type: 'DISMISS_DIPLOMACY_NOTIFICATION' });
    const confirmedAgain = reducer(confirmed, { type: 'DISMISS_DIPLOMACY_NOTIFICATION' });

    expect(confirmed.pendingDiplomacyNotification).toBeUndefined();
    expect(confirmed.pendingEventCheckpoint).toBeNull();
    expect(confirmed.processedEventIds).toContain('event-1-1');
    expect(confirmedAgain).toBe(confirmed);
  });

  it('讀檔會保留既有外交任務與時間線，而不清空任一方狀態', () => {
    const state = startDanjiang();
    const savedState = {
      ...state,
      timelineRevision: 27,
      timelineEventSequence: 4,
      diplomacyActions: {
        envoy_001: {
          id: 'envoy_001',
          type: 'befriend' as const,
          fromFaction: 'xiao',
          toFaction: 'an',
          progress: 45,
          duration: 30,
          totalMonths: 6,
          elapsedMonths: 3,
        },
      },
    };

    const loaded = reducer(state, { type: 'LOAD_GAME', savedState });

    expect(loaded.timelineRevision).toBe(27);
    expect(loaded.timelineEventSequence).toBe(4);
    expect(loaded.diplomacyActions).toEqual(savedState.diplomacyActions);
  });
});
