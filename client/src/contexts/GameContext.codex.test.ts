import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, POLICY_TREES, getEraTalents } from '../../../shared/gameData';
import { initGameForFaction, maybeUnlockJiangYiDaijingPeace, mergeCharacterCodexProgress, reducer, type GameState } from './GameContext';

function createJiangYiState(): GameState {
  const state = initGameForFaction('xiao', 'tianming');
  state.factions.xiao.food = 999_999;
  state.courtTalents.xiao = state.courtTalents.xiao.map((assignment) => (
    assignment.talentId === 't-jiang-yi'
      ? { ...assignment, role: 'minister', officeId: 'chengxiang' }
      : assignment
  ));
  return state;
}

function createWeiYingState(): GameState {
  const state = initGameForFaction('an', 'tianming');
  state.factions.an.food = 999_999;
  state.courtTalents.an = state.courtTalents.an.map((assignment) => (
    assignment.talentId === 't-wei-ying'
      ? { ...assignment, role: 'minister', officeId: 'test-minister-office' }
      : assignment
  ));
  return state;
}

function createLiZhonggeState(): GameState {
  const state = initGameForFaction('xiao', 'tianming');
  state.factions.xiao.food = 999_999;
  state.courtTalents.xiao = state.courtTalents.xiao.map((assignment) => (
    assignment.talentId === 't-li-zhong-ge'
      ? { ...assignment, role: 'minister', officeId: 'sicheng' }
      : assignment
  ));
  return state;
}

function createBaiJingyiState(): GameState {
  const state = initGameForFaction('an', 'tianming');
  state.gameYear = 1429;
  state.factions.an.food = 999_999;
  state.courtTalents.an = [
    ...state.courtTalents.an.filter((assignment) => assignment.talentId !== 't-bai-jing-yi'),
    { talentId: 't-bai-jing-yi', role: 'minister', officeId: 'test-minister-office', yearAppointed: 1429 },
  ];
  state.characterCodex = {
    ...(state.characterCodex || {}),
    't-bai-jing-yi': { unlockedAt: Date.now(), stories: {} },
  };
  return state;
}

function completePolicy(state: GameState, factionId: string, policyId: string, ministerId: string): GameState {
  const started = reducer(state, { type: 'START_POLICY', factionId, policyId, ministerId });
  const activePolicy = Object.values(started.activePolicies)[0]!;
  return reducer({ ...started, phase: 'playing' }, { type: 'TICK', deltaSeconds: activePolicy.duration });
}

