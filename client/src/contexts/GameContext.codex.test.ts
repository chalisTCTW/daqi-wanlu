import { describe, expect, it } from 'vitest';
import { POLICY_TREES } from '../../../shared/gameData';
import { initGameForFaction, maybeUnlockJiangYiDaijingPeace, reducer, type GameState } from './GameContext';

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
  });

  it('江逸以丞相身分主持第一項政策時解鎖致君上，並產生可保存通知', () => {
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
    expect(next.phase).toBe('paused');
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
});
