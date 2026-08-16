import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, FACTIONS, MAP_NODES, ROADS, PASSES, TALENTS, ARMY_NAMES, ARMY_TIERS, FACTION_UNITS } from '@shared/gameData';

describe('Game Data Integrity', () => {
  it('should have 6 factions', () => {
    expect(Object.keys(FACTIONS)).toHaveLength(6);
  });

  it('should have correct faction colors', () => {
    expect(FACTIONS.an.color).toBe('#DC143C');
    expect(FACTIONS.xiao.color).toBe('#1a237e');
    expect(FACTIONS.yin.color).toBe('#2e7d32');
    expect(FACTIONS.li.color).toBe('#1b5e20');
    expect(FACTIONS.han.color).toBe('#f9a825');
    expect(FACTIONS.canglang.color).toBe('#1a1a1a');
  });

  it('should have correct initial resources for each faction (5x food)', () => {
    expect(FACTIONS.an.initialFood).toBe(125000);
    expect(FACTIONS.an.initialTroops).toBe(28000);
    expect(FACTIONS.xiao.initialFood).toBe(25000);
    expect(FACTIONS.xiao.initialTroops).toBe(14000);
    expect(FACTIONS.yin.initialFood).toBe(75000);
    expect(FACTIONS.yin.initialTroops).toBe(16800);
    expect(FACTIONS.li.initialFood).toBe(50000);
    expect(FACTIONS.li.initialTroops).toBe(16800);
    expect(FACTIONS.han.initialFood).toBe(50000);
    expect(FACTIONS.han.initialTroops).toBe(14000);
    expect(FACTIONS.canglang.initialFood).toBe(50000);
    expect(FACTIONS.canglang.initialTroops).toBe(14000);
  });

  it('should have correct difficulty levels', () => {
    expect(FACTIONS.an.difficulty).toBe(1);
    expect(FACTIONS.xiao.difficulty).toBe(5);
    expect(FACTIONS.yin.difficulty).toBe(2);
    expect(FACTIONS.li.difficulty).toBe(2);
    expect(FACTIONS.han.difficulty).toBe(4);
    expect(FACTIONS.canglang.difficulty).toBe(5);
  });

  it('should have all city nodes defined', () => {
    const allCities = Object.values(FACTIONS).flatMap(f => f.cities);
    for (const cityId of allCities) {
      expect(MAP_NODES[cityId]).toBeDefined();
    }
  });

  it('should have 64 total city nodes (6 capitals + 58 towns)', () => {
    expect(Object.keys(MAP_NODES)).toHaveLength(64);
  });

  it('should have roads connecting valid nodes', () => {
    for (const [from, to] of ROADS) {
      expect(MAP_NODES[from]).toBeDefined();
      expect(MAP_NODES[to]).toBeDefined();
    }
  });

  it('should have passes connecting valid nodes', () => {
    for (const pass of PASSES) {
      expect(MAP_NODES[pass.from]).toBeDefined();
      expect(MAP_NODES[pass.to]).toBeDefined();
    }
  });

  it('should have correct game constants (1.5x food production)', () => {
    expect(GAME_CONSTANTS.TIME_PER_MONTH).toBe(30);
    expect(GAME_CONSTANTS.START_YEAR).toBe(1416);
    expect(GAME_CONSTANTS.FARM_BASE_PRODUCTION).toBe(804.38);
    expect(GAME_CONSTANTS.FARM_NEW_PRODUCTION).toBe(201.09);
    expect(GAME_CONSTANTS.FARM_NEW_COST).toBe(200);
    expect(GAME_CONSTANTS.CITY_BASE_TROOP_PRODUCTION).toBe(1100);
    expect(GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION).toBe(402.19);
    expect(GAME_CONSTANTS.CITY_NEW_COST_FOOD).toBe(1000);
    expect(GAME_CONSTANTS.CITY_NEW_COST_TROOPS).toBe(1000);
    expect(GAME_CONSTANTS.CITY_UPGRADE_COST_FOOD).toBe(500);
    expect(GAME_CONSTANTS.CITY_UPGRADE_COST_TROOPS).toBe(500);
    expect(GAME_CONSTANTS.CITY_BASE_DURABILITY).toBe(40000);
    expect(GAME_CONSTANTS.CAPITAL_DEFAULT_LEVEL).toBe(5);
    expect(GAME_CONSTANTS.ROAD_BUILD_TIME).toBe(20);
    expect(GAME_CONSTANTS.ROAD_COST_FOOD).toBe(100);
    expect(GAME_CONSTANTS.ROAD_COST_TROOPS).toBe(100);
    expect(GAME_CONSTANTS.PASS_BASE_DURABILITY).toBe(10000);
    expect(GAME_CONSTANTS.ALLIANCE_COST).toBe(5000);
    expect(GAME_CONSTANTS.BREAK_COST).toBe(5000);
    expect(GAME_CONSTANTS.DIPLOMACY_DURATION).toBe(30);
  });

  it('should have correct capital assignments', () => {
    expect(FACTIONS.an.capital).toBe('A');
    expect(FACTIONS.xiao.capital).toBe('B');
    expect(FACTIONS.yin.capital).toBe('C');
    expect(FACTIONS.li.capital).toBe('D');
    expect(FACTIONS.han.capital).toBe('E');
    expect(FACTIONS.canglang.capital).toBe('F');
  });

  it('should have capital nodes marked as capital', () => {
    expect(MAP_NODES['A'].isCapital).toBe(true);
    expect(MAP_NODES['B'].isCapital).toBe(true);
    expect(MAP_NODES['C'].isCapital).toBe(true);
    expect(MAP_NODES['D'].isCapital).toBe(true);
    expect(MAP_NODES['E'].isCapital).toBe(true);
    expect(MAP_NODES['F'].isCapital).toBe(true);
  });

  it('should have correct city counts per faction', () => {
    expect(FACTIONS.an.cities).toHaveLength(19);   // 1首都 + 18城鎮
    expect(FACTIONS.xiao.cities).toHaveLength(12); // 1首都 + 11城鎮
    expect(FACTIONS.yin.cities).toHaveLength(16);  // 1首都 + 15城鎮
    expect(FACTIONS.li.cities).toHaveLength(9);    // 1首都 + 8城鎮
    expect(FACTIONS.han.cities).toHaveLength(7);   // 1首都 + 6城鎮
    expect(FACTIONS.canglang.cities).toHaveLength(1);
  });

  it('should include all Phase 45 cities and their required road links', () => {
    const expectedCities: Record<string, string> = {
      'A-14': '崗和城', 'A-15': '未林城', 'A-16': '外蘭城', 'A-17': '小濱台', 'A-18': '慕邑城',
      'E-6': '八甲城',
      'B-9': '彩野城', 'B-10': '田南城', 'B-11': '伊織城',
      'C-12': '瞿邑城', 'C-13': '磐川城', 'C-14': '平山城', 'C-15': '浦滇城',
      'D-7': '祁原城', 'D-8': '俱俐伽羅城',
    };
    for (const [cityId, name] of Object.entries(expectedCities)) {
      expect(MAP_NODES[cityId]?.name).toBe(name);
    }

    const hasRoad = (a: string, b: string) => ROADS.some(([from, to]) => (from === a && to === b) || (from === b && to === a));
    [
      ['A-14', 'A-1'], ['A-4', 'A-15'], ['A-15', 'A-1'], ['A-15', 'A'],
      ['F', 'A-16'], ['A-16', 'A-12'], ['A-16', 'A-13'], ['A-17', 'A-4'], ['A-17', 'A-9'], ['A-18', 'A-10'], ['A-18', 'A-9'],
      ['E', 'E-6'], ['E-6', 'E-4'], ['B-7', 'B-9'], ['B-9', 'E'], ['B-10', 'B-6'], ['E-3', 'B-11'], ['B-11', 'C-11'], ['B-11', 'B-1'],
      ['C-12', 'C-6'], ['C-13', 'C'], ['C-13', 'C-4'], ['C-14', 'C-7'], ['C-14', 'C-5'], ['C-8', 'C-15'], ['C-15', 'C-9'],
      ['D-3', 'D-7'], ['D-7', 'D-4'], ['D-7', 'D'], ['D-8', 'D-4'],
    ].forEach(([from, to]) => expect(hasRoad(from, to)).toBe(true));
  });

  it('should place each Phase 45 city at its confirmed map coordinate and faction', () => {
    const expectedCities: Record<string, { x: number; y: number; faction: keyof typeof FACTIONS }> = {
      'A-14': { x: 559, y: 273, faction: 'an' }, 'A-15': { x: 357, y: 139, faction: 'an' },
      'A-16': { x: 1156, y: 263, faction: 'an' }, 'A-17': { x: 469, y: 49, faction: 'an' },
      'A-18': { x: 681, y: 263, faction: 'an' }, 'E-6': { x: 376, y: 642, faction: 'han' },
      'B-9': { x: 341, y: 814, faction: 'xiao' }, 'B-10': { x: 130, y: 1120, faction: 'xiao' },
      'B-11': { x: 560, y: 775, faction: 'xiao' }, 'C-12': { x: 793, y: 889, faction: 'yin' },
      'C-13': { x: 1030, y: 805, faction: 'yin' }, 'C-14': { x: 820, y: 530, faction: 'yin' },
      'C-15': { x: 820, y: 1090, faction: 'yin' }, 'D-7': { x: 1260, y: 1110, faction: 'li' },
      'D-8': { x: 1110, y: 1170, faction: 'li' },
    };

    for (const [cityId, expected] of Object.entries(expectedCities)) {
      expect(MAP_NODES[cityId]).toMatchObject({ id: cityId, x: expected.x, y: expected.y, isCapital: false });
      expect(FACTIONS[expected.faction].cities).toContain(cityId);
    }
  });

  it('should remove old direct roads when a Phase 45 city is inserted between them', () => {
    const hasRoad = (a: string, b: string) => ROADS.some(([from, to]) => (from === a && to === b) || (from === b && to === a));
    [
      ['A-4', 'A-1'], ['F', 'A-12'], ['E', 'E-4'], ['B-7', 'E'],
      ['E-3', 'C-11'], ['C-8', 'C-9'], ['D-3', 'D-4'],
    ].forEach(([from, to]) => expect(hasRoad(from, to)).toBe(false));
  });

  it('should have canglang with only capital city', () => {
    expect(FACTIONS.canglang.cities).toEqual(['F']);
  });
});

