import { BOT_NAMES, AVATAR_COUNT, HARD_MAX_PLAYERS, MAX_BLOCKED_DEVICES, MAX_JOIN_REQUESTS } from "@shared/game/constants";
import { PLAYER_KIND, ROOM_MODE, ROOM_STATUS } from "@shared/game/enums";
import { makeUniqueNickname, validateNickname } from "@shared/game/nickname";
import type { COMMAND_TYPE, CommandOf } from "@shared/protocol/commands";
import { CLOSE_CODES, ERROR_CODE, ERROR_DETAIL, type CloseCode } from "@shared/protocol/errors";
import { pushDisconnect, pushNotice } from "./effects";
import { EFFECT_TYPE, INPUT_TYPE, NOTICE_CODE, NOTICE_PARAM } from "./enums";
import { reject } from "./errors";
import { botPlayer, canActFor, devicePlayers, emptyStats, isHost, nextColor, requirePlayer, takeJoinRequest } from "./state";
import { onPlayersRemoved } from "./turns";
import type { EngineInput, Player, RoomState, Run } from "./types";

function requireHost(run: Run, actor: Player): void {
  if (!isHost(run.state, actor.id)) reject(ERROR_CODE.NOT_HOST, "Only the host can do that.");
}

function cleanNickname(run: Run, raw: string): string {
  const result = validateNickname(raw, run.ctx.blocklist);
  if (!result.ok) {
    reject(ERROR_CODE.NICKNAME_INVALID, "That nickname is not allowed.", { [ERROR_DETAIL.REASON]: result.reason });
  }
  return makeUniqueNickname(
    result.nickname,
    run.state.players.map((player) => player.nickname),
  );
}

function requireRoomForOneMore(run: Run): void {
  const { state } = run;
  if (state.players.length >= Math.min(state.settings.maxPlayers, HARD_MAX_PLAYERS)) {
    reject(ERROR_CODE.ROOM_FULL, "This room is full.");
  }
}

function requireLateJoinAllowed(run: Run): void {
  const { state } = run;
  if (state.status !== ROOM_STATUS.LOBBY && !state.settings.lateJoin) {
    reject(ERROR_CODE.LATE_JOIN_DISABLED, "The game has started and the host turned off late joining.");
  }
}

function addPlayer(
  run: Run,
  fields: Pick<Player, "nickname" | "kind" | "controllerId" | "deviceHash" | "ageAttested"> & { id?: string },
): Player {
  const { state, ctx } = run;
  const { id = ctx.newId(), ...rest } = fields;
  const player: Player = {
    id,
    seat: state.nextSeat,
    color: nextColor(state),
    avatar: state.nextSeat % AVATAR_COUNT,
    photoRev: 0,
    joinedAt: ctx.now,
    online: true,
    offlineSince: null,
    stats: emptyStats(),
    ...rest,
  };
  state.nextSeat += 1;
  state.players.push(player);
  return player;
}

const identify = (player: Player) => ({
  [NOTICE_PARAM.PLAYER_ID]: player.id,
  [NOTICE_PARAM.NICKNAME]: player.nickname,
});

/** Open rooms where the host lets people in one by one. A private room (shared by code) never asks. */
export const needsApproval = (state: RoomState): boolean => state.isPublic && state.settings.joinApproval;

/** Remembers a browser the host turned away, keeping only the most recent ones. */
function blockDevice(state: RoomState, deviceHash: string | null): void {
  if (deviceHash === null || state.blocked.includes(deviceHash)) return;
  state.blocked = [...state.blocked, deviceHash].slice(-MAX_BLOCKED_DEVICES);
}

/** Open room: the request waits with the host instead of taking a seat. */
function queueRequest(run: Run, input: Extract<EngineInput, { type: typeof INPUT_TYPE.JOIN }>): void {
  const { state, ctx } = run;
  const name = validateNickname(input.nickname, ctx.blocklist);
  if (!name.ok) reject(ERROR_CODE.NICKNAME_INVALID, "That nickname is not allowed.", { [ERROR_DETAIL.REASON]: name.reason });
  // The same browser asking again replaces its earlier request.
  if (input.deviceHash !== null) {
    for (const earlier of state.joinRequests.filter((request) => request.deviceHash === input.deviceHash)) {
      pushDisconnect(run, earlier.id, CLOSE_CODES.REPLACED);
    }
    state.joinRequests = state.joinRequests.filter((request) => request.deviceHash !== input.deviceHash);
  }
  if (state.joinRequests.length >= MAX_JOIN_REQUESTS) {
    reject(ERROR_CODE.RATE_LIMITED, "Lots of people are waiting to join this room. Try again in a moment.");
  }
  const request = { id: ctx.newId(), nickname: name.nickname, deviceHash: input.deviceHash, ageAttested: input.ageAttested, requestedAt: ctx.now };
  state.joinRequests.push(request);
  run.effects.push({ type: EFFECT_TYPE.QUEUED, requestId: request.id });
}

