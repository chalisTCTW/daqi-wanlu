// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const { mockUseGame } = vi.hoisted(() => ({ mockUseGame: vi.fn() }));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: mockUseGame };
});

import { MobileStrategicHud } from './MobileStrategicHud';

describe('MobileStrategicHud 高風險命令確認', () => {
  it('出征在選定目的地後顯示成本與後果，第二次確認才發出 ATTACK action', () => {
    const dispatch = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: 'q-army', phase: 'playing', gameSpeed: 1,
        logs: [], battles: {}, activePolicies: {},
        factions: {
          qi: { id: 'qi', name: '大祁', color: '#315888', food: 12000, troops: 5000, cities: ['qi-city'], allies: [], atWarWith: ['an'], capital: 'qi-city' },
          an: { id: 'an', name: '安氏', color: '#9d3a38', food: 9000, troops: 5000, cities: ['an-city'], allies: [], atWarWith: ['qi'], capital: 'an-city' },
        },
        cities: {
          'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' },
          'an-city': { id: 'an-city', name: '安陽', factionId: 'an' },
        },
        armies: { 'q-army': { id: 'q-army', name: '北軍', factionId: 'qi', troops: 2400, targetTroops: 3200, power: 85, stationedAt: 'qi-city', isMoving: false, unitComposition: { 步兵: 1800, 弓弩兵: 600 } } },
      },
    });

    const attackView = render(<MobileStrategicHud commandTargetId="an-city" onClearCommandTarget={vi.fn()} />);

    expect(screen.getByText((text) => text.includes('步兵') && text.includes('弓弩兵'))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '出征' }));
    expect(screen.getByText('第 3 步：確認命令')).toBeTruthy();
    expect(screen.getByText(/糧草成本/)).toBeTruthy();
    expect(screen.getByText(/抵達後可選圍城或強攻/)).toBeTruthy();
    expect(dispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'ATTACK' }));

    fireEvent.click(screen.getByRole('button', { name: '確認並出征' }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'ATTACK', armyId: 'q-army', targetNodeId: 'an-city' }));

    fireEvent.click(screen.getByRole('button', { name: /補給/ }));
    expect(screen.getByText('確認補給')).toBeTruthy();
    expect(screen.getByText(/新補入兵馬的戰力視為 60/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '確認並補給' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'ASSIGN_TROOPS', armyId: 'q-army', troops: 800 });
    attackView.unmount();
  });

  it('同駐地有其他軍隊時可勾選合兵，出征帶上配屬軍', () => {
    const dispatch = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: 'q-army', phase: 'playing', gameSpeed: 1,
        logs: [], battles: {}, activePolicies: {},
        factions: {
          qi: { id: 'qi', name: '大祁', color: '#315888', food: 120000, troops: 5000, cities: ['qi-city'], allies: [], atWarWith: ['an'], capital: 'qi-city' },
          an: { id: 'an', name: '安氏', color: '#9d3a38', food: 9000, troops: 5000, cities: ['an-city'], allies: [], atWarWith: ['qi'], capital: 'an-city' },
        },
        cities: { 'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' }, 'an-city': { id: 'an-city', name: '安陽', factionId: 'an' } },
        armies: {
          'q-army': { id: 'q-army', name: '北軍', factionId: 'qi', troops: 2400, power: 85, stationedAt: 'qi-city', isMoving: false, unitComposition: { 步兵: 2400 } },
          'q-west': { id: 'q-west', name: '西軍', factionId: 'qi', troops: 1600, power: 70, stationedAt: 'qi-city', isMoving: false, unitComposition: { 步兵: 1600 } },
          'q-far': { id: 'q-far', name: '南軍', factionId: 'qi', troops: 3000, power: 70, stationedAt: 'elsewhere', isMoving: false, unitComposition: { 步兵: 3000 } },
        },
      },
    });
    const view = render(<MobileStrategicHud commandTargetId="an-city" onClearCommandTarget={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '出征' }));
    expect(screen.getByText(/西軍/)).toBeTruthy();
    expect(screen.queryByText(/南軍/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByText(/合計 4\.0K 兵/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '確認並出征' }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'ATTACK', armyId: 'q-army', supportArmyIds: ['q-west'] }));
    view.unmount();
  });

  it('友方目的地可直接移動與駐守，行軍中可直接撤退', () => {
    const dispatch = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: 'q-army', phase: 'playing', gameSpeed: 1, logs: [], battles: {}, activePolicies: {},
        factions: { qi: { id: 'qi', name: '大祁', color: '#315888', food: 12000, troops: 5000, cities: ['qi-city', 'ally-city'], allies: ['ally'], atWarWith: [], capital: 'qi-city' }, ally: { id: 'ally', name: '盟國', color: '#4c9570', food: 8000, troops: 3000, cities: ['ally-city'], allies: ['qi'], atWarWith: [], capital: 'ally-city' } },
        cities: { 'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' }, 'ally-city': { id: 'ally-city', name: '同盟城', factionId: 'ally' } },
        armies: { 'q-army': { id: 'q-army', name: '北軍', factionId: 'qi', troops: 2400, targetTroops: 3000, power: 85, stationedAt: 'qi-city', isMoving: false, unitComposition: { 步兵: 2400 } } },
      },
    });

    const stationaryView = render(<MobileStrategicHud commandTargetId="ally-city" onClearCommandTarget={vi.fn()} />);
    expect(screen.getByRole('button', { name: '移動' })).not.toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: '駐守' })).not.toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: '駐守' }));
    fireEvent.click(screen.getByRole('button', { name: '確認並駐守' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'DEPLOY_ARMY', armyId: 'q-army', cityId: 'ally-city' });
    stationaryView.unmount();

    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: 'q-army', phase: 'playing', gameSpeed: 1, logs: [], battles: {}, activePolicies: {},
        factions: { qi: { id: 'qi', name: '大祁', color: '#315888', food: 12000, troops: 5000, cities: ['qi-city'], allies: [], atWarWith: [], capital: 'qi-city' } },
        cities: { 'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' } },
        armies: { 'q-army': { id: 'q-army', name: '北軍', factionId: 'qi', troops: 2400, targetTroops: 3000, power: 85, stationedAt: 'qi-city', isMoving: true, marchPath: ['qi-city'], marchStep: 0, unitComposition: { 步兵: 2400 } } },
      },
    });
    const movingView = render(<MobileStrategicHud commandTargetId={null} onClearCommandTarget={vi.fn()} />);
    expect(screen.getByRole('button', { name: '撤退' })).not.toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: '撤退' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'CANCEL_MARCH', armyId: 'q-army' });
    movingView.unmount();
  });

  it('未選目的地時提示點選城池，選定敵城後立即提供出征命令', () => {
    const dispatch = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: 'q-army', phase: 'playing', gameSpeed: 1, logs: [], battles: {}, activePolicies: {},
        factions: { qi: { id: 'qi', name: '大祁', color: '#315888', food: 12000, troops: 5000, cities: ['qi-city'], allies: [], atWarWith: ['an'], capital: 'qi-city' }, an: { id: 'an', name: '安氏', color: '#9d3a38', food: 8000, troops: 4000, cities: ['an-city'], allies: [], atWarWith: ['qi'], capital: 'an-city' } },
        cities: { 'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' }, 'an-city': { id: 'an-city', name: '安陽', factionId: 'an' } },
        armies: { 'q-army': { id: 'q-army', name: '北軍', factionId: 'qi', troops: 2400, power: 85, stationedAt: 'qi-city', isMoving: false, unitComposition: { 步兵: 2400 } } },
      },
    });

    const view = render(<MobileStrategicHud commandTargetId={null} onClearCommandTarget={vi.fn()} />);
    expect(screen.getByText('請於地圖點選城池，選擇目的地')).toBeTruthy();
    expect(screen.getByRole('button', { name: '選擇目的地' })).toHaveProperty('disabled', true);

    view.rerender(<MobileStrategicHud commandTargetId="an-city" onClearCommandTarget={vi.fn()} />);
    expect(screen.getByText(/目的地：/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '出征' })).not.toHaveProperty('disabled', true);
  });

  it('可在更多選單直接調整介面大小，不改變地圖與命令流程', () => {
    const dispatch = vi.fn();
    const onInterfaceScaleChange = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: null, phase: 'playing', gameSpeed: 1, logs: [], battles: {}, activePolicies: {},
        factions: { qi: { id: 'qi', name: '大祁', color: '#315888', food: 12000, troops: 5000, cities: ['qi-city'], allies: [], atWarWith: [], capital: 'qi-city' } },
        cities: { 'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' } }, armies: {},
      },
    });

    const view = render(<MobileStrategicHud commandTargetId={null} onClearCommandTarget={vi.fn()} interfaceScale={90} onInterfaceScaleChange={onInterfaceScaleChange} />);
    fireEvent.click(within(view.container).getByRole('button', { name: /系統/ }));
    expect(within(view.container).getByText('介面大小')).toBeTruthy();
    const slider = within(view.container).getByRole('slider', { name: '調整行動介面大小' });
    fireEvent.change(slider, { target: { value: '85' } });
    expect(onInterfaceScaleChange).toHaveBeenCalledWith(85);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('頂列倍速鍵可在 1 倍與 3 倍間切換並恢復時間', () => {
    const dispatch = vi.fn();
    mockUseGame.mockReturnValue({
      dispatch,
      state: {
        playerFactionId: 'qi', selectedArmyId: null, phase: 'paused', gameSpeed: 1, logs: [], battles: {}, activePolicies: {},
        factions: { qi: { id: 'qi', name: '大祁', color: '#315888', food: 12000, troops: 5000, cities: ['qi-city'], allies: [], atWarWith: [], capital: 'qi-city' } },
        cities: { 'qi-city': { id: 'qi-city', name: '倉見府', factionId: 'qi' } }, armies: {},
      },
    });

    const view = render(<MobileStrategicHud commandTargetId={null} onClearCommandTarget={vi.fn()} />);
    fireEvent.click(within(view.container).getByRole('button', { name: '切換倍速，目前 1 倍' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SET_GAME_SPEED', speed: 3 });
    expect(dispatch).toHaveBeenCalledWith({ type: 'RESUME' });
    view.unmount();
  });
});
