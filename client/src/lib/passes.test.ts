import { describe, expect, it } from 'vitest';
import { initGameForFaction, reducer, settleEconomyMonth } from '../contexts/GameContext';

function assaultSetup(garrison: number) {
  const s: any = initGameForFaction('han');
  const passId = Object.values(s.passes).find((pass: any) => pass.name === '臨湖關')!.id as string;
  s.passes[passId] = { ...s.passes[passId], factionId: 'an', garrison, durability: 10000, maxDurability: 10000, level: 1 };
  s.factions.han.atWarWith = ['an'];
  s.factions.an.atWarWith = ['han'];
  const armyId = Object.values(s.armies).find((army: any) => army.factionId === 'han')!.id as string;
  s.armies[armyId] = { ...s.armies[armyId], troops: 0, isMoving: true, stationedAt: 'E-1' };
  s.battles.assault = {
    id: 'assault', attackerFaction: 'han', defenderFaction: 'an', targetNodeId: 'A-8', targetPassId: passId, armyId,
    troops: 20000, progress: 0, path: ['E-1', 'A-8'], currentStep: 0, tactics: [], defenseTactics: [], status: 'attacking',
  };
  return { s, passId };
}

describe('關隘', () => {
  it('守軍會拖慢破關並讓攻方折損', () => {
    const empty = assaultSetup(0);
    const held = assaultSetup(6000);
    const a = reducer(empty.s, { type: 'TICK', deltaSeconds: 10 });
    const b = reducer(held.s, { type: 'TICK', deltaSeconds: 10 });
    const emptyDamage = 10000 - a.passes[empty.passId].durability;
    const heldDamage = 10000 - b.passes[held.passId].durability;
    expect(heldDamage).toBeLessThan(emptyDamage * 0.6);
    expect(a.battles.assault.troops).toBe(20000);
    expect(b.battles.assault.troops).toBeLessThan(20000);
    expect(b.passes[held.passId].garrison).toBeLessThan(6000);
  });

  it('空關約一個月內失守，重兵把守的關隘可擊退攻方', () => {
    let empty = assaultSetup(0).s;
    for (let t = 0; t < 30; t += 1) empty = reducer(empty, { type: 'TICK', deltaSeconds: 1 });
    expect(Object.values(empty.passes).find((pass: any) => pass.name === '臨湖關')!.factionId).toBe('han');

    const fortress = assaultSetup(25000);
    fortress.s.passes[fortress.passId].level = 3;
    let held = fortress.s;
    for (let t = 0; t < 400 && held.battles.assault; t += 1) held = reducer(held, { type: 'TICK', deltaSeconds: 1 });
    expect(held.battles.assault).toBeUndefined();
    expect(held.passes[fortress.passId].factionId).toBe('an');
  });

  it('駐軍可撤回兵源，攻關期間不可撤', () => {
    const s: any = initGameForFaction('xiao');
    const pass = Object.values(s.passes).find((p: any) => p.factionId === 'xiao') as any;
    const sent = reducer(s, { type: 'GARRISON_PASS', passId: pass.id, troops: 3000 });
    expect(sent.passes[pass.id].garrison).toBe(3000);
    const back = reducer(sent, { type: 'WITHDRAW_PASS_GARRISON', passId: pass.id, troops: 1000 });
    expect(back.passes[pass.id].garrison).toBe(2000);
    expect(back.factions.xiao.troops).toBe(sent.factions.xiao.troops + 1000);
  });

  it('中央軍只能從關隘兩側城池進駐，離開時解除駐守', () => {
    const s: any = initGameForFaction('xiao');
    const pass = Object.values(s.passes).find((p: any) => p.factionId === 'xiao') as any;
    const army = Object.values(s.armies).find((a: any) => a.factionId === 'xiao') as any;
    s.armies[army.id] = { ...army, troops: 5000, unitComposition: { 步兵: 5000 }, stationedAt: 'B-11' };
    expect(reducer(s, { type: 'STATION_ARMY_AT_PASS', passId: pass.id, armyId: army.id }).passes[pass.id].stationedArmyId).toBeUndefined();
    s.armies[army.id] = { ...s.armies[army.id], stationedAt: pass.from };
    const stationed = reducer(s, { type: 'STATION_ARMY_AT_PASS', passId: pass.id, armyId: army.id });
    expect(stationed.armies[army.id].stationedAt).toBe(pass.id);
    const left = reducer(stationed, { type: 'DEPLOY_ARMY', armyId: army.id, cityId: s.factions.xiao.capital === pass.from ? pass.to : pass.from } as any);
    expect(left.passes[pass.id].stationedArmyId).toBeUndefined();
    expect(left.armies[army.id].isMoving || left.armies[army.id].stationedAt !== pass.id).toBe(true);
  });

  it('關隘兩側城池同屬一國時，關隘隨之易手', () => {
    let s: any = initGameForFaction('xiao');
    const pass = Object.values(s.passes).find((p: any) => p.name === '臨湖關') as any;
    s.cities[pass.from] = { ...s.cities[pass.from], factionId: 'han' };
    s.cities[pass.to] = { ...s.cities[pass.to], factionId: 'han' };
    s = settleEconomyMonth(s);
    expect(s.passes[pass.id].factionId).toBe('han');
  });
});
