/**
 * The game's two tunes: a short call when a game starts and the party tune when it ends. They are synthesised on
 * the device from the note tables below, so there is no audio file to download or license.
 */

export const WAVE = { KICK: "sine", LEAD: "square", CHORD: "triangle" } as const;
export type Wave = (typeof WAVE)[keyof typeof WAVE];
export type Note = { at: number; length: number; hz: number; wave: Wave; gain: number };

/** One beat of the tune, in seconds. */
const STEP = 0.15;

/** The tune as [beat, pitch in Hz, beats held]. Change these lines to write your own. */
const MELODY: ReadonlyArray<readonly [number, number, number]> = [
  [0, 523.25, 1], // C5
  [1, 659.25, 1], // E5
  [2, 783.99, 1], // G5
  [3, 1046.5, 2], // C6
  [6, 783.99, 1], // G5
  [7, 1046.5, 2], // C6
  [10, 880, 1], // A5
  [11, 987.77, 1], // B5
  [12, 1046.5, 6], // C6, held
];
/** The C major chord under the last note. */
const CHORD = [261.63, 329.63, 392] as const;
const CHORD_BEAT = 12;
const CHORD_BEATS = 6;
/** Where the drum hits, dhol style. */
const KICK_BEATS = [0, 3, 4, 6, 8, 10, 11, 12] as const;
const KICK_HZ = 130;
const GAIN = { LEAD: 0.12, CHORD: 0.14, KICK: 0.5 } as const;

const note = (beat: number, beats: number, hz: number, wave: Wave, gain: number): Note => ({ at: beat * STEP, length: beats * STEP, hz, wave, gain });

export const FANFARE: readonly Note[] = [
  ...MELODY.map(([beat, hz, beats]) => note(beat, beats, hz, WAVE.LEAD, GAIN.LEAD)),
  ...CHORD.map((hz) => note(CHORD_BEAT, CHORD_BEATS, hz, WAVE.CHORD, GAIN.CHORD)),
  ...KICK_BEATS.map((beat) => note(beat, 1, KICK_HZ, WAVE.KICK, GAIN.KICK)),
];

/** About a second: three rising notes with a drum, so people look up when the game begins. */
export const START_TUNE: readonly Note[] = [
  ...[
    [0, 392, 1], // G4
    [1, 523.25, 1], // C5
    [2, 783.99, 4], // G5, held
  ].map(([beat, hz, beats]) => note(beat!, beats!, hz!, WAVE.LEAD, GAIN.LEAD)),
  ...[0, 2].map((beat) => note(beat, 1, KICK_HZ, WAVE.KICK, GAIN.KICK)),
];

const ATTACK = 0.01;
const SILENT = 0.001;
/** A drum is a tone that falls fast to this share of its pitch. */
const KICK_FALL = 0.35;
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
