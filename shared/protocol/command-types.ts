import type { ValueOf } from "../game/enums";

/** Every command a player can send. The values are the wire format. */
export const COMMAND_TYPE = {
  ROOM_UPDATE_SETTINGS: "room.updateSettings",
  SEAT_ADD: "seat.add",
  BOT_ADD: "bot.add",
  SEAT_REMOVE: "seat.remove",
  PLAYER_KICK: "player.kick",
  JOIN_APPROVE: "join.approve",
  JOIN_DECLINE: "join.decline",
  HOST_TRANSFER: "host.transfer",
  QUESTION_ADD: "question.add",
  QUESTION_REMOVE: "question.remove",
  PLAYER_SET_AVATAR: "player.setAvatar",
  PLAYER_REMOVE_PHOTO: "player.removePhoto",
  ROOM_LEAVE: "room.leave",
  GAME_START: "game.start",
  GAME_PAUSE: "game.pause",
  GAME_RESUME: "game.resume",
  GAME_END: "game.end",
  GAME_PLAY_AGAIN: "game.playAgain",
  TURN_SPIN: "turn.spin",
  TURN_RESPIN: "turn.respin",
  TURN_CHOOSE: "turn.choose",
  TURN_SKIP: "turn.skip",
  TURN_PASS: "turn.pass",
  TURN_DONE: "turn.done",
  TURN_ANSWER: "turn.answer",
  TURN_MARK_ABSENT: "turn.markAbsent",
  TURN_ASK: "turn.ask",
} as const;

export type CommandType = ValueOf<typeof COMMAND_TYPE>;

/** Commands that act on a specific turn and therefore carry a `turnId`. */
export const TURN_COMMAND_TYPES: readonly CommandType[] = [
  COMMAND_TYPE.TURN_SPIN,
  COMMAND_TYPE.TURN_RESPIN,
  COMMAND_TYPE.TURN_CHOOSE,
  COMMAND_TYPE.TURN_SKIP,
  COMMAND_TYPE.TURN_PASS,
  COMMAND_TYPE.TURN_DONE,
  COMMAND_TYPE.TURN_ANSWER,
  COMMAND_TYPE.TURN_MARK_ABSENT,
  COMMAND_TYPE.TURN_ASK,
];
