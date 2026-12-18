// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { gameContextMock } = vi.hoisted(() => ({ gameContextMock: { current: null as any } }));

vi.mock('../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../contexts/GameContext')>();
  return { ...actual, useGame: () => gameContextMock.current };
});
vi.mock('../hooks/useStrategicLayout', () => ({ useStrategicLayout: () => ({ isStrategicLayout: true }) }));
vi.mock('../components/game/CityPanel', () => ({ CityPanel: () => null }));
vi.mock('../components/game/FarmPanel', () => ({ FarmPanel: () => null }));
vi.mock('../components/game/PassPanel', () => ({ PassPanel: () => null }));
vi.mock('../components/game/DiplomacyPanel', () => ({ DiplomacyPanel: () => null }));
vi.mock('../components/game/TopBar', () => ({ TopBar: () => null }));
vi.mock('../components/game/SidePanels', () => ({ SidePanels: () => null, NationInfoPanel: () => null }));
vi.mock('../components/game/BuildToolbar', () => ({ BuildToolbar: () => null }));
vi.mock('../components/game/CourtPanel', () => ({ CourtPanel: () => null }));
vi.mock('../components/game/CapitalPanel', () => ({ CapitalPanel: () => null }));

import GameMap from './GameMap';
import { initGameForFaction } from '../contexts/GameContext';

afterEach(() => {
  cleanup();
});

