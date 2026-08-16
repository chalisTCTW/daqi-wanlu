import { describe, expect, it } from 'vitest';
import { CITY_BUILD_DISTANCE_UNIT, GAME_CONSTANTS, MAP_NODES, POLICY_TREES } from '../../../shared/gameData';
import { normalizeLoadedGame, reducer, type GameState } from './GameContext';

function startPlayerGame(): GameState {
  return reducer(
    { era: 'tianming', tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId: 'xiao', era: 'tianming' },
  );
}

function withAbundantResources(state: GameState): GameState {
  const factionId = state.playerFactionId!;
  return {
    ...state,
    factions: {
      ...state.factions,
      [factionId]: { ...state.factions[factionId], food: 1_000_000, troops: 1_000_000 },
    },
  };
}

describe('Phase 54：建設、任命與宗府修正', () => {
  it('新城池僅可在己方城池一個基準單位內建立，並原子建立可保留的個人道路', () => {
    const state = withAbundantResources(startPlayerGame());
    const capitalId = state.factions.xiao.capital;
    const capitalNode = MAP_NODES[capitalId];

    const withinRange = reducer(state, {
      type: 'BUILD_CITY',
      nodeId: 'player-built-city',
      name: '新築城',
      x: capitalNode.x + CITY_BUILD_DISTANCE_UNIT - 1,
      y: capitalNode.y,
      connectTo: capitalId,
    });
    const road = Object.values(withinRange.roads).find((item) => item.from === 'player-built-city' && item.to === capitalId);

    expect(withinRange.cities['player-built-city']).toMatchObject({ x: capitalNode.x + CITY_BUILD_DISTANCE_UNIT - 1, y: capitalNode.y });
    expect(road).toMatchObject({ factionId: 'xiao', isPlayerBuilt: true, isBuilt: false });
    expect(normalizeLoadedGame(withinRange).roads[road!.id]).toMatchObject({
      from: 'player-built-city', to: capitalId, isPlayerBuilt: true,
    });

    const outOfRange = reducer(state, {
      type: 'BUILD_CITY',
      nodeId: 'too-distant-city',
      name: '遠方城',
      x: capitalNode.x + CITY_BUILD_DISTANCE_UNIT * 10,
      y: capitalNode.y,
    });
    expect(outOfRange.cities['too-distant-city']).toBeUndefined();
  });

  it('新城工程會在固定工期內落成，且缺少進度欄位的舊存檔會被補正後續算', () => {
    const state = withAbundantResources(startPlayerGame());
    const capitalId = state.factions.xiao.capital;
    const capitalNode = MAP_NODES[capitalId];
    const started = reducer(state, {
      type: 'BUILD_CITY',
      nodeId: 'city-custom-legacy-project',
      name: '驗收新城',
      x: capitalNode.x + CITY_BUILD_DISTANCE_UNIT - 1,
      y: capitalNode.y,
      connectTo: capitalId,
    });
    const legacySavedState = {
      ...started,
      cities: {
        ...started.cities,
        'city-custom-legacy-project': {
          ...started.cities['city-custom-legacy-project'],
          isNewCity: undefined,
          constructionType: undefined,
          buildProgress: undefined,
        },
      },
    };

    const restored = normalizeLoadedGame(legacySavedState);
    expect(restored.cities['city-custom-legacy-project']).toMatchObject({
      isUpgrading: true,
      isNewCity: true,
      constructionType: 'new-city',
      buildProgress: 0,
    });

    const completed = reducer(restored, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.CITY_BUILD_TIME });
    expect(completed.cities['city-custom-legacy-project']).toMatchObject({
      isUpgrading: false,
      isNewCity: false,
      buildProgress: 100,
    });
    expect(completed.logs.some((log) => log.text.includes('驗收新城落成'))).toBe(true);
  });

  it('禮賢館人才不得直接主持政策，已任官朝臣則可啟動無前置政策', () => {
    const state = withAbundantResources(startPlayerGame());
    const ministerId = state.courtTalents.xiao[0].talentId;
    const firstPolicy = POLICY_TREES.find((policy) => !policy.prerequisite)!;

    const idleAttempt = reducer(state, { type: 'START_POLICY', factionId: 'xiao', policyId: firstPolicy.id, ministerId });
    expect(idleAttempt.activePolicies).toEqual(state.activePolicies);

    const appointedState: GameState = {
      ...state,
      courtTalents: {
        ...state.courtTalents,
        xiao: state.courtTalents.xiao.map((assignment) => assignment.talentId === ministerId
          ? { ...assignment, role: 'minister' }
          : assignment),
      },
    };
    const appointedAttempt = reducer(appointedState, { type: 'START_POLICY', factionId: 'xiao', policyId: firstPolicy.id, ministerId });
    expect(Object.values(appointedAttempt.activePolicies)).toHaveLength(1);
  });

  it('宗府待迎娶佳人可依現有皇后狀態正確任命為皇后或妃嬪', () => {
    const state = startPlayerGame();
    const faction = state.factions.xiao;
    const withFirstCandidate: GameState = {
      ...state,
      factions: {
        ...state.factions,
        xiao: {
          ...faction,
          royalFamily: {
            ...faction.royalFamily,
            consorts: [],
            pendingConsort: { id: 'candidate-1', name: '沈氏', age: 19, role: 'consort' },
          },
        },
      },
    };
    const afterEmpress = reducer(withFirstCandidate, { type: 'MARRY_CONSORT', factionId: 'xiao' });
    expect(afterEmpress.factions.xiao.royalFamily.consorts[0]).toMatchObject({ name: '沈氏', role: 'empress' });

    const withSecondCandidate: GameState = {
      ...afterEmpress,
      factions: {
        ...afterEmpress.factions,
        xiao: {
          ...afterEmpress.factions.xiao,
          royalFamily: {
            ...afterEmpress.factions.xiao.royalFamily,
            pendingConsort: { id: 'candidate-2', name: '李氏', age: 20, role: 'empress' },
          },
        },
      },
    };
    const afterConsort = reducer(withSecondCandidate, { type: 'MARRY_CONSORT', factionId: 'xiao' });
    expect(afterConsort.factions.xiao.royalFamily.consorts[1]).toMatchObject({ name: '李氏', role: 'consort' });
  });

  it('同城多農田可分別建造、完成並讓其中一座獨立升級', () => {
    const state = withAbundantResources(startPlayerGame());
    const capitalId = state.factions.xiao.capital;
    const afterFirstBuild = reducer(state, { type: 'BUILD_FARM', nodeId: capitalId });
    const afterSecondBuild = reducer(afterFirstBuild, { type: 'BUILD_FARM', nodeId: capitalId });
    const additionalFarms = Object.values(afterSecondBuild.farms).filter((farm) => farm.nodeId === capitalId && farm.id !== `farm-${capitalId}`);

    expect(additionalFarms).toHaveLength(2);
    expect(new Set(additionalFarms.map((farm) => `${farm.x},${farm.y}`)).size).toBe(2);

    const completed = reducer(afterSecondBuild, { type: 'TICK', deltaSeconds: 100 });
    expect(additionalFarms.map((farm) => completed.farms[farm.id].isUpgrading)).toEqual([false, false]);

    const upgraded = reducer(completed, { type: 'UPGRADE_FARM', farmId: additionalFarms[0].id });
    const fullyResolved = reducer(upgraded, { type: 'TICK', deltaSeconds: 100 });
    expect(fullyResolved.farms[additionalFarms[0].id].level).toBe(2);
    expect(fullyResolved.farms[additionalFarms[1].id].level).toBe(1);
  });
});
