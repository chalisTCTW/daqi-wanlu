import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  createPlayer,
  authenticatePlayer,
  getPlayerById,
  saveGame,
  getPlayerSaves,
  getGameSaveById,
  deleteGameSave,
  deleteOldAutoSaves,
  getAccountCodexProgress,
  mergeAccountCodexProgress,
} from "./db";
import {
  PLAYER_REMEMBER_ME_MS,
  PLAYER_SESSION_COOKIE,
  PLAYER_SESSION_MS,
  createPlayerSessionToken,
  readPlayerSessionToken,
} from "./playerSession";

function setPlayerSessionCookie(ctx: { req: any; res: any }, playerId: number, rememberMe: boolean) {
  const lifetimeMs = rememberMe ? PLAYER_REMEMBER_ME_MS : PLAYER_SESSION_MS;
  const cookieOptions = getSessionCookieOptions(ctx.req);
  ctx.res.cookie(PLAYER_SESSION_COOKIE, createPlayerSessionToken(playerId, lifetimeMs), {
    ...cookieOptions,
    ...(rememberMe ? { maxAge: lifetimeMs } : {}),
  });
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // 玩家註冊
  player: router({
    register: publicProcedure
      .input(z.object({
        nickname: z.string().min(1).max(32),
        password: z.string().min(1).max(128),
      }))
      .mutation(async ({ input, ctx }) => {
        const player = await createPlayer(input.nickname, input.password);
        if (!player) {
          throw new Error("暱稱已存在");
        }
        setPlayerSessionCookie(ctx, player.id, false);
        return { id: player.id, nickname: player.nickname };
      }),

    login: publicProcedure
      .input(z.object({
        nickname: z.string().min(1).max(32),
        password: z.string().min(1).max(128),
        rememberMe: z.boolean().default(false),
      }))
      .mutation(async ({ input, ctx }) => {
        const player = await authenticatePlayer(input.nickname, input.password);
        if (!player) {
          throw new Error("暱稱或密碼錯誤");
        }
        setPlayerSessionCookie(ctx, player.id, input.rememberMe);
        return { id: player.id, nickname: player.nickname };
      }),

    me: publicProcedure.query(async ({ ctx }) => {
      const token = ctx.req.cookies?.[PLAYER_SESSION_COOKIE];
      if (!token) return null;
      const playerId = readPlayerSessionToken(token);
      if (!playerId) return null;
      const player = await getPlayerById(playerId);
      return player ? { id: player.id, nickname: player.nickname } : null;
    }),

    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(PLAYER_SESSION_COOKIE, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  codex: router({
    get: publicProcedure.query(async ({ ctx }) => {
      const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
      if (!playerId) return { progress: {} };
      return { progress: await getAccountCodexProgress(playerId) };
    }),

    sync: publicProcedure
      .input(z.object({
        progress: z.record(z.string(), z.object({
          unlockedAt: z.number().finite(),
          stories: z.record(z.string(), z.object({ unlockedAt: z.number().finite() })),
          conditions: z.record(z.string(), z.boolean()).optional(),
          spiritUnlockedAt: z.number().finite().optional(),
        })),
      }))
      .mutation(async ({ input, ctx }) => {
        const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
        if (!playerId) throw new Error("未登入");
        return { progress: await mergeAccountCodexProgress(playerId, input.progress) };
      }),
  }),

  // 遊戲存檔
  saves: router({
    list: publicProcedure.query(async ({ ctx }) => {
      const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
      if (!playerId) return [];
      return await getPlayerSaves(playerId);
    }),

    save: publicProcedure
      .input(z.object({
        saveName: z.string().min(1).max(64),
        era: z.string().default("天命青龍"),
        factionId: z.string().min(1),
        gameData: z.string().min(1),
        isAutoSave: z.boolean().default(false),
      }))
      .mutation(async ({ input, ctx }) => {
        const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
        if (!playerId) throw new Error("未登入");
        try {
          JSON.parse(input.gameData);
        } catch {
          throw new Error("存檔資料格式錯誤");
        }
        const save = await saveGame(playerId, input.saveName, input.era, input.factionId, input.gameData, input.isAutoSave);
        if (!save) throw new Error("存檔失敗");
        if (input.isAutoSave) await deleteOldAutoSaves(playerId, 2);
        return { id: save.id, saveName: save.saveName, updatedAt: save.updatedAt };
      }),

    autoSave: publicProcedure
      .input(z.object({
        era: z.string().default("天命青龍"),
        factionId: z.string().min(1),
        gameData: z.string().min(1),
      }))
      .mutation(async ({ input, ctx }) => {
        const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
        if (!playerId) throw new Error("未登入");
        try {
          JSON.parse(input.gameData);
        } catch {
          throw new Error("存檔資料格式錯誤");
        }
        const now = new Date();
        const saveName = `自動存檔 ${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const save = await saveGame(playerId, saveName, input.era, input.factionId, input.gameData, true);
        if (!save) throw new Error("自動存檔失敗");
        await deleteOldAutoSaves(playerId, 2);
        return { id: save.id, saveName: save.saveName, updatedAt: save.updatedAt };
      }),

    load: publicProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
        if (!playerId) throw new Error("未登入");
        const save = await getGameSaveById(input.id, playerId);
        if (!save) throw new Error("存檔不存在");
        return save;
      }),

    delete: publicProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input, ctx }) => {
        const playerId = readPlayerSessionToken(ctx.req.cookies?.[PLAYER_SESSION_COOKIE]);
        if (!playerId) throw new Error("未登入");
        await deleteGameSave(input.id, playerId);
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
