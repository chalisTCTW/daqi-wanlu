import { describe, expect, it, vi, afterEach } from 'vitest';
import { GAME_CONSTANTS } from '../../../shared/gameData';
import { reducer, type GameState } from './GameContext';

function startPlayerGame(): GameState {
  return reducer(
    { era: 'tianming', tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId: 'xiao', era: 'tianming' },
  );
}

function makeDefeatedAnState(monthsSinceDefeat: number): GameState {
  const state = startPlayerGame();
  const capitalId = state.factions.an.capital;
  const connectingRoad = Object.values(state.roads).find((road) => road.from === capitalId || road.to === capitalId)!;
  const adjacentCityId = connectingRoad.from === capitalId ? connectingRoad.to : connectingRoad.from;
  const gameYear = 1431;
  const gameMonth = 2;
  const currentMonthIndex = gameYear * 12 + gameMonth;
  return {
    ...state,
    gameYear,
    gameMonth,
    elapsedSeconds: GAME_CONSTANTS.TIME_PER_MONTH,
    cities: {
      ...state.cities,
      [capitalId]: { ...state.cities[capitalId], factionId: 'xiao', isCapital: false },
      [adjacentCityId]: { ...state.cities[adjacentCityId], factionId: 'xiao', isCapital: false },
    },
    factions: {
      ...state.factions,
      xiao: { ...state.factions.xiao, cities: Array.from(new Set([...state.factions.xiao.cities, capitalId, adjacentCityId])), atWarWith: [] },
      an: { ...state.factions.an, cities: [], capital: '', troops: 0, food: 0, allies: [], atWarWith: [], relations: {} },
    },
    defeatedFactions: {
      an: { factionId: 'an', originalCapitalId: capitalId, defeatedAtMonthIndex: currentMonthIndex - monthsSinceDefeat, defeatedByFactionId: 'xiao' },
    },
  };
}

afterEach(() => vi.restoreAllMocks());

describe('滅國後復國暴動', () => {
  it('前三個月通過機率檢查時，會在原都城及一座相鄰我方城池復國並直接對玩家宣戰', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const prepared = makeDefeatedAnState(1);
    const capitalId = prepared.defeatedFactions!.an.originalCapitalId;
    const adjacentCityId = Object.values(prepared.roads).find((road) => road.from === capitalId || road.to === capitalId)!.from === capitalId
      ? Object.values(prepared.roads).find((road) => road.from === capitalId || road.to === capitalId)!.to
      : Object.values(prepared.roads).find((road) => road.from === capitalId || road.to === capitalId)!.from;
    const restored = reducer(prepared, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });

    expect(restored.defeatedFactions?.an).toBeUndefined();
    expect(restored.factions.an).toMatchObject({ capital: capitalId, cities: expect.arrayContaining([capitalId, adjacentCityId]), atWarWith: ['xiao'] });
    expect(restored.factions.xiao.atWarWith).toContain('an');
    expect(restored.cities[capitalId].factionId).toBe('an');
    expect(restored.cities[adjacentCityId].factionId).toBe('an');
    expect(restored.pendingRestorationRebellionNotification).toMatchObject({ factionId: 'an', capitalName: prepared.cities[capitalId].name, adjacentCityName: prepared.cities[adjacentCityId].name });
    expect(restored.phase).toBe('paused');
  });

  it('復國窗口超過六個月後會清除紀錄，且不再進行機率檢查', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const expired = reducer(makeDefeatedAnState(7), { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });

    expect(expired.defeatedFactions?.an).toBeUndefined();
    expect(expired.factions.an.cities).toHaveLength(0);
    expect(expired.pendingRestorationRebellionNotification).toBeUndefined();
  });
});
