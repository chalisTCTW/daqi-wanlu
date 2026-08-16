import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const gameMapSource = readFileSync(new URL('./GameMap.tsx', import.meta.url), 'utf8');
const styleSource = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

describe('GameMap 行動戰略事件層', () => {
  it('將暫停事件收束於統一事件層，並保留主要戰報卡掛載', () => {
    expect(gameMapSource).toContain("isStrategicLayout ? 'mobile-event-layer' : undefined");
    expect(gameMapSource).toContain('pendingSiegeNotification');
    expect(gameMapSource).toContain('pendingEncounterResultNotification');
    expect(gameMapSource).toContain('pendingDiplomacyNotification');
    expect(gameMapSource).toContain('pendingHegemonChangeNotification');
    expect(gameMapSource).toContain('pendingRoyalBirthNotification');
    expect(gameMapSource).toContain("isStrategicLayout ? 'mobile-battle-report-card' : undefined");
    expect(styleSource).toContain('.mobile-event-layer');
    expect(styleSource).toContain('.mobile-battle-report-card');
  });
});
