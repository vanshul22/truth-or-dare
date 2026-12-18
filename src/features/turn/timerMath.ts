/*
 * The prompt countdown as pure functions of the time left. The server sends an absolute end time (or the
 * frozen time left during a pause); each device subtracts its estimate of the server clock, so everyone
 * sees the same number of seconds. Nothing here reads the clock.
 */

/** The last seconds are shown in the warning colour. */
export const TIMER_WARN_SEC = 10;

/** Screen readers hear the countdown only at these points, never every second. */
export const TIMER_ANNOUNCE_SEC = [30, 10, 5] as const;

export const secondsLeft = (leftMs: number): number => Math.max(0, Math.ceil(leftMs / 1000));

/** Share of the time still left, 0 to 1. */
export function timerFraction(leftMs: number, totalSec: number): number {
  if (totalSec <= 0) return 0;
  return Math.min(1, Math.max(0, leftMs / (totalSec * 1000)));
}

export const isUrgent = (leftMs: number): boolean => secondsLeft(leftMs) <= TIMER_WARN_SEC;

/** "1:05", "0:09". */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** The sentence a screen reader gets, or null between checkpoints (and at the very start). */
export function announcementFor(seconds: number, totalSec: number): string | null {
  if (seconds >= totalSec) return null;
  if (!(TIMER_ANNOUNCE_SEC as readonly number[]).includes(seconds)) return null;
  return `${seconds} seconds left.`;
}

/** How long to wait before the shown second changes, so a ticking display needs one timer per second. */
export function msUntilNextSecond(leftMs: number): number {
  const remainder = leftMs % 1000;
  return remainder <= 0 ? 1000 : remainder;
}
