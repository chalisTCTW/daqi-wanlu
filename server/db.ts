import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, players, gameSaves, playerCodexProgress, type Player, type GameSave } from "../drizzle/schema";
import { and, eq, desc } from "drizzle-orm";
import { ENV } from './_core/env';
import crypto from 'crypto';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// ============ Player (nickname/password) ============
export async function createPlayer(nickname: string, password: string): Promise<Player | null> {
  const db = await getDb();
  if (!db) return null;
  const passwordHash = hashPassword(password);
  try {
    await db.insert(players).values({ nickname, passwordHash });
    const result = await db.select().from(players).where(eq(players.nickname, nickname)).limit(1);
    return result[0] || null;
  } catch (error: any) {
    if (error?.code === 'ER_DUP_ENTRY') return null;
    throw error;
  }
}

export async function authenticatePlayer(nickname: string, password: string): Promise<Player | null> {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(players).where(eq(players.nickname, nickname)).limit(1);
  if (result.length === 0) return null;
  const player = result[0];
  if (!verifyPassword(password, player.passwordHash)) return null;
  return player;
}

export async function getPlayerById(id: number): Promise<Player | null> {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(players).where(eq(players.id, id)).limit(1);
  return result[0] || null;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const verifyHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return hash === verifyHash;
}

// ============ Game Saves ============
export async function saveGame(playerId: number, saveName: string, era: string, factionId: string, gameData: string, isAutoSave: boolean = false): Promise<GameSave | null> {
  const db = await getDb();
  if (!db) return null;
  // For manual saves, check if save with same name exists for this player (upsert)
  // For auto saves, always create new entries
  if (!isAutoSave) {
    const existing = await db.select().from(gameSaves)
      .where(and(eq(gameSaves.playerId, playerId), eq(gameSaves.saveName, saveName)))
      .limit(1);
    if (existing.length > 0) {
      // Update existing save
      await db.update(gameSaves).set({ era, factionId, gameData }).where(eq(gameSaves.id, existing[0].id));
      const result = await db.select().from(gameSaves).where(eq(gameSaves.id, existing[0].id)).limit(1);
      return result[0] || null;
    }
  }
  // Create new save
  await db.insert(gameSaves).values({ playerId, saveName, era, factionId, gameData, isAutoSave });
  const result = await db.select().from(gameSaves)
    .where(and(eq(gameSaves.playerId, playerId), eq(gameSaves.saveName, saveName)))
    .orderBy(desc(gameSaves.id))
    .limit(1);
  return result[0] || null;
}

export async function getPlayerSaves(playerId: number): Promise<GameSave[]> {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(gameSaves).where(eq(gameSaves.playerId, playerId));
}

// Get auto saves only, ordered by newest first
export async function getPlayerAutoSaves(playerId: number): Promise<GameSave[]> {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(gameSaves)
    .where(and(eq(gameSaves.playerId, playerId), eq(gameSaves.isAutoSave, true)))
    .orderBy(desc(gameSaves.updatedAt));
}

// Delete old auto saves, keeping only the most recent N
export async function deleteOldAutoSaves(playerId: number, keepCount: number): Promise<number> {
  const db = await getDb();
  if (!db) return 0;
  const autoSaves = await db.select().from(gameSaves)
    .where(and(eq(gameSaves.playerId, playerId), eq(gameSaves.isAutoSave, true)))
    .orderBy(desc(gameSaves.updatedAt));
  if (autoSaves.length <= keepCount) return 0;
  const toDelete = autoSaves.slice(keepCount);
  for (const save of toDelete) {
    await db.delete(gameSaves).where(eq(gameSaves.id, save.id));
  }
  return toDelete.length;
}

export async function getGameSaveById(id: number, playerId: number): Promise<GameSave | null> {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(gameSaves)
    .where(and(eq(gameSaves.id, id), eq(gameSaves.playerId, playerId)))
    .limit(1);
  return result[0] || null;
}

export async function deleteGameSave(id: number, playerId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) return false;
  await db.delete(gameSaves).where(and(eq(gameSaves.id, id), eq(gameSaves.playerId, playerId)));
  return true;
}

// ============ Account Codex Progress ============
export type StoredCodexProgress = Record<string, {
  unlockedAt: number;
  stories: Record<string, { unlockedAt: number }>;
  conditions?: Record<string, boolean>;
  spiritUnlockedAt?: number;
}>;

