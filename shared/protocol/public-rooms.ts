import { DECK_IDS, QUESTION_SOURCE, type DeckId, type QuestionSource } from "../game/enums";

/*
 * The list of open rooms (ADR-033). Zod-free on purpose, so the browser can check the Worker's answer
 * without downloading the validation library (ADR-017).
 *
 * An entry says only what a stranger needs to decide whether to ask: who the host is, what the room
 * plays and how full it is. It never holds other players' nicknames, a token or anything private.
 */

/** A room drops off the list this long after the last update it sent (a lobby that goes quiet closes in 30 minutes anyway). */
export const LISTING_TTL_MS = 35 * 60_000;
/** The most rooms one answer carries. */
export const LISTING_MAX_ROOMS = 40;
/** How often the join page asks again while it is open and visible. */
export const LISTING_REFRESH_MS = 15_000;

export type PublicRoomEntry = {
  code: string;
  /** The host's nickname, shown because they asked for the room to be listed. */
  host: string;
  deck: DeckId;
  /** "Our own" when the host typed their questions, otherwise the deck. */
  source: QuestionSource;
  turns: number;
  players: number;
  maxPlayers: number;
  /** The host lets people in one by one. */
  approval: boolean;
  createdAt: number;
};

export type PublicRoomsResponse = { rooms: PublicRoomEntry[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

export function isPublicRoomEntry(value: unknown): value is PublicRoomEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.code === "string" &&
    typeof value.host === "string" &&
    (DECK_IDS as readonly unknown[]).includes(value.deck) &&
    (Object.values(QUESTION_SOURCE) as unknown[]).includes(value.source) &&
    isCount(value.turns) &&
    isCount(value.players) &&
    isCount(value.maxPlayers) &&
    typeof value.approval === "boolean" &&
    isCount(value.createdAt)
  );
}

export function isPublicRoomsResponse(value: unknown): value is PublicRoomsResponse {
  return isRecord(value) && Array.isArray(value.rooms) && value.rooms.every(isPublicRoomEntry);
}
