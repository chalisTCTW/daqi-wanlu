import { GAME_CONSTANTS } from '../../../shared/gameData';

export const ECONOMY = {
  POP_GROWTH_PER_YEAR: 0.04,
  MOBILIZATION_SHARE: 0.25,
  MONTHLY_RECRUIT_SHARE: 0.0015,
  DEFAULT_CORVEE: 15,
  TROOP_UPKEEP_PER_YEAR: 0.6,
  PEOPLE_PER_FOOD: 40,
  START_FILL: 0.85,
  CITY_LEVEL_CAPACITY: [20_000, 40_000, 60_000, 90_000, 130_000, 180_000, 250_000, 340_000, 460_000, 620_000, 850_000, 1_200_000],
  OVERCAP_DECLINE_PER_MONTH: 0.001,
  CAPITAL_POPULATION_SHARE: 0.3,
} as const;

export const STABILITY = {
  TARGET: 70,
  CAPITAL_TARGET: 80,
  DRIFT_PER_MONTH: 1,
  FAMINE: -5,
  CORVEE_PER_5_OVER_15: -1,
  LEGALIST: -0.5,
  CONFUCIAN: 0.3,
  BESIEGED: -3,
  OVERCAP: -2,
  WEARY: -2,
  FOOD_RESERVE: 0.5,
  CONQUERED_START: 40,
  PENALTY_BELOW: 60,
  OUTFLOW_BELOW: 40,
  OUTFLOW_PER_MONTH: 0.003,
  REVOLT_BELOW: 25,
  REVOLT_CHANCE_PER_MONTH: 0.015,
} as const;

export const WEARINESS = {
  AGGRESSOR_PER_WAR: 1,
  DEFENDER_PER_WAR: 0.5,
  LONG_WAR_MONTHS: 24,
  BESIEGED_CITY: 3,
  PER_PERCENT_LOST: 0.5,
  LOSS_CAP_PER_MONTH: 6,
  AI_NO_NEW_WAR_AT: 25,
  AI_SEEK_PEACE_AT: 55,
  CONQUEST_RELIEF: -5,
  PEACE_DECAY: -3,
  DESERT_AT: 30,
  DESERT_RATE: 0.005,
  HEAVY_AT: 60,
  HEAVY_DESERT_RATE: 0.015,
  HEAVY_GROWTH_FACTOR: 0.5,
  COLLAPSE_AT: 85,
  COLLAPSE_POP_DECLINE: 0.003,
} as const;

export type CitySize = 'small' | 'ordinary' | 'medium' | 'large';
export const CITY_SIZE_WEIGHT: Record<CitySize, number> = { small: 0.5, ordinary: 1, medium: 2, large: 3.5 };

export function cityLevelCapacity(level: number): number {
  const caps = ECONOMY.CITY_LEVEL_CAPACITY;
  return caps[Math.max(0, Math.min(caps.length - 1, Math.round(level) - 1))];
}

export function levelForPopulation(population: number): number {
  const target = population / ECONOMY.START_FILL;
  const index = ECONOMY.CITY_LEVEL_CAPACITY.findIndex((cap) => cap >= target);
  return index === -1 ? ECONOMY.CITY_LEVEL_CAPACITY.length : index + 1;
}

export function foodCapacity(farmProduction: number): number {
  return Math.round((farmProduction + GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION) * ECONOMY.PEOPLE_PER_FOOD);
}

export function populationCapacity(level: number, farmProduction: number): number {
  return Math.min(cityLevelCapacity(level), foodCapacity(farmProduction));
}

export function stabilityFactor(stability: number | undefined): number {
  const value = stability ?? 100;
  if (value >= STABILITY.PENALTY_BELOW) return 1;
  return Math.max(0.2, value / STABILITY.PENALTY_BELOW);
}

/** 糧產受穩定度影響，但至少保留五成，避免斷糧後無法翻身。 */
export function foodStabilityFactor(stability: number | undefined): number {
  return Math.max(0.5, stabilityFactor(stability));
}

