import crypto from 'crypto';

export const PLAYER_SESSION_COOKIE = 'game_session';
export const PLAYER_SESSION_MS = 12 * 60 * 60 * 1000;
export const PLAYER_REMEMBER_ME_MS = 30 * 24 * 60 * 60 * 1000;

function getSessionSecret(): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is required for player sessions');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

export function createPlayerSessionToken(playerId: number, lifetimeMs: number): string {
  const expiresAt = Date.now() + lifetimeMs;
  const nonce = crypto.randomBytes(18).toString('base64url');
  const payload = Buffer.from(`${playerId}:${expiresAt}:${nonce}`).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function readPlayerSessionToken(token: string | undefined | null): number | null {
  if (!token) return null;

  const [payload, signature, ...rest] = token.split('.');
  if (!payload || !signature || rest.length > 0) return null;

  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) return null;

  try {
    const [idValue, expiresValue, nonce] = Buffer.from(payload, 'base64url').toString('utf8').split(':');
    const playerId = Number(idValue);
    const expiresAt = Number(expiresValue);
    if (!Number.isSafeInteger(playerId) || playerId <= 0 || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || !nonce) {
      return null;
    }
    return playerId;
  } catch {
    return null;
  }
}
