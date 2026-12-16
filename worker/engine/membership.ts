import { HARD_MAX_PLAYERS } from "@shared/game/constants";
import { makeUniqueNickname, validateNickname } from "@shared/game/nickname";
import type { Command } from "@shared/protocol/commands";
import { CLOSE_CODES, type CloseCode } from "@shared/protocol/errors";
import { reject } from "./errors";
import { devicePlayers, emptyStats, isHost, nextColor, requirePlayer } from "./state";
import { onPlayersRemoved } from "./turns";
import type { EngineInput, Player, Run } from "./types";

type Cmd<T extends Command["type"]> = Extract<Command, { type: T }>;

function requireHost(run: Run, actor: Player): void {
  if (!isHost(run.state, actor.id)) reject("NOT_HOST", "Only the host can do that.");
}

function cleanNickname(run: Run, raw: string): string {
  const result = validateNickname(raw, run.ctx.blocklist);
  if (!result.ok) reject("NICKNAME_INVALID", "That nickname is not allowed.", { reason: result.reason });
  return makeUniqueNickname(
    result.nickname,
    run.state.players.map((player) => player.nickname),
  );
}

function requireRoomForOneMore(run: Run): void {
  const { state } = run;
  if (state.players.length >= Math.min(state.settings.maxPlayers, HARD_MAX_PLAYERS)) {
    reject("ROOM_FULL", "This room is full.");
  }
}

function addPlayer(run: Run, fields: Pick<Player, "nickname" | "kind" | "controllerId" | "deviceHash" | "ageAttested">): Player {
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

/** A new device joins the room. The Worker has already verified the guest token and rate limits. */
export function handleJoin(run: Run, input: Extract<EngineInput, { type: "join" }>): void {
  const { state } = run;
  if (state.status === "expired") reject("ROOM_EXPIRED", "This room has closed.");

  if (input.deviceHash !== null) {
    const existing = devicePlayers(state).find((player) => player.deviceHash === input.deviceHash);
    if (existing !== undefined) {
      reject("ALREADY_IN_ROOM", "This browser is already in the room.", { playerId: existing.id });
    }
  }
  if (state.isAdult && !input.ageAttested) {
    reject("AGE_ATTESTATION_REQUIRED", "This is an 18+ room. Please confirm you are an adult.");
  }
  if (state.status !== "lobby" && !state.settings.lateJoin) {
    reject("LATE_JOIN_DISABLED", "The game has started and the host turned off late joining.");
  }
  requireRoomForOneMore(run);

  const player = addPlayer(run, {
    nickname: cleanNickname(run, input.nickname),
    kind: "device",
    controllerId: null,
    deviceHash: input.deviceHash,
    ageAttested: input.ageAttested,
  });
  run.effects.push({ type: "joined", playerId: player.id });
  run.effects.push({ type: "notice", code: "player.joined", params: { playerId: player.id, nickname: player.nickname } });
}

/** Adds a virtual seat on a shared screen, controlled by the acting device. */
export function handleSeatAdd(run: Run, actor: Player, command: Cmd<"seat.add">): void {
  const { state } = run;
  if (state.mode === "remote") reject("NOT_ALLOWED", "This room does not use shared-screen seats.");
  if (state.mode === "local") requireHost(run, actor);
  if (state.status !== "lobby" && !state.settings.lateJoin) {
    reject("LATE_JOIN_DISABLED", "The game has started and the host turned off late joining.");
  }
  requireRoomForOneMore(run);

  const seat = addPlayer(run, {
    nickname: cleanNickname(run, command.nickname),
    kind: "local",
    controllerId: actor.id,
    deviceHash: null,
    ageAttested: actor.ageAttested,
  });
  run.effects.push({ type: "notice", code: "seat.added", params: { playerId: seat.id, nickname: seat.nickname } });
}

export function handleSeatRemove(run: Run, actor: Player, command: Cmd<"seat.remove">): void {
  const seat = requirePlayer(run.state, command.playerId);
  if (seat.kind !== "local") reject("NOT_ALLOWED", "Only shared-screen seats can be removed this way.");
  if (seat.controllerId !== actor.id && !isHost(run.state, actor.id)) {
    reject("NOT_ALLOWED", "Only the seat's device or the host can remove it.");
  }
  removePlayers(run, [seat.id], CLOSE_CODES.LEAVE);
}

export function handleKick(run: Run, actor: Player, command: Cmd<"player.kick">): void {
  requireHost(run, actor);
  const target = requirePlayer(run.state, command.playerId);
  if (target.id === actor.id) reject("NOT_ALLOWED", "Use leave to leave the room.");
  removePlayers(run, [target.id], CLOSE_CODES.KICKED);
}

export function handleLeave(run: Run, actor: Player): void {
  removePlayers(run, [actor.id], CLOSE_CODES.LEAVE);
}

export function handleTransfer(run: Run, actor: Player, command: Cmd<"host.transfer">): void {
  requireHost(run, actor);
  const target = requirePlayer(run.state, command.playerId);
  if (target.kind !== "device") reject("NOT_ALLOWED", "Only a person with a device can be host.");
  if (target.id === actor.id) reject("NOT_ALLOWED", "You are already the host.");
  if (!target.online) reject("NOT_ALLOWED", `${target.nickname} is offline.`);
  run.state.hostId = target.id;
  run.effects.push({ type: "notice", code: "host.changed", params: { playerId: target.id, nickname: target.nickname } });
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
    if (player.kind === "device") run.effects.push({ type: "disconnect", playerId: player.id, closeCode });
    const code =
      player.kind === "local" ? "seat.removed" : closeCode === CLOSE_CODES.KICKED ? "player.kicked" : "player.left";
    run.effects.push({ type: "notice", code, params: { playerId: player.id, nickname: player.nickname } });
  }
  onPlayersRemoved(run, removed);
}
