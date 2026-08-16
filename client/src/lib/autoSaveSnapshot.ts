export type AutoSaveableState = {
  phase: string;
  era: string;
  playerFactionId?: string | null;
};

/** 從可變參照取得觸發當下的最新快照，避免定時器保留首次 render 的舊 state。 */
export function buildLatestAutoSavePayload<T extends AutoSaveableState>(stateRef: { current: T }) {
  const currentState = stateRef.current;
  if (currentState.phase !== 'playing') return null;

  return {
    era: currentState.era,
    factionId: currentState.playerFactionId || '',
    gameData: JSON.stringify(currentState),
  };
}
