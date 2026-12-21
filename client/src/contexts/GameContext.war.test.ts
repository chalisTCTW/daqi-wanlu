import { describe, expect, it } from 'vitest';
import { DEFENSE_TACTICS, findShortestPath, normalizeLoadedGame, PEACE_TRUCE_DURATION_MS, PEACE_TRUCE_MONTHS, reducer, settleDefeatedAIWars, SIEGE_TACTICS, type GameState } from './GameContext';
import { gameClockMs } from '../lib/gameClock';

function makeCapitalSiegeState(previousWarCount: number): GameState {
  return {
    playerFactionId: 'attacker',
    playerNickname: null,
    phase: 'playing',
    era: '天命青龍',
    elapsedSeconds: 0,
    gameMonth: 1,
    gameYear: 1416,
    selectedNodeId: null, selectedFarmId: null, selectedPassId: null, selectedFactionCapital: null,
    logs: [],
    factions: {
      attacker: {
        id: 'attacker', name: '攻方', color: '#a00', food: 100000, troops: 0,
        capital: 'attackerStart', cities: ['attackerStart'], isPlayer: true, isAI: false,
        allies: [], atWarWith: [], difficulty: 1, ruler: '攻方君主', relations: { defender: 20 },
        rulerAge: 30, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 },
        warHistory: previousWarCount ? { defender: previousWarCount } : {}, peaceCooldownUntil: {},
      },
      defender: {
        id: 'defender', name: '守方', color: '#0a0', food: 100000, troops: 0,
        capital: 'defenderCapital', cities: ['defenderCapital', 'defenderHighCity'], isPlayer: false, isAI: true,
        allies: [], atWarWith: [], difficulty: 1, ruler: '守方君主', relations: { attacker: 20 },
        rulerAge: 30, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 },
        warHistory: previousWarCount ? { attacker: previousWarCount } : {}, peaceCooldownUntil: {},
      },
    },
    cities: {
      attackerStart: { id: 'attackerStart', name: '攻方起點', factionId: 'attacker', isCapital: true, level: 1, durability: 100, maxDurability: 100, garrisonTroops: 0 },
      defenderCapital: { id: 'defenderCapital', name: '守方首都', factionId: 'defender', isCapital: true, level: 2, durability: 1, maxDurability: 100, garrisonTroops: 0 },
      defenderHighCity: { id: 'defenderHighCity', name: '最高級城池', factionId: 'defender', isCapital: false, level: 4, durability: 100, maxDurability: 100, garrisonTroops: 0 },
    },
    farms: {}, passes: {}, roads: {}, diplomacyActions: {}, activePolicies: {}, completedPolicies: {}, talentAssignments: {}, courtTalents: {}, recruitedTalents: {},
    armies: {
      attackingArmy: { id: 'attackingArmy', factionId: 'attacker', name: '先鋒軍', troops: 30000, tier: 3, power: 100, stationedAt: 'attackerStart', isMoving: true, marchPath: ['attackerStart', 'defenderCapital'], marchStep: 1, marchProgress: 1 },
    },
    battles: {
      capitalSiege: { id: 'capitalSiege', attackerFaction: 'attacker', defenderFaction: 'defender', targetNodeId: 'defenderCapital', armyId: 'attackingArmy', troops: 30000, progress: 0, path: ['attackerStart', 'defenderCapital'], currentStep: 1, tactics: [], defenseTactics: [], status: 'attacking' },
    },
    villages: {}, rebelFactions: {}, gameSpeed: 1,
    showCourtPanel: false, academyVisitors: [], showCapitalPanel: false, capitalPanelTab: 'court', selectedArmyId: null, encounterData: null,
    tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {},
    passagePermissions: {}, passageResults: [], hegemonyState: { hegemonId: null },
  } as unknown as GameState;
}

