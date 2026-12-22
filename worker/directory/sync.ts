import { HARD_MAX_PLAYERS } from "@shared/game/constants";
import { ROOM_STATUS } from "@shared/game/enums";
import type { PublicRoomEntry } from "@shared/protocol/public-rooms";
import { needsApproval } from "../engine/membership";
import type { RoomState } from "../engine/types";
import { ENV_FLAG } from "../http";
import { DIRECTORY_OBJECT_NAME } from "./DirectoryDO";

/**
 * What the list should say about this room right now, or null when it should not be listed: only an open
 * room that is still gathering (lobby), has a seat free and has its host connected. A room that has started
 * can still be joined with its code, but strangers are no longer invited in.
 */
export function listingFor(state: RoomState): PublicRoomEntry | null {
  if (!state.isPublic || state.status !== ROOM_STATUS.LOBBY) return null;
  const maxPlayers = Math.min(state.settings.maxPlayers, HARD_MAX_PLAYERS);
  if (state.players.length >= maxPlayers) return null;
  const host = state.players.find((player) => player.id === state.hostId);
  if (host === undefined || !host.online) return null;
  return {
    code: state.code,
    host: host.nickname,
    deck: state.settings.deck,
    source: state.settings.questionSource,
    turns: state.settings.totalTurns,
    players: state.players.length,
    maxPlayers,
    approval: needsApproval(state),
    createdAt: state.createdAt,
  };
}

/** Tells the list about a room (or removes it). Best effort and after the response: the list never slows or breaks a game. */
export function updateListing(env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }, code: string, entry: PublicRoomEntry | null): void {
  if (env.PUBLIC_ROOMS_ENABLED !== ENV_FLAG.ON) return;
  try {
    const stub = env.DIRECTORY.get(env.DIRECTORY.idFromName(DIRECTORY_OBJECT_NAME));
    ctx.waitUntil(Promise.resolve(entry === null ? stub.remove(code) : stub.publish(entry)).catch(() => undefined));
  } catch {
    // the list is best effort
  }
}
