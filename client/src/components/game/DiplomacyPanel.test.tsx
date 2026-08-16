// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FACTIONS, TALENTS } from '../../../../shared/gameData';

const { gameContextMock } = vi.hoisted(() => ({ gameContextMock: { current: null as any } }));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: () => gameContextMock.current };
});

import { DiplomacyPanel } from './DiplomacyPanel';

describe('DiplomacyPanel 行動端分步外交', () => {
  it('先在行動分頁選擇宣戰，再於確認卡看到成本、時間與後果後才派遣使臣', () => {
    const minister = TALENTS.find((talent) => talent.faction === 'han')!;
    const dispatch = vi.fn();
    gameContextMock.current = {
      state: {
        era: 'tianming',
        playerFactionId: 'han',
        factions: {
          han: { id: 'han', name: FACTIONS.han.name, ruler: FACTIONS.han.ruler, color: FACTIONS.han.color, capital: 'E-1', cities: ['E-1'], food: 12000, troops: 5000, atWarWith: [], allies: [], relations: { an: 70 }, peaceCooldownUntil: {}, vassalOf: null, vassals: [] },
          an: { id: 'an', name: FACTIONS.an.name, ruler: FACTIONS.an.ruler, color: FACTIONS.an.color, capital: 'A-1', cities: ['A-1'], food: 8000, troops: 4000, atWarWith: [], allies: [], relations: { han: 70 }, peaceCooldownUntil: {}, vassalOf: null, vassals: [] },
        },
        armies: {},
        recruitedTalents: { [minister.id]: minister },
        courtTalents: { han: [{ talentId: minister.id, role: 'minister' }] },
        talentAssignments: {},
        passagePermissions: { han: [] },
        passageEstablishedAt: {},
        diplomacyActions: {},
        hegemonyState: { hegemonId: null },
      },
      dispatch,
    };

    const initialView = render(<DiplomacyPanel capitalNodeId="A-1" mobile />);

    expect(initialView.container.querySelector('.mobile-diplomacy-panel')).toBeTruthy();
    expect(initialView.container.querySelector('button.mobile-diplomacy-detail-toggle')?.textContent).toContain('展開國情細節');
    expect(screen.getByText(/第 1 步：查看國情/)).toBeTruthy();
    expect(screen.queryByText('糧草：8.0K')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '展開國情細節' }));
    expect(screen.getByText('糧草：8.0K')).toBeTruthy();
    expect(screen.getByText(/評比：城池25%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '收起國情細節' }));
    expect(screen.queryByText('糧草：8.0K')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '行動' }));
    expect(screen.getByText(/第 2 步：選擇外交行動/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '宣戰' }));
    expect(screen.getByText(`宣戰 · ${FACTIONS.an.name}`)).toBeTruthy();
    expect(screen.getByText('耗費')).toBeTruthy();
    expect(screen.getByText('所需時間')).toBeTruthy();
    expect(screen.getByText('前置條件')).toBeTruthy();
    expect(screen.getByText('後果')).toBeTruthy();
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'START_WAR_DIPLOMACY' }));

    fireEvent.click(screen.getByRole('button', { name: '派遣並開始' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'START_WAR_DIPLOMACY', fromFaction: 'han', toFaction: 'an', ministerId: minister.id });

    fireEvent.click(screen.getByRole('button', { name: '結盟' }));
    expect(screen.getByText(`結盟 · ${FACTIONS.an.name}`)).toBeTruthy();
    expect(screen.getByText(/好感度至少為 60/)).toBeTruthy();
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'FORM_ALLIANCE' }));
    fireEvent.click(screen.getByRole('button', { name: '派遣並開始' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'FORM_ALLIANCE', fromFaction: 'han', toFaction: 'an', ministerId: minister.id });

    fireEvent.click(screen.getByRole('button', { name: '借道' }));
    expect(screen.getByText(`借道 · ${FACTIONS.an.name}`)).toBeTruthy();
    expect(screen.getByText(/雙方未交戰/)).toBeTruthy();
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'REQUEST_PASSAGE' }));
    fireEvent.click(screen.getByRole('button', { name: '派遣並開始' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'REQUEST_PASSAGE', targetFactionId: 'an', food: 1000, ministerId: minister.id });
    initialView.unmount();
  });

  it('求和與威服均在手機確認卡明示條件後才發出 action', () => {
    const minister = TALENTS.find((talent) => talent.faction === 'han')!;
    const createContext = (options: { atWar: boolean; hegemonId: string | null }) => {
      const dispatch = vi.fn();
      gameContextMock.current = {
        state: {
          era: 'tianming', playerFactionId: 'han', armies: {}, recruitedTalents: { [minister.id]: minister }, courtTalents: { han: [{ talentId: minister.id, role: 'minister' }] }, talentAssignments: {}, passagePermissions: { han: [] }, passageEstablishedAt: {}, diplomacyActions: {}, hegemonyState: { hegemonId: options.hegemonId },
          factions: {
            han: { id: 'han', name: FACTIONS.han.name, ruler: FACTIONS.han.ruler, color: FACTIONS.han.color, capital: 'E-1', cities: ['E-1'], food: 12000, troops: 5000, atWarWith: options.atWar ? ['an'] : [], allies: [], relations: { an: 30 }, peaceCooldownUntil: {}, vassalOf: null, vassals: [] },
            an: { id: 'an', name: FACTIONS.an.name, ruler: FACTIONS.an.ruler, color: FACTIONS.an.color, capital: 'A-1', cities: ['A-1'], food: 8000, troops: 4000, atWarWith: options.atWar ? ['han'] : [], allies: [], relations: { han: 30 }, peaceCooldownUntil: {}, vassalOf: null, vassals: [] },
          },
        }, dispatch,
      };
      return dispatch;
    };

    const peaceDispatch = createContext({ atWar: true, hegemonId: null });
    const peaceView = render(<DiplomacyPanel capitalNodeId="A-1" mobile />);
    fireEvent.click(screen.getByRole('button', { name: '行動' }));
    fireEvent.click(screen.getByRole('button', { name: '求和' }));
    expect(screen.getByText(/目前處於交戰狀態/)).toBeTruthy();
    expect(peaceDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'REQUEST_PEACE' }));
    fireEvent.click(screen.getByRole('button', { name: '派遣並開始' }));
    expect(peaceDispatch).toHaveBeenCalledWith({ type: 'REQUEST_PEACE', fromFaction: 'han', toFaction: 'an', foodOffer: 0, troopsOffer: 0, ministerId: minister.id });
    peaceView.unmount();

    const dominateDispatch = createContext({ atWar: false, hegemonId: 'han' });
    render(<DiplomacyPanel capitalNodeId="A-1" mobile />);
    fireEvent.click(screen.getByRole('button', { name: '行動' }));
    fireEvent.click(screen.getByRole('button', { name: '威服' }));
    expect(screen.getByText(/我國為霸主/)).toBeTruthy();
    expect(dominateDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'DOMINATE' }));
    fireEvent.click(screen.getByRole('button', { name: '派遣並開始' }));
    expect(dominateDispatch).toHaveBeenCalledWith({ type: 'DOMINATE', targetFactionId: 'an', ministerId: minister.id });
  });
});
