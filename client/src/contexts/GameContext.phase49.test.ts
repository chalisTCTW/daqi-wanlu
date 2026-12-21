import { describe, expect, it, vi } from 'vitest';
import { GAME_CONSTANTS } from '../../../shared/gameData';
import { reducer, type GameState } from './GameContext';

function makeDiplomacyState(): GameState {
  return {
    playerFactionId: 'player', phase: 'playing', elapsedSeconds: 0, gameMonth: 1, gameYear: 1416,
    factions: {
      player: { id: 'player', name: '大祁', isPlayer: true, isAI: false, food: 10000, troops: 0, capital: 'home', cities: ['home'], allies: ['ally'], atWarWith: [], relations: { ally: 60, enemy: 0 }, peaceCooldownUntil: {}, ruler: '蕭恩開', rulerAge: 14, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 } },
      ally: { id: 'ally', name: '韓氏', isPlayer: false, isAI: true, food: 10000, troops: 0, capital: 'allyHome', cities: ['allyHome'], allies: ['player'], atWarWith: [], relations: { player: 60, enemy: 0 }, peaceCooldownUntil: {}, ruler: '韓氏君主', rulerAge: 30, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 } },
      enemy: { id: 'enemy', name: '殷氏', isPlayer: false, isAI: true, food: 10000, troops: 0, capital: 'enemyHome', cities: ['enemyHome'], allies: [], atWarWith: [], relations: { player: 0, ally: 0 }, peaceCooldownUntil: {}, ruler: '殷氏君主', rulerAge: 30, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 } },
    },
    cities: { home: { id: 'home', nodeId: 'home', factionId: 'player', isCapital: true, level: 1 }, allyHome: { id: 'allyHome', nodeId: 'allyHome', factionId: 'ally', isCapital: true, level: 1 }, enemyHome: { id: 'enemyHome', nodeId: 'enemyHome', factionId: 'enemy', isCapital: true, level: 1 } },
    armies: {}, farms: {}, villages: {}, passes: {}, roads: {}, battles: {}, diplomacyActions: {}, activePolicies: {}, completedPolicies: {}, talentAssignments: {}, courtTalents: {}, recruitedTalents: {}, academyVisitors: [], rebelFactions: {},
    passagePermissions: {}, passageResults: [], logs: [], selectedNodeId: null, selectedFarmId: null, selectedPassId: null, selectedFactionCapital: null, showCourtPanel: false, showCapitalPanel: false, capitalPanelTab: 'court', selectedArmyId: null, encounterData: null,
    tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {}, gameSpeed: 1,
  } as unknown as GameState;
}

function makeAttackState(targetIsCapital: boolean): GameState {
  const state = makeDiplomacyState();
  return {
    ...state,
    factions: {
      ...state.factions,
      player: { ...state.factions.player, atWarWith: ['enemy'] },
      enemy: { ...state.factions.enemy, atWarWith: ['player'] },
    },
    cities: {
      ...state.cities,
      enemyHome: { ...state.cities.enemyHome, isCapital: targetIsCapital },
    },
    roads: { road: { id: 'road', from: 'home', to: 'enemyHome', isBuilt: true } },
    // 敵城旁設有關隘：過去此類資料會錯誤把城市攻擊轉成關隘戰。
    passes: { borderPass: { id: 'borderPass', from: 'home', to: 'enemyHome', factionId: 'enemy', level: 1 } },
    armies: {
      army: { id: 'army', factionId: 'player', name: '文軍', troops: 10000, tier: 1, power: 100, stationedAt: 'home', isMoving: false, marchPath: [], marchStep: 0, marchProgress: 0 },
    },
  } as unknown as GameState;
}

