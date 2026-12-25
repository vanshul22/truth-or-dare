import type { AnswerSpec, RevealedAnswer } from "../game/answers";
import type { CustomQuestion } from "../game/custom-questions";
import type { PlayerKind, PromptType, RoomMode, RoomStatus, TurnOutcome, TurnPhase } from "../game/enums";
import type { RoomSettings } from "../game/settings";

/** Everything a client is allowed to see of a room. Built on the server; see `buildSnapshot` in the engine. */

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

export type PublicPlayer = {
  id: string;
  seat: number;
  nickname: string;
  color: number;
  /** Index of the preset avatar (see `shared/game/avatars.ts`). */
  avatar: number;
  /** Version of the player's photo; 0 means none. A new value means a new picture to fetch. */
  photoRev: number;
  kind: PlayerKind;
  controllerId: string | null;
  online: boolean;
  isHost: boolean;
  /** `passed` is hidden (0) when the host turned pass counts off. */
  stats: PlayerStats;
};

export type PublicTurn = {
  id: number;
  /** Never "spinning" once the reveal time has passed, even if no input has settled the turn yet. */
  phase: TurnPhase;
  spinnerId: string | null;
  targetId: string | null;
  spin: { seatIds: string[]; startAt: number; revealAt: number; finalAngle: number } | null;
  promptType: PromptType | null;
  /** The current prompt only; earlier and future prompts are never sent. */
  prompt: { id: string; text: string; hinglish: string; type: PromptType; answer: AnswerSpec | null } | null;
  /** `null` means unlimited. */
  skipsLeft: number | null;
  /** Passes the picked player still has for this game. */
  passesLeft: number;
  respinsLeft: number;
  /** Server time at which the prompt timer runs out; null when there is no timer, it is paused, or it ran out. */
  promptEndsAt: number | null;
  /** Milliseconds left while the game is paused (the timer is frozen); null otherwise. */
  promptLeftMs: number | null;
  /** The timer ran out. Nothing happens by itself: the host decides (Done or Pass). */
  timedOut: boolean;
  /** The nickname of whoever typed this card, or null when it came from the deck or the host's list. */
  askedBy: string | null;
  /** Until when the card waits for someone's question; null when it is not held. */
  holdEndsAt: number | null;
};

export type PublicResult = {
  turnId: number;
  targetId: string;
  targetNickname: string;
  promptType: PromptType | null;
  outcome: TurnOutcome;
  /** What the player answered on screen, shown to the room until the next turn ends. */
  answer: RevealedAnswer | null;
};

/** The host's own questions: everyone sees how many there are, only the host receives the list itself. */
export type PublicCustomQuestions = { truths: number; dares: number; list: CustomQuestion[] | null };

/** Someone waiting outside an open room for the host to let them in. Only the host is told. */
export type PublicJoinRequest = { id: string; nickname: string };

export type RoomSnapshot = {
  version: number;
  epoch: string;
  code: string;
  mode: RoomMode;
  isAdult: boolean;
  /** An open room: listed for strangers, adults only, no photos. Fixed when the room is created. */
  isPublic: boolean;
  /** The people waiting to be let in. Only the host is ever told; `null` for everyone else, and for the host while nobody is waiting. */
  joinRequests: PublicJoinRequest[] | null;
  status: RoomStatus;
  hostId: string | null;
  settings: RoomSettings;
  customQuestions: PublicCustomQuestions;
  players: PublicPlayer[];
  turn: PublicTurn | null;
  lastResult: PublicResult | null;
  /** How far the game is: turns finished out of the number chosen in the lobby. */
  progress: { played: number; total: number };
  /** Server clock at the time the snapshot was built, for clients' clock-offset estimate. */
  serverNow: number;
  /** When the room closes if nothing happens (the UI shows a warning near the end). */
  expiresAt: number;
};
