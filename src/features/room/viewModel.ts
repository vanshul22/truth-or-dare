import { MIN_PLAYERS } from "../../../shared/game/constants";
import { DECKS } from "../../../shared/game/decks";
import { PLAYER_KIND, ROOM_MODE, ROOM_STATUS, SETTINGS_PHASE, TURN_PHASE, type SettingsPhase } from "../../../shared/game/enums";
import type { PublicPlayer, RoomSnapshot } from "../../../shared/protocol/snapshot";

/** Pure helpers that turn a room snapshot into what the lobby screens show. */

export const settingsPhaseOf = (room: RoomSnapshot): SettingsPhase => {
  if (room.status === ROOM_STATUS.LOBBY) return SETTINGS_PHASE.LOBBY;
  if (room.status === ROOM_STATUS.PAUSED) return SETTINGS_PHASE.PAUSED;
  if (room.status === ROOM_STATUS.PLAYING && room.turn?.phase === TURN_PHASE.AWAITING_SPIN) return SETTINGS_PHASE.AWAITING_SPIN;
  return SETTINGS_PHASE.LOCKED;
};

export const findPlayer = (room: RoomSnapshot, playerId: string | null): PublicPlayer | null =>
  playerId === null ? null : (room.players.find((player) => player.id === playerId) ?? null);

/** The oath is taken once, at the very start of a game: the first turn, before anyone has spun. */
export const isGameStart = (room: RoomSnapshot): boolean =>
  room.status === ROOM_STATUS.PLAYING && room.turn?.id === 1 && room.turn.phase === TURN_PHASE.AWAITING_SPIN;

export const isHostPlayer = (room: RoomSnapshot, playerId: string | null): boolean => playerId !== null && room.hostId === playerId;

/** The order people sit in: by seat number, which never changes while they are in the room. */
export const bySeat = (players: readonly PublicPlayer[]): PublicPlayer[] => [...players].sort((a, b) => a.seat - b.seat);

export const initialOf = (nickname: string): string => Array.from(nickname.trim())[0]?.toUpperCase() ?? "?";

/** Sixteen player colours spread around the colour wheel (the server hands out 0..15). */
export const playerHue = (color: number): number => Math.round((((color % 16) + 16) % 16) * 22.5 + 8) % 360;

/** Why the host cannot start yet, or `null` when they can. */
export function startBlocker(room: RoomSnapshot): string | null {
  if (room.status !== ROOM_STATUS.LOBBY) return "The game has already started.";
  if (room.players.length < MIN_PLAYERS) {
    const missing = MIN_PLAYERS - room.players.length;
    return room.mode === ROOM_MODE.REMOTE
      ? `Waiting for ${missing} more ${missing === 1 ? "player" : "players"}. Share the invite link.`
      : `Add ${missing} more ${missing === 1 ? "seat" : "seats"} to start.`;
  }
  return null;
}

/** Local seats can be added by the host of a local room, and by anyone in a mixed room. */
export function canAddSeats(room: RoomSnapshot, playerId: string | null): boolean {
  if (room.mode === ROOM_MODE.REMOTE) return false;
  if (room.mode === ROOM_MODE.LOCAL) return isHostPlayer(room, playerId);
  return playerId !== null;
}

export const seatsLeft = (room: RoomSnapshot): number => Math.max(0, room.settings.maxPlayers - room.players.length);

export const PLAYER_ACTION = { KICK: "kick", REMOVE_SEAT: "removeSeat", MAKE_HOST: "makeHost", REMOVE_PHOTO: "removePhoto" } as const;
export type PlayerAction = (typeof PLAYER_ACTION)[keyof typeof PLAYER_ACTION];

/** What the viewer may do to another player (the server checks again). */
export function actionsFor(room: RoomSnapshot, viewerId: string | null, target: PublicPlayer): PlayerAction[] {
  if (viewerId === null || target.id === viewerId) return [];
  const viewerIsHost = isHostPlayer(room, viewerId);
  const actions: PlayerAction[] = [];
  // The host can take down anyone's photo (the room does not check photos automatically).
  const canClearPhoto = target.photoRev > 0 && viewerIsHost;
  if (target.kind === PLAYER_KIND.LOCAL) {
    if (canClearPhoto) actions.push(PLAYER_ACTION.REMOVE_PHOTO);
    if (viewerIsHost || target.controllerId === viewerId) actions.push(PLAYER_ACTION.REMOVE_SEAT);
    return actions;
  }
  if (viewerIsHost) {
    if (target.online) actions.push(PLAYER_ACTION.MAKE_HOST);
    if (canClearPhoto) actions.push(PLAYER_ACTION.REMOVE_PHOTO);
    actions.push(PLAYER_ACTION.KICK);
  }
  return actions;
}

export const deckLabel = (room: RoomSnapshot): string => DECKS[room.settings.deck].label;
