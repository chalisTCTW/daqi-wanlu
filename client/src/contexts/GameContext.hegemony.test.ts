import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { formatPassBreachLog, findShortestPath, getMarchTimePerStep, normalizeLoadedGame, recalculateHegemonyState, reducer, type GameState } from './GameContext';
import { getWarLogColor } from '../components/game/SidePanels';
import { getStationedArmies } from '../components/game/CityPanel';
import { getAIActions } from '../game/aiLogic';
import { gameClockMs } from '../lib/gameClock';

describe('Phase 42 霸主、國力與邦屬機制', () => {
  const warStats = { consecutiveAttackFailures: 0, citiesLostInWar: 0, totalTroopsLost: 0, initialTroops: 0 };

  it('國力應按有效城池、總人口、糧草、中央軍與政策進度加權，並產生唯一霸主', () => {
    const state = {
      phase: 'playing', logs: [], hegemonyState: { hegemonId: null },
      factions: {
        hegemon: { id: 'hegemon', name: '大祁', food: 20000, vassals: [], atWarWith: [], allies: [] },
        rival: { id: 'rival', name: '安氏', food: 4000, vassals: [], atWarWith: [], allies: [] },
      },
      armies: { h: { factionId: 'hegemon', troops: 20000 }, r: { factionId: 'rival', troops: 3000 } },
      cities: { hc: { factionId: 'hegemon', population: 60000 }, rc: { factionId: 'rival', population: 10000 } },
      completedPolicies: { hegemon: ['a', 'b', 'c'], rival: [] },
    } as unknown as GameState;

    const calculated = recalculateHegemonyState(state, false);

    expect(calculated.hegemonyState?.hegemonId).toBe('hegemon');
    expect(calculated.factions.hegemon.nationalPower).toBeGreaterThan(calculated.factions.rival.nationalPower || 0);
  });

  it('有效城池數量應以35%權重反映土地規模，而非只讓單一大軍決定國力', () => {
    const state = {
      phase: 'playing', logs: [], hegemonyState: { hegemonId: null },
      factions: {
        landrich: { id: 'landrich', name: '多城國', food: 10000, vassals: [], atWarWith: [], allies: [] },
        military: { id: 'military', name: '強軍國', food: 10000, vassals: [], atWarWith: [], allies: [] },
      },
      armies: { landrichArmy: { factionId: 'landrich', troops: 100 }, militaryArmy: { factionId: 'military', troops: 1000 } },
      cities: {
        l1: { factionId: 'landrich', population: 10000 }, l2: { factionId: 'landrich', population: 0 },
        l3: { factionId: 'landrich', population: 0 }, l4: { factionId: 'landrich', population: 0 },
        m1: { factionId: 'military', population: 10000 },
      },
      completedPolicies: { landrich: [], military: [] },
    } as unknown as GameState;

    const calculated = recalculateHegemonyState(state, false);

    expect(calculated.hegemonyState?.hegemonId).toBe('landrich');
    expect(calculated.factions.landrich.nationalPower).toBeGreaterThan(calculated.factions.military.nationalPower || 0);
  });

  it('同一霸主的附庸互相開戰時，玩家應收到暫停調停通知', () => {
    const state = {
      playerFactionId: 'attacker', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'overlord' },
      factions: {
        overlord: { id: 'overlord', name: '大祁', vassals: ['attacker', 'defender'], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        attacker: { id: 'attacker', name: '安氏', vassalOf: 'overlord', vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        defender: { id: 'defender', name: '韓氏', vassalOf: 'overlord', vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    const declared = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'attacker', toFaction: 'defender' });

    expect(declared.phase).toBe('paused');
    expect(declared.pendingMediationNotification).toMatchObject({ hegemonId: 'overlord', attackerFactionId: 'attacker', defenderFactionId: 'defender', mode: 'vassalConflict' });
  });

  it('接受附庸調停後，雙方戰事應即刻結束並進入休戰', () => {
    const state = {
      playerFactionId: 'attacker', phase: 'paused', logs: [], hegemonyState: { hegemonId: 'overlord' },
      pendingMediationNotification: { hegemonId: 'overlord', attackerFactionId: 'attacker', defenderFactionId: 'defender', mode: 'vassalConflict' },
      factions: {
        overlord: { id: 'overlord', name: '大祁', vassals: ['attacker', 'defender'], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        attacker: { id: 'attacker', name: '安氏', vassalOf: 'overlord', vassals: [], allies: [], atWarWith: ['defender'], relations: {}, warStats: { defender: warStats }, peaceCooldownUntil: {} },
        defender: { id: 'defender', name: '韓氏', vassalOf: 'overlord', vassals: [], allies: [], atWarWith: ['attacker'], relations: {}, warStats: { attacker: warStats }, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    const mediated = reducer(state, { type: 'RESPOND_MEDIATION', accept: true });

    expect(mediated.factions.attacker.atWarWith).toEqual([]);
    expect(mediated.factions.defender.atWarWith).toEqual([]);
    expect(mediated.factions.attacker.peaceCooldownUntil.defender).toBeGreaterThan(gameClockMs(mediated));
  });

  it('玩家霸主遭宣戰時，應可決定是否徵召附庸參戰', () => {
    const state = {
      playerFactionId: 'hegemon', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'hegemon' },
      factions: {
        hegemon: { id: 'hegemon', name: '大祁', isPlayer: true, vassals: ['vassal'], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        vassal: { id: 'vassal', name: '殷氏', vassalOf: 'hegemon', vassals: [], allies: [], atWarWith: [], relations: { hegemon: 80 }, warStats: {}, peaceCooldownUntil: {} },
        attacker: { id: 'attacker', name: '安氏', vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    const declared = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'attacker', toFaction: 'hegemon' });

    expect(declared.phase).toBe('paused');
    expect(declared.pendingVassalCallToArmsNotification).toEqual({ hegemonId: 'hegemon', attackerFactionId: 'attacker' });
  });

  it('非玩家發起外交戰事時，通知應呈現對方使臣名稱', () => {
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], courtTalents: {}, recruitedTalents: {},
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        attacker: { id: 'attacker', name: '安氏', vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
      },
    } as unknown as GameState;

    const declared = reducer(state, { type: 'DECLARE_WAR', fromFaction: 'attacker', toFaction: 'player' });

    expect(declared.pendingDiplomacyNotification?.envoyName).toBe('安氏使臣');
    expect(declared.pendingDiplomacyNotification?.message).toContain('安氏使臣');
  });

  it('霸主可立即向附庸贈與糧草與未編入中央軍的預備兵', () => {
    const state = {
      playerFactionId: 'hegemon', logs: [], hegemonyState: { hegemonId: 'hegemon' },
      factions: {
        hegemon: { id: 'hegemon', name: '大祁', food: 12000, troops: 5000, vassals: ['vassal'], allies: [], atWarWith: [] },
        vassal: { id: 'vassal', name: '殷氏', food: 1000, troops: 300, vassalOf: 'hegemon', vassals: [], allies: [], atWarWith: [] },
      },
    } as unknown as GameState;

    const granted = reducer(state, { type: 'GRANT_RESOURCES', vassalFactionId: 'vassal', food: 2000, troops: 1000 });

    expect(granted.factions.hegemon.food).toBe(10000);
    expect(granted.factions.vassal.food).toBe(3000);
    expect(granted.factions.hegemon.troops).toBe(4000);
    expect(granted.factions.vassal.troops).toBe(1300);
  });

  it('玩家國力排名第一時僅取得稱霸資格，必須詔告天下後才成為正式霸主', () => {
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'ai', eligibilityNotified: false },
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, food: 20000, vassals: [], allies: [], atWarWith: [] },
        ai: { id: 'ai', name: '安氏', isAI: true, food: 1000, vassals: [], allies: [], atWarWith: [] },
      },
      armies: { p: { factionId: 'player', troops: 8000 }, a: { factionId: 'ai', troops: 1000 } },
      cities: { pc: { factionId: 'player', population: 50000 }, ac: { factionId: 'ai', population: 5000 } },
      completedPolicies: { player: [], ai: [] },
    } as unknown as GameState;

    const eligible = recalculateHegemonyState(state, true);
    expect(eligible.hegemonyState?.rankLeaderId).toBe('player');
    expect(eligible.hegemonyState?.hegemonId).toBe('ai');
    expect(eligible.pendingHegemonyProclamationNotification?.candidateFactionId).toBe('player');

    const proclaimed = reducer(eligible, { type: 'PROCLAIM_HEGEMONY' });
    expect(proclaimed.hegemonyState?.hegemonId).toBe('player');
  });

  it('玩家僭越時，舊霸主與其交接前附庸應忽略休戰期立即向玩家宣戰', () => {
    const futureTruce = 60_000;
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'old' },
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, food: 40000, troops: 10000, vassals: [], allies: ['old'], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: { old: futureTruce, vassal: futureTruce } },
        old: { id: 'old', name: '安氏', isAI: true, food: 5000, troops: 1000, vassals: ['vassal'], allies: ['player'], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: { player: futureTruce } },
        vassal: { id: 'vassal', name: '韓氏', isAI: true, food: 3000, troops: 500, vassalOf: 'old', vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: { player: futureTruce } },
      },
      armies: { p: { factionId: 'player', troops: 10000 }, o: { factionId: 'old', troops: 1000 }, v: { factionId: 'vassal', troops: 500 } },
      cities: { pc: { factionId: 'player', population: 90000 }, oc: { factionId: 'old', population: 10000 }, vc: { factionId: 'vassal', population: 5000 } },
      completedPolicies: { player: [], old: [], vassal: [] },
    } as unknown as GameState;

    const proclaimed = reducer(state, { type: 'PROCLAIM_HEGEMONY' });

    expect(proclaimed.hegemonyState?.hegemonId).toBe('player');
    expect(proclaimed.factions.old.atWarWith).toContain('player');
    expect(proclaimed.factions.vassal.atWarWith).toContain('player');
    expect(proclaimed.factions.player.atWarWith).toEqual(expect.arrayContaining(['old', 'vassal']));
    expect(proclaimed.factions.old.vassalOf).toBeUndefined();
    expect(proclaimed.factions.vassal.vassalOf).toBeUndefined();
    expect(proclaimed.pendingHegemonChangeNotification?.forcedWarFactionIds).toEqual(expect.arrayContaining(['old', 'vassal']));
  });

  it('AI 取代玩家霸主時，未交戰且不在休戰期才應暫停並讓玩家決定是否宣戰', () => {
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'player' },
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, food: 1000, troops: 500, vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
        ai: { id: 'ai', name: '安氏', isAI: true, food: 30000, troops: 9000, vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: {} },
      },
      armies: { p: { factionId: 'player', troops: 500 }, a: { factionId: 'ai', troops: 9000 } },
      cities: { pc: { factionId: 'player', population: 10000 }, ac: { factionId: 'ai', population: 80000 } },
      completedPolicies: { player: [], ai: [] },
    } as unknown as GameState;

    const takenOver = recalculateHegemonyState(state, true);
    expect(takenOver.phase).toBe('paused');
    expect(takenOver.pendingHegemonTakeoverNotification).toEqual({ oldHegemonId: 'player', newHegemonId: 'ai' });
    expect(takenOver.pendingHegemonChangeNotification).toBeUndefined();

    const declared = reducer(takenOver, { type: 'DISMISS_HEGEMON_TAKEOVER_NOTIFICATION', declareWar: true });
    expect(declared.pendingHegemonTakeoverNotification).toBeUndefined();
    expect(declared.factions.player.atWarWith).toContain('ai');
    expect(declared.factions.ai.atWarWith).toContain('player');
  });

  it('AI 取代玩家霸主但雙方仍在休戰期時，不應詢問玩家是否立即宣戰', () => {
    const futureTruce = 60_000;
    const state = {
      playerFactionId: 'player', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'player' },
      factions: {
        player: { id: 'player', name: '大祁', isPlayer: true, food: 1000, troops: 500, vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: { ai: futureTruce } },
        ai: { id: 'ai', name: '安氏', isAI: true, food: 30000, troops: 9000, vassals: [], allies: [], atWarWith: [], relations: {}, warStats: {}, peaceCooldownUntil: { player: futureTruce } },
      },
      armies: { p: { factionId: 'player', troops: 500 }, a: { factionId: 'ai', troops: 9000 } },
      cities: { pc: { factionId: 'player', population: 10000 }, ac: { factionId: 'ai', population: 80000 } },
      completedPolicies: { player: [], ai: [] },
    } as unknown as GameState;

    const takenOver = recalculateHegemonyState(state, true);

    expect(takenOver.pendingHegemonTakeoverNotification).toBeUndefined();
    expect(takenOver.pendingHegemonChangeNotification).toEqual({ newHegemonId: 'ai', oldHegemonId: 'player' });
  });

  it('一倍速行軍每段以二十個遊戲日為基準，騎兵與軍事政策可縮短行軍時間', () => {
    const state = { completedPolicies: { a: ['military-1-2', 'military-1-2-2'] } } as unknown as GameState;
    const infantry = { factionId: 'a', troops: 1000, unitComposition: { 步兵: 1000 } } as any;
    const cavalry = { factionId: 'a', troops: 1000, unitComposition: { 騎兵: 1000 } } as any;

    expect(getMarchTimePerStep({ completedPolicies: {} } as GameState, infantry)).toBe(20);
    expect(getMarchTimePerStep(state, cavalry)).toBeCloseTo(15.625, 3);
  });

  it('天下大事應由真實出兵事件寫入攻守政權，並依我方參與改為黃字', () => {
    const state = {
      phase: 'playing', logs: [], battles: {}, passes: {}, passagePermissions: {}, talentAssignments: {},
      factions: {
        attacker: { id: 'attacker', name: '殷氏鶴島', food: 20000, capital: 'home', atWarWith: ['defender'], allies: [] },
        defender: { id: 'defender', name: '大祁', food: 5000, capital: 'target', atWarWith: ['attacker'], allies: [] },
      },
      cities: {
        home: { id: 'home', name: '鶴島', factionId: 'attacker', population: 10000 },
        target: { id: 'target', name: '倉見', factionId: 'defender', population: 10000 },
      },
      roads: { road: { id: 'road', from: 'home', to: 'target', factionId: 'attacker', isBuilt: true, buildProgress: 100 } },
      armies: { army: { id: 'army', name: '文軍', factionId: 'attacker', troops: 5000, isMoving: false, stationedAt: 'home', marchPath: [], marchStep: 0 } },
    } as unknown as GameState;

    const marched = reducer(state, { type: 'ATTACK', targetNodeId: 'target', troops: 2000, path: [], armyId: 'army', tactics: [] });
    const report = marched.logs.at(-1)!;

    expect(report.text).toContain('殷氏鶴島的文軍2000人');
    expect(report.text).toContain('大祁的倉見');
    expect(getWarLogColor(report, '大祁')).toBe('#a8362a');
    expect(getWarLogColor(report, '安氏')).toBe('#2b241b');
  });

  it('關隘攻破戰報應以核心格式明示守方、關隘與攻方', () => {
    expect(formatPassBreachLog('大祁', '高月關', '安氏')).toBe('大祁的高月關被安氏攻破！');
  });

  it('真實關隘戰鬥結算應寫入完整攻守政權、關隘名稱，並依我方參與標示黃字', () => {
    const state = {
      phase: 'playing', playerFactionId: 'defender', playerNickname: null, era: '天命青龍',
      gameYear: 1416, gameMonth: 1, elapsedSeconds: 0, gameSpeed: 1,
      factions: {
        attacker: { id: 'attacker', name: '安氏', food: 10000, allies: [], atWarWith: ['defender'] },
        defender: { id: 'defender', name: '大祁', food: 10000, allies: [], atWarWith: ['attacker'] },
      },
      cities: {}, farms: {}, roads: {}, villages: {},
      passes: { pass: { id: 'pass', name: '高月關', factionId: 'defender', durability: 1, maxDurability: 100 } },
      armies: {
        army: {
          id: 'army', name: '文軍', factionId: 'attacker', troops: 100,
          unitComposition: {}, tier: 1, power: 60, isMoving: true, marchPath: [], marchStep: 0,
          marchProgress: 0, marchTotalTime: 20, trainingProgress: 0, isTraining: false,
        },
      },
      battles: {
        battle: {
          id: 'battle', attackerFaction: 'attacker', defenderFaction: 'defender', targetNodeId: 'pass', targetPassId: 'pass',
          armyId: 'army', troops: 100, progress: 0, path: ['pass'], currentStep: 0, tactics: [], defenseTactics: [], status: 'attacking',
        },
      },
      diplomacyActions: {}, courtTalents: {}, academyVisitors: [], recruitedTalents: {}, activePolicies: {}, completedPolicies: {},
      talentAssignments: {}, rebelFactions: {}, passagePermissions: {}, passageResults: [], logs: [],
      selectedNodeId: null, selectedFarmId: null, selectedPassId: null, selectedFactionCapital: null,
      showCourtPanel: false, showCapitalPanel: false, capitalPanelTab: 'court', selectedArmyId: null, encounterData: null,
      tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {},
    } as unknown as GameState;

    const resolved = reducer(state, { type: 'TICK', deltaSeconds: 1 });
    const report = resolved.logs.at(-1)!;

    expect(resolved.passes.pass.factionId).toBe('attacker');
    expect(resolved.passes.pass.durability).toBe(100);
    expect(report.text).toBe('大祁的高月關被安氏攻破！');
    expect(getWarLogColor(report, '大祁')).toBe('#a8362a');
    expect(getWarLogColor(report, '蒼狼')).toBe('#2b241b');
  });

  it('中央駐軍查詢應同時供一般城池與圍城狀態使用，且排除行軍中的軍隊', () => {
    const armies = {
      guard: { factionId: 'qi', stationedAt: 'city', isMoving: false, troops: 3200 },
      moving: { factionId: 'qi', stationedAt: 'city', isMoving: true, troops: 1800 },
      foreign: { factionId: 'an', stationedAt: 'city', isMoving: false, troops: 2600 },
    };

    expect(getStationedArmies(armies, 'qi', 'city')).toEqual([armies.guard]);
  });

  it('舊存檔缺少新版霸主資格欄位時，載入後應安全重算玩家排名第一資格', () => {
    const legacy = {
      playerFactionId: 'player', phase: 'playing', logs: [], hegemonyState: { hegemonId: 'ai' },
      factions: {
        player: { id: 'player', name: '大祁', food: 30000, capital: 'pc', vassals: [], allies: [], atWarWith: [], relations: {} },
        ai: { id: 'ai', name: '安氏', food: 1000, capital: 'ac', vassals: [], allies: [], atWarWith: [], relations: {} },
      },
      cities: {
        pc: { id: 'pc', factionId: 'player', population: 80000, isCapital: true },
        ac: { id: 'ac', factionId: 'ai', population: 10000, isCapital: true },
      },
      armies: { p: { factionId: 'player', troops: 9000 }, a: { factionId: 'ai', troops: 1000 } },
      battles: {}, courtTalents: {}, roads: {}, completedPolicies: { player: [], ai: [] },
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacy);
    expect(normalized.hegemonyState).toMatchObject({ hegemonId: 'ai', rankLeaderId: 'player', playerEligible: true, eligibilityNotified: false });
  });

  it('遷都舊存檔補入新增城池與道路後，應保留既有首都並支援國力、尋路與AI軍事決策', () => {
    const legacy = {
      playerFactionId: 'han', phase: 'playing', logs: [], gameYear: 1420, gameMonth: 4,
      factions: {
        han: { id: 'han', name: '韓氏汐州', food: 12000, troops: 3000, capital: 'E-3', cities: ['E-3'], vassals: [], allies: [], atWarWith: [], relations: {} },
        an: { id: 'an', name: '安氏丹陽', food: 8000, troops: 2500, capital: 'A', cities: ['E'], vassals: [], allies: [], atWarWith: [], relations: {} },
      },
      cities: {
        E: { id: 'E', name: '失守汐州府', factionId: 'an', population: 10000, isCapital: true },
        'E-3': { id: 'E-3', nodeId: 'E-3', name: '江似城', factionId: 'han', population: 9000, isCapital: false },
      },
      armies: {}, roads: {}, battles: {}, courtTalents: {}, completedPolicies: { han: [], an: [] },
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacy);
    const expansionRoads = Object.values(normalized.roads).filter((road: any) =>
      (road.from === 'E' && road.to === 'E-6') || (road.from === 'E-6' && road.to === 'E'),
    );

    expect(normalized.factions.han.capital).toBe('E-3');
    expect(normalized.cities['E-6']).toMatchObject({ factionId: 'han', name: '八甲城' });
    expect(expansionRoads).toHaveLength(1);
    expect(normalized.factions.han.nationalPower).toBeTypeOf('number');
    expect(normalized.factions.an.nationalPower).toBeGreaterThan(normalized.factions.han.nationalPower || 0);

    const pathThroughExpansion = findShortestPath(
      'E',
      'E-6',
      Object.values(normalized.roads),
      normalized.cities,
      'an',
      {},
      ['han'],
    );
    expect(pathThroughExpansion).toEqual(['E', 'E-6']);

    const postMigrationWarState = {
      ...normalized,
      farms: {},
      factions: {
        ...normalized.factions,
        an: {
          ...normalized.factions.an,
          isAI: true,
          difficulty: 5,
          troops: 0,
          atWarWith: ['han'],
          warStats: { han: { consecutiveAttackFailures: 0, citiesLostInWar: 0, totalTroopsLost: 0, initialTroops: 2500 } },
        },
        han: { ...normalized.factions.han, atWarWith: ['an'] },
      },
      cities: {
        ...normalized.cities,
        'E-6': { ...normalized.cities['E-6'], isConquered: true },
      },
      armies: {
        an_field_army: {
          id: 'an_field_army', name: '安氏先鋒軍', factionId: 'an', troops: 6000, tier: 3, power: 100,
          isMoving: false, isTraining: false, stationedAt: 'E', marchPath: [], marchStep: 0,
        },
      },
    } as unknown as GameState;
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      const attack = getAIActions(postMigrationWarState).find((action) => action.type === 'ATTACK');
      expect(attack).toMatchObject({ type: 'ATTACK', targetNodeId: 'E-6', armyId: 'an_field_army' });
    } finally {
      randomSpy.mockRestore();
    }
  });
});
