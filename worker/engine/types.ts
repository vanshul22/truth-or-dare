import type { PromptProvider, Prompt, PromptType } from "@shared/game/prompts";
import type { Rng } from "@shared/game/rng";
import type { RoomMode, RoomSettings } from "@shared/game/settings";
import type { SpinPlan } from "@shared/game/spin";
import type { Command } from "@shared/protocol/commands";
import type { CloseCode, ProtocolError } from "@shared/protocol/errors";

/**
 * The game engine is a pure reducer: (state, input, context) -> (state, effects).
 * It never reads the clock, never uses Math.random and never touches I/O, so
 * every game is reproducible in tests and the Durable Object is a thin adapter.
 */

export type RoomStatus = "lobby" | "playing" | "paused" | "ended" | "expired";

/** `device` = a person with a connection; `local` = a virtual seat on a shared screen, run by a device. */
export type PlayerKind = "device" | "local";

export type PlayerStats = {
  turns: number;
  truths: number;
  dares: number;
  done: number;
  passed: number;
  /** Prompts discarded with Skip. */
  skipped: number;
  /** Turns lost because the player was offline. */
  absent: number;
};

export type Player = {
  id: string;
  /** Increasing, never reused: the stable seating order. */
  seat: number;
  nickname: string;
  /** Index into the theme's player palette. */
  color: number;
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

export type TurnPhase = "awaitingSpin" | "spinning" | "choosing" | "prompt";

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
  skipsUsed: number;
  respinsUsed: number;
};

export type TurnOutcome = "done" | "passed" | "absent" | "left";

export type TurnResult = {
  turnId: number;
  targetId: string;
  targetNickname: string;
  promptType: PromptType | null;
  outcome: TurnOutcome;
};

export type RoomState = {
  /** Bumped on every accepted change; clients ignore snapshots that are not newer. */
  version: number;
  code: string;
  epoch: string;
  mode: RoomMode;
  isAdult: boolean;
  status: RoomStatus;
  hostId: string | null;
  settings: RoomSettings;
  players: Player[];
  nextSeat: number;
  turn: Turn | null;
  turnCounter: number;
  lastResult: TurnResult | null;
  /** Memory for target selection: who played last and where they sat. */
  cursor: { lastTargetId: string | null; lastSeat: number | null };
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
  | { type: "command"; actorId: string; command: Command }
  /** A new device joins (the Worker has already checked the guest token and rate limits). */
  | { type: "join"; nickname: string; deviceHash: string | null; ageAttested: boolean }
  /** A socket opened or closed for a player. */
  | { type: "presence"; playerId: string; online: boolean }
  /** A deadline fired (alarm). Safe to send at any time. */
  | { type: "tick" };

export type NoticeCode =
  | "settings.changed"
  | "player.joined"
  | "player.left"
  | "player.kicked"
  | "seat.added"
  | "seat.removed"
  | "host.changed"
  | "host.none"
  | "game.started"
  | "game.paused"
  | "game.resumed"
  | "game.ended"
  | "game.restarted"
  | "turn.absent"
  | "room.notEnoughPlayers";

export type Effect =
  | { type: "joined"; playerId: string }
  | { type: "disconnect"; playerId: string; closeCode: CloseCode }
  | { type: "notice"; code: NoticeCode; params?: Record<string, string | number | boolean> }
  | { type: "expired" };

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
