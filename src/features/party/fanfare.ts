/**
 * The game's two tunes: a short call when a game starts and the party tune when it ends. They are synthesised on
 * the device from the note tables below, so there is no audio file to download or license.
 */

import { ATTACK, FANFARE, KICK_FALL, SILENT, START_TUNE, WAVE, type Note, type Wave } from "./tunes";

export { FANFARE, START_TUNE, WAVE, type Note, type Wave };

const RUNNING = "running";
const RESUME_WAIT_MS = 300;

/** Puts every note on the context's clock. `volume` is the person's 0–100 setting. */
export function scheduleTune(context: BaseAudioContext, volume: number, notes: readonly Note[]): void {
  const start = context.currentTime + 0.05;
  for (const { at, length, hz, wave, gain } of notes) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const from = start + at;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(hz, from);
    if (wave === WAVE.KICK) oscillator.frequency.exponentialRampToValueAtTime(hz * KICK_FALL, from + length);
    envelope.gain.setValueAtTime(0, from);
    envelope.gain.linearRampToValueAtTime((gain * volume) / 100, from + ATTACK);
    envelope.gain.exponentialRampToValueAtTime(SILENT, from + length);
    oscillator.connect(envelope);
    envelope.connect(context.destination);
    oscillator.start(from);
    oscillator.stop(from + length);
  }
}

let shared: AudioContext | null = null;

function audio(): AudioContext | null {
  if (shared === null && typeof window.AudioContext === "function") shared = new window.AudioContext();
  return shared;
}

/** Browsers only let a page make sound after a tap. Call this from one. */
export function unlockSound(): void {
  audio()?.resume().catch(() => undefined);
}

/** Plays a tune now, or not at all: a browser that is holding sound back must not play it at a random later moment. */
export async function playTune(notes: readonly Note[], volume: number): Promise<void> {
  if (volume <= 0 || (shared === null && !navigator.userActivation?.hasBeenActive)) return;
  const context = audio();
  if (context === null) return;
  await Promise.race([context.resume().catch(() => undefined), new Promise((resolve) => window.setTimeout(resolve, RESUME_WAIT_MS))]);
  if (context.state === RUNNING) scheduleTune(context, volume, notes);
}
