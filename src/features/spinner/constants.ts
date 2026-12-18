/** What a spinner is doing, as every device derives it from the same server times. */
export const SPIN_STATE = { IDLE: "idle", SPINNING: "spinning", SETTLED: "settled" } as const;
export type SpinState = (typeof SPIN_STATE)[keyof typeof SPIN_STATE];

/** Data attributes the tests read; the angle is the pointer angle (0 = up, clockwise) whatever the tool is. */
export const SPINNER_DATA = {
  ANGLE: "data-spinner-angle",
  STATE: "data-spin-state",
  TOOL: "data-spinner-tool",
  TARGET: "data-spin-target",
  SEAT: "data-seat",
} as const;

export const SPINNER_TIMING = {
  /** With Reduced motion the pointer still turns, but quickly, then waits for the reveal. */
  REDUCED_TURN_MS: 450,
  /** How long the reveal highlight takes to settle after the pointer stops. */
  REVEAL_LINGER_MS: 250,
} as const;

/** Seat chips shrink as the table fills so sixteen still fit on a 320 px phone. */
export const SEAT_SIZE = { max: 44, min: 30 } as const;