describe('Phase 37 戰爭與舊存檔相容規則', () => {
  it('攻守城計謀分為圍城與強攻兩組', () => {
    expect(SIEGE_TACTICS).toEqual(['火攻', '搶糧', '離間', '納叛', '鼓舞', '衝城', '水淹', '勸降']);
    expect(DEFENSE_TACTICS).toEqual(['夜襲', '劫糧', '配給', '民兵', '壘石', '火油', '人和']);
  });

  it('載入舊存檔時應補正新都、首都旗標、戰爭統計與計謀紀錄', () => {
    const legacyState = {
      cities: {
        fallenCapital: { id: 'fallenCapital', factionId: 'an', isCapital: true },
        relocatedCapital: { id: 'relocatedCapital', factionId: 'han', isCapital: false },
      },
      factions: {
        an: { id: 'an', capital: 'fallenCapital', cities: ['fallenCapital'], atWarWith: ['han'], troops: 12000, warStats: {}, peaceCooldownUntil: {} },
        han: { id: 'han', capital: 'fallenCapital', cities: ['fallenCapital'], atWarWith: ['an'], troops: 9000, warStats: {}, peaceCooldownUntil: {} },
      },
      battles: {
        legacyBattle: { id: 'legacyBattle', tactics: ['衝城', '火攻'], defenseTactics: ['衝城', '勸降', '火攻'] },
      },
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacyState);

    expect(normalized.factions.han.capital).toBe('relocatedCapital');
    expect(normalized.cities.relocatedCapital.isCapital).toBe(true);
    expect(normalized.factions.an.warStats.han).toMatchObject({ consecutiveAttackFailures: 0, citiesLostInWar: 0, totalTroopsLost: 0, initialTroops: 12000 });
    expect(normalized.factions.an.warHistory).toEqual({ han: 1 });
    expect(normalized.factions.han.warHistory).toEqual({ an: 1 });
    expect(normalized.battles.legacyBattle.tactics).toEqual(['衝城', '火攻']);
    expect(normalized.battles.legacyBattle.appliedSiegeTactics).toEqual(['衝城', '火攻']);
    expect(normalized.battles.legacyBattle.defenseTactics).toEqual(['壘石', '民兵', '人和']);
  });

  it.each([
    ['第四座城池遭佔領', { citiesLostInWar: 4, consecutiveAttackFailures: 0, totalTroopsLost: 0, initialTroops: 10000 }],
    ['四次攻城失敗撤回', { citiesLostInWar: 0, consecutiveAttackFailures: 4, totalTroopsLost: 0, initialTroops: 10000 }],
    ['戰損超過半數', { citiesLostInWar: 0, consecutiveAttackFailures: 0, totalTroopsLost: 5001, initialTroops: 10000 }],
  ])('AI 應在%s時確定求和並結束戰爭', (_scenario, statistics) => {
    const state = {
      playerFactionId: 'player',
      phase: 'playing',
      logs: [],
      factions: {
        player: { id: 'player', name: '安氏', isPlayer: true, atWarWith: ['ai'], relations: { ai: 20 }, warStats: { ai: {} }, peaceCooldownUntil: {} },
        ai: { id: 'ai', name: '韓氏', isPlayer: false, atWarWith: ['player'], relations: { player: 20 }, warStats: { player: statistics }, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    settleDefeatedAIWars(state);

    expect(state.factions.ai.atWarWith).toEqual([]);
    expect(state.factions.player.atWarWith).toEqual([]);
    expect(state.phase).toBe('paused');
    expect(state.pendingDiplomacyNotification?.diploType).toBe('peace');
    expect(state.factions.ai.peaceCooldownUntil.player).toBeGreaterThanOrEqual(gameClockMs(state) + PEACE_TRUCE_DURATION_MS - 1000);
    expect(state.factions.player.peaceCooldownUntil.ai).toBeGreaterThanOrEqual(gameClockMs(state) + PEACE_TRUCE_DURATION_MS - 1000);
  });

  it('雙方在12個月休戰期內都不可再次宣戰', () => {
    const truceUntil = PEACE_TRUCE_DURATION_MS;
    const state = {
      factions: {
        an: { id: 'an', name: '安氏', allies: [], atWarWith: [], relations: { han: 20 }, peaceCooldownUntil: { han: truceUntil } },
        han: { id: 'han', name: '韓氏', allies: [], atWarWith: [], relations: { an: 20 }, peaceCooldownUntil: { an: truceUntil } },
      },
      logs: [],
    } as unknown as GameState;

    const blocked = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'an', toFaction: 'han' });

    expect(PEACE_TRUCE_MONTHS).toBe(12);
    expect(blocked.factions.an.atWarWith).toEqual([]);
    expect(blocked.factions.han.atWarWith).toEqual([]);
  });

  it('遷都後的新首都仍應作為敵方尋路與攻城的合法終點', () => {
    const cities = {
      anCapital: { id: 'anCapital', factionId: 'an', isCapital: true },
      relocatedCapital: { id: 'relocatedCapital', factionId: 'han', isCapital: true },
    } as unknown as GameState['cities'];
    const path = findShortestPath(
      'anCapital',
      'relocatedCapital',
      [{ id: 'road', from: 'anCapital', to: 'relocatedCapital', isBuilt: true }] as unknown as GameState['roads'][string][],
      cities,
      'an',
      {},
      ['han'],
    );
    expect(path).toEqual(['anCapital', 'relocatedCapital']);
  });

  it('首次戰爭攻破首都應立即求和、不佔領首都，且軍隊沿原路回撤至前一節點', () => {
    const state = makeCapitalSiegeState(0);
    const declared = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'attacker', toFaction: 'defender' });

    expect(declared.factions.attacker.warHistory?.defender).toBe(1);
    const capitalFall = reducer(declared, { type: 'TICK', deltaSeconds: 1 });
    expect(capitalFall.factions.attacker.atWarWith).toEqual([]);
    expect(capitalFall.factions.defender.atWarWith).toEqual([]);
    expect(capitalFall.cities.defenderCapital.factionId).toBe('defender');
    expect(capitalFall.cities.defenderCapital.isCapital).toBe(true);
    expect(capitalFall.battles.capitalSiege.status).toBe('retreating');

    const withdrawn = reducer(capitalFall, { type: 'TICK', deltaSeconds: 30 });
    expect(withdrawn.battles.capitalSiege).toBeUndefined();
    expect(withdrawn.armies.attackingArmy.stationedAt).toBe('attackerStart');
    expect(withdrawn.armies.attackingArmy.isMoving).toBe(false);
  });

  it('第二次戰爭攻破首都應立即求和、佔領首都並遷往等級最高的城池', () => {
    const state = makeCapitalSiegeState(1);
    const declared = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'attacker', toFaction: 'defender' });

    expect(declared.factions.attacker.warHistory?.defender).toBe(2);
    const resolved = reducer(declared, { type: 'TICK', deltaSeconds: 1 });

    expect(resolved.factions.attacker.atWarWith).toEqual([]);
    expect(resolved.factions.defender.atWarWith).toEqual([]);
    expect(resolved.cities.defenderCapital.factionId).toBe('attacker');
    expect(resolved.cities.defenderCapital.isCapital).toBe(false);
    expect(resolved.factions.defender.capital).toBe('defenderHighCity');
    expect(resolved.cities.defenderHighCity.isCapital).toBe(true);
    expect(resolved.factions.attacker.peaceCooldownUntil?.defender).toBeGreaterThan(gameClockMs(resolved));
    expect(resolved.factions.defender.peaceCooldownUntil?.attacker).toBeGreaterThan(gameClockMs(resolved));
  });

  it('攻城計謀依圍城／強攻分組，每種限用一次，次數依將領智略', () => {
    const makeState = (strategy: number, mode: 'blockade' | 'storm') => ({
      era: 'tianming',
      logs: [],
      factions: { a: { id: 'a', name: '攻方', warStats: {} }, d: { id: 'd', name: '守方', warStats: {} } },
      cities: { c: { id: 'c', name: '目標城', factionId: 'd', level: 4, garrisonTroops: 2000, durability: 40000, maxDurability: 40000, population: 50000, siegeStores: 5 } },
      armies: { army: { id: 'army', generalTalentId: 'g' } },
      recruitedTalents: { g: { id: 'g', attrs: ['兵'], strategy } },
      battles: { battle: { id: 'battle', armyId: 'army', attackerFaction: 'a', targetNodeId: 'c', status: 'attacking', troops: 10000, tactics: [], defenseTactics: [], siegeMode: mode, attackerSupply: 3, attackerMorale: 70, defenderMorale: 60 } },
    } as unknown as GameState);

    const blockade = makeState(2, 'blockade');
    const burned = reducer(blockade, { type: 'USE_SIEGE_TACTIC', battleId: 'battle', tactic: '火攻' });
    expect(burned.cities.c.siegeStores).toBe(4);
    expect(reducer(burned, { type: 'USE_SIEGE_TACTIC', battleId: 'battle', tactic: '火攻' }).battles.battle.tactics).toEqual(['火攻']);
    expect(reducer(burned, { type: 'USE_SIEGE_TACTIC', battleId: 'battle', tactic: '鼓舞' }).battles.battle.tactics).toEqual(['火攻']);
    const second = reducer(burned, { type: 'USE_SIEGE_TACTIC', battleId: 'battle', tactic: '離間' });
    expect(second.battles.battle.defenderMorale).toBe(40);
    expect(reducer(second, { type: 'USE_SIEGE_TACTIC', battleId: 'battle', tactic: '搶糧' }).battles.battle.tactics).toEqual(['火攻', '離間']);

    const defended = reducer(blockade, { type: 'USE_DEFENSE_TACTIC', battleId: 'battle', tactic: '劫糧' });
    expect(defended.battles.battle.attackerSupply).toBe(2);
    expect(reducer(defended, { type: 'USE_DEFENSE_TACTIC', battleId: 'battle', tactic: '壘石' }).battles.battle.defenseTactics).toEqual(['劫糧']);
  });

  it('勸降在守軍、士氣、存糧兩項見底時必定成功', () => {
    const state = {
      era: 'tianming',
      logs: [],
      factions: { a: { id: 'a', name: '攻方', warStats: {} }, d: { id: 'd', name: '守方', warStats: {} } },
      cities: { c: { id: 'c', name: '目標城', factionId: 'd', level: 4, garrisonTroops: 0, durability: 40000, maxDurability: 40000, population: 50000, siegeStores: 0 } },
      armies: { army: { id: 'army' } },
      recruitedTalents: {},
      battles: { battle: { id: 'battle', armyId: 'army', attackerFaction: 'a', targetNodeId: 'c', status: 'attacking', troops: 10000, tactics: [], defenseTactics: [], siegeMode: 'storm', defenderMorale: 40 } },
    } as unknown as GameState;
    const result = reducer(state, { type: 'USE_SIEGE_TACTIC', battleId: 'battle', tactic: '勸降' });
    expect(result.cities.c.durability).toBe(0);
  });
});

