import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const { mockUseGame } = vi.hoisted(() => ({ mockUseGame: vi.fn() }));

vi.mock('../../contexts/GameContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../contexts/GameContext')>();
  return { ...actual, useGame: mockUseGame };
});

import { CityPanel } from './CityPanel';

function createState(isUnderSiege: boolean) {
  const defenderArmy = {
    id: 'defender-army', name: '北軍', factionId: 'qi', troops: 3200, power: 80,
    stationedAt: 'city', isMoving: false, marchPath: [], unitComposition: { 步兵: 3200 },
  };
  const attackerArmy = {
    id: 'attacker-army', name: '文軍', factionId: 'an', troops: 2400, power: 75,
    stationedAt: 'enemy-home', isMoving: false, marchPath: [], unitComposition: { 步兵: 2400 },
  };
  return {
    playerFactionId: 'qi', farms: {}, courtTalents: { qi: [] }, recruitedTalents: {},
    factions: {
      qi: { id: 'qi', name: '大祁', color: '#223366', food: 10000, troops: 5000, atWarWith: isUnderSiege ? ['an'] : [] },
      an: { id: 'an', name: '安氏', color: '#aa3333', food: 10000, troops: 5000, atWarWith: isUnderSiege ? ['qi'] : [] },
    },
    cities: {
      city: { id: 'city', name: '倉見', factionId: 'qi', isCapital: true, level: 2, population: 12000, garrisonTroops: 1000, durability: 4000, maxDurability: 4000 },
    },
    armies: { 'defender-army': defenderArmy, 'attacker-army': attackerArmy },
    battles: isUnderSiege ? {
      battle: { id: 'battle', attackerFaction: 'an', defenderFaction: 'qi', targetNodeId: 'city', armyId: 'attacker-army', troops: 2400, status: 'attacking', tactics: [], defenseTactics: [] },
    } : {},
  };
}

describe('CityPanel 中央駐軍呈現', () => {
  it('一般城池應顯示中央駐軍、軍隊名稱與兵力', () => {
    mockUseGame.mockReturnValue({ state: createState(false), dispatch: vi.fn() });

    const html = renderToStaticMarkup(<CityPanel cityId="city" />);

    expect(html).toContain('中央駐軍');
    expect(html).toContain('1 軍・3.2K 人');
    expect(html).toContain('北軍');
    expect(html).toContain('3.2K 人');
  });

  it('圍城中的城池仍應顯示中央駐軍與守方駐軍詳情', () => {
    mockUseGame.mockReturnValue({ state: createState(true), dispatch: vi.fn() });

    const html = renderToStaticMarkup(<CityPanel cityId="city" />);

    expect(html).toContain('中央駐軍');
    expect(html).toContain('此城正在被圍攻');
    expect(html).toContain('駐軍');
    expect(html).toContain('北軍');
    expect(html).toContain('兵力：3.2K');
  });
});
