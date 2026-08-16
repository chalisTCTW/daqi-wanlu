import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlayerSessionToken, readPlayerSessionToken } from './playerSession';

describe('玩家記住我工作階段憑證', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('可驗證尚未過期的簽名憑證', () => {
    vi.stubEnv('JWT_SECRET', 'player-session-test-secret');
    const token = createPlayerSessionToken(42, 60_000);

    expect(readPlayerSessionToken(token)).toBe(42);
  });

  it('拒絕被竄改或已過期的憑證', () => {
    vi.stubEnv('JWT_SECRET', 'player-session-test-secret');
    const valid = createPlayerSessionToken(42, 60_000);
    const expired = createPlayerSessionToken(42, -1);

    expect(readPlayerSessionToken(`${valid}x`)).toBeNull();
    expect(readPlayerSessionToken(expired)).toBeNull();
  });
});
