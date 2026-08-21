import type { AccountCodexProgress } from '../contexts/GameContext';

export const OFFLINE_BUILD = import.meta.env.VITE_DAQI_OFFLINE_BUILD === '1';

const STORAGE_PREFIX = 'daqi-offline:v1';
const PROFILE_KEY = `${STORAGE_PREFIX}:profile`;
const SAVES_KEY = `${STORAGE_PREFIX}:saves`;
const AUTO_SAVE_ID = 'offline-auto-save';

export interface OfflinePlayerProfile {
  version: 1;
  nickname: string;
  characterCodex: AccountCodexProgress;
  updatedAt: number;
}

export interface OfflineSaveRecord {
  id: string;
  saveName: string;
  era: string;
  factionId: string;
  gameData: string;
  isAutoSave: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface OfflineBackup {
  format: 'daqi-offline-backup';
  version: 1;
  exportedAt: number;
  profile: OfflinePlayerProfile;
  saves: OfflineSaveRecord[];
}

function hasStorage(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage);
}

function safeRead<T>(key: string, fallback: T): T {
  if (!hasStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): boolean {
  if (!hasStorage()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function createOfflineId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normaliseSave(value: Partial<OfflineSaveRecord>): OfflineSaveRecord | null {
  if (!value || typeof value.gameData !== 'string' || !value.saveName || !value.era || !value.factionId) return null;
  const timestamp = Number.isFinite(value.updatedAt) ? Number(value.updatedAt) : Date.now();
  return {
    id: typeof value.id === 'string' && value.id ? value.id : createOfflineId(),
    saveName: String(value.saveName).slice(0, 48),
    era: String(value.era),
    factionId: String(value.factionId),
    gameData: value.gameData,
    isAutoSave: Boolean(value.isAutoSave),
    createdAt: Number.isFinite(value.createdAt) ? Number(value.createdAt) : timestamp,
    updatedAt: timestamp,
  };
}

export function getOfflineProfile(): OfflinePlayerProfile {
  const stored = safeRead<Partial<OfflinePlayerProfile>>(PROFILE_KEY, {});
  return {
    version: 1,
    nickname: typeof stored.nickname === 'string' && stored.nickname.trim() ? stored.nickname.trim().slice(0, 32) : '本機玩家',
    characterCodex: stored.characterCodex && typeof stored.characterCodex === 'object' ? stored.characterCodex : {},
    updatedAt: Number.isFinite(stored.updatedAt) ? Number(stored.updatedAt) : Date.now(),
  };
}

export function saveOfflineProfile(update: Partial<Omit<OfflinePlayerProfile, 'version' | 'updatedAt'>>): boolean {
  const current = getOfflineProfile();
  return safeWrite(PROFILE_KEY, {
    ...current,
    ...update,
    nickname: typeof update.nickname === 'string' && update.nickname.trim() ? update.nickname.trim().slice(0, 32) : current.nickname,
    characterCodex: update.characterCodex ?? current.characterCodex,
    updatedAt: Date.now(),
  } satisfies OfflinePlayerProfile);
}

export function listOfflineSaves(): OfflineSaveRecord[] {
  const stored = safeRead<Partial<OfflineSaveRecord>[]>(SAVES_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored
    .map(normaliseSave)
    .filter((save): save is OfflineSaveRecord => Boolean(save))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveOfflineGame(input: Omit<OfflineSaveRecord, 'id' | 'createdAt' | 'updatedAt'>): OfflineSaveRecord | null {
  const saves = listOfflineSaves();
  const existing = input.isAutoSave ? saves.find((save) => save.id === AUTO_SAVE_ID) : undefined;
  const timestamp = Date.now();
  const record = normaliseSave({
    ...input,
    id: existing?.id ?? (input.isAutoSave ? AUTO_SAVE_ID : createOfflineId()),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  });
  if (!record) return null;
  const next = [...saves.filter((save) => save.id !== record.id), record];
  return safeWrite(SAVES_KEY, next) ? record : null;
}

export function loadOfflineGame(id: string): OfflineSaveRecord | null {
  return listOfflineSaves().find((save) => save.id === id) ?? null;
}

export function deleteOfflineGame(id: string): boolean {
  const saves = listOfflineSaves();
  if (!saves.some((save) => save.id === id)) return false;
  return safeWrite(SAVES_KEY, saves.filter((save) => save.id !== id));
}

export function createOfflineBackup(): OfflineBackup {
  return {
    format: 'daqi-offline-backup',
    version: 1,
    exportedAt: Date.now(),
    profile: getOfflineProfile(),
    saves: listOfflineSaves(),
  };
}

export function restoreOfflineBackup(value: unknown): { ok: boolean; importedSaves: number; error?: string } {
  if (!value || typeof value !== 'object') return { ok: false, importedSaves: 0, error: '備份格式無法辨識。' };
  const backup = value as Partial<OfflineBackup>;
  if (backup.format !== 'daqi-offline-backup' || backup.version !== 1 || !Array.isArray(backup.saves)) {
    return { ok: false, importedSaves: 0, error: '此檔案不是相容的離線備份。' };
  }
  const saves = backup.saves.map(normaliseSave).filter((save): save is OfflineSaveRecord => Boolean(save));
  if (!safeWrite(SAVES_KEY, saves)) return { ok: false, importedSaves: 0, error: '裝置儲存空間不足或無法寫入。' };
  if (backup.profile && typeof backup.profile === 'object') {
    const profile = backup.profile as Partial<OfflinePlayerProfile>;
    if (!saveOfflineProfile({ nickname: profile.nickname, characterCodex: profile.characterCodex })) {
      return { ok: false, importedSaves: saves.length, error: '存檔已匯入，但本機玩家進度無法寫入。' };
    }
  }
  return { ok: true, importedSaves: saves.length };
}
