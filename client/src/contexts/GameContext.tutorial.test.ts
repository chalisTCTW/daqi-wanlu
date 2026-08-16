import { describe, expect, it } from 'vitest';
import { recalculateHegemonyState, reducer, type GameState, type TutorialId } from './GameContext';

function makeTutorialState(activeTutorial: TutorialId | null, progress = 0): GameState {
  return {
    playerFactionId: 'xiao',
    phase: 'playing',
    gameYear: 1416,
    gameMonth: 1,
    logs: [],
    factions: {
      xiao: {
        id: 'xiao', name: '蕭氏大祁', isPlayer: true, isAI: false,
        food: 100000, troops: 50000, capital: 'capital', cities: ['capital'],
        allies: [], atWarWith: [], relations: { an: 0 }, warStats: {}, warHistory: {}, peaceCooldownUntil: {}, vassals: [],
      },
      an: {
        id: 'an', name: '安氏丹陽', isPlayer: false, isAI: true,
        food: 10000, troops: 5000, capital: 'anCapital', cities: ['anCapital'],
        allies: [], atWarWith: [], relations: { xiao: 0 }, warStats: {}, warHistory: {}, peaceCooldownUntil: {}, vassals: [],
      },
    },
    cities: {
      capital: { id: 'capital', nodeId: 'capital', name: '大祁府', factionId: 'xiao', isCapital: true, level: 1, durability: 100, maxDurability: 100, garrisonTroops: 0, population: 60000 },
      anCapital: { id: 'anCapital', nodeId: 'anCapital', name: '丹陽府', factionId: 'an', isCapital: true, level: 1, durability: 100, maxDurability: 100, garrisonTroops: 0, population: 10000 },
    },
    farms: {}, passes: {}, roads: {}, armies: {}, battles: {}, villages: {}, rebelFactions: {},
    diplomacyActions: {}, activePolicies: {}, completedPolicies: {}, talentAssignments: {}, courtTalents: { xiao: [{ talentId: 'minister', role: 'minister', officeId: 'xiao-office', yearAppointed: 1416 }] }, recruitedTalents: {},
    tutorialEnabled: true, tutorialVisible: true, tutorialMode: activeTutorial ? 'guided' : 'menu', activeTutorial,
    tutorialProgress: activeTutorial ? { [activeTutorial]: progress } : {}, tutorialCompleted: [], tutorialStep: progress,
    passiveTutorialTriggered: {}, hegemonyState: { hegemonId: null },
  } as unknown as GameState;
}

