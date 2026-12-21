import type { BattleState, CityState } from '../contexts/GameContext';

export type SiegeMode = 'blockade' | 'storm';

export const SIEGE = {
  DEFAULT_SUPPLY_MONTHS: 3,
  MAX_SUPPLY_MONTHS: 12,
  SUPPLY_FOOD_PER_TROOP_MONTH: 0.35,
  STORM_DURABILITY_PER_TROOP: 0.06,
  STORM_GARRISON_KILL_RATE: 0.005,
  GARRISON_KILL_RATE: 0.012,
  WALL_KILL_PER_LEVEL: 4,
  LEVEL_BONUS: 0.1,
  STORM_STORES_PER_MONTH: 0.5,
  BLOCKADE_STORES_PER_MONTH: 1,
  STARVING_MORALE: -20,
  STARVING_GARRISON_LOSS: 0.2,
  NO_SUPPLY_MORALE: -20,
  NO_SUPPLY_DESERT: 0.1,
  FATIGUE_MORALE: -3,
  LOSS_MORALE_PER_PERCENT: 0.5,
  STORES_REFILL_PER_MONTH: 1,
  SURRENDER_FAIL_MORALE: -10,
  BASE_ATTACK_MORALE: 70,
  WEARINESS_MORALE: 0.3,
  BASE_DEFENSE_MORALE: 50,
  STABILITY_DEFENSE_MORALE: 0.3,
} as const;

export const SIEGE_TACTIC_INFO: Record<string, { mode: SiegeMode; side: 'attack' | 'defense'; text: string }> = {
  火攻: { mode: 'blockade', side: 'attack', text: '焚毀城中倉廩，城內存糧 −1 月' },
  搶糧: { mode: 'blockade', side: 'attack', text: '劫掠城外糧道，我軍軍糧 +1 月、城內存糧 −0.5 月' },
  離間: { mode: 'blockade', side: 'attack', text: '散布流言，守方士氣 −20' },
  納叛: { mode: 'blockade', side: 'attack', text: '招降守卒，守軍 −20% 並轉入我軍' },
  鼓舞: { mode: 'storm', side: 'attack', text: '激勵士卒，我軍士氣 +15' },
  衝城: { mode: 'storm', side: 'attack', text: '衝車撞城，城池耐久 −15%（依將領智略）' },
  水淹: { mode: 'storm', side: 'attack', text: '引水灌城，守軍 −20%' },
  勸降: { mode: 'storm', side: 'attack', text: '守軍、士氣、存糧有兩項見底時必成，否則依將領智略' },
  夜襲: { mode: 'blockade', side: 'defense', text: '夜襲敵營，攻方兵力 −5%、士氣 −10' },
  劫糧: { mode: 'blockade', side: 'defense', text: '截斷敵方糧道，攻方軍糧 −1 月' },
  配給: { mode: 'blockade', side: 'defense', text: '城中定量配給，城內存糧 +1 月' },
  民兵: { mode: 'blockade', side: 'defense', text: '徵集城中百姓守城，守軍增加城內人口 1%' },
  壘石: { mode: 'storm', side: 'defense', text: '補強城牆，城池耐久 +15%' },
  火油: { mode: 'storm', side: 'defense', text: '城頭傾油縱火，攻方兵力 −8%' },
  人和: { mode: 'storm', side: 'defense', text: '軍民同心，守方士氣 +15' },
};

export const ATTACK_TACTICS = Object.keys(SIEGE_TACTIC_INFO).filter((key) => SIEGE_TACTIC_INFO[key].side === 'attack');
export const DEFENSE_TACTIC_NAMES = Object.keys(SIEGE_TACTIC_INFO).filter((key) => SIEGE_TACTIC_INFO[key].side === 'defense');

export function tacticsFor(side: 'attack' | 'defense', mode: SiegeMode): string[] {
  return Object.keys(SIEGE_TACTIC_INFO).filter((key) => SIEGE_TACTIC_INFO[key].side === side && SIEGE_TACTIC_INFO[key].mode === mode);
}

export function cityStoresMax(level: number): number {
  return 3 + Math.floor(Math.max(1, level) / 2);
}

export function cityStores(city: Pick<CityState, 'level' | 'siegeStores'>): number {
  return city.siegeStores ?? cityStoresMax(city.level);
}

export function cityLevelBonus(level: number): number {
  return 1 + SIEGE.LEVEL_BONUS * Math.max(0, level - 1);
}

export function moraleFactor(morale: number | undefined): number {
  return 0.5 + Math.max(0, Math.min(100, morale ?? 70)) / 200;
}

export function attackTacticPoints(strategyStars: number | undefined, divine: boolean): number {
  return divine ? 6 : Math.min(5, Math.max(1, strategyStars || 1));
}

export function defenseTacticPoints(cityLevel: number): number {
  return 2 + Math.floor(Math.max(1, cityLevel) / 4);
}

export function supplyFoodCost(troops: number, months: number): number {
  return Math.ceil(troops * months * SIEGE.SUPPLY_FOOD_PER_TROOP_MONTH);
}

/** 大周式勸降：守軍、士氣、存糧有兩項見底即成功。 */
export function surrenderConditionsMet(city: Pick<CityState, 'garrisonTroops' | 'level' | 'siegeStores'>, battle: Pick<BattleState, 'defenderMorale'>): number {
  let count = 0;
  if ((city.garrisonTroops || 0) <= 0) count += 1;
  if ((battle.defenderMorale ?? SIEGE.BASE_DEFENSE_MORALE) <= 10) count += 1;
  if (cityStores(city) <= 0) count += 1;
  return count;
}

export function initialAttackMorale(warWeariness: number | undefined): number {
  return Math.round(Math.max(20, SIEGE.BASE_ATTACK_MORALE - (warWeariness || 0) * SIEGE.WEARINESS_MORALE));
}

export function initialDefenseMorale(stability: number | undefined): number {
  return Math.round(Math.min(100, SIEGE.BASE_DEFENSE_MORALE + (stability ?? 70) * SIEGE.STABILITY_DEFENSE_MORALE));
}

export function aiPreferredMode(attackers: number, garrison: number, cityLevel: number, supplyMonths: number, storesMonths: number): SiegeMode {
  if (supplyMonths < storesMonths + 4) return 'storm';
  if (attackers >= garrison * 3 && cityLevel <= 6) return 'storm';
  return 'blockade';
}
