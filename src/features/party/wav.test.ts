import { describe, expect, it } from "vitest";
import { FANFARE, START_TUNE } from "./tunes";
import { renderTune, SAMPLE_RATE } from "./wav";

const samples = (bytes: Uint8Array) => new Int16Array(bytes.buffer, 44);
const loudest = (bytes: Uint8Array) => samples(bytes).reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
const tag = (bytes: Uint8Array, from: number) => String.fromCharCode(...bytes.slice(from, from + 4));

describe("renderTune", () => {
  it("writes a mono WAV whose sizes match its contents", () => {
    const bytes = renderTune(START_TUNE, 70);
    const view = new DataView(bytes.buffer);
    expect([tag(bytes, 0), tag(bytes, 8), tag(bytes, 36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    expect(view.getUint32(40, true)).toBe(bytes.length - 44);
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
  });

  it("lasts as long as the tune", () => {
    const end = Math.max(...FANFARE.map((note) => note.at + note.length));
    expect(samples(renderTune(FANFARE, 70)).length / SAMPLE_RATE).toBeCloseTo(end, 2);
  });

  it("follows the person's volume and is silent at zero", () => {
    expect(loudest(renderTune(START_TUNE, 0))).toBe(0);
    expect(loudest(renderTune(START_TUNE, 50))).toBeLessThan(loudest(renderTune(START_TUNE, 100)));
    expect(loudest(renderTune(START_TUNE, 50))).toBeGreaterThan(1000);
  });
});
