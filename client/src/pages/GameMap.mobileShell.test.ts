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
      'pendingMinisterDeathNotification', 'pendingRoyalBirthNotification',
    ].forEach((notification) => expect(gameMapSource).toContain(notification));
    const reportCardMounts = gameMapSource.match(/mobile-battle-report-card/g) || [];
    expect(reportCardMounts).toHaveLength(16);
    expect(styleSource).toContain('.mobile-event-layer');
    expect(styleSource).toContain('.mobile-battle-report-card');
    expect(styleSource).toContain('.mobile-event-layer > div');
    expect(styleSource).toContain('min-height: 44px');
  });
});