function normalizeCodexProgress(value: unknown): StoredCodexProgress {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: StoredCodexProgress = {};
  for (const [entryId, rawProgress] of Object.entries(value as Record<string, any>)) {
    if (!rawProgress || typeof rawProgress !== 'object' || !Number.isFinite(rawProgress.unlockedAt)) continue;
    const stories: Record<string, { unlockedAt: number }> = {};
    for (const [storyId, rawStory] of Object.entries(rawProgress.stories || {})) {
      if (rawStory && typeof rawStory === 'object' && Number.isFinite((rawStory as any).unlockedAt)) {
        stories[storyId] = { unlockedAt: (rawStory as any).unlockedAt };
      }
    }
    const conditions = Object.fromEntries(Object.entries(rawProgress.conditions || {}).filter(([, completed]) => completed === true)) as Record<string, boolean>;
    const spiritUnlockedAt = Number.isFinite(rawProgress.spiritUnlockedAt) ? rawProgress.spiritUnlockedAt : undefined;
    result[entryId] = {
      unlockedAt: rawProgress.unlockedAt,
      stories,
      ...(Object.keys(conditions).length ? { conditions } : {}),
      ...(spiritUnlockedAt ? { spiritUnlockedAt } : {}),
    };
  }
  return result;
}

/** 聯集合併帳號與戰局進度；永遠保留最早解鎖時間，且不會將 true 條件或既有故事降回未解鎖。 */
export function mergeCodexProgress(base: StoredCodexProgress, incoming: StoredCodexProgress): StoredCodexProgress {
  const merged = normalizeCodexProgress(base);
  for (const [entryId, incomingProgress] of Object.entries(normalizeCodexProgress(incoming))) {
    const previous = merged[entryId];
    if (!previous) {
      merged[entryId] = incomingProgress;
      continue;
    }
    const stories = { ...previous.stories };
    for (const [storyId, incomingStory] of Object.entries(incomingProgress.stories)) {
      const existingStory = stories[storyId];
      stories[storyId] = existingStory
        ? { unlockedAt: Math.min(existingStory.unlockedAt, incomingStory.unlockedAt) }
        : incomingStory;
    }
    const conditions = { ...(previous.conditions || {}) };
    for (const [conditionId, completed] of Object.entries(incomingProgress.conditions || {})) {
      if (completed) conditions[conditionId] = true;
    }
    merged[entryId] = {
      unlockedAt: Math.min(previous.unlockedAt, incomingProgress.unlockedAt),
      stories,
      ...(Object.keys(conditions).length ? { conditions } : {}),
      ...(previous.spiritUnlockedAt || incomingProgress.spiritUnlockedAt
        ? { spiritUnlockedAt: Math.min(previous.spiritUnlockedAt || Infinity, incomingProgress.spiritUnlockedAt || Infinity) }
        : {}),
    };
  }
  return merged;
}

export async function getAccountCodexProgress(playerId: number): Promise<StoredCodexProgress> {
  const db = await getDb();
  if (!db) return {};
  const rows = await db.select().from(playerCodexProgress).where(eq(playerCodexProgress.playerId, playerId)).limit(1);
  let stored: StoredCodexProgress = {};
  if (rows[0]) {
    try {
      stored = normalizeCodexProgress(JSON.parse(rows[0].codexData));
    } catch {
      stored = {};
    }
  }
  const saves = await getPlayerSaves(playerId);
  const backfilled = saves.reduce<StoredCodexProgress>((progress, save) => {
    try {
      return mergeCodexProgress(progress, JSON.parse(save.gameData)?.characterCodex || {});
    } catch {
      return progress;
    }
  }, stored);
  if (JSON.stringify(backfilled) !== JSON.stringify(stored)) {
    const serialized = JSON.stringify(backfilled);
    if (rows[0]) {
      await db.update(playerCodexProgress).set({ codexData: serialized }).where(eq(playerCodexProgress.playerId, playerId));
    } else {
      await db.insert(playerCodexProgress).values({ playerId, codexData: serialized });
    }
  }
  return backfilled;
}

export async function mergeAccountCodexProgress(playerId: number, incoming: StoredCodexProgress): Promise<StoredCodexProgress> {
  const db = await getDb();
  if (!db) return normalizeCodexProgress(incoming);
  const existing = await getAccountCodexProgress(playerId);
  const merged = mergeCodexProgress(existing, incoming);
  const serialized = JSON.stringify(merged);
  const row = await db.select().from(playerCodexProgress).where(eq(playerCodexProgress.playerId, playerId)).limit(1);
  if (row[0]) {
    await db.update(playerCodexProgress).set({ codexData: serialized }).where(eq(playerCodexProgress.playerId, playerId));
  } else {
    await db.insert(playerCodexProgress).values({ playerId, codexData: serialized });
  }
  return merged;
}
