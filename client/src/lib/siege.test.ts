import { describe, expect, it } from 'vitest';
import { initGameForFaction, reducer } from '../contexts/GameContext';

function setup(mode: 'storm' | 'blockade', supply: number, level = 3) {
  let s: any = initGameForFaction('xiao');
  s.factions = Object.fromEntries(Object.entries(s.factions).map(([k, f]: any) => [k, { ...f, isAI: false }]));
  const cityId = 'A-9';
  const max = 40000 * (1 + (level - 1) * 0.1);
  s.cities[cityId] = { ...s.cities[cityId], level, garrisonTroops: level * 500, durability: max, maxDurability: max, siegeStores: 3 + Math.floor(level / 2) };
  s.factions.xiao.atWarWith = ['an']; s.factions.an.atWarWith = ['xiao'];
  s.factions.xiao.warStats = { an: { consecutiveAttackFailures: 0, citiesLostInWar: 0, initialTroops: 0, totalTroopsLost: 0, aggressor: true, startedMonth: 0 } };
  const armyId = Object.values(s.armies).find((a: any) => a.factionId === 'xiao')!.id as string;
  s.armies[armyId] = { ...s.armies[armyId], troops: 0, isMoving: true, stationedAt: 'A-1' };
  s.battles.b = { id: 'b', attackerFaction: 'xiao', defenderFaction: 'an', targetNodeId: cityId, armyId, troops: 20000, progress: 0, path: ['A-1', cityId], currentStep: 1, tactics: [], defenseTactics: [], status: 'attacking', siegeMode: mode, attackerSupply: supply, attackerMorale: 70 };
  return { s, cityId };
}

function runUntilDone(s: any, cityId: string, months = 24) {
  for (let t = 0; t < months * 30 && s.battles.b && s.battles.b.status === 'attacking' && s.cities[cityId].factionId === 'an'; t += 1) s = reducer(s, { type: 'TICK', deltaSeconds: 1 });
  return s;
}

describe('攻城與圍城', () => {
  it('強攻較快但有傷亡；圍城不攻城牆', () => {
    const storm = setup('storm', 6);
    const blockade = setup('blockade', 6);
    const a = reducer(storm.s, { type: 'TICK', deltaSeconds: 20 });
    const b = reducer(blockade.s, { type: 'TICK', deltaSeconds: 20 });
    expect(a.battles.b.troops).toBeLessThan(20000);
    expect(b.battles.b.troops).toBe(20000);
    expect(b.cities[blockade.cityId].durability).toBe(blockade.s.cities[blockade.cityId].durability);
  });

  it('兵力越多，強攻破城越快', () => {
    const small = setup('storm', 12);
    small.s.battles.b.troops = 10000;
    const big = setup('storm', 12);
    big.s.battles.b.troops = 30000;
    small.s.cities[small.cityId].garrisonTroops = 20000;
    big.s.cities[big.cityId].garrisonTroops = 20000;
    const a = reducer(small.s, { type: 'TICK', deltaSeconds: 5 });
    const b = reducer(big.s, { type: 'TICK', deltaSeconds: 5 });
    expect(b.cities[big.cityId].garrisonTroops).toBeLessThan(a.cities[small.cityId].garrisonTroops);
  });

  it('軍糧足夠的圍城可讓城池斷糧開城', () => {
    const { s, cityId } = setup('blockade', 10);
    const done = runUntilDone(s, cityId);
    expect(done.cities[cityId].factionId).toBe('xiao');
  });

  it('軍糧不及城內存糧時，圍城方士氣崩潰撤軍', () => {
    const { s, cityId } = setup('blockade', 3);
    const done = runUntilDone(s, cityId);
    expect(done.cities[cityId].factionId).toBe('an');
    expect(done.battles.b?.status).toBe('retreating');
  });

  it('未受圍城池每月回補存糧', () => {
    let s: any = initGameForFaction('xiao');
    const city = s.cities.B;
    s.cities.B = { ...city, siegeStores: 0 };
    s = reducer(s, { type: 'TICK', deltaSeconds: 30 });
    expect(s.cities.B.siegeStores).toBe(1);
  });
});

describe('戰爭底線與圍城', () => {
  function capitalBlockade(warNumber: number) {
    const { s } = setup('blockade', 10);
    const cap = s.factions.an.capital;
    s.cities[cap] = { ...s.cities[cap], garrisonTroops: 0, siegeStores: 0 };
    s.battles.b = { ...s.battles.b, targetNodeId: cap, path: ['A-1', cap] };
    s.factions.xiao.warHistory = { an: warNumber }; s.factions.an.warHistory = { xiao: warNumber };
    s.phase = 'playing';
    let next: any = s;
    for (let t = 0; t < 40 && next.cities[cap].factionId === 'an' && next.factions.xiao.atWarWith.includes('an'); t += 1) next = reducer(next, { type: 'TICK', deltaSeconds: 1 });
    return { next, cap };
  }

  it('首次戰爭圍城逼降首都：守方求和、首都不易手', () => {
    const { next, cap } = capitalBlockade(1);
    expect(next.cities[cap].factionId).toBe('an');
    expect(next.factions.xiao.atWarWith).not.toContain('an');
  });

  it('後續戰爭圍城逼降首都：首都易手、守方遷都求和', () => {
    const { next, cap } = capitalBlockade(2);
    expect(next.cities[cap].factionId).toBe('xiao');
    expect(next.factions.an.capital).not.toBe(cap);
    expect(next.factions.xiao.atWarWith).not.toContain('an');
  });

  it('圍城士氣崩潰撤軍計入連續進攻失敗', () => {
    const { s, cityId } = setup('blockade', 1);
    s.phase = 'playing';
    let next: any = s;
    for (let t = 0; t < 30 * 12 && next.battles.b?.status === 'attacking'; t += 1) next = reducer(next, { type: 'TICK', deltaSeconds: 1 });
    expect(next.cities[cityId].factionId).toBe('an');
    expect(next.factions.xiao.warStats.an.consecutiveAttackFailures).toBeGreaterThanOrEqual(1);
  });
});
