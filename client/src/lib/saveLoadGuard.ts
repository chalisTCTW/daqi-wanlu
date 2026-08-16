export const LOAD_FAILURE_MESSAGE = '讀取檔案失敗';

const PENDING_SAVE_LOAD_KEY = 'daqi:pending-save-load';

function getSessionStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * 以最小且不破壞舊檔的條件驗證快照。版本補正仍由 GameContext 的
 * normalizeLoadedGame 處理；這裡只拒絕毀損、空值及缺少 phase 的資料。
 */
export function parseLoadableGameSnapshot(input: unknown): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = typeof input === 'string' ? JSON.parse(input) : input;
  } catch {
    throw new Error(LOAD_FAILURE_MESSAGE);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(LOAD_FAILURE_MESSAGE);
  }

  const snapshot = parsed as Record<string, unknown>;
  if (typeof snapshot.phase !== 'string') {
    throw new Error(LOAD_FAILURE_MESSAGE);
  }
  return snapshot;
}

/** 在載檔派發前留下中斷標記，供真正的重載或崩潰後回到選檔介面。 */
export function markPendingSaveLoad(): void {
  getSessionStorage()?.setItem(PENDING_SAVE_LOAD_KEY, '1');
}

/** 首頁只消費一次中斷標記，避免讀檔失敗後靜默返回首頁。 */
export function consumeInterruptedSaveLoad(): boolean {
  const storage = getSessionStorage();
  if (!storage) return false;
  const pending = storage.getItem(PENDING_SAVE_LOAD_KEY) === '1';
  if (pending) storage.removeItem(PENDING_SAVE_LOAD_KEY);
  return pending;
}

/** 成功進入遊戲後清除旗標，避免後續正常重掛被誤判為失敗讀檔。 */
export function clearPendingSaveLoad(): void {
  getSessionStorage()?.removeItem(PENDING_SAVE_LOAD_KEY);
}
