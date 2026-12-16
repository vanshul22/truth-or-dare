import type { ValueOf } from "@shared/game/enums";

/** Kinds of input the reducer accepts. */
export const INPUT_TYPE = {
  COMMAND: "command",
  JOIN: "join",
  PRESENCE: "presence",
  TICK: "tick",
} as const;
export type InputType = ValueOf<typeof INPUT_TYPE>;

/** Kinds of effect the reducer asks its caller to perform. */
export const EFFECT_TYPE = {
  JOINED: "joined",
  DISCONNECT: "disconnect",
  NOTICE: "notice",
  EXPIRED: "expired",
} as const;
export type EffectType = ValueOf<typeof EFFECT_TYPE>;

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

export const DEADLINE_TYPE = {
  REVEAL: "reveal",
  HOST_GRACE: "hostGrace",
  ABSENT: "absent",
  EXPIRE: "expire",
} as const;
export type DeadlineType = ValueOf<typeof DEADLINE_TYPE>;
