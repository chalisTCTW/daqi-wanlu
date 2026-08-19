import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const gameMapSource = readFileSync(new URL('./GameMap.tsx', import.meta.url), 'utf8');
const styleSource = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

describe('GameMap 行動戰略事件層', () => {
  it('將所有暫停事件收束於統一事件層，並套用可觸控的戰報卡容器', () => {
    expect(gameMapSource).toContain("isStrategicLayout ? 'mobile-event-layer' : undefined");
    [
      'pendingSiegeNotification', 'pendingAmbushNotification', 'pendingEncounterResultNotification', 'pendingSiegeResultNotification', 'pendingArmyArrivalNotification', 'pendingDefenseNotification',
      'pendingDiplomacyNotification', 'pendingAllianceWarNotification', 'pendingHegemonyProclamationNotification', 'pendingHegemonChangeNotification', 'pendingHegemonTakeoverNotification', 'pendingVassalBreakawayNotification', 'pendingMediationNotification', 'pendingVassalCallToArmsNotification',
      'pendingMinisterDeathNotification', 'pendingRoyalBirthNotification', 'pendingRestorationRebellionNotification', 'pendingVictoryNotification',
    ].forEach((notification) => expect(gameMapSource).toContain(notification));
    const reportCardMounts = gameMapSource.match(/mobile-battle-report-card/g) || [];
    expect(reportCardMounts).toHaveLength(18);
    const reportDetailMounts = gameMapSource.match(/<MobileEventActions details=/g) || [];
    expect(reportDetailMounts).toHaveLength(18);
    expect(styleSource).toContain('.mobile-event-layer');
    expect(styleSource).toContain('.mobile-battle-report-card');
    expect(styleSource).toContain('.mobile-event-layer > div');
    expect(styleSource).toContain('min-height: 44px');
    expect(styleSource).toContain('.mobile-strategic-layout');
    expect(styleSource).toContain('font-size: calc(16px * var(--daqi-font-scale))');
    expect(styleSource).toContain('.mobile-capital-panel, .mobile-city-detail-panel, .mobile-diplomacy-panel');
    expect(styleSource).toContain('.mobile-battle-report-card button { min-height: 44px');
    expect(styleSource).toContain('.mobile-city-detail-toggle { width: 100%; min-height: 44px');
    expect(styleSource).toContain('.mobile-diplomacy-detail-toggle { width: 100%; min-height: 44px');
    expect(styleSource).toContain('.mobile-court-detail-toggle { width: 100%; min-height: 44px');
  });
});