describe('City Production Rules', () => {
  it('should calculate troop production as 2^(level-1) * base (Phase 12: +10%)', () => {
    const base = GAME_CONSTANTS.CITY_BASE_TROOP_PRODUCTION;
    // Level 1: 1100
    expect(base * Math.pow(2, 0)).toBe(1100);
    // Level 2: 2200
    expect(base * Math.pow(2, 1)).toBe(2200);
    // Level 3: 4400
    expect(base * Math.pow(2, 2)).toBe(4400);
    // Level 5 (capital): 17600
    expect(base * Math.pow(2, 4)).toBe(17600);
  });

  it('should calculate city durability with 10% per level', () => {
    const base = GAME_CONSTANTS.CITY_BASE_DURABILITY;
    const perLevel = GAME_CONSTANTS.CITY_DURABILITY_PER_LEVEL;
    // Level 1: 40000
    expect(base * (1 + 0 * perLevel)).toBe(40000);
    // Level 2: 44000
    expect(base * (1 + 1 * perLevel)).toBe(44000);
    // Level 5: 56000
    expect(base * (1 + 4 * perLevel)).toBe(56000);
  });
});

describe('Farm Production Rules', () => {
  it('should have base farm production scaled by 1.5x', () => {
    expect(GAME_CONSTANTS.FARM_BASE_PRODUCTION).toBe(804.38);
  });

  it('should have new farm production scaled by 1.5x', () => {
    expect(GAME_CONSTANTS.FARM_NEW_PRODUCTION).toBe(201.09);
  });

  it('should double production on upgrade', () => {
    let production = GAME_CONSTANTS.FARM_NEW_PRODUCTION; // 201.09
    production *= 2; // Level 2: 402.18
    expect(production).toBe(402.18);
    production *= 2; // Level 3: 804.36
    expect(production).toBe(804.36);
    production *= 2; // Level 4: 1608.72
    expect(production).toBe(1608.72);
  });
});

