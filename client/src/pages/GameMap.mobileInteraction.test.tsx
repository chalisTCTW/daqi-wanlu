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
vi.mock('../components/game/MobileStrategicHud', () => ({ MobileStrategicHud: () => <div data-testid="mobile-hud" /> }));
vi.mock('../components/game/MobileCitySummary', () => ({ MobileCitySummary: () => <div data-testid="mobile-city-summary" /> }));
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

afterEach(cleanup);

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

    fireEvent.click(screen.getByRole('button', { name: '選取行動測試軍' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'SELECT_ARMY', armyId: army.id });

    state.selectedArmyId = army.id;
    gameContextMock.current = { state, dispatch };
    cleanup();
    render(<GameMap />);
    const updatedCanvas = screen.getByTestId('strategic-map-canvas');
    fireEvent.click(screen.getByLabelText(targetCity.name));
    expect(updatedCanvas.getAttribute('data-mobile-command-target')).toBe(targetCity.id);
  });
});
