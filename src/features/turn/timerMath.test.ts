import { describe, expect, it } from "vitest";
import { announcementFor, formatClock, isUrgent, msUntilNextSecond, secondsLeft, timerFraction } from "./timerMath";

const TOTAL = 60;

describe("timerMath", () => {
  it("rounds the time left up to whole seconds and never goes below zero", () => {
    expect(secondsLeft(59_001)).toBe(60);
    expect(secondsLeft(1)).toBe(1);
    expect(secondsLeft(0)).toBe(0);
    expect(secondsLeft(-500)).toBe(0);
  });

  it("gives the share of time left, kept between 0 and 1", () => {
    expect(timerFraction(30_000, TOTAL)).toBe(0.5);
    expect(timerFraction(90_000, TOTAL)).toBe(1);
    expect(timerFraction(-1, TOTAL)).toBe(0);
    expect(timerFraction(1000, 0)).toBe(0);
  });

  it("turns urgent for the last ten seconds", () => {
    expect(isUrgent(11_000)).toBe(false);
    expect(isUrgent(10_000)).toBe(true);
    expect(isUrgent(0)).toBe(true);
  });

  it("formats minutes and seconds", () => {
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(9)).toBe("0:09");
    expect(formatClock(120)).toBe("2:00");
    expect(formatClock(-3)).toBe("0:00");
  });

  it("announces only at checkpoints, and never at the start", () => {
    expect(announcementFor(30, TOTAL)).toBe("30 seconds left.");
    expect(announcementFor(10, TOTAL)).toBe("10 seconds left.");
    expect(announcementFor(5, TOTAL)).toBe("5 seconds left.");
    expect(announcementFor(29, TOTAL)).toBeNull();
    expect(announcementFor(30, 30)).toBeNull();
    expect(announcementFor(60, TOTAL)).toBeNull();
  });

  it("waits for the next second boundary", () => {
    expect(msUntilNextSecond(4300)).toBe(300);
    expect(msUntilNextSecond(4000)).toBe(1000);
  });
});