describe('Phase 38 編制、官員與宗府制度修正', () => {
  it('補員應依玩家設定的目標編制回補，且配置合計不超過實際兵力', () => {
    const state = {
      armies: {
        army: {
          id: 'army', name: '文軍', factionId: 'player', tier: 1, troops: 1000,
          unitComposition: { 步兵: 750, 騎兵: 250 },
          targetTroops: 2000, targetComposition: { 步兵: 1500, 騎兵: 500 },
        },
      },
      factions: { player: { id: 'player', troops: 1000 } },
    } as unknown as GameState;

    const replenished = reducer(state, { type: 'ASSIGN_TROOPS', armyId: 'army', troops: 1000 });

    expect(replenished.armies.army.troops).toBe(2000);
    expect(replenished.armies.army.unitComposition).toEqual({ 步兵: 1500, 騎兵: 500 });
    expect(Object.values(replenished.armies.army.unitComposition).reduce((sum, count) => sum + count, 0)).toBe(2000);
    expect(replenished.armies.army.targetTroops).toBe(2000);
  });

  it('學府接納人才後應列入禮賢館，而非直接取得朝臣身份', () => {
    const state = {
      gameYear: 1416,
      academyVisitors: [{ id: 'visitor', name: '沈知遠', faction: 'player', attrs: ['儒'], arrivedYear: 1416, arrivedMonth: 1, age: 25, strategy: 3 }],
      courtTalents: { player: [] }, recruitedTalents: {}, logs: [],
    } as unknown as GameState;

    const accepted = reducer(state, { type: 'RECRUIT_VISITOR', visitorId: 'visitor' });

    expect(accepted.academyVisitors).toEqual([]);
    expect(accepted.courtTalents.player).toMatchObject([{ talentId: 'dyn-visitor', role: 'idle' }]);
    expect(accepted.recruitedTalents['dyn-visitor']?.name).toBe('沈知遠');
    expect(accepted.logs.at(-1)?.text).toContain('禮賢館');
  });

  it('載入舊檔時應保留無職位 minister，並補齊目標編制資料', () => {
    const legacy = {
      cities: {}, factions: {}, battles: {}, recruitedTalents: {}, talentAssignments: {},
      armies: { army: { id: 'army', troops: 600, unitComposition: { 步兵: 600 } } },
      courtTalents: { player: [{ talentId: 'legacyOfficial', role: 'minister' }] },
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacy);

    expect(normalized.courtTalents.player[0].role).toBe('minister');
    expect(normalized.armies.army.targetTroops).toBe(600);
    expect(normalized.armies.army.targetComposition).toEqual({ 步兵: 600 });
  });

  it('載入舊檔時應為缺少宗府資料的政權補齊安全預設', () => {
    const legacy = {
      cities: {}, battles: {}, armies: {}, courtTalents: {}, recruitedTalents: {}, talentAssignments: {},
      factions: { player: { id: 'player', capital: '', cities: [], atWarWith: [], warStats: {}, peaceCooldownUntil: {} } },
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacy);

    expect(normalized.factions.player.royalFamily).toMatchObject({ consorts: [], children: [], monthsSinceLastSearch: 1 });
  });

  it('載入舊檔時應補齊同盟、交戰與稷府所需欄位', () => {
    const legacy = {
      cities: {}, battles: {}, armies: {}, courtTalents: {}, recruitedTalents: {}, talentAssignments: {},
      factions: { player: { id: 'player', capital: '', cities: [], warStats: {} } },
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacy);

    expect(normalized.factions.player.allies).toEqual([]);
    expect(normalized.factions.player.atWarWith).toEqual([]);
    expect(normalized.factions.player.peaceCooldownUntil).toEqual({});
    expect(normalized.capitalPanelTab).toBe('court');
    expect(normalized.pendingAllianceWarNotification).toBeUndefined();
  });

  it('關閉朝臣逝世通知後應清除提示並恢復遊戲時間', () => {
    const state = {
      phase: 'paused',
      pendingMinisterDeathNotification: { talentName: '江逸', officeName: '太尉', factionId: 'player' },
    } as unknown as GameState;

    const dismissed = reducer(state, { type: 'DISMISS_MINISTER_DEATH_NOTIFICATION' });

    expect(dismissed.pendingMinisterDeathNotification).toBeUndefined();
    expect(dismissed.phase).toBe('playing');
  });
});

