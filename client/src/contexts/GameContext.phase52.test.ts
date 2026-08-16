import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMarchTimePerStep, reducer, UNIT_COMBAT_RULES, type GameState } from './GameContext';

function makeEncounterState(playerUnits: Record<string, number>, enemyUnits: Record<string, number>): GameState {
  return {
    phase: 'paused',
    playerFactionId: 'xiao',
    playerNickname: null,
    era: 'tianming',
    gameYear: 1416,
    gameMonth: 1,
    elapsedSeconds: 0,
    selectedNodeId: null,
    selectedFarmId: null,
    selectedPassId: null,
    selectedFactionCapital: null,
    logs: [],
    factions: {
      xiao: { id: 'xiao', name: '蕭氏大祁', food: 0, troops: 0, capital: 'xCity', cities: ['xCity'], isPlayer: true, isAI: false, allies: [], atWarWith: ['yin'], difficulty: 1, ruler: '蕭君', rulerAge: 20, rulerGender: 'male', relations: { yin: 0 }, royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 0 }, warStats: { yin: { totalTroopsLost: 0 } }, peaceCooldownUntil: {} },
      yin: { id: 'yin', name: '殷氏鶴島', food: 0, troops: 0, capital: 'yCity', cities: ['yCity'], isPlayer: false, isAI: true, allies: [], atWarWith: ['xiao'], difficulty: 1, ruler: '殷君', rulerAge: 20, rulerGender: 'male', relations: { xiao: 0 }, royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 0 }, warStats: { xiao: { totalTroopsLost: 0 } }, peaceCooldownUntil: {} },
    },
    cities: {
      xCity: { id: 'xCity', name: '倉見府', factionId: 'xiao', isCapital: true, level: 1, durability: 100, maxDurability: 100, garrisonTroops: 0 },
      yCity: { id: 'yCity', name: '鶴島府', factionId: 'yin', isCapital: true, level: 1, durability: 100, maxDurability: 100, garrisonTroops: 0 },
    },
    farms: {}, passes: {}, roads: {}, diplomacyActions: {}, activePolicies: {}, completedPolicies: {}, talentAssignments: {}, courtTalents: {}, recruitedTalents: {}, villages: {}, rebelFactions: {},
    armies: {
      xArmy: { id: 'xArmy', factionId: 'xiao', name: '文軍', troops: 1000, tier: 1, power: 60, stationedAt: 'xCity', isMoving: true, marchPath: ['xCity', 'yCity'], marchStep: 0, marchProgress: 0, marchTotalTime: 20, trainingProgress: 0, isTraining: false, unitComposition: playerUnits },
      yArmy: { id: 'yArmy', factionId: 'yin', name: '武軍', troops: 1000, tier: 1, power: 60, stationedAt: 'yCity', isMoving: true, marchPath: ['yCity', 'xCity'], marchStep: 0, marchProgress: 0, marchTotalTime: 20, trainingProgress: 0, isTraining: false, unitComposition: enemyUnits },
    },
    battles: {
      xBattle: { id: 'xBattle', attackerFaction: 'xiao', defenderFaction: 'yin', targetNodeId: 'yCity', armyId: 'xArmy', troops: 1000, progress: 0, path: ['xCity', 'yCity'], currentStep: 0, tactics: [], defenseTactics: [], status: 'marching' },
      yBattle: { id: 'yBattle', attackerFaction: 'yin', defenderFaction: 'xiao', targetNodeId: 'xCity', armyId: 'yArmy', troops: 1000, progress: 0, path: ['yCity', 'xCity'], currentStep: 0, tactics: [], defenseTactics: [], status: 'marching' },
    },
    gameSpeed: 1,
    showCourtPanel: false, academyVisitors: [], showCapitalPanel: false, capitalPanelTab: 'army', selectedArmyId: null,
    encounterData: { id: 'encounter', battle1Id: 'xBattle', battle2Id: 'yBattle', army1Id: 'xArmy', army2Id: 'yArmy', faction1Id: 'xiao', faction2Id: 'yin', troops1: 1000, troops2: 1000, power1: 60, power2: 60, playerSide: 1, chosenTactics: [], resolved: false },
    tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {}, passagePermissions: {}, passageResults: [], hegemonyState: { hegemonId: null },
  } as unknown as GameState;
}

function makeTrainingState(): GameState {
  const started = reducer({ era: 'tianming', tutorialEnabled: false } as GameState, { type: 'START_GAME', factionId: 'xiao', era: 'tianming' });
  return {
    ...started,
    factions: { ...started.factions, xiao: { ...started.factions.xiao, troops: 10000 } },
    armies: {
      veteran: { id: 'veteran', factionId: 'xiao', name: '文軍', tier: 2, troops: 10000, power: 100, stationedAt: started.factions.xiao.capital, isMoving: false, marchPath: [], marchStep: 0, marchProgress: 0, marchTotalTime: 0, trainingProgress: 0, isTraining: false, generalTalentId: 'test-general', unitComposition: { '步兵': 10000 }, targetTroops: 10000, targetComposition: { '步兵': 10000 } },
    },
    courtTalents: { ...started.courtTalents, xiao: [{ talentId: 'test-general', role: 'general', armyId: 'veteran' }] },
    talentAssignments: {},
  } as unknown as GameState;
}

