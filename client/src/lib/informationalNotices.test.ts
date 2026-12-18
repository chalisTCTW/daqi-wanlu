import { describe, expect, it } from 'vitest';
import { routeInformationalNotice } from './informationalNotices';
import type { GameState } from '../contexts/GameContext';

const base = { gameYear: 1416, gameMonth: 3, factions: { qi: { name: '蕭氏大祁' }, an: { name: '安氏丹陽' } } } as unknown as GameState;

describe('資訊通知改記天下大事', () => {
  it('行軍抵達改為記事並以既有 DISMISS 收合', () => {
    const route = routeInformationalNotice({ ...base, pendingArmyArrivalNotification: { armyId: 'a', armyName: '文軍', cityName: '日山城', kind: 'deployment' } });
    expect(route?.dismiss).toEqual({ type: 'DISMISS_ARMY_ARRIVAL_NOTIFICATION' });
    expect(route?.text).toBe('1416年 3月 — 文軍調派進駐日山城。');
  });

  it('有待決斷的通知時不自動收合', () => {
    const route = routeInformationalNotice({
      ...base,
      pendingArmyArrivalNotification: { armyId: 'a', armyName: '文軍', cityName: '日山城', kind: 'march' },
      pendingAllianceWarNotification: { allyFactionId: 'an', enemyFactionId: 'qi' },
    });
    expect(route).toBeNull();
  });

  it('宣戰仍以彈窗告知，其餘外交改記天下大事', () => {
    const war = { fromFactionId: 'an', fromFactionName: '安氏丹陽', toFactionId: 'qi', message: '安氏丹陽向我宣戰。' };
    expect(routeInformationalNotice({ ...base, pendingDiplomacyNotification: { ...war, diploType: 'war' } })).toBeNull();
    const route = routeInformationalNotice({ ...base, pendingDiplomacyNotification: { ...war, diploType: 'alliance', message: '安氏遣使結盟。' } });
    expect(route).toMatchObject({ dismiss: { type: 'DISMISS_DIPLOMACY_NOTIFICATION' }, logType: 'diplo', text: '1416年 3月 — 安氏遣使結盟。' });
  });

  it('攻城戰果依勝負寫出攻守方', () => {
    const siege = { attackerFactionId: 'qi', defenderFactionId: 'an', targetName: '丹陽府', targetKind: 'city' as const, attackerArmyName: '武軍' };
    expect(routeInformationalNotice({ ...base, pendingSiegeResultNotification: { ...siege, outcome: 'victory' } })?.text).toBe('1416年 3月 — 蕭氏大祁武軍攻克丹陽府。');
    expect(routeInformationalNotice({ ...base, pendingSiegeResultNotification: { ...siege, outcome: 'defeat' } })?.text).toBe('1416年 3月 — 安氏丹陽守住丹陽府，武軍攻城未果。');
  });
});