describe('Phase 40 稷府、交戰外交與同盟參戰', () => {
  const emptyWarStats = { consecutiveAttackFailures: 0, citiesLostInWar: 0, totalTroopsLost: 0, initialTroops: 10000 };

  it('同盟國遭第三方宣戰時，應暫停並向玩家發出參戰詢問', () => {
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [],
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, allies: ['ally'], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        ally: { id: 'ally', name: '殷氏', allies: ['player'], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        enemy: { id: 'enemy', name: '韓氏', allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    const declared = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'enemy', toFaction: 'ally' });

    expect(declared.phase).toBe('paused');
    expect(declared.pendingAllianceWarNotification).toEqual({ allyFactionId: 'ally', enemyFactionId: 'enemy' });
    expect(declared.factions.enemy.atWarWith).toContain('ally');
  });

  it('確認同盟參戰後，玩家應以同一宣戰流程加入戰事', () => {
    const state = {
      playerFactionId: 'player', phase: 'paused', logs: [],
      pendingAllianceWarNotification: { allyFactionId: 'ally', enemyFactionId: 'enemy' },
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, allies: ['ally'], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        ally: { id: 'ally', name: '殷氏', allies: ['player'], atWarWith: ['enemy'], relations: {}, warStats: { enemy: emptyWarStats }, peaceCooldownUntil: {} },
        enemy: { id: 'enemy', name: '韓氏', allies: [], atWarWith: ['ally'], relations: {}, warStats: { ally: emptyWarStats }, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    const joined = reducer(state, { type: 'RESPOND_ALLIANCE_WAR', participate: true });

    expect(joined.pendingAllianceWarNotification).toBeUndefined();
    expect(joined.factions.player.atWarWith).toContain('enemy');
    expect(joined.factions.enemy.atWarWith).toContain('player');
    expect(joined.allianceDefenseCommitments).toEqual({ enemy: ['ally'] });
  });

  it('僅限即時接受同盟防衛參戰時，玩家與同盟合計攻佔三城可令 AI 對整個陣營求和', () => {
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], allianceDefenseCommitments: { enemy: ['ally'] },
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, allies: ['ally'], atWarWith: ['enemy'], relations: { enemy: 20 }, warStats: { enemy: emptyWarStats }, peaceCooldownUntil: {} },
        ally: { id: 'ally', name: '殷氏', allies: ['player'], atWarWith: ['enemy'], relations: { enemy: 20 }, warStats: { enemy: emptyWarStats }, peaceCooldownUntil: {} },
        enemy: {
          id: 'enemy', name: '韓氏', isPlayer: false, allies: [], atWarWith: ['player', 'ally'], relations: { player: 20, ally: 20 },
          warStats: {
            player: { ...emptyWarStats, citiesLostInWar: 2 },
            ally: { ...emptyWarStats, citiesLostInWar: 1 },
          }, peaceCooldownUntil: {},
        },
      },
    } as unknown as GameState;

    settleDefeatedAIWars(state);

    expect(state.factions.enemy.atWarWith).toEqual([]);
    expect(state.factions.player.atWarWith).toEqual([]);
    expect(state.factions.ally.atWarWith).toEqual([]);
    expect(state.pendingDiplomacyNotification?.diploType).toBe('peace');
    expect(state.phase).toBe('paused');
  });

  it('玩家獨立宣戰或拒絕後再參戰時，不得合併同盟國的戰果', () => {
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], allianceDefenseCommitments: {},
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, allies: ['ally'], atWarWith: ['enemy'], relations: { enemy: 20 }, warStats: { enemy: emptyWarStats }, peaceCooldownUntil: {} },
        ally: { id: 'ally', name: '殷氏', allies: ['player'], atWarWith: ['enemy'], relations: { enemy: 20 }, warStats: { enemy: emptyWarStats }, peaceCooldownUntil: {} },
        enemy: {
          id: 'enemy', name: '韓氏', isPlayer: false, allies: [], atWarWith: ['player', 'ally'], relations: { player: 20, ally: 20 },
          warStats: {
            player: { ...emptyWarStats, citiesLostInWar: 2 },
            ally: { ...emptyWarStats, citiesLostInWar: 1 },
          }, peaceCooldownUntil: {},
        },
      },
    } as unknown as GameState;

    settleDefeatedAIWars(state);

    expect(state.factions.enemy.atWarWith).toEqual(['player', 'ally']);
    expect(state.pendingDiplomacyNotification).toBeUndefined();
  });
});
