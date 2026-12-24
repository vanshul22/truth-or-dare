import { AVATAR_COUNT, BOT_NAMES, EXPIRY_HARD_MS, MIN_PLAYERS, PLAYER_COLOR_COUNT } from "@shared/game/constants";
import { PLAYER_KIND, ROOM_MODE, ROOM_STATUS, SETTINGS_PHASE, TURN_PHASE, type RoomMode, type SettingsPhase } from "@shared/game/enums";
import { normalizeNickname, validateNickname } from "@shared/game/nickname";
import { applySettingsPatch, defaultSettings, type SettingsPatch } from "@shared/game/settings";
import { ERROR_CODE, ERROR_DETAIL, type ProtocolError } from "@shared/protocol/errors";
import { reject, Rejection } from "./errors";
import type { EngineContext, Player, PlayerStats, RoomState } from "./types";

export const emptyStats = (): PlayerStats => ({
  turns: 0,
  truths: 0,
  dares: 0,
  done: 0,
  passed: 0,
  skipped: 0,
  absent: 0,
});

export function getPlayer(state: RoomState, id: string): Player | undefined {
  return state.players.find((player) => player.id === id);
}

export function requirePlayer(state: RoomState, id: string): Player {
  return getPlayer(state, id) ?? reject(ERROR_CODE.PLAYER_NOT_FOUND, "No such player in this room.");
}

/** Removes and returns a waiting request (open rooms), or undefined when there is none with that id. */
export function takeJoinRequest(state: RoomState, id: string): RoomState["joinRequests"][number] | undefined {
  const request = state.joinRequests.find((candidate) => candidate.id === id);
  if (request !== undefined) state.joinRequests = state.joinRequests.filter((candidate) => candidate.id !== id);
  return request;
}

export function isHost(state: RoomState, playerId: string): boolean {
  return state.hostId === playerId;
}

export const devicePlayers = (state: RoomState): Player[] =>
  state.players.filter((player) => player.kind === PLAYER_KIND.DEVICE);

function controllerOf(state: RoomState, player: Player): Player | undefined {
  return player.controllerId === null ? undefined : getPlayer(state, player.controllerId);
}

/** A local seat is online when the device that controls it is. */
export function isOnline(state: RoomState, player: Player): boolean {
  if (player.kind === PLAYER_KIND.DEVICE) return player.online;
  if (player.kind === PLAYER_KIND.BOT) return true;
  return controllerOf(state, player)?.online ?? false;
}

/** When the player (or their controlling device) went offline, or null if they are online. */
export function offlineSinceOf(state: RoomState, player: Player): number | null {
  if (isOnline(state, player)) return null;
  if (player.kind === PLAYER_KIND.DEVICE) return player.offlineSince;
  return controllerOf(state, player)?.offlineSince ?? null;
}

/** A player can act for themselves, or for a local seat they control. */
export function canActFor(actor: Player, target: Player): boolean {
  return actor.id === target.id || target.controllerId === actor.id;
}

export function bySeat(players: readonly Player[]): Player[] {
  return [...players].sort((a, b) => a.seat - b.seat);
}

/** The lowest palette index nobody in the room is using. */
export function nextColor(state: RoomState): number {
  const used = new Set(state.players.map((player) => player.color));
  for (let color = 0; color < PLAYER_COLOR_COUNT; color++) {
    if (!used.has(color)) return color;
  }
  return state.players.length % PLAYER_COLOR_COUNT;
}

export function settingsPhase(state: RoomState): SettingsPhase {
  if (state.status === ROOM_STATUS.LOBBY) return SETTINGS_PHASE.LOBBY;
  if (state.status === ROOM_STATUS.PAUSED) return SETTINGS_PHASE.PAUSED;
  if (state.status === ROOM_STATUS.PLAYING && state.turn?.phase === TURN_PHASE.AWAITING_SPIN) {
    return SETTINGS_PHASE.AWAITING_SPIN;
  }
  return SETTINGS_PHASE.LOCKED;
}

export type CreateRoomInput = {
  code: string;
  epoch: string;
  mode: RoomMode;
  isAdult: boolean;
  /** An open room: strangers can ask to join. Needs a remote room, no 18+ content and an adult host. */
  isPublic?: boolean;
  hostNickname: string;
  /** Seat a computer player next to the host. */
  bot?: boolean;
  hostDeviceHash: string | null;
  /** The host confirms they are an adult (required for 18+ rooms). */
  ageAttested: boolean;
  settings?: SettingsPatch;
};

