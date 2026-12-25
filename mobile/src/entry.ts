import { ENTRY_KIND, type Entry } from "../../src/realtime/roomClient";
import { loadSession, type RoomSession } from "../../src/features/entry/session";
import { storage } from "./platform/storage";

/** How this phone goes into a room: with the seat it already holds, or as someone new. */
export type Visit = { code: string; entry: Entry; session: RoomSession | null };

export function resume(code: string): Visit | null {
  const seat = loadSession(storage, code);
  return seat ? { code, entry: { kind: ENTRY_KIND.RESUME, playerId: seat.playerId, token: seat.token }, session: seat } : null;
}
