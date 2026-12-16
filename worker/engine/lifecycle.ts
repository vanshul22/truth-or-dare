import {
  ABSENT_AFTER_MS,
  EXPIRY_AFTER_ENDED_MS,
  EXPIRY_IDLE_MS,
  EXPIRY_NO_SOCKETS_MS,
  HOST_GRACE_MS,
  MIN_PLAYERS,
} from "@shared/game/constants";
import { devicePlayers, getPlayer, isOnline, offlineSinceOf } from "./state";
import { resolveTurn } from "./turns";
import type { Player, RoomState, Run } from "./types";

/**
 * Presence, host promotion, absent players and room expiry.
 *
 * Host rules (PROJECT.md §10):
 * - a disconnected host keeps the role for a 30 s grace period, then the earliest-joined
 *   connected device player takes over;
 * - if nobody is connected the room pauses and the first device player to return becomes host;
 * - an old host who returns later is a normal player;
 * - in Local mode the game pauses the moment the host disconnects.
 */

function candidatesForHost(state: RoomState): Player[] {
  return devicePlayers(state)
    .filter((player) => player.online)
    .sort((a, b) => a.joinedAt - b.joinedAt || a.seat - b.seat);
}

/** Gives the host role to the best connected candidate, or to nobody (pausing a running game). */
export function promoteHost(run: Run): void {
  const { state } = run;
  const next = candidatesForHost(state)[0];
  const previous = state.hostId;

  if (next === undefined) {
    if (previous !== null) {
      state.hostId = null;
      run.effects.push({ type: "notice", code: "host.none" });
    }
    if (state.status === "playing") {
      state.status = "paused";
      run.effects.push({ type: "notice", code: "game.paused", params: { reason: "noHost" } });
    }
    return;
  }

  if (next.id !== previous) {
    state.hostId = next.id;
    run.effects.push({ type: "notice", code: "host.changed", params: { playerId: next.id, nickname: next.nickname } });
  }
  if (state.turn !== null && state.turn.spinnerId === null) state.turn.spinnerId = state.hostId;
}

export function expire(run: Run): void {
  if (run.state.status === "expired") return;
  run.state.status = "expired";
  run.effects.push({ type: "expired" });
}

/** Re-establishes the room's invariants after any input. Idempotent. */
export function normalize(run: Run): void {
  const { state, ctx } = run;
  if (state.status === "expired") return;

  if (state.players.length === 0) {
    expire(run);
    return;
  }

  if (state.hostId !== null && getPlayer(state, state.hostId) === undefined) state.hostId = null;
  if (state.hostId === null) promoteHost(run);

  const host = state.hostId === null ? undefined : getPlayer(state, state.hostId);
  state.hostOfflineSince = host !== undefined && !host.online ? (state.hostOfflineSince ?? ctx.now) : null;

  const anyConnected = devicePlayers(state).some((player) => player.online);
  state.allOfflineSince = anyConnected ? null : (state.allOfflineSince ?? ctx.now);

  if (state.status === "playing" && state.players.length < MIN_PLAYERS) {
    state.status = "paused";
    run.effects.push({ type: "notice", code: "room.notEnoughPlayers" });
  }
}

/** A socket opened (`online`) or closed for a player. */
export function handlePresence(run: Run, playerId: string, online: boolean): void {
  const { state, ctx } = run;
  const player = getPlayer(state, playerId);
  if (player === undefined || player.kind !== "device" || player.online === online) return;

  player.online = online;
  player.offlineSince = online ? null : ctx.now;

  if (!online && player.id === state.hostId && state.mode === "local" && state.status === "playing") {
    state.status = "paused";
    run.effects.push({ type: "notice", code: "game.paused", params: { reason: "hostOffline" } });
  }
}

/** When the room will be closed if nothing else happens. */
export function expiryAt(state: RoomState): number {
  let at = state.hardExpiresAt;
  if (state.status === "ended" && state.endedAt !== null) at = Math.min(at, state.endedAt + EXPIRY_AFTER_ENDED_MS);
  if (state.status === "lobby" || state.status === "paused") at = Math.min(at, state.lastActivityAt + EXPIRY_IDLE_MS);
  if (state.allOfflineSince !== null) at = Math.min(at, state.allOfflineSince + EXPIRY_NO_SOCKETS_MS);
  return at;
}

export type DeadlineType = "reveal" | "hostGrace" | "absent" | "expire";
export type Deadline = { type: DeadlineType; at: number; playerId?: string };

/** Every moment at which the room needs a `tick`. The Durable Object arms its single alarm for the earliest one. */
export function deadlines(state: RoomState): Deadline[] {
  if (state.status === "expired") return [];
  const list: Deadline[] = [{ type: "expire", at: expiryAt(state) }];

  const turn = state.turn;
  if (turn?.phase === "spinning" && turn.spin !== null) list.push({ type: "reveal", at: turn.spin.revealAt });

  if (state.hostId !== null && state.hostOfflineSince !== null) {
    list.push({ type: "hostGrace", at: state.hostOfflineSince + HOST_GRACE_MS, playerId: state.hostId });
  }

  if (state.status === "playing" && turn?.targetId) {
    const target = getPlayer(state, turn.targetId);
    const since = target === undefined ? null : offlineSinceOf(state, target);
    if (target !== undefined && since !== null) {
      list.push({ type: "absent", at: since + ABSENT_AFTER_MS, playerId: target.id });
    }
  }
  return list;
}

/** Time of the earliest deadline, or null when the room is closed. */
export function nextDeadline(state: RoomState): number | null {
  const all = deadlines(state);
  return all.length === 0 ? null : Math.min(...all.map((deadline) => deadline.at));
}

/** Processes every deadline that is due. Safe to call at any time (does nothing when nothing is due). */
export function handleTick(run: Run): void {
  const { state, ctx } = run;
  if (state.status === "expired") return;

  if (state.hostId !== null && state.hostOfflineSince !== null && ctx.now >= state.hostOfflineSince + HOST_GRACE_MS) {
    promoteHost(run);
  }

  const turn = state.turn;
  if (state.status === "playing" && turn?.targetId) {
    const target = getPlayer(state, turn.targetId);
    const since = target === undefined ? null : offlineSinceOf(state, target);
    if (target !== undefined && since !== null && ctx.now >= since + ABSENT_AFTER_MS) {
      run.effects.push({ type: "notice", code: "turn.absent", params: { playerId: target.id, nickname: target.nickname } });
      resolveTurn(run, "absent");
    }
  }

  if (ctx.now >= expiryAt(state)) expire(run);
}

/** After a pause, offline players get a fresh absence timer so the pause is not held against them. */
export function restartAbsenceTimers(run: Run): void {
  for (const player of run.state.players) {
    if (player.kind === "device" && !isOnline(run.state, player)) player.offlineSince = run.ctx.now;
  }
  if (run.state.hostId !== null) {
    const host = getPlayer(run.state, run.state.hostId);
    if (host !== undefined && !host.online) run.state.hostOfflineSince = run.ctx.now;
  }
}
