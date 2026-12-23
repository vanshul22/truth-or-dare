import { ROOM_MODE, ROOM_STATUS } from "../../../shared/game/enums";
import { isValidRoomCode } from "../../../shared/game/room-code";
import { ERROR_CODE, type ErrorCode } from "../../../shared/protocol/errors";
import type { CreateRoomRequest, CreateRoomResponse, RoomInfoResponse } from "../../../shared/protocol/rooms";
import { isPublicRoomsResponse, type PublicRoomsResponse } from "../../../shared/protocol/public-rooms";
import { ROUTE, roomInfoPath } from "../../../shared/protocol/routes";

/** How a request to the realtime server can fail. */
export const API_FAILURE = { NETWORK: "network", TIMEOUT: "timeout", SERVER: "server" } as const;

export type ApiFailure =
  | { kind: typeof API_FAILURE.NETWORK }
  | { kind: typeof API_FAILURE.TIMEOUT }
  | { kind: typeof API_FAILURE.SERVER; status: number; code: ErrorCode | null; message: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

const REQUEST_TIMEOUT_MS = 10_000;
const JSON_HEADERS = { "Content-Type": "application/json" } as const;
const HTTP_METHOD = { GET: "GET", POST: "POST" } as const;

const KNOWN_CODES: ReadonlySet<string> = new Set(Object.values(ERROR_CODE));

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isString = (value: unknown): value is string => typeof value === "string";

function isCreateRoomResponse(value: unknown): value is CreateRoomResponse {
  return isRecord(value) && isString(value.code) && isValidRoomCode(value.code) && isString(value.playerId) && isString(value.token) && isString(value.epoch);
}

const MODES: readonly string[] = Object.values(ROOM_MODE);
const STATUSES: readonly string[] = Object.values(ROOM_STATUS);

function isRoomInfo(value: unknown): value is RoomInfoResponse {
  return (
    isRecord(value) &&
    isString(value.code) &&
    isValidRoomCode(value.code) &&
    isString(value.mode) &&
    MODES.includes(value.mode) &&
    typeof value.isAdult === "boolean" &&
    // The three open-room fields are newer than the rest; a server that has not got them yet means "not an open room".
    (value.isPublic === undefined || typeof value.isPublic === "boolean") &&
    (value.adultsOnly === undefined || typeof value.adultsOnly === "boolean") &&
    (value.needsApproval === undefined || typeof value.needsApproval === "boolean") &&
    isString(value.status) &&
    STATUSES.includes(value.status) &&
    typeof value.playerCount === "number" &&
    typeof value.maxPlayers === "number" &&
    typeof value.joinable === "boolean"
  );
}

/** Fills in what an older server leaves out, so the rest of the page can rely on every field. */
function withOpenRoomFields(info: RoomInfoResponse): RoomInfoResponse {
  return { ...info, isPublic: info.isPublic === true, adultsOnly: info.adultsOnly ?? info.isAdult, needsApproval: info.needsApproval === true };
}

/** Reads the error the Worker sends: `{ error: { code, message } }`. Anything else becomes a generic failure. */
function readServerFailure(status: number, body: unknown): ApiFailure {
  const error = isRecord(body) && isRecord(body.error) ? body.error : null;
  const code = error && isString(error.code) && KNOWN_CODES.has(error.code) ? (error.code as ErrorCode) : null;
  const message = error && isString(error.message) ? error.message : "";
  return { kind: API_FAILURE.SERVER, status, code, message };
}

export type RoomsApi = {
  createRoom(request: CreateRoomRequest): Promise<ApiResult<CreateRoomResponse>>;
  roomInfo(code: string): Promise<ApiResult<RoomInfoResponse>>;
  /** The open rooms people can ask to join. */
  openRooms(): Promise<ApiResult<PublicRoomsResponse>>;
};

/** The two HTTP calls the entry flows make. `fetchFn` is injected so tests need no network. */
export function createRoomsApi(baseUrl: string, fetchFn: typeof fetch = (...args) => fetch(...args)): RoomsApi {
  async function call<T>(path: string, init: RequestInit, accept: (value: unknown) => value is T): Promise<ApiResult<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchFn(`${baseUrl}${path}`, { ...init, signal: controller.signal });
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      if (!response.ok) return { ok: false, failure: readServerFailure(response.status, body) };
      if (!accept(body)) return { ok: false, failure: readServerFailure(response.status, undefined) };
      return { ok: true, data: body };
    } catch {
      return { ok: false, failure: { kind: controller.signal.aborted ? API_FAILURE.TIMEOUT : API_FAILURE.NETWORK } };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    createRoom: (request) => call(ROUTE.ROOMS, { method: HTTP_METHOD.POST, headers: JSON_HEADERS, body: JSON.stringify(request) }, isCreateRoomResponse),
    roomInfo: async (code) => {
      const result = await call(roomInfoPath(code), { method: HTTP_METHOD.GET }, isRoomInfo);
      return result.ok ? { ok: true, data: withOpenRoomFields(result.data) } : result;
    },
    openRooms: () => call(ROUTE.PUBLIC_ROOMS, { method: HTTP_METHOD.GET }, isPublicRoomsResponse),
  };
}

const FRIENDLY: Partial<Record<ErrorCode, string>> = {
  [ERROR_CODE.ROOM_NOT_FOUND]: "We couldn't find that room. Check the code and try again.",
  [ERROR_CODE.ROOM_EXPIRED]: "That room has closed. Ask the host to start a new one.",
  [ERROR_CODE.ROOM_FULL]: "That room is full.",
  [ERROR_CODE.LATE_JOIN_DISABLED]: "The game has already started and the host has turned off late joining.",
  [ERROR_CODE.AGE_ATTESTATION_REQUIRED]: "Please confirm you are 18 or older to continue.",
  [ERROR_CODE.NICKNAME_INVALID]: "That nickname isn't allowed. Please pick another.",
  [ERROR_CODE.RATE_LIMITED]: "You're going a little fast. Wait a few seconds and try again.",
  [ERROR_CODE.SERVICE_DEGRADED]: "The game server is busy right now. Please try again in a moment.",
  [ERROR_CODE.INVALID_PAYLOAD]: "Something about those choices wasn't accepted. Please check them and try again.",
  [ERROR_CODE.PROTOCOL_OUTDATED]: "This page is out of date. Please reload it.",
  [ERROR_CODE.JOIN_DECLINED]: "The host didn't let you into that room.",
};

const GENERIC_FAILURE = "Something went wrong. Please try again.";

/** Plain-language text for a failure, safe to show to anyone. Server messages are never shown as-is. */
export function describeFailure(failure: ApiFailure): string {
  if (failure.kind === API_FAILURE.NETWORK) return "We couldn't reach the game server. Check your connection and try again.";
  if (failure.kind === API_FAILURE.TIMEOUT) return "The game server took too long to answer. Please try again.";
  return (failure.code !== null ? FRIENDLY[failure.code] : undefined) ?? GENERIC_FAILURE;
}

/** True when trying again later might work (so the UI can offer a retry rather than an edit). */
export function isRetryable(failure: ApiFailure): boolean {
  if (failure.kind !== API_FAILURE.SERVER) return true;
  return failure.code === ERROR_CODE.SERVICE_DEGRADED || failure.code === ERROR_CODE.RATE_LIMITED || failure.code === null;
}
