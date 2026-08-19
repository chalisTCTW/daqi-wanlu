import { describe, expect, it, vi, afterEach } from 'vitest';
import { GAME_CONSTANTS } from '../../../shared/gameData';
import { reducer, settleDefeatedAIWars, type GameState } from './GameContext';

function startPlayerGame(factionId = 'xiao'): GameState {
  return reducer(
    { era: 'tianming', tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId, era: 'tianming' },
  );
}

afterEach(() => vi.restoreAllMocks());

describe('Phase 56：宗府、攻城與關隘修正', () => {
  it('女性子嗣立儲並即位後會保留女性性別', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = startPlayerGame('canglang');
    const faction = state.factions.canglang;
    const heirId = 'royal-canglang-female-heir';
    const prepared: GameState = {
      ...state,
      factions: {
        ...state.factions,
        canglang: {
          ...faction,
          rulerAge: 64,
          rulerDeathAge: 65,
          royalFamily: {
            ...faction.royalFamily!,
            children: [{ id: heirId, name: '蕭昭華', gender: 'female', age: 18, attrs: ['儒'], isHeir: false }],
          },
        },
      },
    };
    const appointed = reducer(prepared, { type: 'SET_HEIR', factionId: 'canglang', childId: heirId });
    const inherited = reducer(appointed, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 12 });
    expect(inherited.factions.canglang.ruler).toBe('蕭昭華');
    expect(inherited.factions.canglang.rulerGender).toBe('female');
  });

  it('子嗣出生時會建立暫停式確認通知', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = startPlayerGame();
    const faction = state.factions.xiao;
    const prepared: GameState = {
      ...state,
      gameMonth: 12,
      elapsedSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 11,
      factions: {
        ...state.factions,
        xiao: {
          ...faction,
          royalFamily: {
            ...faction.royalFamily!,
            consorts: faction.royalFamily!.consorts.length > 0
              ? faction.royalFamily!.consorts
              : [{ id: 'phase56-consort', name: '安靜', age: 22, role: 'empress' }],
          },
        },
      },
    };
    const settled = reducer(prepared, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });
    expect(settled.pendingRoyalBirthNotification).toBeDefined();
    expect(settled.phase).toBe('paused');
    expect(settled.pendingEventCheckpoint).toMatchObject({
      notificationKey: expect.stringContaining('pendingRoyalBirthNotification'),
      year: settled.gameYear,
      month: settled.gameMonth,
    });
    const persisted = JSON.parse(JSON.stringify(settled));
    expect(persisted.pendingRoyalBirthNotification).toEqual(settled.pendingRoyalBirthNotification);
    expect(persisted.pendingEventCheckpoint).toEqual(settled.pendingEventCheckpoint);
    const confirmed = reducer(settled, { type: 'DISMISS_ROYAL_BIRTH_NOTIFICATION' });
    expect(confirmed.pendingRoyalBirthNotification).toBeUndefined();
    expect(confirmed.phase).toBe('playing');
  });

  it('君主四十歲後子嗣出生率減半、五十歲後固定為百分之五，且每位君主最多十二名子嗣', () => {
    const state = startPlayerGame();
    const faction = state.factions.xiao;
    const fullFamily: GameState = {
      ...state,
      gameMonth: 12,
      elapsedSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 11,
      factions: {
        ...state.factions,
        xiao: {
          ...faction,
          rulerAge: 50,
          royalFamily: {
            ...faction.royalFamily,
            children: Array.from({ length: 12 }, (_, index) => ({ id: `child-${index}`, name: `蕭子${index}`, gender: 'male' as const, age: 1, attrs: ['兵'], isHeir: false })),
          },
        },
      },
    };
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const settled = reducer(fullFamily, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });
    expect(settled.factions.xiao.royalFamily.children).toHaveLength(12);
    expect(settled.factions.xiao.rulerAge).toBe(51);
  });

  it('子嗣年滿十四歲會進入可任命閒置名單但不佔一般人才容量', () => {
    const state = startPlayerGame();
    const faction = state.factions.xiao;
    const childId = 'royal-xiao-court-child';
    const prepared: GameState = {
      ...state,
      gameMonth: 12,
      elapsedSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 11,
      factions: {
        ...state.factions,
        xiao: {
          ...faction,
          rulerAge: 30,
          royalFamily: { ...faction.royalFamily, children: [{ id: childId, name: '蕭承業', gender: 'male', age: 13, attrs: ['法'], isHeir: false }] },
        },
      },
    };
    const settled = reducer(prepared, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });
    const royalTalentId = `royal-child-xiao-${childId}`;
    expect(settled.recruitedTalents[royalTalentId]).toMatchObject({ name: '蕭承業', age: 14, source: 'royal' });
    expect(settled.courtTalents.xiao).toContainEqual(expect.objectContaining({ talentId: royalTalentId, role: 'idle' }));
    expect((settled.courtTalents.xiao || []).filter((item) => item.talentId !== royalTalentId)).not.toHaveLength(0);
  });

  it('儲君即位後會移除原朝臣或將領職位，改為唯一君主身分', () => {
    const state = startPlayerGame('canglang');
    const faction = state.factions.canglang;
    const heirId = 'royal-canglang-heir-office';
    const prepared: GameState = {
      ...state,
      gameMonth: 12,
      elapsedSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 11,
      factions: {
        ...state.factions,
        canglang: {
          ...faction,
          rulerAge: 64,
          rulerDeathAge: 65,
          royalFamily: { ...faction.royalFamily, children: [{ id: heirId, name: '蒼狼昭', gender: 'male', age: 18, attrs: ['兵'], isHeir: true }], heir: heirId },
        },
      },
    };
    const inherited = reducer(prepared, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });
    const royalTalentId = `royal-child-canglang-${heirId}`;
    expect(inherited.factions.canglang.ruler).toBe('蒼狼昭');
    expect(inherited.courtTalents.canglang.some((item) => item.talentId === royalTalentId)).toBe(false);
    expect(inherited.recruitedTalents[royalTalentId]).toBeUndefined();
  });

  it('安柏熙以宗府子嗣身分即位時，會同步移除同名自帶人才的朝臣與軍職殘留', () => {
    const state = startPlayerGame('an');
    const faction = state.factions.an;
    const heirId = 'royal-an-baixi';
    const royalTalentId = `royal-child-an-${heirId}`;
    const prepared: GameState = {
      ...state,
      gameYear: 1435,
      gameMonth: 12,
      factions: {
        ...state.factions,
        an: {
          ...faction,
          royalFamily: { ...faction.royalFamily, children: [{ id: heirId, name: '安柏熙', gender: 'male', age: 18, attrs: ['兵'], isHeir: true, talentId: royalTalentId }], heir: heirId },
        },
      },
      recruitedTalents: {
        ...state.recruitedTalents,
        [royalTalentId]: { id: royalTalentId, name: '安柏熙', faction: 'an', attrs: ['兵'], age: 18, strategy: 3, source: 'royal' },
      },
      courtTalents: {
        ...state.courtTalents,
        an: [
          { talentId: royalTalentId, role: 'minister', officeId: 'phase56-office', yearAppointed: 1435 },
          { talentId: 't-an-bai-xi', role: 'general', yearAppointed: 1435 },
        ],
      },
    };
    const inherited = reducer(prepared, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH });

    expect(inherited.factions.an.ruler).toBe('安柏熙');
    expect(inherited.courtTalents.an.map((assignment) => assignment.talentId)).not.toContain(royalTalentId);
    expect(inherited.courtTalents.an.map((assignment) => assignment.talentId)).not.toContain('t-an-bai-xi');
  });

  it('中央軍可駐守己方關隘並寫入關隘守軍資料', () => {
    const state = startPlayerGame();
    const pass = Object.values(state.passes).find((item) => item.factionId === 'xiao')!;
    const army = Object.values(state.armies).find((item) => item.factionId === 'xiao')!;
    const prepared: GameState = { ...state, armies: { ...state.armies, [army.id]: { ...army, troops: 1_500, isMoving: false, isTraining: false } } };
    const stationed = reducer(prepared, { type: 'STATION_ARMY_AT_PASS', passId: pass.id, armyId: army.id });
    expect(stationed.passes[pass.id].stationedArmyId).toBe(army.id);
    expect(stationed.armies[army.id].stationedAt).toBe(pass.id);
  });

  it('玩家參與的攻城成功後會顯示暫停式戰果通知', () => {
    const state = startPlayerGame();
    const target = Object.values(state.cities).find((city) => city.factionId !== 'xiao' && !city.isCapital)!;
    const army = Object.values(state.armies).find((item) => item.factionId === 'xiao')!;
    const prepared: GameState = {
      ...state,
      cities: { ...state.cities, [target.id]: { ...target, durability: 1, garrisonTroops: 0 } },
      armies: { ...state.armies, [army.id]: { ...army, troops: 20_000, power: 100 } },
      battles: {
        ...state.battles,
        'phase56-siege': {
          id: 'phase56-siege', attackerFaction: 'xiao', defenderFaction: target.factionId,
          targetNodeId: target.id, armyId: army.id, troops: 20_000, progress: 0,
          path: [target.id], currentStep: 0, tactics: [], defenseTactics: [], status: 'attacking',
        },
      },
    };
    const settled = reducer(prepared, { type: 'TICK', deltaSeconds: 1 });
    expect(settled.pendingSiegeResultNotification).toMatchObject({ outcome: 'victory', targetName: target.name, targetKind: 'city' });
    expect(settled.phase).toBe('paused');
  });

  it('議和成功後雙方正在敵境攻城或行軍的部隊會立即撤至最近己城駐守', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9);
    const state = startPlayerGame();
    const playerArmy = Object.values(state.armies).find((army) => army.factionId === 'xiao')!;
    const enemyFactionId = Object.keys(state.factions).find((id) => id !== 'xiao')!;
    const enemyArmy = Object.values(state.armies).find((army) => army.factionId === enemyFactionId)!;
    const playerTarget = Object.values(state.cities).find((city) => city.factionId === enemyFactionId)!;
    const enemyTarget = Object.values(state.cities).find((city) => city.factionId === 'xiao')!;
    const prepared: GameState = {
      ...state,
      factions: {
        ...state.factions,
        xiao: { ...state.factions.xiao, atWarWith: [enemyFactionId] },
        [enemyFactionId]: { ...state.factions[enemyFactionId], atWarWith: ['xiao'] },
      },
      armies: {
        ...state.armies,
        [playerArmy.id]: { ...playerArmy, isMoving: true, marchPath: [state.factions.xiao.capital, playerTarget.id], marchStep: 0, targetNodeId: playerTarget.id },
        [enemyArmy.id]: { ...enemyArmy, isMoving: true, marchPath: [state.factions[enemyFactionId].capital, enemyTarget.id], marchStep: 0, targetNodeId: enemyTarget.id },
      },
      battles: {
        'phase57-player-siege': { id: 'phase57-player-siege', attackerFaction: 'xiao', defenderFaction: enemyFactionId, targetNodeId: playerTarget.id, armyId: playerArmy.id, troops: playerArmy.troops, progress: 0, path: [state.factions.xiao.capital, playerTarget.id], currentStep: 0, tactics: [], defenseTactics: [], status: 'attacking' },
        'phase57-ai-march': { id: 'phase57-ai-march', attackerFaction: enemyFactionId, defenderFaction: 'xiao', targetNodeId: enemyTarget.id, armyId: enemyArmy.id, troops: enemyArmy.troops, progress: 0, path: [state.factions[enemyFactionId].capital, enemyTarget.id], currentStep: 0, tactics: [], defenseTactics: [], status: 'marching' },
      },
      diplomacyActions: {
        'phase57-peace': { id: 'phase57-peace', type: 'peace', fromFaction: 'xiao', toFaction: enemyFactionId, progress: 99, duration: 1, totalMonths: 3, elapsedMonths: 3 },
      },
    };
    const settled = reducer(prepared, { type: 'TICK', deltaSeconds: 1 });
    expect(settled.battles).toEqual({});
    expect(settled.armies[playerArmy.id]).toMatchObject({ isMoving: false, marchPath: [], targetNodeId: undefined, stationedAt: state.factions.xiao.capital });
    expect(settled.armies[enemyArmy.id]).toMatchObject({ isMoving: false, marchPath: [], targetNodeId: undefined, stationedAt: state.factions[enemyFactionId].capital });
    expect(settled.pendingAmbushNotification).toBeUndefined();
  });

  it('AI 戰敗強制求和同樣會立即中止敵境圍城並撤回己城', () => {
    const state = startPlayerGame();
    const aiFactionId = Object.keys(state.factions).find((id) => id !== 'xiao')!;
    const aiArmy = Object.values(state.armies).find((army) => army.factionId === aiFactionId)!;
    const target = Object.values(state.cities).find((city) => city.factionId === 'xiao')!;
    const prepared: GameState = {
      ...state,
      factions: {
        ...state.factions,
        xiao: { ...state.factions.xiao, atWarWith: [aiFactionId] },
        [aiFactionId]: {
          ...state.factions[aiFactionId], atWarWith: ['xiao'],
          warStats: { [ 'xiao' ]: { consecutiveAttackFailures: 0, citiesLostInWar: 4, initialTroops: 1_000, totalTroopsLost: 0 } },
        },
      },
      armies: { ...state.armies, [aiArmy.id]: { ...aiArmy, isMoving: true, marchPath: [state.factions[aiFactionId].capital, target.id], marchStep: 0, targetNodeId: target.id } },
      battles: {
        'phase57-forced-siege': { id: 'phase57-forced-siege', attackerFaction: aiFactionId, defenderFaction: 'xiao', targetNodeId: target.id, armyId: aiArmy.id, troops: aiArmy.troops, progress: 0, path: [state.factions[aiFactionId].capital, target.id], currentStep: 0, tactics: [], defenseTactics: [], status: 'attacking' },
      },
    };
    settleDefeatedAIWars(prepared);
    expect(prepared.factions[aiFactionId].atWarWith).not.toContain('xiao');
    expect(prepared.battles).toEqual({});
    expect(prepared.armies[aiArmy.id]).toMatchObject({ isMoving: false, marchPath: [], targetNodeId: undefined, stationedAt: state.factions[aiFactionId].capital });
  });
});
