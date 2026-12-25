import { CUSTOM_QUESTION_MAX, CUSTOM_QUESTION_MAX_CHARS, CUSTOM_QUESTION_MIN_CHARS, QUESTION_REFUSAL } from "../../../shared/game/custom-questions";
import { PROMPT_TYPE } from "../../../shared/game/enums";
import { ERROR_CODE, ERROR_DETAIL, type ErrorCode } from "../../../shared/protocol/errors";
import { NOTICE_CODE, NOTICE_PARAM, type Notice } from "../../../shared/protocol/notices";
import { SETTING_LABEL } from "./settingsOptions";
import { COMMAND_OFFLINE, END_REASON, type EndReason } from "@/realtime/constants";

/** Plain-language messages for the codes the server sends. */

const text = (value: unknown, fallback: string): string => (typeof value === "string" && value.trim() !== "" ? value : fallback);

/** A short line for a notice, shown as a toast and read out by screen readers. */
export function describeNotice(notice: Notice): string {
  const name = text(notice.params?.[NOTICE_PARAM.NICKNAME], "Someone");
  switch (notice.code) {
    case NOTICE_CODE.PLAYER_JOINED:
      return `${name} joined.`;
    case NOTICE_CODE.PLAYER_LEFT:
      return `${name} left.`;
    case NOTICE_CODE.PLAYER_KICKED:
      return `${name} was removed by the host.`;
    case NOTICE_CODE.SEAT_ADDED:
      return `${name} was added.`;
    case NOTICE_CODE.SEAT_REMOVED:
      return `${name} was removed.`;
    case NOTICE_CODE.HOST_CHANGED:
      return `${name} is now the host.`;
    case NOTICE_CODE.HOST_NONE:
      return "The room has no host right now.";
    case NOTICE_CODE.GAME_STARTED:
      return "The game started.";
    case NOTICE_CODE.GAME_PAUSED:
      return "The game is paused.";
    case NOTICE_CODE.GAME_RESUMED:
      return "The game continues.";
    case NOTICE_CODE.GAME_ENDED:
      return "The game ended.";
    case NOTICE_CODE.GAME_RESTARTED:
      return "Back in the lobby.";
    case NOTICE_CODE.TURN_ABSENT:
      return `${name} was away, so their turn was skipped.`;
    case NOTICE_CODE.TURN_TIME_UP:
      return `Time is up for ${name}. The host decides what happens next.`;
    case NOTICE_CODE.ROOM_NOT_ENOUGH_PLAYERS:
      return "Not enough players to keep going.";
    case NOTICE_CODE.SETTINGS_CHANGED: {
      const fields = text(notice.params?.[NOTICE_PARAM.FIELDS], "")
        .split(",")
        .filter((field) => field !== "")
        .map((field) => SETTING_LABEL[field as keyof typeof SETTING_LABEL] ?? field);
      return fields.length > 0 ? `Host changed: ${fields.join(", ")}.` : "The host changed the settings.";
    }
    default:
      return "The room was updated.";
  }
}

function describeQuestionRefusal(reason: unknown): string {
  switch (reason) {
    case QUESTION_REFUSAL.TOO_SHORT:
      return `Write at least ${CUSTOM_QUESTION_MIN_CHARS} characters.`;
    case QUESTION_REFUSAL.TOO_LONG:
      return `Keep it under ${CUSTOM_QUESTION_MAX_CHARS} characters.`;
    case QUESTION_REFUSAL.TOO_MANY:
      return `A room can hold ${CUSTOM_QUESTION_MAX} questions. Remove one first.`;
    case QUESTION_REFUSAL.BLOCKED:
      return "That has a link or a blocked word. Change it and try again.";
    default:
      return "That question could not be added.";
  }
}

/** Says which kind of question the list still needs before the game can use it. */
function describeMissingQuestions(reason: unknown): string {
  const missing = typeof reason === "string" ? reason.split(",") : [];
  const both = missing.includes(PROMPT_TYPE.TRUTH) && missing.includes(PROMPT_TYPE.DARE);
  const what = both ? "at least one truth and one dare" : missing.includes(PROMPT_TYPE.TRUTH) ? "at least one truth" : "at least one dare";
  return `Add ${what} to your own questions first, or switch back to ready-made.`;
}