describe('Diplomacy Rules', () => {
  it('should have alliance cost of 5000 food', () => {
    expect(GAME_CONSTANTS.ALLIANCE_COST).toBe(5000);
  });

  it('should have break alliance cost of 5000 food', () => {
    expect(GAME_CONSTANTS.BREAK_COST).toBe(5000);
  });

  it('should have diplomacy duration of 30 seconds', () => {
    expect(GAME_CONSTANTS.DIPLOMACY_DURATION).toBe(30);
  });
});

describe('Pass/Barrier Rules', () => {
  it('should have pass base durability of 10000', () => {
    expect(GAME_CONSTANTS.PASS_BASE_DURABILITY).toBe(10000);
  });

  it('should have pass repair cost of 5000 troops + 1000 food', () => {
    expect(GAME_CONSTANTS.PASS_REPAIR_COST_TROOPS).toBe(5000);
    expect(GAME_CONSTANTS.PASS_REPAIR_COST_FOOD).toBe(1000);
  });

  it('should have pass upgrade cost of 2000 troops + 500 food', () => {
    expect(GAME_CONSTANTS.PASS_UPGRADE_COST_TROOPS).toBe(2000);
    expect(GAME_CONSTANTS.PASS_UPGRADE_COST_FOOD).toBe(500);
  });

  it('should have new pass cost of 5000 troops + 1000 food', () => {
    expect(GAME_CONSTANTS.PASS_NEW_COST_TROOPS).toBe(5000);
    expect(GAME_CONSTANTS.PASS_NEW_COST_FOOD).toBe(1000);
  });
});

