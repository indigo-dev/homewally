export type HapticPattern = 'tap' | 'hit' | 'match' | 'combo' | 'score' | 'error';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  hit: 18,
  match: 22,
  combo: [16, 28, 24],
  score: 28,
  error: [18, 30, 18],
};

/**
 * Triggers short tactile feedback via the Vibration API when supported by the device.
 * Silently no-ops on devices or browsers without vibration hardware/support.
 */
export function haptic(kind: HapticPattern = 'tap'): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  try {
    return navigator.vibrate(PATTERNS[kind]) !== false;
  } catch {
    return false;
  }
}
