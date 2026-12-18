import type { GameAction, GameState } from '../contexts/GameContext';
import { formatK } from './utils';

/** 需要玩家決斷或屬重大政局的通知：存在時不自動收合任何資訊通知。 */
const DECISION_FIELDS = [
  'pendingSiegeNotification',
  'pendingAmbushNotification',
  'pendingDefenseNotification',
  'pendingAllianceWarNotification',
  'pendingMediationNotification',
  'pendingVassalCallToArmsNotification',
  'pendingHegemonyProclamationNotification',
  'pendingHegemonChangeNotification',
  'pendingHegemonTakeoverNotification',
  'pendingVassalBreakawayNotification',
  'pendingRestorationRebellionNotification',
  'pendingVictoryNotification',
] as const satisfies readonly (keyof GameState)[];

export type InformationalRoute = {
  dismiss: GameAction;
  text: string;
  logType: 'info' | 'war' | 'diplo';
};

const ARRIVAL_KIND: Record<'march' | 'deployment' | 'retreat', string> = { march: '行軍抵達', deployment: '調派進駐', retreat: '撤回' };

/**
 * 找出目前可直接記入「天下大事」的資訊通知（無需玩家選擇）。
 * 收合一律透過既有的 DISMISS 動作，讓事件檢查點照常結算。
 */
export function routeInformationalNotice(state: GameState): InformationalRoute | null {
  if (DECISION_FIELDS.some((field) => Boolean(state[field]))) return null;
  const date = `${state.gameYear}年 ${state.gameMonth}月 — `;
  const factionName = (id?: string) => (id && state.factions[id]?.name) || '某國';

  const diplo = state.pendingDiplomacyNotification;
  if (diplo && diplo.diploType === 'war') return null;

  const arrival = state.pendingArmyArrivalNotification;
  if (arrival) {
    return { dismiss: { type: 'DISMISS_ARMY_ARRIVAL_NOTIFICATION' }, logType: 'war', text: `${date}${arrival.armyName}${ARRIVAL_KIND[arrival.kind]}${arrival.cityName}。` };
  }
  const encounter = state.pendingEncounterResultNotification;
  if (encounter) {
    const result = encounter.outcome === 'victory' ? '野戰告捷' : '野戰失利';
    const next = encounter.destinationKind === 'continue' ? '續往' : '撤往';
    return { dismiss: { type: 'DISMISS_ENCOUNTER_RESULT_NOTIFICATION' }, logType: 'war', text: `${date}${encounter.armyName}${result}，折兵 ${formatK(encounter.losses)}，${next}${encounter.destinationName}。` };
  }
  const siege = state.pendingSiegeResultNotification;
  if (siege) {
    const place = siege.targetKind === 'pass' ? '關' : '城';
    const text = siege.outcome === 'victory'
      ? `${factionName(siege.attackerFactionId)}${siege.attackerArmyName}攻克${siege.targetName}。`
      : `${factionName(siege.defenderFactionId)}守住${siege.targetName}，${siege.attackerArmyName}攻${place}未果。`;
    return { dismiss: { type: 'DISMISS_SIEGE_RESULT_NOTIFICATION' }, logType: 'war', text: `${date}${text}` };
  }
  if (diplo) {
    return { dismiss: { type: 'DISMISS_DIPLOMACY_NOTIFICATION' }, logType: 'diplo', text: `${date}${diplo.message}` };
  }
  const death = state.pendingMinisterDeathNotification;
  if (death) {
    return { dismiss: { type: 'DISMISS_MINISTER_DEATH_NOTIFICATION' }, logType: 'info', text: `${date}${death.officeName}${death.talentName}卒，官位出缺。` };
  }
  const birth = state.pendingRoyalBirthNotification;
  if (birth) {
    return { dismiss: { type: 'DISMISS_ROYAL_BIRTH_NOTIFICATION' }, logType: 'info', text: `${date}宗室得${birth.gender === 'male' ? '子' : '女'}，名${birth.childName}。` };
  }
  return null;
}
