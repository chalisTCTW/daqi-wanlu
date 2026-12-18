export const LEGACY_EPOCH_THRESHOLD_MS = 1_000_000_000_000;

export function gameClockMs(state: { elapsedSeconds?: number }): number {
  return Math.round((state.elapsedSeconds || 0) * 1000);
}

export function migrateLegacyDeadline(value: number | undefined, clockMs: number, wallNow = Date.now()): number | undefined {
  if (typeof value !== 'number' || value < LEGACY_EPOCH_THRESHOLD_MS) return value;
  return clockMs + Math.max(0, value - wallNow);
}

export function migrateLegacyTimestamp(value: number | undefined, clockMs: number, wallNow = Date.now()): number | undefined {
  if (typeof value !== 'number' || value < LEGACY_EPOCH_THRESHOLD_MS) return value;
  return Math.max(1, clockMs - Math.max(0, wallNow - value));
}