describe('Road Rules', () => {
  it('should have road build time of 20 seconds', () => {
    expect(GAME_CONSTANTS.ROAD_BUILD_TIME).toBe(20);
  });

  it('should have road cost of 100 food + 100 troops', () => {
    expect(GAME_CONSTANTS.ROAD_COST_FOOD).toBe(100);
    expect(GAME_CONSTANTS.ROAD_COST_TROOPS).toBe(100);
  });
});

describe('Ruler & Succession', () => {
  it('should have ruler names for all factions', () => {
    expect(FACTIONS.an.ruler).toBe('安士德');
    expect(FACTIONS.xiao.ruler).toBe('蕭芸霽');
    expect(FACTIONS.yin.ruler).toBe('殷禎');
    expect(FACTIONS.li.ruler).toBe('李維');
    expect(FACTIONS.han.ruler).toBe('韓福');
    expect(FACTIONS.canglang.ruler).toBe('於淳越');
  });

  it('should have successor for an and xiao', () => {
    expect(FACTIONS.an.successorRuler).toBe('安士信');
    expect(FACTIONS.an.successorYear).toBe(1436);
    expect(FACTIONS.xiao.successorRuler).toBe('蕭恩開');
    expect(FACTIONS.xiao.successorYear).toBe(1435);
  });

  it('should have population for all factions', () => {
    expect(FACTIONS.an.population).toBe('128.8萬');
    expect(FACTIONS.xiao.population).toBe('87.1萬');
    expect(FACTIONS.yin.population).toBe('103.4萬');
    expect(FACTIONS.li.population).toBe('55.7萬');
    expect(FACTIONS.han.population).toBe('82.3萬');
    expect(FACTIONS.canglang.population).toBe('21萬');
  });
});

describe('Army Caps', () => {
  it('should have correct army caps', () => {
    expect(FACTIONS.an.armyCap).toBe(520000);
    expect(FACTIONS.xiao.armyCap).toBe(450000);
    expect(FACTIONS.yin.armyCap).toBe(450000);
    expect(FACTIONS.li.armyCap).toBe(280000);
    expect(FACTIONS.han.armyCap).toBe(450000);
    expect(FACTIONS.canglang.armyCap).toBe(100000);
  });
});

describe('Army Maintenance & Attack Costs', () => {
  it('should have army maintenance of 2750 food per 100K troops per year (+10%)', () => {
    expect(GAME_CONSTANTS.ARMY_MAINT_FOOD_PER_100K).toBe(2750);
  });

  it('should have attack cost of 1000 food per 1000 troops', () => {
    expect(GAME_CONSTANTS.ATTACK_FOOD_PER_1000).toBe(1000);
  });
});

describe('Talents System', () => {
  it('should have talents for all factions', () => {
    const anTalents = TALENTS.filter(t => t.faction === 'an');
    const xiaoTalents = TALENTS.filter(t => t.faction === 'xiao');
    const yinTalents = TALENTS.filter(t => t.faction === 'yin');
    const liTalents = TALENTS.filter(t => t.faction === 'li');
    const hanTalents = TALENTS.filter(t => t.faction === 'han');
    const canglangTalents = TALENTS.filter(t => t.faction === 'canglang');

    expect(anTalents.length).toBe(7); // 5 base + 2 unlock
    expect(xiaoTalents.length).toBe(9); // 6 base + 3 unlock
    expect(yinTalents.length).toBe(4);
    expect(liTalents.length).toBe(4);
    expect(hanTalents.length).toBe(4);
    expect(canglangTalents.length).toBe(4);
  });

  it('should have correct talent attributes', () => {
    const weiYing = TALENTS.find(t => t.id === 't-wei-ying');
    expect(weiYing?.attrs).toEqual(['神', '法', '兵']);
  });

  it('should have unlock years for special talents', () => {
    const baiJingYi = TALENTS.find(t => t.id === 't-bai-jing-yi');
    expect(baiJingYi?.unlockYear).toBe(1429);
  });

  it('should not have 神級 talents for li, han, canglang', () => {
    const liTalents = TALENTS.filter(t => t.faction === 'li');
    const hanTalents = TALENTS.filter(t => t.faction === 'han');
    const canglangTalents = TALENTS.filter(t => t.faction === 'canglang');
    expect(liTalents.every(t => !t.attrs.includes('神'))).toBe(true);
    expect(hanTalents.every(t => !t.attrs.includes('神'))).toBe(true);
    expect(canglangTalents.every(t => !t.attrs.includes('神'))).toBe(true);
  });
});

