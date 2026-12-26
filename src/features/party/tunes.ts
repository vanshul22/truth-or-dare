/*
 * The game's tunes and vibration patterns, as plain data. The website plays the notes through the browser's
 * audio; the phone app turns the same notes into a sound file (see wav.ts). Nothing here needs a browser.
 */

export const WAVE = { KICK: "sine", LEAD: "square", CHORD: "triangle" } as const;
export type Wave = (typeof WAVE)[keyof typeof WAVE];
export type Note = { at: number; length: number; hz: number; wave: Wave; gain: number };

/** Vibration patterns in milliseconds, as browsers read them: on, off, on… */
export const BUZZ = { PICKED: [300, 100, 300], GAME_OVER: [120, 80, 120, 80, 300] } as const;

/** Seconds a note takes to reach full loudness, and the level it fades to. */
export const ATTACK = 0.01;
export const SILENT = 0.001;
/** A drum is a tone that falls fast to this share of its pitch. */
export const KICK_FALL = 0.35;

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
