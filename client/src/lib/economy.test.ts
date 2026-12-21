import { describe, expect, it } from 'vitest';
import { initGameForFaction, reducer, settleEconomyMonth } from '../contexts/GameContext';
import { ECONOMY, cityLevelCapacity, distributePopulation, farmUpgradeCost, levelForPopulation, monthlyGrowth, planInitialFarms, populationCapacity, stabilityFactor } from './economy';

const tickYears = (state: any, years: number, step: number) => {
  let s = state;
  for (let t = 0; t < years * 360; t += step) s = reducer(s, { type: 'TICK', deltaSeconds: step } as any);
  return s;
};

const nation = (s: any, id: string) => {
  const cities = Object.values(s.cities).filter((c: any) => c.factionId === id) as any[];
  const armies = Object.values(s.armies).filter((a: any) => a.factionId === id) as any[];
  return {
    population: cities.reduce((sum, c) => sum + c.population, 0),
    military: s.factions[id].troops + armies.reduce((sum, a) => sum + a.troops, 0),
  };
};

describe('按月經濟規則', () => {
  it('人口上限取城級容量與糧食承載的較低者', () => {
    expect(cityLevelCapacity(1)).toBe(20_000);
    expect(cityLevelCapacity(12)).toBe(1_200_000);
    expect(populationCapacity(12, 0)).toBe(Math.round(402.19 * ECONOMY.PEOPLE_PER_FOOD));
    expect(populationCapacity(1, 100_000)).toBe(20_000);
  });

  it('人口接近上限時成長趨緩，超載時緩慢衰減', () => {
    expect(monthlyGrowth(10_000, 100_000)).toBeGreaterThan(monthlyGrowth(90_000, 100_000) / 9);
    expect(monthlyGrowth(110_000, 100_000)).toBeLessThan(0);
  });

  it('依規模分配人口且總數不變，首都占三成', () => {
    const pops = distributePopulation(1_000_000, ['cap', 'big', 'town'], 'cap', (id) => (id === 'big' ? 'large' : 'small'));
    expect(Object.values(pops).reduce((a, b) => a + b, 0)).toBe(1_000_000);
    expect(pops.cap).toBe(300_000);
    expect(pops.big).toBeGreaterThan(pops.town * 6);
  });

  it('開局農田與城級足以承載開局人口', () => {
    for (const pop of [15_000, 40_000, 120_000, 450_000]) {
      const level = levelForPopulation(pop);
      const farms = planInitialFarms(pop, level);
      const production = farms.reduce((sum, lv) => sum + 804.38 * 2 ** (lv - 1), 0);
      expect(populationCapacity(level, production)).toBeGreaterThanOrEqual(pop);
    }
    expect(farmUpgradeCost(1)).toBe(300);
    expect(farmUpgradeCost(4)).toBe(8100);
    expect(stabilityFactor(30)).toBeCloseTo(0.5);
  });

  it('兩個時代開局時每座城的人口都在承載上限之內', () => {
    for (const era of ['tianming', 'danjiang']) {
      const s: any = initGameForFaction('xiao', era);
      for (const city of Object.values(s.cities) as any[]) {
        const production = (Object.values(s.farms) as any[]).filter((farm) => farm.nodeId === city.nodeId).reduce((sum, farm) => sum + farm.production, 0);
        expect(city.population, `${era} ${city.name}`).toBeLessThanOrEqual(populationCapacity(city.level, production));
      }
    }
  });

  it('結算結果與遊戲速度無關', () => {
    const base = initGameForFaction('xiao');
    const slow = nation(tickYears(base, 1, 0.1), 'xiao');
    const fast = nation(tickYears(base, 1, 1), 'xiao');
    expect(Math.abs(slow.population - fast.population)).toBeLessThan(fast.population * 0.002);
    expect(Math.abs(slow.military - fast.military)).toBeLessThan(fast.military * 0.002 + 50);
  });

  it('大祁開局一年內兵力補至可徵上限附近，且徵兵自人口扣除', () => {
    const start = initGameForFaction('xiao');
    const before = nation(start, 'xiao');
    const after = nation(tickYears(start, 1, 1), 'xiao');
    expect(after.military).toBeGreaterThan(before.military + 15_000);
    expect(after.military).toBeLessThan(before.population * 0.25 * 0.15 * 1.05);
  });

  it('主動宣戰的長期戰爭會累積厭戰並引發逃兵，和平後消退', () => {
    let s: any = initGameForFaction('xiao');
    s.factions.xiao.atWarWith = ['an'];
    s.factions.xiao.warStats = { an: { consecutiveAttackFailures: 0, citiesLostInWar: 0, initialTroops: 0, totalTroopsLost: 0, aggressor: true, startedMonth: -30 } };
    s.factions.xiao.troops = 40_000;
    for (let m = 0; m < 20; m += 1) s = settleEconomyMonth(s);
    expect(s.factions.xiao.warWeariness).toBeGreaterThanOrEqual(30);
    const before = s.factions.xiao.troops;
    s = settleEconomyMonth(s);
    expect(s.factions.xiao.troops).toBeLessThan(before + 2000);
    s.factions.xiao.atWarWith = [];
    const weary = s.factions.xiao.warWeariness;
    s = settleEconomyMonth(s);
    expect(s.factions.xiao.warWeariness).toBe(weary - 3);
  });

  it('斷糧降低全國穩定度', () => {
    let s: any = initGameForFaction('xiao');
    s.factions.xiao.food = 0;
    const before = s.cities.B.stability;
    s = settleEconomyMonth(s);
    expect(s.cities.B.stability).toBeLessThan(before - 3);
  });
});
