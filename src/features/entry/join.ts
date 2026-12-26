import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, isValidRoomCode, normalizeRoomCode } from "../../../shared/game/room-code";
import { ROOM_MODE, ROOM_STATUS } from "../../../shared/game/enums";
import type { RoomInfoResponse } from "../../../shared/protocol/rooms";
import { STORAGE_KEY } from "./constants";
import { readJson, removeKey, writeJson, type KeyValueStorage } from "./storage";
import { nicknameProblem } from "./wizard";

/** Keeps only characters a room code can contain, so pasting "k7m-2qx " or a whole sentence still works. */
export function cleanCodeInput(input: string): string {
  return Array.from(normalizeRoomCode(input))
    .filter((character) => ROOM_CODE_ALPHABET.includes(character))
    .slice(0, ROOM_CODE_LENGTH)
    .join("");
}

/** The room code in an invite link the phone app was opened with, or null when the link names no room. */
export function roomCodeFromLink(link: string): string | null {
  if (!/[?&]code=/.test(link)) return null;
  const code = extractRoomCode(link);
  return isValidRoomCode(code) ? code : null;
}

/** What a pasted link or code gives: a room code if there is one in it. Accepts a full invite link. */
export function extractRoomCode(input: string): string {
  const fromLink = /[?&]code=([A-Za-z0-9-]+)/.exec(input)?.[1];
  return cleanCodeInput(fromLink ?? input);
}

export const CODE_HELP = `A room code is ${ROOM_CODE_LENGTH} letters and numbers. It never has 0, 1, I, L or O.`;

export function codeProblem(code: string): string | null {
  return isValidRoomCode(code) ? null : CODE_HELP;
}

export type JoinForm = { nickname: string; ageAttested: boolean };

export const JOIN_AGE_MESSAGE = "Please confirm you are 18 or older to join this room.";

/** Why this person can't join yet, or null when the details are complete. */
export function joinProblem(info: Pick<RoomInfoResponse, "adultsOnly">, form: JoinForm): string | null {
  const nickname = nicknameProblem(form.nickname);
  if (nickname) return nickname;
  if (info.adultsOnly && !form.ageAttested) return JOIN_AGE_MESSAGE;
  return null;
}

/** What a visitor sees about a room before joining it. */
export type RoomAvailability = { canJoin: boolean; reason: string | null };

export function roomAvailability(info: RoomInfoResponse): RoomAvailability {
  if (info.status === ROOM_STATUS.EXPIRED) return { canJoin: false, reason: "That room has closed." };
  if (info.playerCount >= info.maxPlayers) return { canJoin: false, reason: "That room is full." };
  if (!info.joinable) return { canJoin: false, reason: "The game has started and the host has turned off late joining." };
  return { canJoin: true, reason: null };
}

export function describeMode(mode: RoomInfoResponse["mode"]): string {
  if (mode === ROOM_MODE.LOCAL) return "Local group (one shared screen)";
  if (mode === ROOM_MODE.REMOTE) return "Remote (everyone on their own device)";
  return "Mixed (shared screens and personal devices)";
}

/** What the join page hands to the room page, in this tab only. It is not a seat yet: the room page takes one. */
export type JoinIntent = { code: string; nickname: string; ageAttested: boolean };

export function saveJoinIntent(storage: KeyValueStorage | null, intent: JoinIntent): boolean {
  return writeJson(storage, STORAGE_KEY.JOIN_INTENT, intent);
}

/** Reads the intent for `code` without removing it (for showing "joining as ..."). */
export function peekJoinIntent(storage: KeyValueStorage | null, code: string): JoinIntent | null {
  const value = readJson(storage, STORAGE_KEY.JOIN_INTENT);
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const valid = record.code === code && typeof record.nickname === "string" && typeof record.ageAttested === "boolean";
  return valid ? { code, nickname: record.nickname as string, ageAttested: record.ageAttested as boolean } : null;
}

/** Reads and removes the intent for `code`, so a refresh does not replay it. */
export function takeJoinIntent(storage: KeyValueStorage | null, code: string): JoinIntent | null {
  const intent = peekJoinIntent(storage, code);
  if (intent) removeKey(storage, STORAGE_KEY.JOIN_INTENT);
  return intent;
}

/** Removes the stored intent once it has been used (or can never be). */
export function dropJoinIntent(storage: KeyValueStorage | null): void {
  removeKey(storage, STORAGE_KEY.JOIN_INTENT);
}
