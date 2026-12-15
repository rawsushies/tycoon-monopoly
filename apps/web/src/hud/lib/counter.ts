/** Pure maths for the rolling cash counters. */

export const easeOutCubic = (t: number): number => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

/** Value shown `progress` (0..1) of the way from `from` to `to`; always lands exactly on `to`. */
export function tweenValue(from: number, to: number, progress: number): number {
  if (progress >= 1) return to;
  if (progress <= 0) return from;
  return Math.round(from + (to - from) * easeOutCubic(progress));
}

/** Bigger swings roll for longer (but never longer than a bot turn can tolerate). */
export function counterDurationMs(delta: number, reducedMotion: boolean): number {
  if (reducedMotion || delta === 0) return 0;
  const ms = 260 + Math.log10(1 + Math.abs(delta)) * 70;
  return Math.round(Math.min(900, Math.max(260, ms)));
}