/** A new device joins the room. The Worker has already verified the guest token and rate limits. */
export function handleJoin(run: Run, input: Extract<EngineInput, { type: typeof INPUT_TYPE.JOIN }>): void {
  const { state } = run;
  if (state.status === ROOM_STATUS.EXPIRED) reject(ERROR_CODE.ROOM_EXPIRED, "This room has closed.");

  if (input.deviceHash !== null) {
    if (state.blocked.includes(input.deviceHash)) reject(ERROR_CODE.JOIN_DECLINED, "The host did not let you in.");
    const existing = devicePlayers(state).find((player) => player.deviceHash === input.deviceHash);
    if (existing !== undefined) {
      reject(ERROR_CODE.ALREADY_IN_ROOM, "This browser is already in the room.", {
        [ERROR_DETAIL.PLAYER_ID]: existing.id,
      });
    }
  }
  if ((state.isAdult || state.isPublic) && !input.ageAttested) {
    reject(
      ERROR_CODE.AGE_ATTESTATION_REQUIRED,
      state.isAdult ? "This is an 18+ room. Please confirm you are an adult." : "This room is open to strangers and is for adults. Please confirm you are 18 or older.",
    );
  }
  requireLateJoinAllowed(run);
  requireRoomForOneMore(run);
  if (needsApproval(state)) return queueRequest(run, input);

  const player = addPlayer(run, {
    nickname: cleanNickname(run, input.nickname),
    kind: PLAYER_KIND.DEVICE,
    controllerId: null,
    deviceHash: input.deviceHash,
    ageAttested: input.ageAttested,
  });
  run.effects.push({ type: EFFECT_TYPE.JOINED, playerId: player.id });
  pushNotice(run, NOTICE_CODE.PLAYER_JOINED, identify(player));
}

/** Adds a virtual seat on a shared screen, controlled by the acting device. */
export function handleSeatAdd(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.SEAT_ADD>): void {
  const { state } = run;
  if (state.mode === ROOM_MODE.REMOTE) reject(ERROR_CODE.NOT_ALLOWED, "This room does not use shared-screen seats.");
  if (state.mode === ROOM_MODE.LOCAL) requireHost(run, actor);
  requireLateJoinAllowed(run);
  requireRoomForOneMore(run);

  const seat = addPlayer(run, {
    nickname: cleanNickname(run, command.nickname),
    kind: PLAYER_KIND.LOCAL,
    controllerId: actor.id,
    deviceHash: null,
    ageAttested: actor.ageAttested,
  });
  pushNotice(run, NOTICE_CODE.SEAT_ADDED, identify(seat));
}

/** The host invites a computer player. */
export function handleBotAdd(run: Run, actor: Player): void {
  const { state, ctx } = run;
  requireHost(run, actor);
  if (state.mode === ROOM_MODE.LOCAL || state.isPublic) reject(ERROR_CODE.NOT_ALLOWED, "A bot can only join a private room where everyone has their own device.");
  requireLateJoinAllowed(run);
  requireRoomForOneMore(run);
  const name = BOT_NAMES.find((candidate) => !state.players.some((player) => player.nickname === candidate));
  if (name === undefined) reject(ERROR_CODE.NOT_ALLOWED, "All the bots are already here.");
  const player = { ...botPlayer(ctx, state.nextSeat, name), color: nextColor(state) };
  state.nextSeat += 1;
  state.players.push(player);
  pushNotice(run, NOTICE_CODE.PLAYER_JOINED, identify(player));
}

export function handleSeatRemove(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.SEAT_REMOVE>): void {
  const seat = requirePlayer(run.state, command.playerId);
  if (seat.kind !== PLAYER_KIND.LOCAL) {
    reject(ERROR_CODE.NOT_ALLOWED, "Only shared-screen seats can be removed this way.");
  }
  if (seat.controllerId !== actor.id && !isHost(run.state, actor.id)) {
    reject(ERROR_CODE.NOT_ALLOWED, "Only the seat's device or the host can remove it.");
  }
  removePlayers(run, [seat.id], CLOSE_CODES.LEAVE);
}

export function handleKick(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.PLAYER_KICK>): void {
  requireHost(run, actor);
  const target = requirePlayer(run.state, command.playerId);
  if (target.id === actor.id) reject(ERROR_CODE.NOT_ALLOWED, "Use leave to leave the room.");
  // Strangers who are removed from an open room cannot walk straight back in.
  if (run.state.isPublic) blockDevice(run.state, target.deviceHash);
  removePlayers(run, [target.id], CLOSE_CODES.KICKED);
}