describe('Army System', () => {
  it('should have 6 army names', () => {
    expect(ARMY_NAMES).toHaveLength(6);
    expect(ARMY_NAMES).toEqual(['文軍', '武軍', '東軍', '西軍', '南軍', '北軍']);
  });

  it('should have 3 army tiers with correct soldier counts', () => {
    expect(ARMY_TIERS).toHaveLength(3);
    expect(ARMY_TIERS[0].soldiers).toBe(10000);
    expect(ARMY_TIERS[1].soldiers).toBe(30000);
    expect(ARMY_TIERS[2].soldiers).toBe(75000);
  });
});

describe('Faction Units', () => {
  it('should have correct unit restrictions per faction', () => {
    expect(FACTION_UNITS.an).toContain('重裝鐵騎');
    expect(FACTION_UNITS.xiao).toContain('火兵');
    expect(FACTION_UNITS.yin).toContain('水兵');
    expect(FACTION_UNITS.li).toContain('水兵');
    expect(FACTION_UNITS.an).toContain('騎兵');
    expect(FACTION_UNITS.xiao).toContain('騎兵');
  });

  it('should not have water units for an, xiao, han, canglang', () => {
    expect(FACTION_UNITS.an).not.toContain('水兵');
    expect(FACTION_UNITS.xiao).not.toContain('水兵');
    expect(FACTION_UNITS.han).not.toContain('水兵');
    expect(FACTION_UNITS.canglang).not.toContain('水兵');
  });

  it('should not have fire units for non-xiao factions', () => {
    expect(FACTION_UNITS.an).not.toContain('火兵');
    expect(FACTION_UNITS.yin).not.toContain('火兵');
    expect(FACTION_UNITS.li).not.toContain('火兵');
    expect(FACTION_UNITS.han).not.toContain('火兵');
    expect(FACTION_UNITS.canglang).not.toContain('火兵');
  });
});

