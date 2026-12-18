// @vitest-environment jsdom
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { gameContextMock, saveOfflineGame } = vi.hoisted(() => ({
  gameContextMock: { current: null as any },
  saveOfflineGame: vi.fn(),
}));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: () => gameContextMock.current };
});

vi.mock('../../lib/offlineStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/offlineStorage')>();
  return { ...actual, saveOfflineGame };
});

import { TopBar } from './TopBar';

function birthCheckpointState() {
  return {
    era: 'tianming',
    phase: 'paused',
    gameSpeed: 1,
    playerFactionId: 'xiao',
    gameYear: 1417,
    gameMonth: 1,
    factions: {
      xiao: {
        id: 'xiao', name: '蕭氏大祁', cities: ['C-1'], capital: 'C-1', troops: 0,
        food: 27_000, nationalPower: 30, atWarWith: [], allies: [], relations: {},
      },
    },
    cities: { 'C-1': { id: 'C-1', name: '倉見府', population: 1_000_000, stability: 100 } },
    armies: {},
    pendingRoyalBirthNotification: { factionId: 'xiao', childId: 'child-1', childName: '蕭長川', gender: 'male' },
    pendingEventCheckpoint: {
      id: 'event-12-31', revision: 31, sequence: 12, year: 1417, month: 1,
      notificationKey: 'pendingRoyalBirthNotification:{"childId":"child-1"}',
    },
  };
}

describe('TopBar 阻塞事件檢查點自動保存', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('宗府出生通知出現時會立即將完整檢查點寫入本機自動存檔', async () => {
    saveOfflineGame.mockReturnValue({ id: 'offline-auto-save', saveName: '自動存檔' });
    const state = birthCheckpointState();
    gameContextMock.current = { state, dispatch: vi.fn() };

    render(<TopBar />);

    await waitFor(() => expect(saveOfflineGame).toHaveBeenCalledTimes(1));
    const payload = saveOfflineGame.mock.calls[0][0];
    expect(payload).toMatchObject({ era: 'tianming', factionId: 'xiao', isAutoSave: true });
    const persisted = JSON.parse(payload.gameData);
    expect(persisted.pendingRoyalBirthNotification).toEqual(state.pendingRoyalBirthNotification);
    expect(persisted.pendingEventCheckpoint).toEqual(state.pendingEventCheckpoint);
  });

  it('同一個檢查點重新渲染時不會重複寫入', async () => {
    saveOfflineGame.mockReturnValue({ id: 'offline-auto-save', saveName: '自動存檔' });
    gameContextMock.current = { state: birthCheckpointState(), dispatch: vi.fn() };

    const view = render(<TopBar />);
    await waitFor(() => expect(saveOfflineGame).toHaveBeenCalledTimes(1));
    gameContextMock.current = { ...gameContextMock.current, state: { ...gameContextMock.current.state } };
    view.rerender(<TopBar />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(saveOfflineGame).toHaveBeenCalledTimes(1);
  });
});
