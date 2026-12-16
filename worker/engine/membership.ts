import { HARD_MAX_PLAYERS } from "@shared/game/constants";
import { PLAYER_KIND, ROOM_MODE, ROOM_STATUS } from "@shared/game/enums";
import { makeUniqueNickname, validateNickname } from "@shared/game/nickname";
import type { COMMAND_TYPE, CommandOf } from "@shared/protocol/commands";
import { CLOSE_CODES, ERROR_CODE, ERROR_DETAIL, type CloseCode } from "@shared/protocol/errors";
import { pushDisconnect, pushNotice } from "./effects";
import { EFFECT_TYPE, INPUT_TYPE, NOTICE_CODE, NOTICE_PARAM } from "./enums";
import { reject } from "./errors";
import { devicePlayers, emptyStats, isHost, nextColor, requirePlayer } from "./state";
import { onPlayersRemoved } from "./turns";
import type { EngineInput, Player, Run } from "./types";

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
  fields: Pick<Player, "nickname" | "kind" | "controllerId" | "deviceHash" | "ageAttested">,
): Player {
  const { state, ctx } = run;
  const player: Player = {
    id: ctx.newId(),
    seat: state.nextSeat,
    color: nextColor(state),
    joinedAt: ctx.now,
    online: true,
    offlineSince: null,
    stats: emptyStats(),
    ...fields,
  };
  state.nextSeat += 1;
  state.players.push(player);
  return player;
}

const identify = (player: Player) => ({
  [NOTICE_PARAM.PLAYER_ID]: player.id,
  [NOTICE_PARAM.NICKNAME]: player.nickname,
});

/** A new device joins the room. The Worker has already verified the guest token and rate limits. */
export function handleJoin(run: Run, input: Extract<EngineInput, { type: typeof INPUT_TYPE.JOIN }>): void {
  const { state } = run;
  if (state.status === ROOM_STATUS.EXPIRED) reject(ERROR_CODE.ROOM_EXPIRED, "This room has closed.");

  if (input.deviceHash !== null) {
    const existing = devicePlayers(state).find((player) => player.deviceHash === input.deviceHash);
    if (existing !== undefined) {
      reject(ERROR_CODE.ALREADY_IN_ROOM, "This browser is already in the room.", {
        [ERROR_DETAIL.PLAYER_ID]: existing.id,
      });
    }
  }
  if (state.isAdult && !input.ageAttested) {
    reject(ERROR_CODE.AGE_ATTESTATION_REQUIRED, "This is an 18+ room. Please confirm you are an adult.");
  }
  requireLateJoinAllowed(run);
  requireRoomForOneMore(run);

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
  removePlayers(run, [target.id], CLOSE_CODES.KICKED);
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
