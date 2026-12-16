import {
  SPIN_DURATION_MS,
  SPIN_JITTER_FRACTION,
  SPIN_MAX_TURNS,
  SPIN_MIN_TURNS,
  SPIN_START_DELAY_MS,
} from "./constants";
import { randomInt, type Rng } from "./rng";

/**
 * Spin geometry. All angles are degrees, 0 = straight up, increasing clockwise.
 * Seat i of n sits at i * (360 / n). The server picks the target first and then
 * derives an angle that lands on it, so every client animates to the same result
 * no matter how the spinner is drawn (bottle, pen or wheel, in any theme).
 */

export type SpinLength = keyof typeof SPIN_DURATION_MS;

export type SpinPlan = {
  /** Server time (ms) when the animation starts. */
  startAt: number;
  /** Server time (ms) when the pointer has stopped and the target is revealed. */
  revealAt: number;
  /** Total rotation from 0, in degrees. Its remainder mod 360 points at the target. */
  finalAngle: number;
};

export function seatAngle(index: number, seatCount: number): number {
  return (index * 360) / seatCount;
}

/** Which seat a pointer at `angle` points at (the inverse of the plan, used by tests and fast-forward). */
export function angleToSeatIndex(angle: number, seatCount: number): number {
  const segment = 360 / seatCount;
  const normalized = ((angle % 360) + 360) % 360;
  return Math.floor((normalized + segment / 2) / segment) % seatCount;
}

export function planSpin(input: {
  targetIndex: number;
  seatCount: number;
  now: number;
  spinLength: SpinLength;
  rng: Rng;
}): SpinPlan {
  const { targetIndex, seatCount, now, spinLength, rng } = input;
  if (!Number.isInteger(seatCount) || seatCount < 1) throw new RangeError("seatCount must be a positive integer");
  if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= seatCount) {
    throw new RangeError("targetIndex is outside the seat list");
  }
  const turns = SPIN_MIN_TURNS + randomInt(rng, SPIN_MAX_TURNS - SPIN_MIN_TURNS + 1);
  const segment = 360 / seatCount;
  const jitter = (rng() * 2 - 1) * SPIN_JITTER_FRACTION * segment;
  const startAt = now + SPIN_START_DELAY_MS;
  return {
    startAt,
    revealAt: startAt + SPIN_DURATION_MS[spinLength],
    finalAngle: seatAngle(targetIndex, seatCount) + turns * 360 + jitter,
  };
}
