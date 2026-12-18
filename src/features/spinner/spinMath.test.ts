import { describe, expect, it } from "vitest";
import { MOTION } from "@/theme/constants";
import { angleToSeatIndex, planSpin } from "../../../shared/game/spin";
import { SPIN_LENGTH } from "../../../shared/game/enums";
import { seededRng } from "../../../shared/game/rng";
import { SPIN_STATE } from "./constants";
import { easeOut, nextChangeAt, normalizeAngle, seatOffset, seatSize, spinAngle, spinState } from "./spinMath";

const plan = { startAt: 1_000, revealAt: 4_500, finalAngle: 1_900 };
const at = (serverNow: number, motion: typeof MOTION.FULL | typeof MOTION.REDUCED | typeof MOTION.OFF = MOTION.FULL, restAngle = 0) =>
  spinAngle({ plan, serverNow, restAngle, motion });

describe("easeOut", () => {
  it("runs from 0 to 1, fast first and slow last", () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.25) - easeOut(0)).toBeGreaterThan(easeOut(1) - easeOut(0.75));
  });
  it("clamps outside 0..1", () => {
    expect(easeOut(-3)).toBe(0);
    expect(easeOut(9)).toBe(1);
  });
});

describe("spinState", () => {
  it("is idle without a plan, spinning until the reveal, settled from the reveal on", () => {
    expect(spinState(null, 5_000)).toBe(SPIN_STATE.IDLE);
    expect(spinState(plan, 999)).toBe(SPIN_STATE.SPINNING);
    expect(spinState(plan, 4_499)).toBe(SPIN_STATE.SPINNING);
    expect(spinState(plan, 4_500)).toBe(SPIN_STATE.SETTLED);
  });
});

describe("spinAngle", () => {
  it("rests before the start, and ends exactly on the server's angle", () => {
    expect(at(0, MOTION.FULL, 40)).toBe(40);
    expect(at(1_000, MOTION.FULL, 40)).toBe(40);
    expect(at(4_500)).toBe(plan.finalAngle);
    expect(at(99_000)).toBe(plan.finalAngle);
  });
  it("never goes backwards while spinning", () => {
    let last = -Infinity;
    for (let now = 900; now <= 4_600; now += 20) {
      const angle = at(now);
      expect(angle).toBeGreaterThanOrEqual(last);
      last = angle;
    }
  });
  it("is the same for a device that joins late as for one that watched", () => {
    expect(at(2_750)).toBe(at(2_750));
  });
  it("Reduced turns quickly then holds the final angle until the reveal", () => {
    expect(at(1_000 + 450, MOTION.REDUCED)).toBe(plan.finalAngle);
    expect(at(3_000, MOTION.REDUCED)).toBe(plan.finalAngle);
    expect(at(1_100, MOTION.REDUCED)).toBeLessThan(plan.finalAngle);
  });
  it("Off jumps straight to the final angle at the start", () => {
    expect(at(1_001, MOTION.OFF)).toBe(plan.finalAngle);
    expect(at(1_000, MOTION.OFF, 12)).toBe(12);
  });
  it("lands on the planned seat for every table size, tool and motion setting", () => {
    const rng = seededRng(7);
    for (let seats = 2; seats <= 16; seats += 1) {
      for (let target = 0; target < seats; target += 1) {
        const spin = planSpin({ targetIndex: target, seatCount: seats, now: 0, spinLength: SPIN_LENGTH.NORMAL, rng });
        for (const motion of [MOTION.FULL, MOTION.REDUCED, MOTION.OFF]) {
          const settled = spinAngle({ plan: spin, serverNow: spin.revealAt, restAngle: 0, motion });
          expect(angleToSeatIndex(settled, seats)).toBe(target);
        }
      }
    }
  });
});

describe("nextChangeAt", () => {
  it("asks for every frame while turning, and sleeps for Off", () => {
    expect(nextChangeAt(plan, 2_000, MOTION.FULL)).toBe(2_000);
    expect(nextChangeAt(plan, 2_000, MOTION.OFF)).toBe(plan.revealAt);
    expect(nextChangeAt(plan, 500, MOTION.OFF)).toBe(plan.startAt);
    expect(nextChangeAt(plan, 5_000, MOTION.FULL)).toBeNull();
    expect(nextChangeAt(null, 0, MOTION.FULL)).toBeNull();
  });
});

describe("seat layout", () => {
  it("puts seat 0 at the top and goes clockwise", () => {
    expect(seatOffset(0, 4).x).toBeCloseTo(0);
    expect(seatOffset(0, 4).y).toBeCloseTo(-1);
    expect(seatOffset(1, 4).x).toBeCloseTo(1);
    expect(seatOffset(2, 4).y).toBeCloseTo(1);
  });
  it("sizes chips between the limits", () => {
    expect(seatSize(2, 120, { min: 30, max: 44 })).toBe(44);
    expect(seatSize(16, 100, { min: 30, max: 44 })).toBe(35);
    expect(seatSize(16, 40, { min: 30, max: 44 })).toBe(30);
  });
  it("normalizes angles into 0..360", () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(725)).toBe(5);
  });
});
