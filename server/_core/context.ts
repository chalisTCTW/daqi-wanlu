import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  // Skip OAuth auth for custom player/saves routes to avoid latency and 504 timeouts
  const path = opts.req.path.replace('/api/trpc/', '');
  const skipAuthPaths = ['player.register', 'player.login', 'player.me', 'player.logout',
                        'saves.list', 'saves.save', 'saves.load', 'saves.delete',
                        'codex.get', 'codex.sync'];
  const shouldSkipAuth = skipAuthPaths.some(p => path.startsWith(p));

  if (!shouldSkipAuth) {
    try {
      user = await sdk.authenticateRequest(opts.req);
    } catch (error) {
      // Authentication is optional for public procedures.
      user = null;
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
