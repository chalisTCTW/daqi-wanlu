// @vitest-environment jsdom
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { gameContextMock, autoSaveMutateAsync } = vi.hoisted(() => ({
  gameContextMock: { current: null as any },
  autoSaveMutateAsync: vi.fn(),
}));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: () => gameContextMock.current };
});

vi.mock('../../lib/trpc', () => ({
  trpc: {
    saves: {
      save: { useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }) },
      autoSave: { useMutation: () => ({ mutateAsync: autoSaveMutateAsync, isPending: false }) },
      delete: { useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }) },
      load: { useMutation: () => ({ mutateAsync: vi.fn(), isPending: false }) },
      list: { useQuery: () => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() }) },
    },
  },
}));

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

  it('宗府出生通知出現時會立即將完整檢查點送入自動存檔程序', async () => {
    autoSaveMutateAsync.mockResolvedValue({ id: 1, saveName: '自動存檔', updatedAt: new Date() });
    const state = birthCheckpointState();
    gameContextMock.current = { state, dispatch: vi.fn() };

    render(<TopBar />);

    await waitFor(() => expect(autoSaveMutateAsync).toHaveBeenCalledTimes(1));
    const payload = autoSaveMutateAsync.mock.calls[0][0];
    expect(payload).toMatchObject({ era: 'tianming', factionId: 'xiao' });
    const persisted = JSON.parse(payload.gameData);
    expect(persisted.pendingRoyalBirthNotification).toEqual(state.pendingRoyalBirthNotification);
    expect(persisted.pendingEventCheckpoint).toEqual(state.pendingEventCheckpoint);
  });

  it('首個自動保存請求暫態失敗時會重試同一個出生檢查點', async () => {
    autoSaveMutateAsync
      .mockRejectedValueOnce(new Error('temporary gateway failure'))
      .mockResolvedValueOnce({ id: 2, saveName: '自動存檔', updatedAt: new Date() });
    gameContextMock.current = { state: birthCheckpointState(), dispatch: vi.fn() };

    render(<TopBar />);

    await waitFor(() => expect(autoSaveMutateAsync).toHaveBeenCalledTimes(2));
    expect(autoSaveMutateAsync.mock.calls[0][0]).toEqual(autoSaveMutateAsync.mock.calls[1][0]);
  });
});
