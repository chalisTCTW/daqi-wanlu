import { describe, expect, it } from 'vitest';
import { initGameForFaction, reducer } from '../contexts/GameContext';

function setup() {
  let s: any = initGameForFaction('xiao');
  s.factions = Object.fromEntries(Object.entries(s.factions).map(([k, f]: any) => [k, { ...f, isAI: false }]));
  s.factions.xiao.food = 10_000_000;
  s.phase = 'playing';
  const hasPass = (a: string, b: string) => Object.values(s.passes || {}).some((p: any) => (p.from === a && p.to === b) || (p.from === b && p.to === a));
  const road = (Object.values(s.roads) as any[]).find((r) => r.isBuilt !== false && s.cities[r.from] && s.cities[r.to]
    && [s.cities[r.from].factionId, s.cities[r.to].factionId].filter((f) => f === 'xiao').length === 1 && !hasPass(r.from, r.to));
  const home = s.cities[road.from].factionId === 'xiao' ? road.from : road.to;
  const targetId = home === road.from ? road.to : road.from;
  const own = Object.values(s.armies).filter((a: any) => a.factionId === 'xiao') as any[];
  const [lead, support] = own;
  for (const a of own) s.armies[a.id] = { ...a, stationedAt: 'elsewhere' };
  s.armies[lead.id] = { ...lead, troops: 8000, power: 90, stationedAt: home, isMoving: false, isTraining: false };
  s.armies[support.id] = { ...support, troops: 4000, power: 60, stationedAt: home, isMoving: false, isTraining: false };
  const enemy = s.cities[targetId].factionId;
  s.factions.xiao.atWarWith = [enemy];
  s.factions[enemy].atWarWith = [...(s.factions[enemy].atWarWith || []), 'xiao'];
  s.__target = targetId;
  return { s, lead: lead.id, support: support.id, home };
}

const enemyTarget = (s: any) => s.cities[s.__target];

describe('合兵出征', () => {
  it('同駐地軍隊合為一路，兵力與糧耗合計，戰力按兵數加權', () => {
    const { s, lead, support } = setup();
    const target = enemyTarget(s);
    const food = s.factions.xiao.food;
    const next = reducer(s, { type: 'ATTACK', targetNodeId: target.id, troops: 8000, path: [], armyId: lead, supplyMonths: 3, supportArmyIds: [support] });
    const battle = Object.values(next.battles).find((b: any) => b.armyId === lead) as any;
    expect(battle.troops).toBe(12000);
    expect(next.factions.xiao.food).toBe(food - 12000 * 3 * 0.35);
    expect(next.armies[lead].power).toBe(80);
    expect(next.armies[support].attachedTo).toBe(lead);
    expect(next.armies[support].troops).toBe(0);
  });

  it('他處軍隊不能合兵', () => {
    const { s, lead, support } = setup();
    s.armies[support] = { ...s.armies[support], stationedAt: 'far-away' };
    const next = reducer(s, { type: 'ATTACK', targetNodeId: enemyTarget(s).id, troops: 8000, path: [], armyId: lead, supplyMonths: 3, supportArmyIds: [support] });
    const battle = Object.values(next.battles).find((b: any) => b.armyId === lead) as any;
    expect(battle.troops).toBe(8000);
    expect(next.armies[support].attachedTo).toBeUndefined();
  });

  it('戰事結束後倖存兵力按比例歸還，戰力復原', () => {
    const { s, lead, support } = setup();
    let next: any = reducer(s, { type: 'ATTACK', targetNodeId: enemyTarget(s).id, troops: 8000, path: [], armyId: lead, supplyMonths: 3, supportArmyIds: [support] });
    const battleId = Object.keys(next.battles).find((id) => next.battles[id].armyId === lead)!;
    delete next.battles[battleId];
    next.armies[lead] = { ...next.armies[lead], troops: 6000, isMoving: false };
    next = reducer(next, { type: 'TICK', deltaSeconds: 0.1 });
    expect(next.armies[support].troops).toBe(2000);
    expect(next.armies[lead].troops).toBe(4000);
    expect(next.armies[lead].power).toBe(90);
    expect(next.armies[lead].attachment).toBeUndefined();
    expect(next.armies[support].attachedTo).toBeUndefined();
    expect(next.armies[support].isMoving).toBe(false);
  });

  it('取消行軍會把出征兵力帶回，再分還配屬軍', () => {
    const { s, lead, support } = setup();
    let next: any = reducer(s, { type: 'ATTACK', targetNodeId: enemyTarget(s).id, troops: 8000, path: [], armyId: lead, supplyMonths: 3, supportArmyIds: [support] });
    const battle = Object.values(next.battles).find((b: any) => b.armyId === lead) as any;
    if (battle.status !== 'marching') return;
    expect(reducer(next, { type: 'CANCEL_MARCH', armyId: support })).toBe(next);
    next = reducer(next, { type: 'CANCEL_MARCH', armyId: lead });
    next = reducer(next, { type: 'TICK', deltaSeconds: 0.1 });
    expect(next.armies[lead].troops).toBe(8000);
    expect(next.armies[support].troops).toBe(4000);
  });
});
