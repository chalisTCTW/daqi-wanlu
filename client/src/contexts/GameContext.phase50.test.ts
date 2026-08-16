import { describe, expect, it } from 'vitest';
import { normalizeLoadedGame, reducer, type GameState, type TutorialId } from './GameContext';

function startEra(era: 'tianming' | 'danjiang'): GameState {
  return reducer(
    { era, tutorialEnabled: false } as GameState,
    { type: 'START_GAME', factionId: 'xiao', era },
  );
}

function edgeKey(from: string, to: string) {
  return [from, to].sort().join('::');
}

function makeGuidedState(tutorialId: TutorialId): GameState {
  const started = startEra('tianming');
  return {
    ...started,
    tutorialEnabled: true,
    tutorialVisible: true,
    tutorialMode: 'guided',
    activeTutorial: tutorialId,
    tutorialProgress: { [tutorialId]: 0 },
    tutorialCompleted: [],
    tutorialStep: 0,
  } as GameState;
}

describe('Phase 50 舊檔道路同步與教學引導', () => {
  it.each(['tianming', 'danjiang'] as const)('%s 舊存檔以權威拓撲去重，移除彩野城插入前的過期直連並保留玩家自建道路', (era) => {
    const started = startEra(era);
    const savedState = {
      ...started,
      roads: {
        ...started.roads,
        // 舊版基礎道路：雷前城直接連至汐州府，必須由雷前城→彩野城→汐州府取代。
        'road-900': { id: 'road-900', from: 'B-7', to: 'E', level: 1, progress: 100 },
        // 玩家後續額外闢建的非預設道路不應在同步時遺失。
        'road-player-custom': { id: 'road-player-custom', from: 'B-6', to: 'B-8', level: 1, progress: 100 },
      },
    } as GameState;

    const loaded = normalizeLoadedGame(savedState);
    const loadedEdges = Object.values(loaded.roads).map((road) => edgeKey(road.from, road.to));

    expect(loadedEdges).not.toContain(edgeKey('B-7', 'E'));
    expect(loadedEdges).toContain(edgeKey('B-7', 'B-9'));
    expect(loadedEdges).toContain(edgeKey('B-9', 'E'));
    expect(loadedEdges).toContain(edgeKey('B-6', 'B-8'));
    expect(new Set(loadedEdges).size).toBe(loadedEdges.length);
  });

  it.each([
    ['development', 'bureau'],
    ['minister', 'court'],
    ['army', 'army'],
    ['policy', 'policy'],
    ['diplomacy', 'jifu'],
  ] as const)('切換 %s 教學指定的 %s 都城分頁時，第一步必定自動推進', (tutorialId, tab) => {
    const guided = makeGuidedState(tutorialId);
    const advanced = reducer(guided, { type: 'SET_CAPITAL_TAB', tab });

    expect(advanced.tutorialProgress?.[tutorialId]).toBe(1);
    expect(advanced.activeTutorial).toBe(tutorialId);
  });
});