describe('New Map Coordinates (新版地圖)', () => {
  it('should have A (丹陽府) at correct position', () => {
    expect(MAP_NODES['A'].x).toBe(395);
    expect(MAP_NODES['A'].y).toBe(247);
    expect(MAP_NODES['A'].name).toBe('丹陽府');
  });

  it('should have A-1 (東道城) at correct position', () => {
    expect(MAP_NODES['A-1'].x).toBe(457);
    expect(MAP_NODES['A-1'].y).toBe(229);
    expect(MAP_NODES['A-1'].name).toBe('東道城');
  });

  it('should have A-4 (船崎城) at correct position', () => {
    expect(MAP_NODES['A-4'].x).toBe(261);
    expect(MAP_NODES['A-4'].y).toBe(98);
    expect(MAP_NODES['A-4'].name).toBe('船崎城');
  });

  it('should have A-7 (天武城) at correct position', () => {
    expect(MAP_NODES['A-7'].x).toBe(421);
    expect(MAP_NODES['A-7'].y).toBe(424);
    expect(MAP_NODES['A-7'].name).toBe('天武城');
  });

  it('should have A-9 (兆元城) at correct position', () => {
    expect(MAP_NODES['A-9'].x).toBe(667);
    expect(MAP_NODES['A-9'].y).toBe(168);
    expect(MAP_NODES['A-9'].name).toBe('兆元城');
  });

  it('should have A-10 (井野城) at correct position', () => {
    expect(MAP_NODES['A-10'].x).toBe(825);
    expect(MAP_NODES['A-10'].y).toBe(239);
    expect(MAP_NODES['A-10'].name).toBe('井野城');
  });

  it('should have A-12 (翼州城) at correct position', () => {
    expect(MAP_NODES['A-12'].x).toBe(1084);
    expect(MAP_NODES['A-12'].y).toBe(326);
    expect(MAP_NODES['A-12'].name).toBe('翼州城');
  });

  it('should have B (倉見府) at correct position', () => {
    expect(MAP_NODES['B'].x).toBe(353);
    expect(MAP_NODES['B'].y).toBe(955);
    expect(MAP_NODES['B'].name).toBe('倉見府');
  });

  it('should have B-1 (日山城) at correct position', () => {
    expect(MAP_NODES['B-1'].x).toBe(436);
    expect(MAP_NODES['B-1'].y).toBe(807);
    expect(MAP_NODES['B-1'].name).toBe('日山城');
  });

  it('should have B-3 (樺山城) at correct position', () => {
    expect(MAP_NODES['B-3'].x).toBe(442);
    expect(MAP_NODES['B-3'].y).toBe(939);
    expect(MAP_NODES['B-3'].name).toBe('樺山城');
  });

  it('should have B-5 (宇奈城) at correct position', () => {
    expect(MAP_NODES['B-5'].x).toBe(592);
    expect(MAP_NODES['B-5'].y).toBe(1087);
    expect(MAP_NODES['B-5'].name).toBe('宇奈城');
  });

  it('should have C (鶴島府) at correct position', () => {
    expect(MAP_NODES['C'].x).toBe(962);
    expect(MAP_NODES['C'].y).toBe(757);
    expect(MAP_NODES['C'].name).toBe('鶴島府');
  });

  it('should have C-2 (中屋城) at correct position', () => {
    expect(MAP_NODES['C-2'].x).toBe(1088);
    expect(MAP_NODES['C-2'].y).toBe(594);
    expect(MAP_NODES['C-2'].name).toBe('中屋城');
  });

  it('should have C-5 (西正城) at correct position', () => {
    expect(MAP_NODES['C-5'].x).toBe(762);
    expect(MAP_NODES['C-5'].y).toBe(613);
    expect(MAP_NODES['C-5'].name).toBe('西正城');
  });

  it('should have C-6 (舟坂城) at correct position', () => {
    expect(MAP_NODES['C-6'].x).toBe(866);
    expect(MAP_NODES['C-6'].y).toBe(752);
    expect(MAP_NODES['C-6'].name).toBe('舟坂城');
  });

  it('should have C-7 (明嶺城) at correct position', () => {
    expect(MAP_NODES['C-7'].x).toBe(827);
    expect(MAP_NODES['C-7'].y).toBe(449);
    expect(MAP_NODES['C-7'].name).toBe('明嶺城');
  });

  it('should have D (禮宮府) at correct position', () => {
    expect(MAP_NODES['D'].x).toBe(1234);
    expect(MAP_NODES['D'].y).toBe(962);
    expect(MAP_NODES['D'].name).toBe('禮宮府');
  });

  it('should have D-2 (中川城) at correct position', () => {
    expect(MAP_NODES['D-2'].x).toBe(1237);
    expect(MAP_NODES['D-2'].y).toBe(873);
    expect(MAP_NODES['D-2'].name).toBe('中川城');
  });

  it('should have D-5 (靜海城) at correct position', () => {
    expect(MAP_NODES['D-5'].x).toBe(1023);
    expect(MAP_NODES['D-5'].y).toBe(1288);
    expect(MAP_NODES['D-5'].name).toBe('靜海城');
  });

  it('should have E (汐州府) at correct position', () => {
    expect(MAP_NODES['E'].x).toBe(476);
    expect(MAP_NODES['E'].y).toBe(654);
    expect(MAP_NODES['E'].name).toBe('汐州府');
  });

  it('should have F (蒼狼部王城) at correct position', () => {
    expect(MAP_NODES['F'].x).toBe(1214);
    expect(MAP_NODES['F'].y).toBe(160);
    expect(MAP_NODES['F'].name).toBe('蒼狼部王城');
  });

  it('should have 9 PASSES (使用者定義的關隘)', () => {
    expect(PASSES).toHaveLength(9);
    expect(PASSES[0].name).toBe('高月關');
    expect(PASSES[1].name).toBe('臨湖關');
    expect(PASSES[2].name).toBe('崗和關');
    expect(PASSES[3].name).toBe('崔奧關');
    expect(PASSES[4].name).toBe('宿野關');
    expect(PASSES[5].name).toBe('北斗關');
    expect(PASSES[6].name).toBe('入間關');
    expect(PASSES[7].name).toBe('天谷川關');
    expect(PASSES[8].name).toBe('武山關');
  });
});
