import { describe, expect, it, vi } from 'vitest';
import { levelForPopulation } from '../lib/economy';
import { getEraConfig } from '../../../shared/gameData';
import { reducer, type GameState } from './GameContext';

function startDanjiang(factionId = 'xiao'): GameState {
  return reducer(
    { era: 'danjiang', tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId, era: 'danjiang' },
  );
}

function totalPopulation(state: GameState, factionId: string): number {
  return Object.values(state.cities)
    .filter((city) => city.factionId === factionId)
    .reduce((total, city) => total + city.population, 0);
}

describe('Phase 48 決戰丹江時代初始化', () => {
  it('以 1436 年的五個有效政權、指定城池歸屬與祁原城瞿氏都城建立新局', () => {
    const state = startDanjiang();
    const era = getEraConfig('danjiang');

    expect(state.era).toBe('danjiang');
    expect(state.gameYear).toBe(1436);
    expect(Object.keys(state.factions).sort()).toEqual(['an', 'canglang', 'qu', 'xiao', 'yin']);
    expect(state.factions.li).toBeUndefined();
    expect(state.factions.han).toBeUndefined();

    for (const [factionId, config] of Object.entries(era.factions)) {
      const factionCities = Object.values(state.cities).filter((city) => city.factionId === factionId);
      const capitalId = era.capitalNodeIds[factionId];

      expect(state.factions[factionId]).toMatchObject({
        capital: capitalId,
        cities: config.cities,
        food: config.initialFood,
        troops: config.initialTroops,
      });
      expect(factionCities).toHaveLength(config.cities.length);
      expect(totalPopulation(state, factionId)).toBe(parseFloat(config.population.replace('萬', '')) * 10_000);
      expect(state.cities[capitalId]).toMatchObject({ factionId, isCapital: true });
      expect(state.cities[capitalId].level).toBeGreaterThanOrEqual(5);
      expect(factionCities.every((city) => city.level === Math.max(city.isCapital ? 5 : 1, levelForPopulation(city.population)))).toBe(true);
    }

    expect(state.factions.qu).toMatchObject({ name: '瞿氏滇南', capital: 'D-7', ruler: '瞿杰' });
    expect(state.cities['D-7']).toMatchObject({ name: '祁原城', factionId: 'qu', isCapital: true });
  });

  it('只讓大祁與安氏的文軍、武軍以指定最高級七萬五千人兵種編制開局', () => {
    const state = startDanjiang();
    const era = getEraConfig('danjiang');

    for (const [factionId, override] of Object.entries(era.armyOverrides || {})) {
      const factionArmies = Object.values(state.armies).filter((army) => army.factionId === factionId);
      for (const armyName of override.armyNames) {
        expect(factionArmies.find((army) => army.name === armyName)).toMatchObject({
          tier: override.tier,
          troops: override.troops,
          unitComposition: override.composition,
          targetTroops: override.troops,
          targetComposition: override.composition,
        });
      }
      expect(factionArmies.filter((army) => !override.armyNames.includes(army.name))).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ tier: 1, troops: 0, unitComposition: {} }),
        ]),
      );
    }

    expect(Object.values(state.armies).filter((army) => army.factionId === 'yin')).toEqual(
      expect.arrayContaining([expect.objectContaining({ tier: 1, troops: 0, unitComposition: {} })]),
    );
  });

  it('保留指定歷史人才、排除已逝人物，並於 1460 年讓蕭午鈴成為可任命的閒置官員', () => {
    const started = startDanjiang();
    const scheduledTalentId = 't-xiao-wu-ling';
    const startingHistoricalIds = getEraConfig('danjiang').talents
      .filter((talent) => !talent.unlockYear || talent.unlockYear <= 1436)
      .map((talent) => talent.id);
    const xiaoTalentIds = started.courtTalents.xiao.map((assignment) => assignment.talentId);

    expect(xiaoTalentIds).toEqual(expect.arrayContaining(['t-jiang-yi', 't-xu-ke-liang', 't-li-rui-er', 't-tian-pan', 't-zhou-zheng', 't-xu-xuan-ting']));
    expect(startingHistoricalIds.every((talentId) => Object.values(started.courtTalents).flat().some((assignment) => assignment.talentId === talentId))).toBe(true);
    expect(xiaoTalentIds).not.toContain(scheduledTalentId);

    const beforeUnlock = {
      ...started,
      gameYear: 1459,
      gameMonth: 12,
      elapsedSeconds: 0,
    } as GameState;
    const unlocked = reducer(beforeUnlock, { type: 'TICK', deltaSeconds: 30 });

    expect(unlocked.gameYear).toBe(1460);
    expect(unlocked.courtTalents.xiao).toContainEqual(expect.objectContaining({
      talentId: scheduledTalentId,
      role: 'idle',
      yearAppointed: 1460,
    }));
  });

  it('瞿氏滇南可啟用教學，且外交教學必須向大祁派出使臣示好才能完成', () => {
    const started = reducer(
      { era: 'danjiang', tutorialEnabled: true } as GameState,
      { type: 'START_GAME', factionId: 'qu', era: 'danjiang' },
    );
    const guided = reducer(
      { ...started, activeTutorial: 'diplomacy', tutorialMode: 'guided', tutorialVisible: true } as GameState,
      { type: 'OPEN_CAPITAL_PANEL', tab: 'jifu' },
    );
    const wrongTarget = reducer(guided, { type: 'BEFRIEND', fromFaction: 'qu', toFaction: 'an' });
    const completed = reducer(guided, { type: 'BEFRIEND', fromFaction: 'qu', toFaction: 'xiao' });

    expect(started.tutorialVisible).toBe(true);
    expect(guided.tutorialProgress?.diplomacy).toBe(1);
    expect(wrongTarget.tutorialProgress?.diplomacy).toBe(1);
    expect(completed.tutorialCompleted).toContain('diplomacy');
  });

  it('兩個劇本的蕭恩開均維持男性，讀檔時會清除錯置為男性的妃嬪候選', () => {
    const danjiang = startDanjiang();
    expect(danjiang.factions.xiao).toMatchObject({ ruler: '蕭恩開', rulerGender: 'male' });

    const tianming = reducer(
      { era: 'tianming', tutorialEnabled: false } as GameState,
      { type: 'START_GAME', factionId: 'xiao', era: 'tianming' },
    );
    const legacyState = {
      ...tianming,
      factions: {
        ...tianming.factions,
        xiao: {
          ...tianming.factions.xiao,
          ruler: '蕭恩開',
          rulerGender: 'female',
          royalFamily: {
            ...tianming.factions.xiao.royalFamily,
            consorts: [
              { id: 'legacy-male', name: '舊檔男性佳人', gender: 'male' },
              { id: 'compatible-female', name: '相容女性佳人', gender: 'female' },
            ],
            pendingConsort: { id: 'legacy-pending', name: '舊檔待迎娶男性佳人', gender: 'male' },
          },
        },
      },
    } as GameState;
    const restored = reducer({} as GameState, { type: 'LOAD_GAME', savedState: legacyState });

    expect(restored.factions.xiao.rulerGender).toBe('male');
    expect(restored.factions.xiao.royalFamily.consorts.map((consort) => consort.gender)).toEqual(['female']);
    expect(restored.factions.xiao.royalFamily.pendingConsort).toBeUndefined();

    const readyToSearch = {
      ...restored,
      factions: {
        ...restored.factions,
        xiao: {
          ...restored.factions.xiao,
          royalFamily: {
            ...restored.factions.xiao.royalFamily,
            consorts: [],
            pendingConsort: undefined,
            monthsSinceLastSearch: 1,
          },
        },
      },
    } as GameState;
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const foundCandidate = reducer(readyToSearch, { type: 'SEARCH_CONSORT', factionId: 'xiao' });
    random.mockRestore();

    expect(foundCandidate.factions.xiao.royalFamily.pendingConsort?.gender).toBe('female');
    const incompatibleCandidate = {
      ...foundCandidate,
      factions: {
        ...foundCandidate.factions,
        xiao: {
          ...foundCandidate.factions.xiao,
          royalFamily: {
            ...foundCandidate.factions.xiao.royalFamily,
            pendingConsort: { id: 'blocked-male', name: '錯置男性佳人', gender: 'male' },
          },
        },
      },
    } as GameState;
    const blockedMarriage = reducer(incompatibleCandidate, { type: 'MARRY_CONSORT', factionId: 'xiao' });
    expect(blockedMarriage.factions.xiao.royalFamily.consorts).toHaveLength(0);
    expect(blockedMarriage.factions.xiao.royalFamily.pendingConsort).toBeUndefined();
  });

  it('載入天命青龍舊存檔時維持 1416 年的六國資料，不混入決戰丹江勢力或祁原城都城覆寫', () => {
    const original = reducer(
      { era: 'tianming' } as GameState,
      { type: 'START_GAME', factionId: 'xiao', era: 'tianming' },
    );
    const loaded = reducer({} as GameState, { type: 'LOAD_GAME', savedState: original });

    expect(loaded.era).toBe('tianming');
    expect(loaded.gameYear).toBe(1416);
    expect(Object.keys(loaded.factions).sort()).toEqual(['an', 'canglang', 'han', 'li', 'xiao', 'yin']);
    expect(loaded.factions.qu).toBeUndefined();
    expect(loaded.cities['D-7']).not.toMatchObject({ factionId: 'qu', isCapital: true });
  });

  it('兩個時代的入口資料分別提供正確年份、敘事與可選政權清單', () => {
    const tianming = getEraConfig('tianming');
    const danjiang = getEraConfig('danjiang');

    expect(tianming).toMatchObject({ id: 'tianming', startYear: 1416 });
    expect(Object.keys(tianming.factions).sort()).toEqual(['an', 'canglang', 'han', 'li', 'xiao', 'yin']);
    expect(danjiang).toMatchObject({ id: 'danjiang', name: '決戰丹江', startYear: 1436 });
    expect(danjiang.description).toContain('青龍既得天命，天命若絕');
    expect(Object.keys(danjiang.factions).sort()).toEqual(['an', 'canglang', 'qu', 'xiao', 'yin']);
  });
});
