import { afterEach, describe, expect, it, vi } from 'vitest';
import { reducer, type GameState } from '../contexts/GameContext';
import { getAIActions, getAIDevelopmentMilestoneAction } from './aiLogic';

function makeState(overrides: Record<string, unknown> = {}): GameState {
  return {
    gameYear: 1416,
    gameMonth: 1,
    factions: {
      ai: { id: 'ai', isAI: true, food: 30000, troops: 60000 },
    },
    cities: { c1: { id: 'c1', factionId: 'ai', nodeId: 'A', level: 1 } },
    farms: {},
    armies: { army: { id: 'army', factionId: 'ai', tier: 1, troops: 0 } },
    courtTalents: { ai: [] },
    recruitedTalents: {},
    talentAssignments: {},
    completedPolicies: { ai: [] },
    activePolicies: {},
    ...overrides,
  } as unknown as GameState;
}

describe('AI發展里程碑優先序', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  it('在三個月目標期先將可用中央軍升階，以容納三萬兵力', () => {
    const action = getAIDevelopmentMilestoneAction(makeState(), 'ai');

    expect(action).toEqual({ type: 'UPGRADE_ARMY', armyId: 'army' });
  });

  it('中央軍已達二階時優先調撥預備兵至三萬目標', () => {
    const state = makeState({ armies: { army: { id: 'army', factionId: 'ai', tier: 2, troops: 1000 } } });
    const action = getAIDevelopmentMilestoneAction(state, 'ai');

    expect(action).toMatchObject({ type: 'ASSIGN_TROOPS', armyId: 'army', troops: 29000 });
  });

  it('三萬中央軍完成後，會由符合屬性的閒置朝臣先推行兩項根政策', () => {
    const state = makeState({
      armies: { army: { id: 'army', factionId: 'ai', tier: 2, troops: 30000 } },
      courtTalents: { ai: [{ talentId: 't-wei-jun', role: 'minister', officeId: 'test-office-1', yearAppointed: 1416 }, { talentId: 't-wei-ying', role: 'minister', officeId: 'test-office-2', yearAppointed: 1416 }] },
    });
    const action = getAIDevelopmentMilestoneAction(state, 'ai');

    expect(action).toMatchObject({ type: 'START_POLICY', policyId: 'confucian-1', ministerId: 't-wei-jun', factionId: 'ai' });
    if (!action || action.type !== 'START_POLICY') throw new Error('預期AI產生政策動作');
    const started = reducer({ ...state, talentAssignments: {} }, action);
    expect(started.factions.ai.food).toBeLessThan(state.factions.ai.food);
    expect(Object.values(started.activePolicies)).toContainEqual(expect.objectContaining({ policyId: 'confucian-1', factionId: 'ai', ministerId: 't-wei-jun' }));
    expect(Object.values(started.talentAssignments)).toContainEqual(expect.objectContaining({ type: 'policy' }));
  });

  it('完成三個月軍政目標後，會優先補足農政投資與六個月過半城池升級', () => {
    const farmState = makeState({
      gameMonth: 3,
      armies: { army: { id: 'army', factionId: 'ai', tier: 2, troops: 30000 } },
      completedPolicies: { ai: ['confucian-1', 'legalist-1'] },
      cities: { c1: { id: 'c1', factionId: 'ai', nodeId: 'A', level: 4 } },
      factions: { ai: { id: 'ai', isAI: true, food: 30000, troops: 60000, aiDevelopment: { cityUpgradesCompleted: 3, farmInvestmentsCompleted: 0, upgradedCityIds: ['c1'] } } },
    });
    expect(getAIDevelopmentMilestoneAction(farmState, 'ai')).toMatchObject({ type: 'BUILD_FARM', nodeId: 'A' });

    const cityState = makeState({
      gameMonth: 7,
      armies: { army: { id: 'army', factionId: 'ai', tier: 2, troops: 30000 } },
      completedPolicies: { ai: ['confucian-1', 'legalist-1'] },
      factions: { ai: { id: 'ai', isAI: true, food: 30000, troops: 60000, aiDevelopment: { cityUpgradesCompleted: 3, farmInvestmentsCompleted: 3, upgradedCityIds: ['c1'] } } },
      cities: {
        c1: { id: 'c1', factionId: 'ai', nodeId: 'A', level: 2 },
        c2: { id: 'c2', factionId: 'ai', nodeId: 'B', level: 1 },
        c3: { id: 'c3', factionId: 'ai', nodeId: 'C', level: 1 },
        c4: { id: 'c4', factionId: 'ai', nodeId: 'D', level: 1 },
      },
    });
    expect(getAIDevelopmentMilestoneAction(cityState, 'ai')).toMatchObject({ type: 'UPGRADE_CITY', cityId: 'c2' });
  });

  it('不會把開局既有首都等級計為本局城池升級，兩年後會將一支軍隊擴編至五萬人', () => {
    const initialCapitalState = makeState({
      cities: { capital: { id: 'capital', factionId: 'ai', nodeId: 'A', level: 5 } },
      armies: { army: { id: 'army', factionId: 'ai', tier: 2, troops: 30000 } },
      completedPolicies: { ai: ['confucian-1', 'legalist-1'] },
    });
    expect(getAIDevelopmentMilestoneAction(initialCapitalState, 'ai')).toMatchObject({ type: 'UPGRADE_CITY', cityId: 'capital' });

    const twoYearState = makeState({
      gameYear: 1418,
      logs: [],
      armies: { army: { id: 'army', name: '文軍', factionId: 'ai', tier: 2, troops: 30000, unitComposition: { 步兵: 30000 } } },
      completedPolicies: { ai: ['confucian-1', 'legalist-1'] },
      factions: { ai: { id: 'ai', isAI: true, food: 30000, troops: 60000, aiDevelopment: { cityUpgradesCompleted: 3, farmInvestmentsCompleted: 3, upgradedCityIds: ['c1'] } } },
    });
    expect(getAIDevelopmentMilestoneAction(twoYearState, 'ai')).toEqual({ type: 'UPGRADE_ARMY', armyId: 'army' });

    const upgraded = reducer(twoYearState, { type: 'UPGRADE_ARMY', armyId: 'army' });
    const reinforced = reducer(upgraded, { type: 'ASSIGN_TROOPS', armyId: 'army', troops: 20000 });
    expect(upgraded.factions.ai.food).toBe(24000);
    expect(reinforced.factions.ai.troops).toBe(40000);
    expect(reinforced.armies.army).toMatchObject({ tier: 3, troops: 50000, targetTroops: 50000 });
  });

  it('執行里程碑資源優先序時，外交使節仍可於同一輪AI決策同步派出', () => {
    vi.spyOn(Date, 'now').mockReturnValue(9_999_999_999_999);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const state = makeState({
      factions: {
        'diplomatic-ai': { id: 'diplomatic-ai', isAI: true, food: 30000, troops: 60000, difficulty: 2, relations: { target: 0 }, atWarWith: [], allies: [], capital: 'c1' },
        target: { id: 'target', isAI: false, food: 1000, troops: 1000, difficulty: 1, relations: {}, atWarWith: [], allies: [], capital: 'target-city' },
      },
      cities: {
        c1: { id: 'c1', factionId: 'diplomatic-ai', nodeId: 'A', level: 1 },
        targetCity: { id: 'target-city', factionId: 'target', nodeId: 'B', level: 1 },
      },
      armies: { army: { id: 'army', factionId: 'diplomatic-ai', tier: 1, troops: 0 } },
      courtTalents: { 'diplomatic-ai': [] },
      completedPolicies: { 'diplomatic-ai': [] },
      diplomacyActions: {},
      logs: [],
    });

    const actions = getAIActions(state);

    expect(actions).toContainEqual({ type: 'UPGRADE_ARMY', armyId: 'army' });
    expect(actions).toContainEqual({ type: 'BEFRIEND', fromFaction: 'diplomatic-ai', toFaction: 'target' });
    const befriendAction = actions.find((action) => action.type === 'BEFRIEND');
    if (!befriendAction || befriendAction.type !== 'BEFRIEND') throw new Error('預期AI產生示好動作');
    const diplomacyStarted = reducer(state, befriendAction);
    expect(diplomacyStarted.factions['diplomatic-ai'].food).toBe(28000);
    expect(Object.values(diplomacyStarted.diplomacyActions)).toContainEqual(expect.objectContaining({ type: 'befriend', fromFaction: 'diplomatic-ai', toFaction: 'target' }));
  });

  it('只有完成中的城池與農田結算完畢後，才累積AI實際發展計數', () => {
    const state = makeState({
      phase: 'playing', elapsedSeconds: 0, roads: {}, passes: {}, battles: {}, diplomacyActions: {}, villages: {}, logs: [],
      factions: {
        ai: {
          id: 'ai', name: '測試AI', isAI: true, isPlayer: false, food: 30000, troops: 60000, capital: 'c1', cities: ['c1'],
          allies: [], atWarWith: [], difficulty: 2, ruler: '測試君主', relations: {}, rulerAge: 30, rulerGender: 'male',
          royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 },
        },
      },
      cities: {
        c1: { id: 'c1', name: '測試城', nodeId: 'A', factionId: 'ai', level: 1, durability: 40000, maxDurability: 40000, isCapital: true, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100, isUpgrading: true, buildProgress: 0 },
      },
      farms: {
        f1: { id: 'f1', nodeId: 'A', factionId: 'ai', level: 1, production: 201.09, x: 1, y: 1, isUpgrading: true, buildProgress: 0 },
      },
      armies: {}, courtTalents: { ai: [] }, academyVisitors: [], recruitedTalents: {}, activePolicies: {}, completedPolicies: { ai: [] },
      talentAssignments: {}, rebelFactions: {}, passagePermissions: {}, passageResults: [], selectedNodeId: null, selectedFarmId: null,
      selectedPassId: null, selectedFactionCapital: null, showCourtPanel: false, showCapitalPanel: false, capitalPanelTab: 'court',
      selectedArmyId: null, encounterData: null, tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {},
    });

    const resolved = reducer(state, { type: 'TICK', deltaSeconds: 16 });

    expect(resolved.factions.ai.aiDevelopment).toEqual({ cityUpgradesCompleted: 1, farmInvestmentsCompleted: 1, upgradedCityIds: ['c1'] });
  });

  it('會在同一實際流程中完成三個月建設、六個月覆蓋、兩年五萬主力，且外交可並行', () => {
    let clock = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => clock++);
    let state = makeState({
      phase: 'playing', elapsedSeconds: 0, roads: {}, passes: {}, battles: {}, diplomacyActions: {}, villages: {}, logs: [],
      factions: {
        ai: {
          id: 'ai', name: '測試AI', isAI: true, isPlayer: false, food: 120000, troops: 120000, capital: 'c1', cities: ['c1', 'c2', 'c3', 'c4'],
          allies: [], atWarWith: [], difficulty: 2, ruler: '測試君主', relations: { target: 0 }, rulerAge: 30, rulerGender: 'male',
          royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 },
        },
        target: {
          id: 'target', name: '目標國', isAI: false, isPlayer: true, food: 10000, troops: 10000, capital: 'target-city', cities: ['target-city'],
          allies: [], atWarWith: [], difficulty: 1, ruler: '目標君主', relations: {}, rulerAge: 30, rulerGender: 'male',
          royalFamily: { consorts: [], children: [], monthsSinceLastSearch: 1 },
        },
      },
      cities: {
        c1: { id: 'c1', name: '甲城', nodeId: 'A-1', factionId: 'ai', level: 1, durability: 40000, maxDurability: 40000, isCapital: true, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
        c2: { id: 'c2', name: '乙城', nodeId: 'A-2', factionId: 'ai', level: 1, durability: 40000, maxDurability: 40000, isCapital: false, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
        c3: { id: 'c3', name: '丙城', nodeId: 'A-3', factionId: 'ai', level: 1, durability: 40000, maxDurability: 40000, isCapital: false, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
        c4: { id: 'c4', name: '丁城', nodeId: 'A-4', factionId: 'ai', level: 1, durability: 40000, maxDurability: 40000, isCapital: false, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
        'target-city': { id: 'target-city', name: '目標都', nodeId: 'B-1', factionId: 'target', level: 1, durability: 40000, maxDurability: 40000, isCapital: true, garrisonTroops: 500, population: 10000, corveeRate: 15, stability: 100 },
      },
      farms: {},
      armies: { army: { id: 'army', name: '文軍', factionId: 'ai', tier: 1, troops: 0, unitComposition: { 步兵: 0 } } },
      courtTalents: { ai: [{ talentId: 't-wei-jun', role: 'minister', officeId: 'test-office-1', yearAppointed: 1416 }, { talentId: 't-wei-ying', role: 'minister', officeId: 'test-office-2', yearAppointed: 1416 }, { talentId: 't-zhong-xin', role: 'minister', officeId: 'test-office-3', yearAppointed: 1416 }], target: [] },
      academyVisitors: [], recruitedTalents: {}, activePolicies: {}, completedPolicies: { ai: [], target: [] }, talentAssignments: {}, rebelFactions: {}, passagePermissions: {}, passageResults: [],
      selectedNodeId: null, selectedFarmId: null, selectedPassId: null, selectedFactionCapital: null, showCourtPanel: false, showCapitalPanel: false, capitalPanelTab: 'court', selectedArmyId: null,
      encounterData: null, tutorialEnabled: false, tutorialStep: 0, tutorialVisible: false, tutorialMode: 'menu', passiveTutorialTriggered: {},
    });

    const applyMilestone = () => {
      const action = getAIDevelopmentMilestoneAction(state, 'ai');
      expect(action).not.toBeNull();
      state = reducer(state, action!);
    };

    // 使節任務先啟動，後續所有內政里程碑仍可同步排程。
    state = reducer(state, { type: 'BEFRIEND', fromFaction: 'ai', toFaction: 'target' });
    expect(Object.values(state.diplomacyActions)).toContainEqual(expect.objectContaining({ type: 'befriend', fromFaction: 'ai', toFaction: 'target' }));

    // 三個月門檻前：一支三萬主力、兩項政策、三次城池與三次農政投資均可同時排程。
    applyMilestone(); // 一階升至二階
    applyMilestone(); // 補足三萬人
    applyMilestone(); // 儒家根政策
    applyMilestone(); // 法家根政策
    applyMilestone(); applyMilestone(); applyMilestone(); // 三座城池並行升級
    applyMilestone(); applyMilestone(); applyMilestone(); // 三次農政投資並行

    // 三個月節點：使節任務未阻斷三項城池與三項農政投資的實際完成；兩項政策則仍在半年期內執行。
    state = reducer(state, { type: 'TICK', deltaSeconds: 90 });
    expect(state.gameMonth).toBe(4);
    expect(state.factions.ai.aiDevelopment).toMatchObject({ cityUpgradesCompleted: 3, farmInvestmentsCompleted: 3 });
    expect(state.factions.ai.aiDevelopment!.upgradedCityIds).toHaveLength(3);
    expect(Object.values(state.activePolicies)).toHaveLength(2);
    expect(state.armies.army).toMatchObject({ tier: 2, troops: 30000 });

    // 六個月節點：政策正式完成，且三座已升級城池超過四座城池的一半。
    state = reducer(state, { type: 'TICK', deltaSeconds: 90 });
    expect(state.gameMonth).toBe(7);
    expect(state.completedPolicies.ai).toEqual(expect.arrayContaining(['confucian-1', 'legalist-1']));
    expect(state.factions.ai.aiDevelopment!.upgradedCityIds).toHaveLength(3);

    // 推進至兩年門檻後，升為三階並補足首支五萬人中央軍。
    state = reducer(state, { type: 'TICK', deltaSeconds: 540 });
    expect(state.gameYear).toBe(1418);
    expect(state.gameMonth).toBe(1);
    applyMilestone();
    applyMilestone();
    expect(state.armies.army).toMatchObject({ tier: 3, troops: 50000, targetTroops: 50000 });
    expect(state.factions.ai.food).toBeLessThan(120000);
    expect(state.factions.ai.troops).toBeLessThan(120000);
  });
});
