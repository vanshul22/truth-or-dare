import type { RevealedAnswer } from "@shared/game/answers";
import type {
  PlayerKind,
  PromptType,
  RoomMode,
  RoomStatus,
  TurnOutcome,
  TurnPhase,
} from "@shared/game/enums";
import type { CustomQuestion } from "@shared/game/custom-questions";
import type { Prompt, PromptProvider } from "@shared/game/prompts";
import type { Rng } from "@shared/game/rng";
import type { RoomSettings } from "@shared/game/settings";
import type { SpinPlan } from "@shared/game/spin";
import type { Command } from "@shared/protocol/commands";
import type { CloseCode, ProtocolError } from "@shared/protocol/errors";
import type { NoticeCode, NoticeParams } from "@shared/protocol/notices";
import type { PlayerStats } from "@shared/protocol/snapshot";
import type { EFFECT_TYPE, INPUT_TYPE } from "./enums";

export type { PlayerKind, RoomStatus, TurnOutcome, TurnPhase, NoticeCode, NoticeParams, PlayerStats };

/**
 * The game engine is a pure reducer: (state, input, context) -> (state, effects).
 * It never reads the clock, never uses Math.random and never touches I/O, so
 * every game is reproducible in tests and the Durable Object is a thin adapter.
 */

export type Player = {
  id: string;
  /** Increasing, never reused: the stable seating order. */
  seat: number;
  nickname: string;
  /** Index into the theme's player palette. */
  color: number;
  /** Index of the preset avatar. */
  avatar: number;
  /** Version (an upload time) of the player's photo; 0 = no photo. The bytes live in their own table. */
  photoRev: number;
  kind: PlayerKind;
  /** For a local seat, the device player that controls it. */
  controllerId: string | null;
  /** sha256 of the browser's device id (device players only); never sent to clients. */
  deviceHash: string | null;
  ageAttested: boolean;
  joinedAt: number;
  /** Connection state of a device player. Local seats follow their controller (see `isOnline`). */
  online: boolean;
  offlineSince: number | null;
  stats: PlayerStats;
};

/** Someone who asked to join an open room and waits for the host. Not a player yet: they see and can do nothing in the room. */
export type JoinRequest = {
  /** Becomes the player's id when the host lets them in, so their guest token keeps working. */
  id: string;
  nickname: string;
  /** sha256 of the browser's device id; never sent to clients. */
  deviceHash: string | null;
  ageAttested: boolean;
  requestedAt: number;
};

export type TurnSpin = SpinPlan & {
  /** Seat order at the time of the spin, so every client draws the same wheel. */
  seatIds: string[];
  targetIndex: number;
};

export type Turn = {
  id: number;
  phase: TurnPhase;
  /** Who is expected to spin (the previous target, or the host). */
  spinnerId: string | null;
  targetId: string | null;
  /** Players already rejected by Re-spin in this turn. */
  excludedIds: string[];
  spin: TurnSpin | null;
  promptType: PromptType | null;
  prompt: Prompt | null;
  respinsUsed: number;
  /** Absolute server time the prompt timer runs out; null when off, frozen by a pause, or already out. */
  promptEndsAt: number | null;
  /** Remaining time while the game is paused. */
  promptLeftMs: number | null;
  /** The timer ran out; the host decides what happens (no automatic pass). */
  timedOut: boolean;
  /** Who typed the card on screen; once set, the card cannot be changed again this turn. */
  askedBy: string | null;
  /** The card waits until then for a question being typed. Optional: rooms saved before this have neither. */
  holdEndsAt?: number | null;
  /** Who the card was held for. Kept after it ends, so a turn is held only once. */
  heldBy?: string | null;
};

export type TurnResult = {
  turnId: number;
  targetId: string;
  targetNickname: string;
  promptType: PromptType | null;
  outcome: TurnOutcome;
  /** Only when the player answered on screen; deleted with the room like everything else. */
  answer: RevealedAnswer | null;
};

export type RoomState = {
  /** Bumped on every accepted change; clients ignore snapshots that are not newer. */
  version: number;
  code: string;
  epoch: string;
  mode: RoomMode;
  isAdult: boolean;
  /** An open room (ADR-033): listed for strangers, adults only, no photos. Fixed at creation. */
  isPublic: boolean;
  status: RoomStatus;
  hostId: string | null;
  settings: RoomSettings;
  players: Player[];
  /** Open rooms: people waiting for the host to let them in. */
  joinRequests: JoinRequest[];
  /** Open rooms: browsers (salted hashes) the host turned away for good. Deleted with the room. */
  blocked: string[];
  nextSeat: number;
  turn: Turn | null;
  turnCounter: number;
  lastResult: TurnResult | null;
  /** Memory for target selection: who played last and where they sat. */
  cursor: { lastTargetId: string | null; lastSeat: number | null };
  /** The host's own questions; used when the setting says "Our own". Kept only in the room and deleted with it. */
  customQuestions: CustomQuestion[];
  /** Prompts already shown in this game (the no-repeat list). */
  usedPrompts: string[];
  /** "actorId:cmdId" of recently applied commands (idempotency ring). */
  recentCmds: string[];
  hostOfflineSince: number | null;
  /** Set while no device player is connected. */
  allOfflineSince: number | null;
  createdAt: number;
  lastActivityAt: number;
  endedAt: number | null;
  hardExpiresAt: number;
};

/** Everything the engine needs from the outside world. */
export type EngineContext = {
  now: number;
  rng: Rng;
  prompts: PromptProvider;
  newId: () => string;
  /** Nicknames to refuse (content/blocklist.json in production). */
  blocklist?: readonly string[];
};

export type EngineInput =
  | { type: typeof INPUT_TYPE.COMMAND; actorId: string; command: Command }
  /** A new device joins (the Worker has already checked the guest token and rate limits). */
  | { type: typeof INPUT_TYPE.JOIN; nickname: string; deviceHash: string | null; ageAttested: boolean }
  /** A socket opened or closed for a player. */
  | { type: typeof INPUT_TYPE.PRESENCE; playerId: string; online: boolean }
  /** A photo was stored for a player (the Worker has already checked who may upload and the bytes). */
  | { type: typeof INPUT_TYPE.PHOTO; playerId: string; rev: number }
  /** Someone opened (`on`) or closed the box for their own question. */
  | { type: typeof INPUT_TYPE.HOLD; playerId: string; on: boolean }
  /** A deadline fired (alarm). Safe to send at any time. */
  | { type: typeof INPUT_TYPE.TICK };

export type Effect =
  | { type: typeof EFFECT_TYPE.JOINED; playerId: string }
  | { type: typeof EFFECT_TYPE.QUEUED; requestId: string }
  | { type: typeof EFFECT_TYPE.DISCONNECT; playerId: string; closeCode: CloseCode }
  | { type: typeof EFFECT_TYPE.NOTICE; code: NoticeCode; params?: NoticeParams }
  | { type: typeof EFFECT_TYPE.EXPIRED };

export type EngineResult =
  | {
      ok: true;
      state: RoomState;
      effects: Effect[];
      /** False when the input changed nothing (the version is unchanged, no broadcast needed). */
      changed: boolean;
      /** True when a repeated command id was recognised and ignored. */
      duplicate: boolean;
    }
  | { ok: false; state: RoomState; error: ProtocolError };

/** Mutable working copy used while one input is processed. */
export type Run = {
  state: RoomState;
  ctx: EngineContext;
  effects: Effect[];
};