describe('風雲史錄：江逸', () => {
  it('選擇蕭氏大祁時，因已擁有江逸而收錄基礎人物卡與解鎖通知', () => {
    const state = initGameForFaction('xiao', 'tianming');

    expect(state.characterCodex?.['t-jiang-yi']).toEqual({
      unlockedAt: expect.any(Number),
      stories: {},
    });
    expect(state.pendingCodexNotification).toMatchObject({
      entryId: 't-jiang-yi',
      title: '風雲史錄・江逸',
    });
    expect(state.characterCodex?.['t-li-zhong-ge']).toEqual({ unlockedAt: expect.any(Number), stories: {} });
    expect(state.pendingCodexNotifications).toMatchObject([{ entryId: 't-li-zhong-ge', title: '風雲史錄・李重葛' }]);

    const nextNotification = reducer(state, { type: 'DISMISS_CODEX_NOTIFICATION' });
    expect(nextNotification.pendingCodexNotification).toMatchObject({ entryId: 't-li-zhong-ge', title: '風雲史錄・李重葛' });
  });

  it('江逸以丞相身分主持第一項政策時解鎖致君上，並產生可保存通知（不中斷推演）', () => {
    const state = createJiangYiState();
    const policy = POLICY_TREES.find((entry) => !entry.prerequisite);
    expect(policy).toBeDefined();

    const next = reducer(state, {
      type: 'START_POLICY',
      policyId: policy!.id,
      ministerId: 't-jiang-yi',
      factionId: 'xiao',
    });

    expect(next.characterCodex?.['t-jiang-yi']?.stories['jiang-yi-policy']).toEqual({ unlockedAt: expect.any(Number) });
    expect(next.pendingCodexNotification).toMatchObject({
      entryId: 't-jiang-yi',
      storyId: 'jiang-yi-policy',
      title: '江逸・致君上',
    });
    expect(next.phase).not.toBe('paused');
  });

  it('只有江逸統兵、玩家首次戰勝安氏丹陽並觸發求和時解鎖大井川戰報', () => {
    const state = createJiangYiState();
    const army = Object.values(state.armies).find((candidate) => candidate.factionId === 'xiao')!;
    state.armies[army.id] = { ...army, troops: 1000, generalTalentId: 't-jiang-yi', stationedAt: state.factions.xiao.capital };

    const unrelated = maybeUnlockJiangYiDaijingPeace(state, state.armies[army.id], 'xiao', 'han', 1);
    expect(unrelated.characterCodex?.['t-jiang-yi']?.stories['jiang-yi-first-war']).toBeUndefined();

    const next = maybeUnlockJiangYiDaijingPeace(state, state.armies[army.id], 'xiao', 'an', 1);
    expect(next.characterCodex?.['t-jiang-yi']?.stories['jiang-yi-first-war']).toEqual({ unlockedAt: expect.any(Number) });
    expect(next.pendingCodexNotification).toMatchObject({ storyId: 'jiang-yi-first-war', title: '江逸・大井川戰報' });

    const repeated = maybeUnlockJiangYiDaijingPeace(next, next.armies[army.id], 'xiao', 'an', 1);
    expect(repeated.characterCodex?.['t-jiang-yi']?.stories).toEqual(next.characterCodex?.['t-jiang-yi']?.stories);
  });

  it('讀取舊存檔時保留已解鎖的江逸人物篇', () => {
    const state = createJiangYiState();
    state.characterCodex = {
      't-jiang-yi': { unlockedAt: 100, stories: { 'jiang-yi-policy': { unlockedAt: 200 } } },
    };

    const loaded = reducer(state, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(state)) });
    expect(loaded.characterCodex?.['t-jiang-yi']?.stories['jiang-yi-policy']).toEqual({ unlockedAt: 200 });
  });

  it('選擇安氏丹陽時，因已擁有魏英而收錄基礎人物卡與解鎖通知', () => {
    const state = initGameForFaction('an', 'tianming');

    expect(state.characterCodex?.['t-wei-ying']).toEqual({ unlockedAt: expect.any(Number), stories: {} });
    expect(state.pendingCodexNotification).toMatchObject({ entryId: 't-wei-ying', title: '風雲史錄・魏英' });
  });

  it('任何玩家戰局在讀檔時持有魏英，均會補入魏英的基礎人物卡', () => {
    const state = initGameForFaction('xiao', 'tianming');
    state.courtTalents.xiao = [...state.courtTalents.xiao, { talentId: 't-wei-ying', role: 'idle', yearAppointed: 1416 }];

    const loaded = reducer(state, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(state)) });

    expect(loaded.characterCodex?.['t-wei-ying']).toEqual({ unlockedAt: expect.any(Number), stories: {} });
  });

  it('魏英任一朝臣並主持政策時解鎖朝會記事', () => {
    const state = createWeiYingState();
    const policy = POLICY_TREES.find((entry) => !entry.prerequisite);
    expect(policy).toBeDefined();

    const next = reducer(state, { type: 'START_POLICY', policyId: policy!.id, ministerId: 't-wei-ying', factionId: 'an' });

    expect(next.characterCodex?.['t-wei-ying']?.stories['wei-ying-court-record']).toEqual({ unlockedAt: expect.any(Number) });
    expect(next.pendingCodexNotification).toMatchObject({ storyId: 'wei-ying-court-record', title: '魏英・朝會記事' });
  });

  it('魏英完成政策與以其為將領完成訓練後，才解鎖風疾並保留讀檔進度', () => {
    const state = createWeiYingState();
    const policy = POLICY_TREES.find((entry) => !entry.prerequisite)!;
    const policyStarted = reducer(state, { type: 'START_POLICY', policyId: policy.id, ministerId: 't-wei-ying', factionId: 'an' });
    const activePolicy = Object.values(policyStarted.activePolicies)[0]!;
    const policyCompleted = reducer({ ...policyStarted, phase: 'playing' }, { type: 'TICK', deltaSeconds: activePolicy.duration });

    expect(policyCompleted.characterCodex?.['t-wei-ying']?.conditions?.['policy-completed']).toBe(true);
    expect(policyCompleted.characterCodex?.['t-wei-ying']?.stories['wei-ying-wind-sickness']).toBeUndefined();

    const army = Object.values(policyCompleted.armies).find((candidate) => candidate.factionId === 'an')!;
    const trainingReady: GameState = {
      ...policyCompleted,
      phase: 'playing',
      courtTalents: {
        ...policyCompleted.courtTalents,
        an: policyCompleted.courtTalents.an.map((assignment) => (
          assignment.talentId === 't-wei-ying'
            ? { ...assignment, role: 'general', officeId: undefined, armyId: army.id }
            : assignment
        )),
      },
      armies: {
        ...policyCompleted.armies,
        [army.id]: { ...army, generalTalentId: 't-wei-ying', isTraining: true, trainingProgress: 0, trainingTarget: 90, power: 80 },
      },
    };
    const next = reducer(trainingReady, { type: 'TICK', deltaSeconds: GAME_CONSTANTS.TIME_PER_MONTH * 3 });

    expect(next.characterCodex?.['t-wei-ying']?.conditions).toMatchObject({ 'policy-completed': true, 'training-completed': true });
    expect(next.characterCodex?.['t-wei-ying']?.stories['wei-ying-wind-sickness']).toEqual({ unlockedAt: expect.any(Number) });
    expect(next.pendingCodexNotification).toMatchObject({ storyId: 'wei-ying-wind-sickness', title: '魏英・風疾' });

    const loaded = reducer(next, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(next)) });
    expect(loaded.characterCodex?.['t-wei-ying']?.stories['wei-ying-wind-sickness']).toEqual({ unlockedAt: expect.any(Number) });
    expect(loaded.characterCodex?.['t-wei-ying']?.conditions).toMatchObject({ 'policy-completed': true, 'training-completed': true });
  });

  it('李重葛任司丞且首項法家政策完成後解鎖破廟', () => {
    const state = createLiZhonggeState();
    const next = completePolicy(state, 'xiao', 'legalist-1', 't-li-zhong-ge');

    expect(next.characterCodex?.['t-li-zhong-ge']?.stories['li-zhongge-ruined-temple']).toEqual({ unlockedAt: expect.any(Number) });
    expect(next.pendingCodexNotifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ storyId: 'li-zhongge-ruined-temple', title: '李重葛・破廟' }),
    ]));
  });

  it('持有李重葛並完成三項法家政策後解鎖抗田，且讀檔保留兩篇人物篇', () => {
    let state = createLiZhonggeState();
    for (const policyId of ['legalist-1', 'legalist-1-1', 'legalist-1-1-1']) {
      state = completePolicy(state, 'xiao', policyId, 't-li-zhong-ge');
    }

    expect(state.completedPolicies.xiao.filter((policyId) => policyId.startsWith('legalist-'))).toHaveLength(3);
    expect(state.characterCodex?.['t-li-zhong-ge']?.stories['li-zhongge-resist-fields']).toEqual({ unlockedAt: expect.any(Number) });
    expect(state.pendingCodexNotifications).toEqual(expect.arrayContaining([
      expect.objectContaining({ storyId: 'li-zhongge-resist-fields', title: '李重葛・抗田' }),
    ]));

    const loaded = reducer(state, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(state)) });
    expect(loaded.characterCodex?.['t-li-zhong-ge']?.stories).toMatchObject({
      'li-zhongge-ruined-temple': { unlockedAt: expect.any(Number) },
      'li-zhongge-resist-fields': { unlockedAt: expect.any(Number) },
    });
  });

  it('未持有李重葛時不可解鎖抗田；重新持有後才可依三項法家政策解鎖', () => {
    const state = createLiZhonggeState();
    state.courtTalents.xiao = state.courtTalents.xiao
      .filter((assignment) => assignment.talentId !== 't-li-zhong-ge')
      .map((assignment) => assignment.talentId === 't-jiang-yi'
        ? { ...assignment, role: 'minister', officeId: 'chengxiang' }
        : assignment);
    state.completedPolicies.xiao = ['legalist-1', 'legalist-1-1'];

    const withoutLi = completePolicy(state, 'xiao', 'legalist-1-1-1', 't-jiang-yi');
    expect(withoutLi.characterCodex?.['t-li-zhong-ge']?.stories['li-zhongge-resist-fields']).toBeUndefined();

    const reacquired: GameState = {
      ...withoutLi,
      phase: 'playing',
      courtTalents: {
        ...withoutLi.courtTalents,
        xiao: [...withoutLi.courtTalents.xiao, { talentId: 't-li-zhong-ge', role: 'idle', yearAppointed: 1416 }],
      },
    };
    const next = reducer(reacquired, { type: 'ASSIGN_TALENT', factionId: 'xiao', talentId: 't-li-zhong-ge', role: 'minister', officeId: 'sicheng' });

    expect(next.characterCodex?.['t-li-zhong-ge']?.stories['li-zhongge-resist-fields']).toEqual({ unlockedAt: expect.any(Number) });
  });

  it('讀取持有白靜伊的歷史安氏戰局時，會補入第四位基礎人物卡', () => {
    const state = initGameForFaction('an', 'tianming');
    state.gameYear = 1429;
    state.courtTalents.an = [...state.courtTalents.an, { talentId: 't-bai-jing-yi', role: 'idle', yearAppointed: 1429 }];

    const loaded = reducer(state, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(state)) });

    expect(loaded.characterCodex?.['t-bai-jing-yi']).toEqual({ unlockedAt: expect.any(Number), stories: {} });
  });

  it('安氏任命白靜伊並完成一次對蕭氏大祁出使後解鎖丹陽府，寒雨', () => {
    const state = createBaiJingyiState();
    const started = reducer(state, { type: 'BEFRIEND', fromFaction: 'an', toFaction: 'xiao', ministerId: 't-bai-jing-yi' });
    const diplomacy = Object.values(started.diplomacyActions).find((action) => action.type === 'befriend')!;
    const completed = reducer({ ...started, phase: 'playing' }, { type: 'TICK', deltaSeconds: diplomacy.duration });

    expect(completed.characterCodex?.['t-bai-jing-yi']?.conditions?.['bai-jingyi-xiao-envoy-completed']).toBe(true);
    expect(completed.characterCodex?.['t-bai-jing-yi']?.stories['bai-jingyi-cold-rain']).toEqual({ unlockedAt: expect.any(Number) });
    expect([completed.pendingCodexNotification, ...(completed.pendingCodexNotifications || [])]).toEqual(expect.arrayContaining([
      expect.objectContaining({ storyId: 'bai-jingyi-cold-rain', title: '白靜伊・丹陽府，寒雨' }),
    ]));
  });

  it('只有安氏玩家任命白靜伊後攻佔蕭氏天武城才解鎖天武，且讀檔與帳號收藏不會回退', () => {
    const state = createBaiJingyiState();
    const army = Object.values(state.armies).find((candidate) => candidate.factionId === 'an')!;
    state.armies[army.id] = { ...army, troops: 1_000, power: 100, stationedAt: 'A-7' };
    state.cities['A-7'] = { ...state.cities['A-7'], factionId: 'xiao', garrisonTroops: 0, durability: 0, isCapital: false };
    state.factions.an = { ...state.factions.an, cities: state.factions.an.cities.filter((cityId) => cityId !== 'A-7'), atWarWith: ['xiao'] };
    state.factions.xiao = { ...state.factions.xiao, cities: [...state.factions.xiao.cities.filter((cityId) => cityId !== 'A-7'), 'A-7'], atWarWith: ['an'] };
    state.battles = {
      'bai-tianwu-battle': {
        id: 'bai-tianwu-battle', attackerFaction: 'an', defenderFaction: 'xiao', targetNodeId: 'A-7', armyId: army.id,
        troops: 1_000, progress: 0, path: ['A-8', 'A-7'], currentStep: 1, tactics: [], defenseTactics: [], status: 'attacking',
      },
    };
    expect(state.playerFactionId).toBe('an');
    expect(state.courtTalents.an.some((assignment) => assignment.talentId === 't-bai-jing-yi' && assignment.role === 'minister')).toBe(true);
    expect(state.characterCodex?.['t-bai-jing-yi']?.unlockedAt).toEqual(expect.any(Number));

    const captured = reducer({ ...state, phase: 'playing' }, { type: 'TICK', deltaSeconds: 1 });

    expect(captured.cities['A-7']?.factionId).toBe('an');
    expect(captured.playerFactionId).toBe('an');
    expect(captured.courtTalents.an.some((assignment) => assignment.talentId === 't-bai-jing-yi' && assignment.role === 'minister')).toBe(true);
    expect(captured.characterCodex?.['t-bai-jing-yi']?.unlockedAt).toEqual(expect.any(Number));
    expect(captured.characterCodex?.['t-bai-jing-yi']?.stories['bai-jingyi-tianwu']).toEqual({ unlockedAt: expect.any(Number) });
    const loaded = reducer(captured, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(captured)) });
    expect(loaded.characterCodex?.['t-bai-jing-yi']?.stories['bai-jingyi-tianwu']).toEqual({ unlockedAt: expect.any(Number) });
    const merged = mergeCharacterCodexProgress({
      't-bai-jing-yi': { unlockedAt: 100, stories: { 'bai-jingyi-tianwu': { unlockedAt: 200 } } },
    }, { 't-bai-jing-yi': { unlockedAt: 300, stories: {} } });
    expect(merged['t-bai-jing-yi']?.stories['bai-jingyi-tianwu']).toEqual({ unlockedAt: 200 });
  });

  it('帳號級收藏以聯集合併保留最早解鎖時間、既有故事與條件，不會被較舊戰局覆寫', () => {
    const accountProgress = {
      't-jiang-yi': {
        unlockedAt: 100,
        stories: { 'jiang-yi-policy': { unlockedAt: 200 } },
        conditions: { 'policy-completed': true },
      },
    };
    const olderSaveProgress = {
      't-jiang-yi': {
        unlockedAt: 150,
        stories: {},
        conditions: {},
      },
    };

    const merged = mergeCharacterCodexProgress(accountProgress, olderSaveProgress);

    expect(merged['t-jiang-yi']).toEqual(accountProgress['t-jiang-yi']);
  });

  it('帳號已解鎖的江逸人物篇在改選安氏丹陽新局與讀取較舊存檔後仍可閱讀', () => {
    const accountState = initGameForFaction('xiao', 'tianming');
    accountState.characterCodex = {
      't-jiang-yi': { unlockedAt: 100, stories: { 'jiang-yi-policy': { unlockedAt: 200 }, 'jiang-yi-first-war': { unlockedAt: 300 } } },
    };

    const newAnGame = reducer(accountState, { type: 'START_GAME', factionId: 'an', era: 'tianming' });
    expect(newAnGame.characterCodex?.['t-jiang-yi']?.stories).toMatchObject({
      'jiang-yi-policy': { unlockedAt: 200 },
      'jiang-yi-first-war': { unlockedAt: 300 },
    });

    const oldSave = initGameForFaction('an', 'tianming');
    oldSave.characterCodex = { 't-wei-ying': { unlockedAt: 400, stories: {} } };
    const loaded = reducer(accountState, { type: 'LOAD_GAME', savedState: JSON.parse(JSON.stringify(oldSave)) });
    expect(loaded.characterCodex?.['t-jiang-yi']?.stories).toMatchObject({
      'jiang-yi-policy': { unlockedAt: 200 },
      'jiang-yi-first-war': { unlockedAt: 300 },
    });
    expect(loaded.characterCodex?.['t-wei-ying']).toEqual({ unlockedAt: 400, stories: {} });
  });

  it('人物篇全數完成後永久覺醒靈蘊，並在每份存檔只可召喚一次且完整繼承來源能力', () => {
    const accountState = initGameForFaction('xiao', 'tianming');
    accountState.characterCodex = {
      ...(accountState.characterCodex || {}),
      't-jiang-yi': {
        unlockedAt: 100,
        stories: {
          'jiang-yi-policy': { unlockedAt: 200 },
          'jiang-yi-first-war': { unlockedAt: 300 },
        },
      },
    };
    accountState.pendingCodexNotification = undefined;
    accountState.pendingCodexNotifications = [];

    const awakened = reducer(accountState, { type: 'DISMISS_CODEX_NOTIFICATION' });
    expect(awakened.characterCodex?.['t-jiang-yi']?.spiritUnlockedAt).toEqual(expect.any(Number));
    expect(awakened.pendingCodexNotification).toMatchObject({ title: '靈蘊覺醒・管仲' });

    const summoned = reducer(awakened, { type: 'SUMMON_CODEX_SPIRIT', entryId: 't-jiang-yi' });
    const guanZhong = summoned.recruitedTalents['spirit-guan-zhong'];
    expect(guanZhong).toMatchObject({ name: '管仲', source: 'spirit', age: 0, strategy: 5 });
    expect(guanZhong.abilities).toEqual(getEraTalents('tianming').find((talent) => talent.id === 't-jiang-yi')?.abilities);
    expect(summoned.summonedSpirits?.['t-jiang-yi']).toMatchObject({ talentId: 'spirit-guan-zhong' });
    expect(summoned.courtTalents.xiao.filter((assignment) => assignment.talentId === 'spirit-guan-zhong' && assignment.role === 'idle')).toHaveLength(1);

    const repeated = reducer(summoned, { type: 'SUMMON_CODEX_SPIRIT', entryId: 't-jiang-yi' });
    expect(Object.keys(repeated.recruitedTalents).filter((id) => id === 'spirit-guan-zhong')).toHaveLength(1);

    const otherFactionNewGame = reducer(awakened, { type: 'START_GAME', factionId: 'an', era: 'tianming' });
    expect(otherFactionNewGame.characterCodex?.['t-jiang-yi']?.spiritUnlockedAt).toEqual(expect.any(Number));
    expect(otherFactionNewGame.summonedSpirits?.['t-jiang-yi']).toBeUndefined();
  });
});
