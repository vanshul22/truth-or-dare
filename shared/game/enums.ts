/**
 * Named values for every identifier-like string in the game. Code never writes these as
 * inline literals: it uses `ROOM_STATUS.LOBBY`, never `"lobby"`. The values are the wire format.
 */

/** The union of an `as const` object's values. */
export type ValueOf<T> = T[keyof T];

export const ROOM_MODE = { LOCAL: "local", REMOTE: "remote", MIXED: "mixed" } as const;
export type RoomMode = ValueOf<typeof ROOM_MODE>;

export const ROOM_STATUS = {
  LOBBY: "lobby",
  PLAYING: "playing",
  PAUSED: "paused",
  ENDED: "ended",
  EXPIRED: "expired",
} as const;
export type RoomStatus = ValueOf<typeof ROOM_STATUS>;

/** `DEVICE` = a person with a connection; `LOCAL` = a virtual seat on a shared screen. */
/** `bot` is the computer player: run by the server, with no connection of its own. */
export const PLAYER_KIND = { DEVICE: "device", LOCAL: "local", BOT: "bot" } as const;
export type PlayerKind = ValueOf<typeof PLAYER_KIND>;

export const TURN_PHASE = {
  AWAITING_SPIN: "awaitingSpin",
  SPINNING: "spinning",
  CHOOSING: "choosing",
  PROMPT: "prompt",
} as const;
export type TurnPhase = ValueOf<typeof TURN_PHASE>;

export const TURN_OUTCOME = { DONE: "done", PASSED: "passed", ABSENT: "absent", LEFT: "left" } as const;
export type TurnOutcome = ValueOf<typeof TURN_OUTCOME>;

export const PROMPT_TYPE = { TRUTH: "truth", DARE: "dare" } as const;
export type PromptType = ValueOf<typeof PROMPT_TYPE>;

/** What a room allows players to choose. */
export const PROMPT_TYPE_RULE = { BOTH: "both", TRUTH: "truth", DARE: "dare" } as const;
export type PromptTypeRule = ValueOf<typeof PROMPT_TYPE_RULE>;

/** Where the questions come from: the built-in decks, or a list the host typed for this room. */
export const QUESTION_SOURCE = { READY_MADE: "ready-made", CUSTOM: "custom" } as const;
export type QuestionSource = ValueOf<typeof QUESTION_SOURCE>;

/** `IN_PERSON` prompts need people in the same room; `REMOTE` ones work over a call. */
export const PROMPT_SETTING = { ANY: "any", IN_PERSON: "in-person", REMOTE: "remote" } as const;
export type PromptSetting = ValueOf<typeof PROMPT_SETTING>;

/** The two wordings every prompt has. Each player picks one for themselves; it never affects the game. */
export const PROMPT_LANGUAGE = { ENGLISH: "en", HINGLISH: "hinglish" } as const;
export type PromptLanguage = ValueOf<typeof PROMPT_LANGUAGE>;

/** `ADULT` prompts are only ever used in 18+ rooms. */
export const PROMPT_AUDIENCE = { ALL: "all", ADULT: "adult" } as const;
export type PromptAudience = ValueOf<typeof PROMPT_AUDIENCE>;

export const DIFFICULTY = { EASY: "easy", MEDIUM: "medium", HARD: "hard", EXTREME: "extreme", EXTRA_EXTREME: "extra-extreme" } as const;
export type Difficulty = ValueOf<typeof DIFFICULTY>;
export const DIFFICULTIES = Object.values(DIFFICULTY);

export const DECK_ID = {
  FRIENDS_NORMAL: "friends-normal",
  FRIENDS_BOLD: "friends-bold",
  COUPLES_LOVE: "couples-love",
  COUPLES_BOLD: "couples-bold",
  OPPOSITE_GENDER_FRIENDS: "opposite-gender-friends",
  GROUP_NORMAL: "group-normal",
  GROUP_BOLD: "group-bold",
  ICEBREAKERS: "icebreakers",
  OFFICE_MATES: "office-mates",
  GETTING_TO_KNOW: "getting-to-know",
} as const;
export type DeckId = ValueOf<typeof DECK_ID>;
export const DECK_IDS = Object.values(DECK_ID);

export const SPINNER = { BOTTLE: "bottle", PEN: "pen", WHEEL: "wheel", ARROW: "arrow", ROCKET: "rocket", MIC: "mic", SPOON: "spoon" } as const;
export type Spinner = ValueOf<typeof SPINNER>;

export const SPIN_LENGTH = { SHORT: "short", NORMAL: "normal", LONG: "long" } as const;
export type SpinLength = ValueOf<typeof SPIN_LENGTH>;

export const SELECTION_MODE = { RANDOM: "random", TURNWISE: "turnwise" } as const;
export type SelectionMode = ValueOf<typeof SELECTION_MODE>;

export const WHO_CAN_SPIN = { HOST: "host", HOST_AND_CURRENT: "hostAndCurrent" } as const;
export type WhoCanSpin = ValueOf<typeof WHO_CAN_SPIN>;

export const SKIP_UNLIMITED = "unlimited" as const;

/** Where the room is, as far as editing settings is concerned. */
export const SETTINGS_PHASE = {
  LOBBY: "lobby",
  PAUSED: "paused",
  AWAITING_SPIN: "awaitingSpin",
  LOCKED: "locked",
} as const;
export type SettingsPhase = ValueOf<typeof SETTINGS_PHASE>;

export const NICKNAME_FAILURE = {
  TOO_SHORT: "TOO_SHORT",
  TOO_LONG: "TOO_LONG",
  INVALID_CHARACTERS: "INVALID_CHARACTERS",
  NO_LETTERS: "NO_LETTERS",
  BLOCKED: "BLOCKED",
} as const;
export type NicknameFailure = ValueOf<typeof NICKNAME_FAILURE>;

/** Why settings could not be applied. */
export const SETTINGS_FAILURE = { INVALID_PHASE: "INVALID_PHASE", INVALID: "INVALID" } as const;

/** Why a game was paused (sent with the `game.paused` notice). */
export const PAUSE_REASON = { HOST: "host", HOST_OFFLINE: "hostOffline", NO_HOST: "noHost" } as const;
