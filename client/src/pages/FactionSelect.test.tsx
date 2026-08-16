// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { gameContextMock } = vi.hoisted(() => ({ gameContextMock: { current: null as any } }));

vi.mock('../contexts/GameContext', () => ({
  useGame: () => gameContextMock.current,
}));

import FactionSelect from './FactionSelect';

afterEach(cleanup);

function renderFactionSelect(era = 'tianming') {
  gameContextMock.current = {
    state: { era, tutorialEnabled: false },
    dispatch: vi.fn(),
  };
  render(<FactionSelect />);
  return gameContextMock.current.dispatch;
}

describe('Phase 48 決戰丹江政權選擇頁', () => {
  it('可在同一入口切換 1416 與 1436 年，且年份與時代資料隨選項更新', () => {
    renderFactionSelect();

    expect(screen.getByText('公元 1416 年 · 天下紛爭')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /決戰丹江/ }));
    expect(screen.getByText('公元 1436 年 · 天下紛爭')).toBeTruthy();
    expect(screen.getAllByText('瞿氏滇南').length).toBeGreaterThan(0);
    expect(screen.queryByText('李氏宮蘭')).toBeNull();
    expect(screen.queryByText('韓氏汐州')).toBeNull();
  });

  it('1436 年僅呈現五個有效政權，瞿氏滇南以祁原城為首都，且不顯示滅亡政權', () => {
    renderFactionSelect('danjiang');

    for (const factionName of ['蕭氏大祁', '安氏丹陽', '殷氏鶴島', '蒼狼山越', '瞿氏滇南']) {
      expect(screen.getAllByText(factionName).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText('祁原城').length).toBeGreaterThan(0);
    expect(screen.queryByText('李氏宮蘭')).toBeNull();
    expect(screen.queryByText('韓氏汐州')).toBeNull();
  });

  it('選擇瞿氏滇南後以正式 START_GAME 動作保留 danjiang 時代識別碼', () => {
    const dispatch = renderFactionSelect('danjiang');

    fireEvent.click(screen.getByText('瞿氏滇南'));
    fireEvent.click(screen.getByRole('button', { name: '確認選擇' }));
    fireEvent.click(screen.getByRole('button', { name: '確認開始' }));

    expect(dispatch).toHaveBeenCalledWith({ type: 'START_GAME', factionId: 'qu', era: 'danjiang' });
  });
});
