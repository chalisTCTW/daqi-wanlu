import { describe, expect, it } from 'vitest';
import { evaluatePlayerVictory, reducer, type GameState } from './GameContext';

function makeVictoryState(overrides: Partial<GameState> = {}): GameState {
  return {
    phase: 'playing', playerFactionId: 'player', gameYear: 1435, gameMonth: 1,
    factions: {
      player: { id: 'player', name: '大祁', color: '#123', food: 10000, troops: 3000, capital: 'p', cities: ['p'], isPlayer: true, isAI: false, allies: [], atWarWith: [], difficulty: 1, ruler: '蕭君', relations: {}, rulerAge: 30, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 0 }, vassals: ['vassal'] },
      vassal: { id: 'vassal', name: '丹陽', color: '#456', food: 5000, troops: 1000, capital: 'v', cities: ['v'], isPlayer: false, isAI: true, allies: [], atWarWith: [], difficulty: 1, ruler: '安君', relations: { player: 50 }, rulerAge: 30, rulerGender: 'male', royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 0 }, vassalOf: 'player', vassals: [] },
    },
    cities: {
      p: { id: 'p', nodeId: 'p', name: '倉見', factionId: 'player', level: 1, durability: 100, maxDurability: 100, isCapital: true, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
      v: { id: 'v', nodeId: 'v', name: '丹陽', factionId: 'vassal', level: 1, durability: 100, maxDurability: 100, isCapital: true, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
    },
    roads: {}, farms: {}, passes: {}, diplomacyActions: {}, battles: {}, courtTalents: { player: [], vassal: [] }, armies: {}, academyVisitors: [], recruitedTalents: {}, villages: {},
    completedPolicies: {}, activePolicies: {}, talentAssignments: {}, passagePermissions: {}, passageResults: [], logs: [],
    selectedNodeId: null, selectedFarmId: null, selectedPassId: null, selectedFactionCapital: null, showCourtPanel: false, showCapitalPanel: false, capitalPanelTab: 'jifu', selectedArmyId: null, encounterData: null,
    tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {}, gameSpeed: 1, elapsedSeconds: 0,
    hegemonyState: { hegemonId: 'player', rankLeaderId: 'player', playerEligible: true },
    ...overrides,
  } as GameState;
}

describe('霸道與皇道勝利結算', () => {
  it('玩家為正式霸主且所有在場他國皆為附庸時，觸發霸道勝利結算', () => {
    const won = evaluatePlayerVictory(makeVictoryState());

    expect(won.pendingVictoryNotification).toMatchObject({ path: 'ba', title: '霸道稱雄' });
    expect(won.phase).toBe('paused');
  });

  it('僅剩玩家持有城池時，皇道優先於霸道觸發', () => {
    const state = makeVictoryState();
    state.factions.vassal = { ...state.factions.vassal, cities: [], capital: '', vassalOf: undefined };
    state.defeatedFactions = { vassal: { factionId: 'vassal', originalCapitalId: 'v', defeatedAtMonthIndex: 1, defeatedByFactionId: 'player' } };
    const won = evaluatePlayerVictory(state);

    expect(won.pendingVictoryNotification).toMatchObject({ path: 'huang', title: '皇道大成' });
  });

  it('確認勝利結算只關閉戰報並恢復遊戲，不改寫已達成的戰局資料', () => {
    const won = evaluatePlayerVictory(makeVictoryState());
    const dismissed = reducer(won, { type: 'DISMISS_VICTORY_NOTIFICATION' });

    expect(dismissed.pendingVictoryNotification).toBeUndefined();
    expect(dismissed.phase).toBe('playing');
    expect(dismissed.factions.player.vassals).toContain('vassal');
  });
});
