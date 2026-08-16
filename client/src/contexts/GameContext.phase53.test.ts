import { describe, expect, it } from 'vitest';
import { generateTalentAbilities, getEraTalents, TALENT_CAPACITY } from '../../../shared/gameData';
import { getFactionTalentCount, normalizeLoadedGame, reducer, type GameState } from './GameContext';

describe('beta.0.12 人才能力與禮賢館容量', () => {
  it('兩個時代的歷史人才皆帶有40至200的六維能力資料', () => {
    for (const era of ['tianming', 'danjiang']) {
      for (const talent of getEraTalents(era)) {
        expect(talent.abilities).toBeDefined();
        expect(Object.values(talent.abilities!)).toHaveLength(6);
        for (const value of Object.values(talent.abilities!)) {
          expect(value).toBeGreaterThanOrEqual(40);
          expect(value).toBeLessThanOrEqual(200);
        }
      }
    }
  });

  it('流派專長與神級人才能力符合規格', () => {
    const law = generateTalentAbilities(['法'], 4);
    const confucian = generateTalentAbilities(['儒'], 4);
    const military = generateTalentAbilities(['兵'], 4);
    const divine = generateTalentAbilities(['神', '法'], 5);

    expect(law.governance).toBeGreaterThan(law.farming);
    expect(law.stability).toBeGreaterThan(law.engineering);
    expect(confucian.farming).toBeGreaterThan(confucian.military);
    expect(confucian.engineering).toBeGreaterThan(confucian.diplomacy);
    expect(military.military).toBeGreaterThan(military.governance);
    expect(military.diplomacy).toBeGreaterThan(military.engineering);
    expect(divine.governance).toBe(200);
    expect(divine.military).toBeGreaterThanOrEqual(80);
  });

  it('禮賢館滿20名時會阻擋學府接納，且不移除來訪人才', () => {
    const courtTalents = Array.from({ length: TALENT_CAPACITY }, (_, index) => ({
      talentId: `talent-${index}`, role: 'idle' as const, yearAppointed: 1416,
    }));
    const state = {
      gameYear: 1416,
      academyVisitors: [{ id: 'visitor', name: '沈知遠', faction: 'player', attrs: ['儒'], arrivedYear: 1416, arrivedMonth: 1, age: 25, strategy: 3 }],
      courtTalents: { player: courtTalents },
      recruitedTalents: {},
      factions: { player: { id: 'player', name: '測試國' } },
      logs: [],
    } as unknown as GameState;

    const result = reducer(state, { type: 'RECRUIT_VISITOR', visitorId: 'visitor' });

    expect(getFactionTalentCount(result, 'player')).toBe(TALENT_CAPACITY);
    expect(result.academyVisitors).toHaveLength(1);
    expect(result.recruitedTalents).toEqual({});
    expect(result.logs.at(-1)?.text).toContain('禮賢館已滿');
  });

  it('載入舊存檔時會補齊動態人才的六維能力，且不刪除超額既有人才', () => {
    const legacy = {
      cities: {}, factions: {}, battles: {}, talentAssignments: {},
      courtTalents: { player: Array.from({ length: TALENT_CAPACITY + 1 }, (_, index) => ({ talentId: `legacy-${index}`, role: 'idle' })) },
      recruitedTalents: {
        'legacy-dynamic': { id: 'legacy-dynamic', name: '舊檔人才', faction: 'player', attrs: ['兵'], age: 30, strategy: 3 },
      },
      armies: {},
    } as unknown as GameState;

    const normalized = normalizeLoadedGame(legacy);
    const abilities = normalized.recruitedTalents['legacy-dynamic'].abilities;

    expect(Object.values(abilities)).toHaveLength(6);
    expect(getFactionTalentCount(normalized, 'player')).toBe(TALENT_CAPACITY + 2);
  });
});