/** The host lets someone waiting outside an open room in. The request id becomes the player id, so their guest token carries over. */
export function handleApprove(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.JOIN_APPROVE>): void {
  requireHost(run, actor);
  const { state } = run;
  const request = state.joinRequests.find((candidate) => candidate.id === command.requestId);
  if (request === undefined) reject(ERROR_CODE.PLAYER_NOT_FOUND, "That request is gone. The person may have left.");
  requireLateJoinAllowed(run);
  requireRoomForOneMore(run);
  takeJoinRequest(state, request.id);
  const player = addPlayer(run, {
    id: request.id,
    nickname: cleanNickname(run, request.nickname),
    kind: PLAYER_KIND.DEVICE,
    controllerId: null,
    deviceHash: request.deviceHash,
    ageAttested: request.ageAttested,
  });
  run.effects.push({ type: EFFECT_TYPE.JOINED, playerId: player.id });
  pushNotice(run, NOTICE_CODE.PLAYER_JOINED, identify(player));
}

/** The host says no. With `block` that browser cannot ask again in this room. */
export function handleDecline(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.JOIN_DECLINE>): void {
  requireHost(run, actor);
  const request = takeJoinRequest(run.state, command.requestId);
  if (request === undefined) reject(ERROR_CODE.PLAYER_NOT_FOUND, "That request is gone. The person may have left.");
  if (command.block) blockDevice(run.state, request.deviceHash);
  pushDisconnect(run, request.id, CLOSE_CODES.DECLINED);
}

export function handleLeave(run: Run, actor: Player): void {
  removePlayers(run, [actor.id], CLOSE_CODES.LEAVE);
}

export function handleTransfer(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.HOST_TRANSFER>): void {
  requireHost(run, actor);
  const target = requirePlayer(run.state, command.playerId);
  if (target.kind !== PLAYER_KIND.DEVICE) reject(ERROR_CODE.NOT_ALLOWED, "Only a person with a device can be host.");
  if (target.id === actor.id) reject(ERROR_CODE.NOT_ALLOWED, "You are already the host.");
  if (!target.online) reject(ERROR_CODE.NOT_ALLOWED, `${target.nickname} is offline.`);
  run.state.hostId = target.id;
  pushNotice(run, NOTICE_CODE.HOST_CHANGED, identify(target));
}

/** Picks a preset avatar. A player changes their own; a device changes the seats it controls. */
export function handleSetAvatar(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.PLAYER_SET_AVATAR>): void {
  const target = requirePlayer(run.state, command.playerId);
  if (!canActFor(actor, target)) reject(ERROR_CODE.NOT_ALLOWED, "You can only change your own picture.");
  if (!Number.isInteger(command.avatar) || command.avatar < 0 || command.avatar >= AVATAR_COUNT) {
    reject(ERROR_CODE.INVALID_PAYLOAD, "That avatar does not exist.");
  }
  target.avatar = command.avatar;
}

/** Removes a photo: the owner (or the device that controls the seat) or the host can do it, even if photos are off. */
export function handleRemovePhoto(run: Run, actor: Player, command: CommandOf<typeof COMMAND_TYPE.PLAYER_REMOVE_PHOTO>): void {
  const target = requirePlayer(run.state, command.playerId);
  if (!canActFor(actor, target) && !isHost(run.state, actor.id)) {
    reject(ERROR_CODE.NOT_ALLOWED, "Only the owner of a photo or the host can remove it.");
  }
  target.photoRev = 0;
}

/** A photo was stored for a player; its version becomes the player's `photoRev`. */
export function handlePhoto(run: Run, input: Extract<EngineInput, { type: typeof INPUT_TYPE.PHOTO }>): void {
  const { state } = run;
  if (!state.settings.allowPhotos) reject(ERROR_CODE.NOT_ALLOWED, "The host has not turned on player photos.");
  const target = requirePlayer(state, input.playerId);
  if (input.rev <= target.photoRev) reject(ERROR_CODE.INVALID_PAYLOAD, "That photo is older than the one in place.");
  target.photoRev = input.rev;
}

/**
 * Takes players out of the room. A departing device takes its shared-screen seats with it.
 * The turn is repaired (a removed target ends the turn as "left") and the host role is cleared
 * if the host went, to be re-assigned by `normalize`.
 */
function removePlayers(run: Run, ids: readonly string[], closeCode: CloseCode): void {
  const { state } = run;
  const leaving = new Set(ids);
  for (const player of state.players) {
    if (player.controllerId !== null && leaving.has(player.controllerId)) leaving.add(player.id);
  }
  const removed = state.players.filter((player) => leaving.has(player.id));
  state.players = state.players.filter((player) => !leaving.has(player.id));
  if (state.hostId !== null && leaving.has(state.hostId)) state.hostId = null;

  for (const player of removed) {
    if (player.kind === PLAYER_KIND.DEVICE) pushDisconnect(run, player.id, closeCode);
    const code =
      player.kind === PLAYER_KIND.LOCAL
        ? NOTICE_CODE.SEAT_REMOVED
        : closeCode === CLOSE_CODES.KICKED
          ? NOTICE_CODE.PLAYER_KICKED
          : NOTICE_CODE.PLAYER_LEFT;
    pushNotice(run, code, identify(player));
  }
  onPlayersRemoved(run, removed);
}
