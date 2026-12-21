import type { GameState, PassState } from '../contexts/GameContext';

export type PassRule = 'open' | 'siege' | 'blocked';

export function getPassOnEdge(passes: Record<string, PassState> | undefined, a: string, b: string): PassState | undefined {
  if (!passes) return undefined;
  return Object.values(passes).find((pass) => (pass.from === a && pass.to === b) || (pass.from === b && pass.to === a));
}

/** 關隘通行規則：己方、盟友或借道許可可通行；交戰敵方須破關；中立關隘不可通過。 */
export function passRuleFor(state: Pick<GameState, 'factions' | 'passagePermissions'>, factionId: string, pass: PassState, mode: 'attack' | 'deploy'): PassRule {
  if (!pass.factionId || pass.factionId === factionId) return 'open';
  const faction = state.factions[factionId];
  if (!faction) return 'blocked';
  if (faction.allies?.includes(pass.factionId)) return 'open';
  if ((state.passagePermissions?.[factionId] || []).includes(pass.factionId)) return 'open';
  if (faction.atWarWith?.includes(pass.factionId)) return mode === 'attack' ? 'siege' : 'blocked';
  return 'blocked';
}

