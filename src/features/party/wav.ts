import { ATTACK, KICK_FALL, SILENT, WAVE, type Note } from "./tunes";

export const SAMPLE_RATE = 22_050;
const HEADER_BYTES = 44;
const PEAK = 32_767;
const BITS = 16;
const PCM = 1;

const shape = (wave: Note["wave"], cycles: number): number => {
  const phase = cycles - Math.floor(cycles);
  if (wave === WAVE.LEAD) return phase < 0.5 ? 1 : -1;
  if (wave === WAVE.CHORD) return 1 - 4 * Math.abs(phase - 0.5);
  return Math.sin(2 * Math.PI * phase);
};

/** A tune as a mono 16-bit WAV file, shaped like the website's playing of it. `volume` is 0 to 100. */
export function renderTune(notes: readonly Note[], volume: number): Uint8Array<ArrayBuffer> {
  const seconds = Math.max(0, ...notes.map((note) => note.at + note.length));
  const mix = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  for (const { at, length, hz, wave, gain } of notes) {
    const from = Math.floor(at * SAMPLE_RATE);
    const count = Math.floor(length * SAMPLE_RATE);
    const peak = (gain * volume) / 100;
    let cycles = 0;
    for (let i = 0; i < count && from + i < mix.length; i++) {
      const time = i / SAMPLE_RATE;
      const level = time < ATTACK ? (peak * time) / ATTACK : peak * Math.pow(SILENT / Math.max(peak, SILENT), (time - ATTACK) / Math.max(length - ATTACK, ATTACK));
      mix[from + i]! += level * shape(wave, cycles);
      const pitch = wave === WAVE.KICK ? hz * Math.pow(KICK_FALL, time / length) : hz;
      cycles += pitch / SAMPLE_RATE;
    }
  }

  const bytes = new Uint8Array(HEADER_BYTES + mix.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, PCM, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, BITS, true);
  text(36, "data");
  view.setUint32(40, mix.length * 2, true);
  mix.forEach((sample, i) => view.setInt16(HEADER_BYTES + i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * PEAK), true));
  return bytes;
}
