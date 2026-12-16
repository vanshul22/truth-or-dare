import { describe, expect, it } from "vitest";
import { SPIN_DURATION_MS, SPIN_MAX_TURNS, SPIN_MIN_TURNS, SPIN_START_DELAY_MS } from "./constants";
import { seededRng } from "./rng";
import { angleToSeatIndex, planSpin, seatAngle } from "./spin";
import { SPIN_LENGTH } from "./enums";

describe("seatAngle", () => {
  it("spaces seats evenly starting at the top", () => {
    expect(seatAngle(0, 4)).toBe(0);
    expect(seatAngle(1, 4)).toBe(90);
    expect(seatAngle(3, 4)).toBe(270);
    expect(seatAngle(1, 3)).toBeCloseTo(120);
  });
});

describe("angleToSeatIndex", () => {
  it("maps angles near a seat to that seat, including negative and large angles", () => {
    expect(angleToSeatIndex(0, 4)).toBe(0);
    expect(angleToSeatIndex(44, 4)).toBe(0);
    expect(angleToSeatIndex(46, 4)).toBe(1);
    expect(angleToSeatIndex(-10, 4)).toBe(0);
    expect(angleToSeatIndex(350, 4)).toBe(0);
    expect(angleToSeatIndex(360 * 5 + 90, 4)).toBe(1);
  });
});

describe("planSpin", () => {
  it("always lands on the chosen target for every seat count and seed", () => {
    for (let seatCount = 1; seatCount <= 16; seatCount++) {
      for (let seed = 1; seed <= 50; seed++) {
        const rng = seededRng(seed * 31 + seatCount);
        for (let targetIndex = 0; targetIndex < seatCount; targetIndex++) {
          const plan = planSpin({ targetIndex, seatCount, now: 0, spinLength: SPIN_LENGTH.NORMAL, rng });
          expect(angleToSeatIndex(plan.finalAngle, seatCount)).toBe(targetIndex);
        }
      }
    }
  });

  it("stops within 30% of a segment of the target's centre", () => {
    const rng = seededRng(5);
    for (let i = 0; i < 500; i++) {
      const plan = planSpin({ targetIndex: 2, seatCount: 6, now: 0, spinLength: SPIN_LENGTH.SHORT, rng });
      const offset = plan.finalAngle - Math.floor(plan.finalAngle / 360) * 360 - seatAngle(2, 6);
      expect(Math.abs(offset)).toBeLessThanOrEqual(0.3 * 60 + 1e-9);
    }
  });

  it("makes four to seven full extra turns", () => {
    const rng = seededRng(9);
    for (let i = 0; i < 200; i++) {
      const { finalAngle } = planSpin({ targetIndex: 0, seatCount: 8, now: 0, spinLength: SPIN_LENGTH.NORMAL, rng });
      expect(finalAngle).toBeGreaterThanOrEqual(SPIN_MIN_TURNS * 360 - 0.3 * 45);
      expect(finalAngle).toBeLessThanOrEqual(SPIN_MAX_TURNS * 360 + 0.3 * 45);
    }
  });

  it("starts after the fixed delay and lasts as long as the chosen spin length", () => {
    for (const spinLength of ["short", "normal", "long"] as const) {
      const plan = planSpin({ targetIndex: 0, seatCount: 4, now: 1000, spinLength, rng: seededRng(1) });
      expect(plan.startAt).toBe(1000 + SPIN_START_DELAY_MS);
      expect(plan.revealAt - plan.startAt).toBe(SPIN_DURATION_MS[spinLength]);
    }
  });

  it("is deterministic for the same seed", () => {
    const a = planSpin({ targetIndex: 1, seatCount: 5, now: 0, spinLength: SPIN_LENGTH.LONG, rng: seededRng(77) });
    const b = planSpin({ targetIndex: 1, seatCount: 5, now: 0, spinLength: SPIN_LENGTH.LONG, rng: seededRng(77) });
    expect(a).toEqual(b);
  });

  it("rejects impossible input", () => {
    const base = { now: 0, spinLength: SPIN_LENGTH.NORMAL, rng: seededRng(1) };
    expect(() => planSpin({ ...base, targetIndex: 0, seatCount: 0 })).toThrow(RangeError);
    expect(() => planSpin({ ...base, targetIndex: 4, seatCount: 4 })).toThrow(RangeError);
    expect(() => planSpin({ ...base, targetIndex: -1, seatCount: 4 })).toThrow(RangeError);
  });
});
