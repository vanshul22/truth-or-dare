import { describe, expect, it } from "vitest";
import { FANFARE, scheduleTune, START_TUNE, WAVE } from "./fanfare";

/** Just enough of an audio context to see what gets scheduled. */
function fakeContext() {
  const peaks: number[] = [];
  const stops: number[] = [];
  const param = (onRamp?: (value: number) => void) => ({
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime: (value: number) => onRamp?.(value),
  });
  const context = {
    currentTime: 0,
    destination: {},
    createOscillator: () => ({ type: "", frequency: param(), connect() {}, start() {}, stop: (at: number) => stops.push(at) }),
    createGain: () => ({ gain: param((value) => peaks.push(value)), connect() {} }),
  };
  return { context: context as unknown as BaseAudioContext, peaks, stops };
}

const loudest = (volume: number) => {
  const fake = fakeContext();
  scheduleTune(fake.context, volume, FANFARE);
  return Math.max(...fake.peaks);
};

describe("party tune", () => {
  it("lasts about three seconds", () => {
    const end = Math.max(...FANFARE.map((entry) => entry.at + entry.length));
    expect(end).toBeGreaterThan(2);
    expect(end).toBeLessThanOrEqual(3);
  });

  it("schedules every note, each with an end", () => {
    const fake = fakeContext();
    scheduleTune(fake.context, 100, FANFARE);
    expect(fake.stops).toHaveLength(FANFARE.length);
    expect(Math.max(...fake.stops)).toBeLessThan(3.1);
  });

  it("follows the person's volume", () => {
    expect(loudest(50)).toBeCloseTo(loudest(100) / 2);
  });

  it("never stacks up loud enough to distort", () => {
    for (const entry of FANFARE) {
      const together = FANFARE.filter((other) => other.at <= entry.at && entry.at < other.at + other.length);
      expect(together.reduce((sum, other) => sum + other.gain, 0)).toBeLessThanOrEqual(1.1);
    }
  });

  it("has a tune, a chord and a drum", () => {
    expect(new Set(FANFARE.map((entry) => entry.wave))).toEqual(new Set(Object.values(WAVE)));
  });
});

describe("start tune", () => {
  it("is short, and every note has an end", () => {
    const fake = fakeContext();
    scheduleTune(fake.context, 100, START_TUNE);
    expect(fake.stops).toHaveLength(START_TUNE.length);
    expect(Math.max(...fake.stops)).toBeLessThan(1.5);
  });
});
