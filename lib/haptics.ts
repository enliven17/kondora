/**
 * Vibration feedback where the platform supports it (Android Chrome). A no-op on iOS Safari,
 * desktop browsers and the server.
 */
const PATTERNS = {
  /** Leverage slider passing a step. */
  tick: 8,
  /** Bet confirmed. */
  success: [10, 40, 18],
  /** Bet rejected or failed. */
  error: [30, 50, 30, 50, 30],
} as const satisfies Record<string, number | readonly number[]>;

export type Haptic = keyof typeof PATTERNS;

export function haptic(kind: Haptic) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  const pattern = PATTERNS[kind];
  try {
    navigator.vibrate(typeof pattern === "number" ? pattern : [...pattern]);
  } catch {
    /* blocked, e.g. no user activation yet */
  }
}