describe('GameMap 行動戰略觸控流程', () => {
  it('支援單指拖曳、雙指縮放、部隊選取與城池命令目標選取', () => {
    const state = initGameForFaction('xiao') as any;
    const army = Object.values(state.armies).find((candidate: any) => candidate.factionId === 'xiao') as any;
    army.troops = 2400;
    army.targetTroops = 2400;
    army.name = '行動測試軍';
    const targetCity = Object.values(state.cities).find((city: any) => city.factionId !== 'xiao') as any;
    const dispatch = vi.fn();
    gameContextMock.current = { state, dispatch };

    render(<GameMap />);
    const canvas = screen.getByTestId('strategic-map-canvas');
    Object.defineProperty(canvas, 'getBoundingClientRect', { value: () => ({ width: 896, height: 290, left: 0, top: 0, right: 896, bottom: 290 }) });

    const initialOffset = canvas.getAttribute('data-map-offset');
    fireEvent.touchStart(canvas, { touches: [{ clientX: 160, clientY: 120 }] });
    fireEvent.touchMove(canvas, { touches: [{ clientX: 240, clientY: 160 }] });
    fireEvent.touchEnd(canvas, { touches: [] });
    expect(canvas.getAttribute('data-map-offset')).not.toBe(initialOffset);

    const initialScale = Number(canvas.getAttribute('data-map-scale'));
    fireEvent.touchStart(canvas, { touches: [{ clientX: 100, clientY: 110 }, { clientX: 190, clientY: 110 }] });
    fireEvent.touchMove(canvas, { touches: [{ clientX: 80, clientY: 110 }, { clientX: 250, clientY: 110 }] });
    fireEvent.touchEnd(canvas, { touches: [] });
    expect(Number(canvas.getAttribute('data-map-scale'))).toBeGreaterThan(initialScale);

    const stationedCount = Object.values(state.armies).filter((candidate: any) => candidate.factionId === 'xiao' && candidate.stationedAt === army.stationedAt).length;
    const groupFlag = screen.getByRole('button', { name: `${state.cities[army.stationedAt].name}駐軍 ${stationedCount} 支` });
    expect(groupFlag.className).toContain('mobile-army-flag');
    fireEvent.click(groupFlag);
    const armySelectButton = screen.getByRole('menuitem', { name: '選取行動測試軍' });
    fireEvent.click(armySelectButton);
    expect(dispatch).toHaveBeenCalledWith({ type: 'SELECT_ARMY', armyId: army.id });

    const playerCity = Object.values(state.cities).find((city: any) => city.factionId === 'xiao') as any;
    state.selectedNodeId = playerCity.id;
    gameContextMock.current = { state, dispatch };
    cleanup();
    render(<GameMap />);
    expect(screen.getByLabelText(`${playerCity.name} 城池摘要`)).toBeTruthy();

    state.selectedArmyId = army.id;
    gameContextMock.current = { state, dispatch };
    cleanup();
    render(<GameMap />);
    expect(screen.getByLabelText('戰場指揮列')).toBeTruthy();
    const updatedCanvas = screen.getByTestId('strategic-map-canvas');
    fireEvent.click(screen.getByLabelText(targetCity.name));
    expect(updatedCanvas.getAttribute('data-mobile-command-target')).toBe(targetCity.id);
  });

  it('以 HTML 圖像容器載入城池、關隘與村落原始圖示，提供載入中、失敗重試並避免 SVG image 重新導向破圖', () => {
    const state = initGameForFaction('xiao') as any;
    gameContextMock.current = { state, dispatch: vi.fn() };

    const { container } = render(<GameMap />);
    const imageSources = Array.from(container.querySelectorAll('[data-media-status] > img')).map((image) => image.getAttribute('src'));

    expect(imageSources).toContain('/media/icon_capital_30187e87.webp');
    expect(imageSources).toContain('/media/icon_city_low_dae327a8.webp');
    expect(imageSources).toContain('/media/icon_pass_471bf4bb.webp');
    expect(imageSources).toContain('/media/icon_village_6f85d293.webp');
    expect(container.querySelectorAll('svg image[href*="icon_"]').length).toBe(0);

    for (const source of [
      '/media/icon_city_low_dae327a8.webp',
      '/media/icon_pass_471bf4bb.webp',
      '/media/icon_village_6f85d293.webp',
    ]) {
      const image = Array.from(container.querySelectorAll<HTMLImageElement>('[data-media-status] > img')).find((candidate) => candidate.getAttribute('src') === source);
      expect(image).toBeTruthy();
      expect(image?.parentElement?.getAttribute('data-media-status')).toBe('loading');

      fireEvent.load(image!);
      expect(image?.parentElement?.getAttribute('data-media-status')).toBe('ready');

      fireEvent.error(image!);
      const retriedImage = Array.from(container.querySelectorAll<HTMLImageElement>('[data-media-status] > img')).find((candidate) => candidate.src.includes(source.split('/').pop()!) && candidate.src.includes('retry=1'));
      expect(retriedImage).toBeTruthy();
      fireEvent.error(retriedImage!);
      expect(retriedImage?.parentElement?.getAttribute('data-media-status')).toBe('failed');

      const retryButton = retriedImage?.parentElement?.querySelector('button') as HTMLButtonElement;
      expect(retryButton?.textContent).toContain('重試');
      fireEvent.click(retryButton!);
      const manuallyRetriedImage = Array.from(container.querySelectorAll<HTMLImageElement>('[data-media-status] > img')).find((candidate) => candidate.src.includes(source.split('/').pop()!) && candidate.src.includes('retry=2'));
      fireEvent.load(manuallyRetriedImage!);
      expect(manuallyRetriedImage?.parentElement?.getAttribute('data-media-status')).toBe('ready');
    }
  });

  it.each([
    ['pendingSiegeNotification', '展開目標城防細節', '展開攻城', (state: any, army: any, enemyCity: any) => ({ armyName: army.name, targetName: enemyCity.name, targetNodeId: enemyCity.id, battleId: 'test-siege' })],
    ['pendingAmbushNotification', '展開突襲細節', '發起突襲', (state: any, army: any, enemyCity: any) => ({ armyName: army.name, targetName: enemyCity.name, targetNodeId: enemyCity.id, battleId: 'test-ambush' })],
    ['pendingEncounterResultNotification', '展開野戰細節', '確認', () => ({ outcome: 'victory', armyName: '測試軍', losses: 120, destinationName: '倉見府' })],
    ['pendingSiegeResultNotification', '展開攻城細節', '確認戰果', (state: any, army: any, enemyCity: any) => ({ outcome: 'victory', attackerFactionId: 'xiao', defenderFactionId: enemyCity.factionId, attackerArmyName: army.name, targetName: enemyCity.name, targetKind: 'city' })],
    ['pendingArmyArrivalNotification', '展開行軍細節', '確認', () => ({ kind: 'deployment', armyName: '測試軍', cityName: '倉見府' })],
    ['pendingDefenseNotification', '展開守城細節', '開啟守城介面', (state: any, army: any, enemyCity: any) => ({ targetName: state.cities[Object.keys(state.cities).find((id) => state.cities[id].factionId === 'xiao')!].name, targetNodeId: Object.keys(state.cities).find((id) => state.cities[id].factionId === 'xiao'), attackerFactionId: enemyCity.factionId, attackerArmyName: army.name })],
    ['pendingDiplomacyNotification', '展開外交細節', '確認', () => ({ diploType: 'alliance', message: '安氏遣使結盟。' })],
    ['pendingAllianceWarNotification', '展開同盟戰事細節', '以同盟名義參戰', () => ({ allyFactionId: 'an', enemyFactionId: 'yin' })],
    ['pendingHegemonyProclamationNotification', '展開稱霸影響', '詔告天下', () => ({ candidateFactionId: 'xiao', currentHegemonId: null })],
    ['pendingHegemonChangeNotification', '展開國力評比細節', '謹記天下大勢', () => ({ newHegemonId: 'xiao', oldHegemonId: null, forcedWarFactionIds: [] })],
    ['pendingHegemonTakeoverNotification', '展開宣戰後果', '立即宣戰', () => ({ newHegemonId: 'an', oldHegemonId: 'xiao' })],
    ['pendingVassalBreakawayNotification', '展開邦屬影響', '知悉', () => ({ factionId: 'an', formerHegemonId: 'xiao', reason: 'outgrew' })],
    ['pendingMediationNotification', '展開調停後果', '遵從調停', () => ({ mode: 'vassalConflict', hegemonId: 'xiao', attackerFactionId: 'an', defenderFactionId: 'yin' })],
    ['pendingVassalCallToArmsNotification', '展開徵召細節', '徵召附庸', () => ({ hegemonId: 'xiao', attackerFactionId: 'an' })],
    ['pendingMinisterDeathNotification', '展開職位處理細節', '前往任命', () => ({ officeName: '太尉', talentName: '蕭策' })],
    ['pendingRoyalBirthNotification', '展開宗府細節', '確認喜訊', () => ({ factionId: 'xiao', childName: '蕭明', gender: 'male' })],
    ['pendingRestorationRebellionNotification', '展開戰局細節', '整軍應戰', () => ({ factionId: 'an', factionName: '安氏丹陽', capitalName: '丹陽府', adjacentCityName: '東道城' })],
    ['pendingVictoryNotification', '展開終局條件', '記錄功業', () => ({ path: 'ba', title: '霸道稱雄', message: '所有在場政權皆為我國附庸。' })],
  ] as const)('%s 戰報可由真實事件卡展開並收合細節', (notificationKey, summary, actionLabel, createNotification) => {
    const state = initGameForFaction('xiao') as any;
    const army = Object.values(state.armies).find((candidate: any) => candidate.factionId === 'xiao') as any;
    const enemyCity = Object.values(state.cities).find((city: any) => city.factionId !== 'xiao') as any;
    state[notificationKey] = createNotification(state, army, enemyCity);
    const dispatch = vi.fn();
    gameContextMock.current = { state, dispatch };

    render(<GameMap />);
    fireEvent.click(screen.getByRole('button', { name: summary }));
    expect(screen.getByRole('button', { name: '收起戰報細節' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '收起戰報細節' }));
    expect(screen.queryByRole('button', { name: '收起戰報細節' })).toBeNull();
    const actionButton = screen.getByRole('button', { name: actionLabel });
    const reportCard = actionButton.closest('.mobile-battle-report-card');
    expect(reportCard).toBeTruthy();
    expect(reportCard?.classList.contains('mobile-battle-report-card')).toBe(true);
    expect(actionButton.closest('.mobile-battle-report-card')).toBe(reportCard);
    fireEvent.click(actionButton);
    expect(dispatch).toHaveBeenCalled();
    cleanup();
  });
});