afterEach(() => vi.restoreAllMocks());

describe('beta.0.11 兵種、野戰與訓練規則', () => {
  it('以步兵 100 為基準，保留車兵 110 與弓弩兵最新相剋規格', () => {
    expect(UNIT_COMBAT_RULES['步兵'].baseDamage).toBe(100);
    expect(UNIT_COMBAT_RULES['車兵']).toMatchObject({ baseDamage: 110, siegeDurabilityBonus: 10 });
    expect(UNIT_COMBAT_RULES['弓弩兵']).toMatchObject({ firstStrikeDamage: 30, bonuses: { '步兵': 20, '車兵': 20, '水兵': 20, '騎兵': 20 } });
    expect(UNIT_COMBAT_RULES['弓弩兵'].bonuses['火兵']).toBeUndefined();
    expect(UNIT_COMBAT_RULES['弓弩兵'].bonuses['重裝鐵騎']).toBeUndefined();
  });

  it('混編野戰先結算弓弩兵先手，且依兵種相剋判定勝方並提供戰果通知', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const result = reducer(makeEncounterState({ '弓弩兵': 1000 }, { '步兵': 1000 }), { type: 'RESOLVE_ENCOUNTER', tactics: [] });

    expect(result.armies.xArmy.troops).toBe(1000);
    expect(result.armies.yArmy.troops).toBe(328); // 先手 180 後，敗軍以 40% 生還。
    expect(result.pendingEncounterResultNotification).toMatchObject({ outcome: 'victory', armyId: 'xArmy', losses: 0, destinationKind: 'continue' });
    expect(result.phase).toBe('paused');
  });

  it('完全相同的野戰改為 50% 擲骰，不再固定由第二支軍隊獲勝', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.49).mockReturnValue(0);
    const result = reducer(makeEncounterState({ '步兵': 1000 }, { '步兵': 1000 }), { type: 'RESOLVE_ENCOUNTER', tactics: [] });

    expect(result.pendingEncounterResultNotification?.outcome).toBe('victory');
  });

  it('和平後仍抵達敵城的玩家軍隊必須停在一次性突襲確認，不得自動開始攻城', () => {
    const state = makeEncounterState({ '步兵': 1000 }, { '步兵': 1000 });
    state.phase = 'playing';
    state.factions.xiao.atWarWith = [];
    state.factions.yin.atWarWith = [];
    state.armies.yArmy = { ...state.armies.yArmy, isMoving: true, stationedAt: null, marchPath: ['yCity', 'xCity'] };
    delete state.battles.yBattle;
    state.encounterData = undefined;

    const result = reducer(state, { type: 'TICK', deltaSeconds: 20 });

    expect(result.battles.xBattle?.status).toBe('ambush-ready');
    expect(result.pendingAmbushNotification).toMatchObject({ armyId: 'xArmy', targetNodeId: 'yCity', targetName: '鶴島府' });
    expect(result.pendingSiegeNotification).toBeUndefined();
    expect(result.phase).toBe('paused');
  });

  it('依兵種占比套用正確的行軍速度，而非將騎兵固定套用為 50% 加速', () => {
    const state = makeEncounterState({ '騎兵': 1000 }, { '步兵': 1000 });
    expect(getMarchTimePerStep(state, state.armies.xArmy)).toBeCloseTo(20 / 1.2, 6);
    expect(getMarchTimePerStep(state, { ...state.armies.xArmy, unitComposition: { '水兵': 1000 } })).toBeCloseTo(20 / 1.1, 6);
    expect(getMarchTimePerStep(state, { ...state.armies.xArmy, unitComposition: { '重裝鐵騎': 1000 } })).toBeCloseTo(20 / 0.9, 6);
  });

  it('補入戰力 60 的新兵後按兵力比例降低戰力，並必須完成三個月訓練才能回升十點', () => {
    const reinforced = reducer(makeTrainingState(), { type: 'ASSIGN_TROOPS', armyId: 'veteran', troops: 5000 });
    expect(reinforced.armies.veteran.power).toBe(87);

    const training = reducer(reinforced, { type: 'START_TRAINING', armyId: 'veteran' });
    expect(training.armies.veteran).toMatchObject({ isTraining: true, trainingProgress: 0, trainingTarget: 97 });
    expect(training.talentAssignments['test-general']).toMatchObject({ type: 'training', armyId: 'veteran' });

    const beforeCompletion = reducer(training, { type: 'TICK', deltaSeconds: 89 });
    expect(beforeCompletion.armies.veteran).toMatchObject({ isTraining: true, trainingProgress: 89, power: 87 });
    const completed = reducer(beforeCompletion, { type: 'TICK', deltaSeconds: 1 });
    expect(completed.armies.veteran).toMatchObject({ isTraining: false, power: 97, trainingProgress: 0 });
    expect(completed.talentAssignments['test-general']).toBeUndefined();
  });
});