/** What a failed command means for a person. */
export function describeCommandError(code: ErrorCode | typeof COMMAND_OFFLINE, details?: Record<string, unknown>): string {
  switch (code) {
    case ERROR_CODE.NOT_ENOUGH_PLAYERS:
      return "You need at least 2 players to start.";
    case ERROR_CODE.NOT_HOST:
      return "Only the host can do that.";
    case ERROR_CODE.NOT_ALLOWED:
      return "That isn't allowed in this room.";
    case ERROR_CODE.ROOM_FULL:
      return "The room is full.";
    case ERROR_CODE.LATE_JOIN_DISABLED:
      return "The game has started and the host turned off late joining.";
    case ERROR_CODE.NICKNAME_INVALID:
      return "That name isn't allowed. Try another.";
    case ERROR_CODE.INVALID_PHASE:
      return details?.[ERROR_DETAIL.FIELDS] ? "That can't be changed during a turn." : "That can't be done right now.";
    case ERROR_CODE.INVALID_PAYLOAD:
      return "Those settings don't fit together. Try a different choice.";
    case ERROR_CODE.STALE_TURN:
      return "That turn has already moved on.";
    case ERROR_CODE.ANSWER_REFUSED:
      return "That answer can't be sent. Take out links or blocked words.";
    case ERROR_CODE.SKIP_LIMIT:
      return "You have used all your skips for this game.";
    case ERROR_CODE.PASS_LIMIT:
      return "You have used all your passes for this game.";
    case ERROR_CODE.RESPIN_LIMIT:
      return "No re-spins left this turn.";
    case ERROR_CODE.NO_PROMPTS:
      return "There are no prompts for these settings. Ask the host to change the deck or levels, or to add questions.";
    case ERROR_CODE.CARD_ON_HOLD:
      return "Someone is writing a question. Wait a moment.";
    case ERROR_CODE.ALREADY_ASKED:
      return "Someone else asked first. One question per turn.";
    case ERROR_CODE.QUESTION_REFUSED:
      return describeQuestionRefusal(details?.[ERROR_DETAIL.REASON]);
    case ERROR_CODE.CUSTOM_QUESTIONS_MISSING:
      return describeMissingQuestions(details?.[ERROR_DETAIL.REASON]);
    case ERROR_CODE.NO_ELIGIBLE_PLAYER:
      return "Nobody is available to pick right now.";
    case ERROR_CODE.RATE_LIMITED:
      return "Too fast. Wait a moment and try again.";
    case ERROR_CODE.SERVICE_DEGRADED:
      return "The server is busy. Try again in a moment.";
    case COMMAND_OFFLINE:
      return "You're offline. We'll keep trying to reconnect.";
    default:
      return "Something went wrong. Try again.";
  }
}

/** Why a join was refused (the server's error code, kept when the connection ended). */
export function describeRefusal(code: ErrorCode | null): string {
  switch (code) {
    case ERROR_CODE.ROOM_FULL:
      return "This room is full.";
    case ERROR_CODE.LATE_JOIN_DISABLED:
      return "The game has already started and the host turned off late joining.";
    case ERROR_CODE.AGE_ATTESTATION_REQUIRED:
      return "This is an 18+ room. Confirm you are an adult to join.";
    case ERROR_CODE.ALREADY_IN_ROOM:
      return "This browser already has a seat in this room. Open the room from the tab or device you joined with, or ask the host to remove that seat first.";
    case ERROR_CODE.NICKNAME_INVALID:
      return "That nickname isn't allowed. Go back and pick another.";
    case ERROR_CODE.ROOM_EXPIRED:
    case ERROR_CODE.ROOM_NOT_FOUND:
      return "This room has closed.";
    case ERROR_CODE.RATE_LIMITED:
      return "Lots of people are joining at once. Try again in a moment.";
    default:
      return "You couldn't join this room.";
  }
}

export type EndCopy = { title: string; body: string };

/** The screen shown when the connection ended for good. */
export function describeEnd(reason: EndReason, refusal: ErrorCode | null): EndCopy {
  switch (reason) {
    case END_REASON.KICKED:
      return { title: "You were removed from the room", body: "The host removed you. You can create your own room or join another one." };
    case END_REASON.DECLINED:
      return { title: "You weren't let in", body: "The host didn't add you, or didn't answer in time. Try another open room." };
    case END_REASON.GAME_ENDED:
      return { title: "The host ended the game", body: "Thanks for playing! The room is closed for everyone. Start a new one whenever you like." };
    case END_REASON.ROOM_CLOSED:
      return { title: "This room has closed", body: "Rooms close after a while without activity. Start a new one in a few taps." };
    case END_REASON.SEAT_GONE:
      return { title: "Your seat is gone", body: "The room no longer has your seat. You can join again with the code if the room is still open." };
    case END_REASON.REPLACED:
      return { title: "Opened somewhere else", body: "This seat is now in use on another device. You can use it here instead." };
    case END_REASON.OUTDATED:
      return { title: "Please reload the page", body: "The game was updated while this page was open. Reload to get the latest version." };
    case END_REASON.REFUSED:
      return { title: "You couldn't join", body: describeRefusal(refusal) };
    case END_REASON.UNREACHABLE:
      return { title: "Can't reach the game server", body: "Check your internet connection and try again." };
    default:
      return { title: "You left the room", body: "Come back any time with the room code." };
  }
}
