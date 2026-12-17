import { STORAGE_KIND } from "./constants";
import { getDeviceId } from "./device";
import { clearSession, loadLastSession, loadSession, saveSession, type RoomSession } from "./session";
import { browserStorage, type KeyValueStorage } from "./storage";

/*
 * The thin glue between the plain modules and this browser. Everything here works when storage is
 * blocked: seats then live in memory for the visit (a refresh loses them, which is the best a
 * browser with no storage can offer), and the device id is made once and kept.
 */

const memorySeats = new Map<string, RoomSession>();
let visitDeviceId: string | null = null;

export const localStore = (): KeyValueStorage | null => browserStorage(STORAGE_KIND.LOCAL);
export const tabStore = (): KeyValueStorage | null => browserStorage(STORAGE_KIND.SESSION);

/** The id for this browser, stable for the whole visit even when storage is blocked. */
export function currentDeviceId(): string {
  visitDeviceId ??= getDeviceId(localStore());
  return visitDeviceId;
}

/** Remembers the seat. Returns false when only memory could keep it. */
export function rememberSeat(session: RoomSession): boolean {
  memorySeats.set(session.code, session);
  return saveSession(localStore(), session);
}

export function recallSeat(code: string): RoomSession | null {
  return loadSession(localStore(), code) ?? memorySeats.get(code) ?? null;
}

export function lastSeat(): RoomSession | null {
  return loadLastSession(localStore());
}

export function forgetSeat(code: string): void {
  memorySeats.delete(code);
  clearSession(localStore(), code);
}

/** For tests: forget everything held in memory. */
export function resetBrowserMemory(): void {
  memorySeats.clear();
  visitDeviceId = null;
}
