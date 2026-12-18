import type { ValueOf } from "../game/enums";

/** Short, human-meaningful events broadcast with the next snapshot (the UI maps them to copy). */
export const NOTICE_CODE = {
  SETTINGS_CHANGED: "settings.changed",
  PLAYER_JOINED: "player.joined",
  PLAYER_LEFT: "player.left",
  PLAYER_KICKED: "player.kicked",
  SEAT_ADDED: "seat.added",
  SEAT_REMOVED: "seat.removed",
  HOST_CHANGED: "host.changed",
  HOST_NONE: "host.none",
  GAME_STARTED: "game.started",
  GAME_PAUSED: "game.paused",
  GAME_RESUMED: "game.resumed",
  GAME_ENDED: "game.ended",
  GAME_RESTARTED: "game.restarted",
  TURN_ABSENT: "turn.absent",
  TURN_TIME_UP: "turn.timeUp",
  ROOM_NOT_ENOUGH_PLAYERS: "room.notEnoughPlayers",
} as const;
export type NoticeCode = ValueOf<typeof NOTICE_CODE>;

/** Keys used in a notice's `params`. */
export const NOTICE_PARAM = {
  PLAYER_ID: "playerId",
  NICKNAME: "nickname",
  REASON: "reason",
  FIELDS: "fields",
} as const;

export type NoticeParams = Partial<Record<ValueOf<typeof NOTICE_PARAM>, string | number | boolean>>;
export type Notice = { code: NoticeCode; params?: NoticeParams };
