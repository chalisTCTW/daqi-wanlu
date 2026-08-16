// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const { mockUseGame } = vi.hoisted(() => ({ mockUseGame: vi.fn() }));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: mockUseGame };
});

import { MobileCitySummary } from './MobileCitySummary';

describe('MobileCitySummary', () => {
  it('以摘要呈現行動端優先資訊，並可開啟詳細管理頁', () => {
    const dispatch = vi.fn();
    const onOpenDetail = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi',
        factions: {
          qi: { id: 'qi', name: '大祁', color: '#315888', atWarWith: [], allies: [] },
        },
        cities: {
          cangjian: { id: 'cangjian', name: '倉見府', factionId: 'qi', isCapital: true, level: 3, stability: 88, durability: 4500, maxDurability: 5000, garrisonTroops: 1500 },
        },
        armies: {
          army: { id: 'army', factionId: 'qi', stationedAt: 'cangjian', isMoving: false, troops: 3200 },
        },
      },
    });

    render(<MobileCitySummary cityId="cangjian" onOpenDetail={onOpenDetail} />);

    expect(screen.getByText('倉見府')).toBeTruthy();
    expect(screen.getByText('穩定度')).toBeTruthy();
    expect(screen.getByText('88%')).toBeTruthy();
    expect(screen.getByText('1.5K')).toBeTruthy();
    expect(screen.getByText('3.2K')).toBeTruthy();

    fireEvent.click(screen.getByText('管理城池'));
    expect(onOpenDetail).toHaveBeenCalledTimes(1);
  });
});
