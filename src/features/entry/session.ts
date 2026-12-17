import { isValidRoomCode } from "../../../shared/game/room-code";
import { STORAGE_KEY } from "./constants";
import { readJson, removeKey, writeJson, type KeyValueStorage } from "./storage";

/**
 * The seat this browser holds in a room. `token` is the secret that lets this browser come back after
 * a refresh or a dropped connection; the server only keeps its hash. It is stored per room code.
 */
export type RoomSession = {
  code: string;
  playerId: string;
  token: string;
  epoch: string;
  isHost: boolean;
};

const sessionKey = (code: string) => `${STORAGE_KEY.SESSION_PREFIX}${code}`;
const nonEmpty = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 200;

export function isRoomSession(value: unknown): value is RoomSession {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.code === "string" &&
    isValidRoomCode(record.code) &&
    nonEmpty(record.playerId) &&
    nonEmpty(record.token) &&
    nonEmpty(record.epoch) &&
    typeof record.isHost === "boolean"
  );
}

/** Remembers a seat and marks this room as the last one visited. Returns false if storage refused. */
export function saveSession(storage: KeyValueStorage | null, session: RoomSession): boolean {
  const saved = writeJson(storage, sessionKey(session.code), session);
  if (saved) writeJson(storage, STORAGE_KEY.LAST_ROOM, session.code);
  return saved;
}

export function loadSession(storage: KeyValueStorage | null, code: string): RoomSession | null {
  if (!isValidRoomCode(code)) return null;
  const value = readJson(storage, sessionKey(code));
  return isRoomSession(value) && value.code === code ? value : null;
}

export function clearSession(storage: KeyValueStorage | null, code: string): void {
  if (!isValidRoomCode(code)) return;
  removeKey(storage, sessionKey(code));
  if (readJson(storage, STORAGE_KEY.LAST_ROOM) === code) removeKey(storage, STORAGE_KEY.LAST_ROOM);
}

/** The most recent room this browser has a seat in, if its details are still stored. */
export function loadLastSession(storage: KeyValueStorage | null): RoomSession | null {
  const code = readJson(storage, STORAGE_KEY.LAST_ROOM);
  return typeof code === "string" ? loadSession(storage, code) : null;
}
