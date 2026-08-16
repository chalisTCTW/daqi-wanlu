import { describe, expect, it } from 'vitest';
import { GUEST_OFFICER_ID, MAX_GUEST_OFFICER_SLOTS, normalizeLoadedGame, reducer, type GameState } from './GameContext';

function makeTalentState(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: 'playing', playerFactionId: 'player', gameYear: 1416, gameMonth: 1,
    factions: { player: { id: 'player', name: '測試國', food: 30000, troops: 1000, isPlayer: true } },
    courtTalents: {
      player: [
        { talentId: 'academy-talent', role: 'idle', yearAppointed: 1416 },
        { talentId: 'historic-talent', role: 'idle', yearAppointed: 1416 },
        { talentId: 'royal-child', role: 'idle', yearAppointed: 1416 },
      ],
    },
    recruitedTalents: {
      'academy-talent': { id: 'academy-talent', name: '學府賢士', faction: 'player', attrs: ['儒'], age: 25, strategy: 3, abilities: { governance: 100, farming: 100, military: 100, diplomacy: 100, stability: 100, engineering: 100 } },
    },
    completedPolicies: { player: ['policy-a', 'policy-b', 'policy-c'] },
    talentAssignments: {}, logs: [],
    ...overrides,
  } as unknown as GameState;
}

describe('Phase 84 禮賢館驅逐與客卿席位', () => {
  it('僅允許驅逐學府接納且仍閒置的人才，既有朝臣與宗府子嗣維持不變', () => {
    const initial = makeTalentState();
    const expelled = reducer(initial, { type: 'EXPEL_IDLE_TALENT', factionId: 'player', talentId: 'academy-talent' });
    const historicProtected = reducer(expelled, { type: 'EXPEL_IDLE_TALENT', factionId: 'player', talentId: 'historic-talent' });
    const royalProtected = reducer(expelled, { type: 'EXPEL_IDLE_TALENT', factionId: 'player', talentId: 'royal-child' });

    expect(expelled.recruitedTalents['academy-talent']).toBeUndefined();
    expect(expelled.courtTalents.player.map((assignment) => assignment.talentId)).not.toContain('academy-talent');
    expect(historicProtected).toBe(expelled);
    expect(royalProtected).toBe(expelled);
  });

  it('依政策與糧草門檻逐席解鎖，並以客卿獨立席位任命人才', () => {
    const initial = makeTalentState();
    const first = reducer(initial, { type: 'UNLOCK_GUEST_OFFICER', factionId: 'player' });
    const secondBlocked = reducer(first, { type: 'UNLOCK_GUEST_OFFICER', factionId: 'player' });
    const policyReady = { ...first, completedPolicies: { player: ['policy-a', 'policy-b', 'policy-c', 'policy-d', 'policy-e'] } } as GameState;
    const second = reducer(policyReady, { type: 'UNLOCK_GUEST_OFFICER', factionId: 'player' });
    const third = reducer(second, { type: 'UNLOCK_GUEST_OFFICER', factionId: 'player' });
    const appointed = reducer(third, { type: 'ASSIGN_TALENT', factionId: 'player', talentId: 'academy-talent', role: 'minister', officeId: GUEST_OFFICER_ID });

    expect(first.guestOfficerSlots).toBe(1);
    expect(secondBlocked.guestOfficerSlots).toBe(1);
    expect(secondBlocked.logs.at(-1)?.text).toContain('完成5項政策');
    expect(second.guestOfficerSlots).toBe(2);
    expect(third.guestOfficerSlots).toBe(3);
    expect(third.factions.player.food).toBe(20000);
    expect(appointed.courtTalents.player).toContainEqual(expect.objectContaining({ talentId: 'academy-talent', role: 'minister', officeId: GUEST_OFFICER_ID }));
  });

  it('讀取舊存檔時將客卿席位限制於 0 至最高 6 席', () => {
    const normalized = normalizeLoadedGame({
      cities: {}, factions: {}, roads: {}, farms: {}, armies: {}, battles: {}, courtTalents: {}, recruitedTalents: {},
      guestOfficerSlots: MAX_GUEST_OFFICER_SLOTS + 4,
    } as unknown as GameState);

    expect(normalized.guestOfficerSlots).toBe(MAX_GUEST_OFFICER_SLOTS);
  });

  it('鎮撫與安撫共用半年冷卻，冷卻期提供明確回饋並於第六個月恢復操作', () => {
    const initial = makeTalentState({
      gameYear: 1416,
      gameMonth: 3,
      cities: {
        city: { id: 'city', nodeId: 'city', name: '新復城', factionId: 'player', level: 1, durability: 100, maxDurability: 100, isCapital: false, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 40, isConquered: true },
      },
    } as unknown as Partial<GameState>);
    const pacified = reducer(initial, { type: 'PACIFY_CITY', cityId: 'city' });
    const suppressedTooSoon = reducer(pacified, { type: 'SUPPRESS_CITY', cityId: 'city', armyId: 'any-army' });
    const readyAtBoundary = {
      ...pacified,
      gameMonth: 9,
    } as GameState;
    const suppressedAtBoundary = reducer(readyAtBoundary, { type: 'SUPPRESS_CITY', cityId: 'city', armyId: 'any-army' });

    expect(pacified.cities.city.stability).toBe(50);
    expect(pacified.factions.player.food).toBe(27000);
    expect(pacified.cities.city.stabilityActionCooldownUntil).toBe(1416 * 12 + 9);
    expect(suppressedTooSoon.cities.city.stability).toBe(50);
    expect(suppressedTooSoon.factions.player.troops).toBe(1000);
    expect(suppressedTooSoon.logs.at(-1)?.text).toContain('還需6個月');
    expect(suppressedAtBoundary.cities.city.stability).toBe(60);
    expect(suppressedAtBoundary.factions.player.troops).toBe(500);
    expect(suppressedAtBoundary.cities.city.stabilityActionCooldownUntil).toBe(1416 * 12 + 15);
  });
});