describe('Phase 47 可操作教學系統', () => {
  it('發展城鎮必須依序進入計府、點選都城、建農田與升級城池才會完成', () => {
    const initial = makeTutorialState('development');
    const outOfOrder = reducer(initial, { type: 'BUILD_FARM', nodeId: 'capital' });
    expect(outOfOrder.tutorialProgress?.development).toBe(0);

    const opened = reducer(initial, { type: 'OPEN_CAPITAL_PANEL', tab: 'bureau' });
    const selected = reducer(opened, { type: 'SELECT_NODE', nodeId: 'capital' });
    const farmBuilt = reducer(selected, { type: 'BUILD_FARM', nodeId: 'capital' });
    const upgraded = reducer(farmBuilt, { type: 'UPGRADE_CITY', cityId: 'capital' });

    expect(opened.tutorialProgress?.development).toBe(1);
    expect(selected.tutorialProgress?.development).toBe(2);
    expect(farmBuilt.tutorialProgress?.development).toBe(3);
    expect(upgraded.tutorialCompleted).toContain('development');
    expect(upgraded.activeTutorial).toBeNull();
    expect(upgraded.tutorialMode).toBe('menu');
  });

  it('外交教學只接受大祁向安氏的成功示好，其他目標不推進進度', () => {
    const initial = makeTutorialState('diplomacy', 1);
    const wrongTarget = reducer(initial, { type: 'BEFRIEND', fromFaction: 'xiao', toFaction: 'xiao' });
    const completed = reducer(initial, { type: 'BEFRIEND', fromFaction: 'xiao', toFaction: 'an' });

    expect(wrongTarget.tutorialProgress?.diplomacy).toBe(1);
    expect(completed.tutorialCompleted).toContain('diplomacy');
  });

  it('非大祁玩家的外交教學只接受向大祁的成功示好', () => {
    const xiaoState = makeTutorialState('diplomacy', 1);
    const initial = {
      ...xiaoState,
      playerFactionId: 'an',
      factions: {
        ...xiaoState.factions,
        xiao: { ...xiaoState.factions.xiao, isPlayer: false, isAI: true },
        an: { ...xiaoState.factions.an, isPlayer: true, isAI: false },
      },
    } as GameState;
    const wrongTarget = reducer(initial, { type: 'BEFRIEND', fromFaction: 'an', toFaction: 'an' });
    const completed = reducer(initial, { type: 'BEFRIEND', fromFaction: 'an', toFaction: 'xiao' });

    expect(wrongTarget.tutorialProgress?.diplomacy).toBe(1);
    expect(completed.tutorialCompleted).toContain('diplomacy');
  });

  it('任命朝臣必須先查看朝堂，再成功指派閒置官員至合法職位', () => {
    const initial = {
      ...makeTutorialState('minister'),
      recruitedTalents: {
        minister: { id: 'minister', name: '沈知遠', faction: 'xiao', attrs: ['儒'], strategy: 3, age: 30 },
      },
      courtTalents: { xiao: [{ talentId: 'minister', role: 'idle', yearAppointed: 1416 }] },
    } as unknown as GameState;
    const opened = reducer(initial, { type: 'OPEN_CAPITAL_PANEL', tab: 'court' });
    const appointed = reducer(opened, { type: 'ASSIGN_TALENT', factionId: 'xiao', talentId: 'minister', role: 'minister', officeId: 'chengxiang' });

    expect(opened.tutorialProgress?.minister).toBe(1);
    expect(appointed.tutorialCompleted).toContain('minister');
    expect(appointed.courtTalents.xiao).toContainEqual(expect.objectContaining({ talentId: 'minister', role: 'minister', officeId: 'chengxiang' }));
  });

  it('整理兵馬必須完成軍府、補員、兵種、將領、訓練與實際配屬的完整順序', () => {
    const initial = {
      ...makeTutorialState('army'),
      armies: {
        army: { id: 'army', factionId: 'xiao', name: '文軍', tier: 1, troops: 0, power: 50, stationedAt: 'capital', isMoving: false, unitComposition: {} },
      },
      recruitedTalents: {
        general: { id: 'general', name: '韓子武', faction: 'xiao', attrs: ['兵'], strategy: 3, age: 30 },
      },
      courtTalents: { xiao: [{ talentId: 'general', role: 'idle', yearAppointed: 1416 }] },
    } as unknown as GameState;
    const opened = reducer(initial, { type: 'OPEN_CAPITAL_PANEL', tab: 'army' });
    const staffed = reducer(opened, { type: 'ASSIGN_TROOPS', armyId: 'army', troops: 1000 });
    const composed = reducer(staffed, { type: 'SET_UNIT_COMPOSITION', armyId: 'army', composition: { 步兵: 1000 } });
    const assignedGeneral = reducer(composed, { type: 'ASSIGN_TALENT', factionId: 'xiao', talentId: 'general', role: 'general', armyId: 'army' });
    const training = reducer(assignedGeneral, { type: 'START_TRAINING', armyId: 'army' });
    const trainingFinished = {
      ...training,
      armies: { ...training.armies, army: { ...training.armies.army, isTraining: false } },
      talentAssignments: {},
    } as GameState;
    const deployed = reducer(trainingFinished, { type: 'DEPLOY_ARMY', armyId: 'army', cityId: 'capital' });

    expect(opened.tutorialProgress?.army).toBe(1);
    expect(staffed.tutorialProgress?.army).toBe(2);
    expect(composed.tutorialProgress?.army).toBe(3);
    expect(assignedGeneral.tutorialProgress?.army).toBe(4);
    expect(training.tutorialProgress?.army).toBe(5);
    expect(deployed.tutorialCompleted).toContain('army');
  });

  it('執行政策必須先查看政策律令，再成功施行可用的第一項政策', () => {
    const initial = makeTutorialState('policy');
    const opened = reducer(initial, { type: 'OPEN_CAPITAL_PANEL', tab: 'policy' });
    const enacted = reducer(opened, { type: 'START_POLICY', policyId: 'confucian-1', ministerId: 'minister', factionId: 'xiao' });

    expect(opened.tutorialProgress?.policy).toBe(1);
    expect(enacted.tutorialCompleted).toContain('policy');
    expect(Object.values(enacted.activePolicies)).toContainEqual(expect.objectContaining({ policyId: 'confucian-1', factionId: 'xiao' }));
  });

  it('玩家首次成功宣戰才會顯示一次性戰爭功能講解', () => {
    const initial = makeTutorialState(null);
    const declared = reducer(initial, { type: 'DECLARE_WAR', fromFaction: 'xiao', toFaction: 'an' });
    const declaredAgain = reducer(declared, { type: 'DECLARE_WAR', fromFaction: 'an', toFaction: 'xiao' });

    expect(declared.tutorialContextPrompt).toBe('war');
    expect(declared.passiveTutorialTriggered.war).toBe(true);
    expect(declaredAgain.passiveTutorialTriggered.war).toBe(true);
  });

  it('場內首次出現 AI 霸主時顯示一次性霸主功能講解', () => {
    const initial = makeTutorialState(null);
    const aiLeadingState = {
      ...initial,
      factions: {
        ...initial.factions,
        an: { ...initial.factions.an, food: 200000, troops: 100000 },
      },
      cities: {
        ...initial.cities,
        anCapital: { ...initial.cities.anCapital, population: 200000 },
      },
    } as GameState;
    const calculated = recalculateHegemonyState(aiLeadingState, true);

    expect(calculated.hegemonyState?.hegemonId).toBe('an');
    expect(calculated.tutorialContextPrompt).toBe('hegemony');
    expect(calculated.passiveTutorialTriggered.hegemony).toBe(true);
  });

  it('玩家詔告天下正式僭越時，也會在尚未提示過時顯示霸主講解', () => {
    const initial = makeTutorialState(null);
    const withOldHegemon = {
      ...initial,
      hegemonyState: { hegemonId: 'an' },
    } as GameState;
    const proclaimed = reducer(withOldHegemon, { type: 'PROCLAIM_HEGEMONY' });

    expect(proclaimed.hegemonyState?.hegemonId).toBe('xiao');
    expect(proclaimed.tutorialContextPrompt).toBe('hegemony');
    expect(proclaimed.passiveTutorialTriggered.hegemony).toBe(true);
  });
});