describe('Phase 49 行軍與外交共用規則', () => {
  it('宣戰應先建立三個月外交任務，而非立即進入交戰', () => {
    const pending = reducer(makeDiplomacyState(), { type: 'START_WAR_DIPLOMACY', fromFaction: 'player', toFaction: 'enemy' });
    const action = Object.values(pending.diplomacyActions)[0];

    expect(pending.factions.player.atWarWith).toEqual([]);
    expect(action).toMatchObject({ type: 'war', fromFaction: 'player', toFaction: 'enemy', totalMonths: 3 });
    expect(action.duration).toBe(3 * GAME_CONSTANTS.TIME_PER_MONTH);
  });

  it('同盟、附庸或中立等非交戰政權皆可開始三個月借道程序', () => {
    const pending = reducer(makeDiplomacyState(), { type: 'REQUEST_PASSAGE', targetFactionId: 'ally', food: 1000 });
    const action = Object.values(pending.diplomacyActions)[0];

    expect(pending.passagePermissions.player || []).toEqual([]);
    expect(action).toMatchObject({ type: 'passage', fromFaction: 'player', toFaction: 'ally', totalMonths: 3, foodOffer: 1000 });
  });

  it('借道在三個月後結算，並僅在非交戰狀態下必定授予通行權', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.999);
    try {
      const pending = reducer(makeDiplomacyState(), { type: 'REQUEST_PASSAGE', targetFactionId: 'ally', food: 1000 });
      const resolved = reducer(pending, { type: 'TICK', deltaSeconds: 3 * GAME_CONSTANTS.TIME_PER_MONTH });
      expect(resolved.passagePermissions.player).toContain('ally');
      expect(resolved.passageResults.at(-1)).toMatchObject({ targetFactionId: 'ally', success: true });
    } finally {
      random.mockRestore();
    }
  });

  it('第三方完成對盟國的宣戰程序時，玩家應收到即時同盟援戰選擇', () => {
    const pending = reducer(makeDiplomacyState(), { type: 'START_WAR_DIPLOMACY', fromFaction: 'enemy', toFaction: 'ally' });
    const declared = reducer(pending, { type: 'TICK', deltaSeconds: 3 * GAME_CONSTANTS.TIME_PER_MONTH });

    expect(declared.factions.enemy.atWarWith).toContain('ally');
    expect(declared.pendingAllianceWarNotification).toEqual({ allyFactionId: 'ally', enemyFactionId: 'enemy' });
    expect(declared.phase).toBe('paused');
  });

  it.each([
    ['一般城池', false],
    ['敵國首都', true],
  ])('進攻%s時，路上的敵方關隘須先攻破，破關後續行攻城', (_scenario, targetIsCapital) => {
    const attacked = reducer(makeAttackState(targetIsCapital), {
      type: 'ATTACK', targetNodeId: 'enemyHome', troops: 5000, path: ['home', 'enemyHome'], armyId: 'army', tactics: ['火攻'],
    });
    const battle = Object.values(attacked.battles)[0];

    expect(battle).toMatchObject({ targetNodeId: 'enemyHome', armyId: 'army', status: 'attacking', targetPassId: 'borderPass', tactics: [] });
    expect(attacked.armies.army.isMoving).toBe(true);

    const weakened = { ...attacked, passes: { ...attacked.passes, borderPass: { ...attacked.passes.borderPass, durability: 1, maxDurability: 10000, garrison: 0 } } };
    const breached = reducer(weakened, { type: 'TICK', deltaSeconds: 1 });
    const continuing = Object.values(breached.battles)[0];
    expect(breached.passes.borderPass.factionId).toBe('player');
    expect(continuing).toMatchObject({ targetNodeId: 'enemyHome', status: 'marching' });
    expect(continuing.targetPassId).toBeUndefined();
  });

  it('中立政權的關隘沒有借道許可時不可通過', () => {
    const state = makeAttackState(false);
    const neutral = { ...state, passes: { borderPass: { ...state.passes.borderPass, factionId: 'neutral' } } };
    const attacked = reducer(neutral, { type: 'ATTACK', targetNodeId: 'enemyHome', troops: 5000, path: ['home', 'enemyHome'], armyId: 'army' });
    expect(Object.values(attacked.battles)).toHaveLength(0);
  });
});
