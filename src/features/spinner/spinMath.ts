import { MOTION, type Motion } from "@/theme/constants";
import { SPIN_STATE, SPINNER_TIMING, type SpinState } from "./constants";

/**
 * The picture of a spin is a pure function of the server's plan and the server's clock. Nothing is stored
 * per device, so a device that joins or wakes up mid-spin lands on the same frame as everyone else, and the
 * final angle is the one the server chose whatever the tool, theme or motion setting.
 */

export type SpinTimes = { startAt: number; revealAt: number; finalAngle: number };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Fast at first, then a long slow settle: 1 - (1 - t)^4. */
export const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 4;

export const spinState = (plan: SpinTimes | null, serverNow: number): SpinState => {
  if (plan === null) return SPIN_STATE.IDLE;
  return serverNow >= plan.revealAt ? SPIN_STATE.SETTLED : SPIN_STATE.SPINNING;
};

/** Where the pointer is. `restAngle` is where it was lying before this spin began (0..360). */
export function spinAngle(input: { plan: SpinTimes | null; serverNow: number; restAngle: number; motion: Motion }): number {
  const { plan, serverNow, restAngle, motion } = input;
  if (plan === null) return restAngle;
  const { startAt, revealAt, finalAngle } = plan;
  if (serverNow >= revealAt) return finalAngle;
  if (serverNow <= startAt) return restAngle;
  let progress: number;
  if (motion === MOTION.OFF) progress = 1;
  else if (motion === MOTION.REDUCED) progress = (serverNow - startAt) / SPINNER_TIMING.REDUCED_TURN_MS;
  else progress = (serverNow - startAt) / (revealAt - startAt);
  return restAngle + (finalAngle - restAngle) * easeOut(progress);
}

/** The next time the picture can change, or `null` when it is final: lets Off motion sleep between changes. */
export function nextChangeAt(plan: SpinTimes | null, serverNow: number, motion: Motion): number | null {
  if (plan === null || serverNow >= plan.revealAt) return null;
  if (motion === MOTION.OFF) return serverNow < plan.startAt ? plan.startAt : plan.revealAt;
  return serverNow;
}

/** Position of a seat on the ring, as a unit offset from the centre (0 = up, clockwise). */
export function seatOffset(index: number, count: number): { x: number; y: number } {
  const radians = ((index * 360) / count) * (Math.PI / 180);
  return { x: Math.sin(radians), y: -Math.cos(radians) };
}

export const normalizeAngle = (angle: number): number => ((angle % 360) + 360) % 360;

/** Chip size for a table of `count`, between the limits, from the room the ring has. */
export function seatSize(count: number, ringRadiusPx: number, limits: { min: number; max: number }): number {
  const room = (2 * Math.PI * ringRadiusPx) / Math.max(count, 1) - 4;
  return Math.round(Math.min(limits.max, Math.max(limits.min, room)));
}
