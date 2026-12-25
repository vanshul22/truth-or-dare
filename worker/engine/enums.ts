import type { ValueOf } from "@shared/game/enums";

/** Kinds of input the reducer accepts. */
export const INPUT_TYPE = {
  COMMAND: "command",
  JOIN: "join",
  PRESENCE: "presence",
  PHOTO: "photo",
  HOLD: "hold",
  TICK: "tick",
} as const;
export type InputType = ValueOf<typeof INPUT_TYPE>;

/** Kinds of effect the reducer asks its caller to perform. */
export const EFFECT_TYPE = {
  JOINED: "joined",
  /** An open room: someone asked to join and now waits for the host. */
  QUEUED: "queued",
  DISCONNECT: "disconnect",
  NOTICE: "notice",
  EXPIRED: "expired",
} as const;
export type EffectType = ValueOf<typeof EFFECT_TYPE>;

export { NOTICE_CODE, NOTICE_PARAM } from "@shared/protocol/notices";
export type { NoticeCode } from "@shared/protocol/notices";

export const DEADLINE_TYPE = {
  REVEAL: "reveal",
  HOST_GRACE: "hostGrace",
  ABSENT: "absent",
  PROMPT_TIME: "promptTime",
  /** A request to join an open room that the host has not answered. */
  REQUEST_EXPIRE: "requestExpire",
  EXPIRE: "expire",
} as const;
export type DeadlineType = ValueOf<typeof DEADLINE_TYPE>;