export type CreateRoomResult =
  | { ok: true; state: RoomState; hostId: string }
  | { ok: false; error: ProtocolError };

/** A computer player for seat `seat`. */
export function botPlayer(ctx: EngineContext, seat: number, nickname: string): Player {
  return {
    id: ctx.newId(),
    seat,
    nickname,
    color: seat % PLAYER_COLOR_COUNT,
    avatar: (seat + 3) % AVATAR_COUNT,
    photoRev: 0,
    kind: PLAYER_KIND.BOT,
    controllerId: null,
    deviceHash: null,
    ageAttested: true,
    joinedAt: ctx.now,
    online: true,
    offlineSince: null,
    stats: emptyStats(),
  };
}

/** Builds a new room in the lobby with its creator as host (already connected). */
export function createRoom(input: CreateRoomInput, ctx: EngineContext): CreateRoomResult {
  try {
    const isPublic = input.isPublic === true;
    if (isPublic && input.isAdult) reject(ERROR_CODE.INVALID_PAYLOAD, "An open room cannot also be an 18+ room.");
    if (isPublic && input.mode !== ROOM_MODE.REMOTE) {
      reject(ERROR_CODE.INVALID_PAYLOAD, "Only rooms where everyone uses their own device can be open to strangers.");
    }
    if ((input.isAdult || isPublic) && !input.ageAttested) {
      reject(
        ERROR_CODE.AGE_ATTESTATION_REQUIRED,
        isPublic ? "Open rooms are for adults. Please confirm you are 18 or older." : "18+ rooms need the host to confirm they are an adult.",
      );
    }
    const name = validateNickname(input.hostNickname, ctx.blocklist);
    if (!name.ok) {
      reject(ERROR_CODE.NICKNAME_INVALID, "That nickname is not allowed.", { [ERROR_DETAIL.REASON]: name.reason });
    }

    // An open room starts with chat and players' own questions off (the host can turn them on); photos are refused for it by the settings rules.
    const patch: SettingsPatch = { ...(input.settings ?? {}), ...(isPublic ? { chat: false, playerQuestions: false } : {}) };
    const applied = applySettingsPatch(defaultSettings(), patch, {
      isAdult: input.isAdult,
      isPublic,
      playerCount: 1,
      phase: SETTINGS_PHASE.LOBBY,
    });
    if (!applied.ok) {
      reject(ERROR_CODE.INVALID_PAYLOAD, "Those settings are not valid.", { [ERROR_DETAIL.PROBLEMS]: applied });
    }

    const hostId = ctx.newId();
    const host: Player = {
      id: hostId,
      seat: 0,
      nickname: normalizeNickname(name.nickname),
      color: 0,
      avatar: 0,
      photoRev: 0,
      kind: PLAYER_KIND.DEVICE,
      controllerId: null,
      deviceHash: input.hostDeviceHash,
      ageAttested: input.ageAttested,
      joinedAt: ctx.now,
      online: true,
      offlineSince: null,
      stats: emptyStats(),
    };
    const state: RoomState = {
      version: 1,
      code: input.code,
      epoch: input.epoch,
      mode: input.mode,
      isAdult: input.isAdult,
      isPublic,
      status: ROOM_STATUS.LOBBY,
      hostId,
      settings: applied.settings,
      players: [host],
      joinRequests: [],
      blocked: [],
      nextSeat: 1,
      turn: null,
      turnCounter: 0,
      lastResult: null,
      cursor: { lastTargetId: null, lastSeat: null },
      customQuestions: [],
      usedPrompts: [],
      recentCmds: [],
      hostOfflineSince: null,
      allOfflineSince: null,
      createdAt: ctx.now,
      lastActivityAt: ctx.now,
      endedAt: null,
      hardExpiresAt: ctx.now + EXPIRY_HARD_MS,
    };
    if (input.bot === true) {
      if (isPublic || input.mode === ROOM_MODE.LOCAL) reject(ERROR_CODE.INVALID_PAYLOAD, "A bot can only join a private room where everyone has their own device.");
      state.players.push(botPlayer(ctx, 1, BOT_NAMES[0]));
      state.nextSeat = 2;
    }
    return { ok: true, state, hostId };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.error };
    throw error;
  }
}

/** Enough people to play? */
export const hasEnoughPlayers = (state: RoomState): boolean => state.players.length >= MIN_PLAYERS;