export function monthlyGrowth(population: number, capacity: number, growthFactor = 1): number {
  if (capacity <= 0) return 0;
  if (population > capacity) return -population * ECONOMY.OVERCAP_DECLINE_PER_MONTH;
  return (ECONOMY.POP_GROWTH_PER_YEAR / 12) * population * (1 - population / capacity) * growthFactor;
}

export function mobilizationCap(population: number, corveeRate: number): number {
  return population * ECONOMY.MOBILIZATION_SHARE * (corveeRate / 100);
}

export function monthlyRecruitLimit(population: number, corveeRate: number, stability?: number): number {
  return population * ECONOMY.MONTHLY_RECRUIT_SHARE * (corveeRate / ECONOMY.DEFAULT_CORVEE) * stabilityFactor(stability);
}

export function troopUpkeepPerYear(troops: number): number {
  return Math.max(0, troops) * ECONOMY.TROOP_UPKEEP_PER_YEAR;
}

/** 由目前等級升至下一級的費用。 */
export function farmUpgradeCost(currentLevel: number): number {
  return 300 * 3 ** (Math.max(1, currentLevel) - 1);
}

export function cityUpgradeCost(currentLevel: number): { food: number; troops: number } {
  const level = Math.max(1, currentLevel);
  return { food: 600 * level, troops: 200 * level };
}

export function cityUpgradeSeconds(currentLevel: number): number {
  return GAME_CONSTANTS.CITY_BUILD_TIME + 5 * (Math.max(1, currentLevel) - 1);
}

export function corveeStabilityPerMonth(corveeRate: number | undefined): number {
  const over = Math.max(0, (corveeRate ?? ECONOMY.DEFAULT_CORVEE) - 15);
  return Math.floor(over / 5) * STABILITY.CORVEE_PER_5_OVER_15;
}

export function wearinessLevel(value: number | undefined): '安定' | '疲憊' | '厭戰' | '崩潰' {
  const v = value ?? 0;
  if (v >= WEARINESS.COLLAPSE_AT) return '崩潰';
  if (v >= WEARINESS.HEAVY_AT) return '厭戰';
  if (v >= WEARINESS.DESERT_AT) return '疲憊';
  return '安定';
}

/** 依城池規模權重分配政權總人口；首都固定取 30%。 */
export function distributePopulation(total: number, cityIds: string[], capitalId: string, sizeOf: (cityId: string) => CitySize): Record<string, number> {
  const out: Record<string, number> = {};
  if (cityIds.length === 0) return out;
  if (cityIds.length === 1) { out[cityIds[0]] = Math.floor(total); return out; }
  const hasCapital = cityIds.includes(capitalId);
  const capitalPop = hasCapital ? Math.floor(total * ECONOMY.CAPITAL_POPULATION_SHARE) : 0;
  const others = cityIds.filter((id) => id !== capitalId);
  const weights = others.map((id) => CITY_SIZE_WEIGHT[sizeOf(id)]);
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  let assigned = capitalPop;
  if (hasCapital) out[capitalId] = capitalPop;
  others.forEach((id, index) => {
    const pop = index === others.length - 1 ? Math.floor(total) - assigned : Math.floor((total - capitalPop) * weights[index] / weightSum);
    out[id] = pop;
    assigned += pop;
  });
  return out;
}

/** 開局農田配置：以最少塊數、最低等級滿足開局人口的糧食承載。 */
export function planInitialFarms(population: number, cityLevel: number): number[] {
  const target = population / ECONOMY.START_FILL;
  const needed = Math.max(0, target / ECONOMY.PEOPLE_PER_FOOD - GAME_CONSTANTS.CITY_BASE_FOOD_PRODUCTION);
  const slots = GAME_CONSTANTS.FARMS_PER_LEVEL * Math.max(1, Math.floor(cityLevel) || 1);
  const maxCount = Math.min(4, slots);
  for (let level = 1; level <= GAME_CONSTANTS.MAX_FARM_LEVEL; level += 1) {
    const each = GAME_CONSTANTS.FARM_BASE_PRODUCTION * 2 ** (level - 1);
    const count = Math.max(1, Math.ceil(needed / each));
    if (count <= maxCount) return Array(count).fill(level);
  }
  return Array(maxCount).fill(GAME_CONSTANTS.MAX_FARM_LEVEL);
}
