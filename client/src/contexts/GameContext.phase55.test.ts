import { afterEach, describe, expect, it, vi } from 'vitest';
import { populationCapacity } from '../lib/economy';
import { GAME_CONSTANTS } from '../../../shared/gameData';
import { getAIActions } from '../game/aiLogic';
import { normalizeLoadedGame, reducer, type GameState } from './GameContext';

function startPlayerGame(): GameState {
  return reducer(
    { era: 'tianming', tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId: 'xiao', era: 'tianming' },
  );
}

function targetIdFor(state: GameState, factionId = state.playerFactionId!): string {
  return Object.keys(state.factions).find((id) => id !== factionId)!;
}

const PASSAGE_TEST_CLOCK_MS = 12 * GAME_CONSTANTS.TIME_PER_MONTH * 1000;

function withPassage(
  state: GameState,
  options: { factionId?: string; targetFactionId?: string; relation?: number; establishedAt?: number; allied?: boolean; vassalOf?: string } = {},
): GameState {
  const factionId = options.factionId || state.playerFactionId!;
  const targetFactionId = options.targetFactionId || targetIdFor(state, factionId);
  const faction = state.factions[factionId];
  const establishedAt = options.establishedAt ?? PASSAGE_TEST_CLOCK_MS - 6 * GAME_CONSTANTS.TIME_PER_MONTH * 1000;
  return {
    ...state,
    elapsedSeconds: PASSAGE_TEST_CLOCK_MS / 1000,
    factions: {
      ...state.factions,
      [factionId]: {
        ...faction,
        relations: { ...faction.relations, [targetFactionId]: options.relation ?? 20 },
        allies: options.allied ? Array.from(new Set([...faction.allies, targetFactionId])) : faction.allies.filter((id) => id !== targetFactionId),
        vassalOf: options.vassalOf,
      },
    },
    passagePermissions: { ...state.passagePermissions, [factionId]: [targetFactionId] },
    passageEstablishedAt: { ...(state.passageEstablishedAt || {}), [`${factionId}:${targetFactionId}`]: establishedAt },
  };
}

afterEach(() => vi.restoreAllMocks());

describe('Phase 55：Beta.0.15 人口平衡與撤回借道', () => {
  it('城池人口在長期結算後不會超過承載上限', () => {
    const state = startPlayerGame();
    const cityId = state.factions.xiao.capital;
    const settled = reducer(state, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 120 });
    const city = settled.cities[cityId];
    const production = Object.values(settled.farms).filter((farm) => farm.nodeId === city.nodeId && !farm.isNewFarm).reduce((sum, farm) => sum + farm.production, 0);
    expect(city.population).toBeLessThanOrEqual(populationCapacity(city.level, production));
    expect(city.population).toBeGreaterThan(state.cities[cityId].population * 0.9);
  });

  it('既有存檔載入時會補回人口基準並壓回人口上限', () => {
    const state = startPlayerGame();
    const cityId = state.factions.xiao.capital;
    const legacy = {
      ...state,
      cities: { ...state.cities, [cityId]: { ...state.cities[cityId], population: 9_999_999, populationBaseline: undefined } },
      passageEstablishedAt: undefined,
    } as GameState;
    const migrated = normalizeLoadedGame(legacy);
    expect(migrated.cities[cityId].population).toBeLessThanOrEqual(migrated.cities[cityId].populationBaseline! + 200_000);
    expect(migrated.passageEstablishedAt).toEqual({});
  });

  it('同盟、附庸、好感過高與未滿六個月時均不得撤回借道', () => {
    const state = startPlayerGame();
    const targetFactionId = targetIdFor(state);
    const blockedStates = [
      withPassage(state, { targetFactionId, allied: true }),
      withPassage(state, { targetFactionId, vassalOf: targetFactionId }),
      withPassage(state, { targetFactionId, relation: 30 }),
      withPassage(state, { targetFactionId, establishedAt: PASSAGE_TEST_CLOCK_MS - 5 * GAME_CONSTANTS.TIME_PER_MONTH * 1000 }),
    ];
    for (const blocked of blockedStates) {
      expect(reducer(blocked, { type: 'WITHDRAW_PASSAGE', targetFactionId })).toBe(blocked);
    }
  });

  it('撤回借道會歷經三個月程序，完成後移除通行權與成立時間', () => {
    const state = withPassage(startPlayerGame());
    const targetFactionId = targetIdFor(state);
    const started = reducer(state, { type: 'WITHDRAW_PASSAGE', targetFactionId });
    const action = Object.values(started.diplomacyActions).find((item) => item.type === 'withdrawPassage');
    expect(action).toMatchObject({ totalMonths: 3, fromFaction: 'xiao', toFaction: targetFactionId });
    const completed = reducer(started, { type: 'TICK', deltaSeconds: 3 * GAME_CONSTANTS.TIME_PER_MONTH });
    expect(completed.passagePermissions.xiao || []).not.toContain(targetFactionId);
    expect(completed.passageEstablishedAt?.[`xiao:${targetFactionId}`]).toBeUndefined();
    expect(Object.values(completed.diplomacyActions).some((item) => item.type === 'withdrawPassage')).toBe(false);
  });

  it('AI 在符合相同資格時會主動啟動撤回借道程序', () => {
    const state = startPlayerGame();
    const aiFactionId = targetIdFor(state);
    const targetFactionId = state.playerFactionId!;
    const eligible = withPassage(state, {
      factionId: aiFactionId,
      targetFactionId,
      relation: 20,
      establishedAt: PASSAGE_TEST_CLOCK_MS - 6 * GAME_CONSTANTS.TIME_PER_MONTH * 1000,
    });
    const actions = getAIActions(eligible);
    expect(actions).toContainEqual({ type: 'WITHDRAW_PASSAGE', factionId: aiFactionId, targetFactionId });
  });
});
