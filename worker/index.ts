import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from "@shared/game/room-code";
import { cryptoRng } from "@shared/game/rng";
import { ERROR_CODE, type ErrorCode, type ProtocolError } from "@shared/protocol/errors";
import { healthResponseSchema, SERVICE_NAME, type HealthResponse } from "@shared/protocol/health";
import { createRoomRequestSchema, type CreateRoomResponse } from "@shared/protocol/rooms";
import { PHOTO_MAX_BYTES } from "@shared/game/constants";
import type { PublicRoomsResponse } from "@shared/protocol/public-rooms";
import { ROOM_PATH_SUFFIX, ROUTE } from "@shared/protocol/routes";
import { PROTOCOL_VERSION } from "@shared/protocol/version";
import { EchoDO } from "./echo/EchoDO";
import {
  DEV_ECHO_OBJECT_NAME,
  ENV_FLAG,
  errorBody,
  HEADER,
  HEADER_VALUE,
  HTTP_ERROR,
  HTTP_METHOD,
  HTTP_STATUS,
  jsonResponse as json,
  BASE_HEADERS,
  UNKNOWN_CLIENT,
} from "./http";
import { isOriginAllowed, parseAllowedOrigins } from "./origin";
import { RoomDO } from "./room/RoomDO";
import { handleAdminStats } from "./stats/admin";
import { StatsDO } from "./stats/StatsDO";
import { DIRECTORY_OBJECT_NAME, DirectoryDO } from "./directory/DirectoryDO";
import { CONNECTIONS_PER_MINUTE, CREATE_ROOM_BODY_MAX_BYTES, CREATE_ROOMS_PER_MINUTE, LIST_ROOMS_PER_MINUTE, LOOKUPS_PER_MINUTE, PHOTOS_PER_MINUTE, ROOM_CODE_ATTEMPTS } from "./room/limits";
import { clientKey, SlidingWindow } from "./room/rateLimit";

export { DirectoryDO, EchoDO, RoomDO, StatsDO };

const ERROR_STATUS: Partial<Record<ErrorCode, number>> = {
  [ERROR_CODE.ROOM_NOT_FOUND]: HTTP_STATUS.NOT_FOUND,
  [ERROR_CODE.RATE_LIMITED]: HTTP_STATUS.TOO_MANY_REQUESTS,
  [ERROR_CODE.SERVICE_DEGRADED]: HTTP_STATUS.SERVICE_UNAVAILABLE,
  [ERROR_CODE.INTERNAL]: HTTP_STATUS.INTERNAL_ERROR,
};
const statusFor = (code: ErrorCode): number => ERROR_STATUS[code] ?? HTTP_STATUS.BAD_REQUEST;

function corsHeaders(origin: string | null, allowed: readonly string[]): Record<string, string> {
  if (origin !== null && isOriginAllowed(origin, allowed)) {
    return {
      [HEADER.ALLOW_ORIGIN]: origin,
      [HEADER.ALLOW_METHODS]: HEADER_VALUE.CORS_METHODS,
      [HEADER.ALLOW_HEADERS]: HEADER_VALUE.CORS_HEADERS,
      [HEADER.MAX_AGE]: HEADER_VALUE.CORS_MAX_AGE_SECONDS,
      [HEADER.VARY]: HEADER.ORIGIN,
    };
  }
  return { [HEADER.VARY]: HEADER.ORIGIN };
}

/**
 * Per-IP room-creation limiter. It lives in the memory of one Worker isolate, so it is a loose,
 * best-effort brake (the strict limits are inside each room). Bounded so it cannot grow forever.
 */
const creationLimiters = new Map<string, SlidingWindow>();
const listingLimiters = new Map<string, SlidingWindow>();
const connectionLimiters = new Map<string, SlidingWindow>();
const lookupLimiters = new Map<string, SlidingWindow>();
const photoLimiters = new Map<string, SlidingWindow>();
const MAX_TRACKED_CLIENTS = 2000;

function allowPerMinute(limiters: Map<string, SlidingWindow>, perMinute: number, client: string, now: number): boolean {
  const key = clientKey(client);
  let limiter = limiters.get(key);
  if (limiter === undefined) {
    // Forget the longest-tracked address only, so filling the table does not lift everyone else's limit.
    const oldest = limiters.size >= MAX_TRACKED_CLIENTS ? limiters.keys().next().value : undefined;
    if (oldest !== undefined) limiters.delete(oldest);
    limiter = new SlidingWindow(perMinute, 60_000);
    limiters.set(key, limiter);
  }
  return limiter.allow(now);
}

const mayCreateRoom = (client: string, now: number): boolean => allowPerMinute(creationLimiters, CREATE_ROOMS_PER_MINUTE, client, now);
const mayListRooms = (client: string, now: number): boolean => allowPerMinute(listingLimiters, LIST_ROOMS_PER_MINUTE, client, now);

const mayConnect = (client: string, now: number): boolean => allowPerMinute(connectionLimiters, CONNECTIONS_PER_MINUTE, client, now);

const mayLookUp = (client: string, now: number): boolean => allowPerMinute(lookupLimiters, LOOKUPS_PER_MINUTE, client, now);
const mayUsePhotos = (client: string, now: number): boolean => allowPerMinute(photoLimiters, PHOTOS_PER_MINUTE, client, now);

const clientAddress = (request: Request): string => request.headers.get(HEADER.CONNECTING_IP) ?? UNKNOWN_CLIENT;
const slowDown = (cors: Record<string, string>): Response => json(errorBody(ERROR_CODE.RATE_LIMITED, "Too many requests. Try again in a moment."), HTTP_STATUS.TOO_MANY_REQUESTS, cors);

/** The open rooms people can ask to join. Empty (not an error) while open rooms are switched off. */
async function listOpenRooms(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  const empty: PublicRoomsResponse = { rooms: [] };
  if (env.PUBLIC_ROOMS_ENABLED !== ENV_FLAG.ON) return json(empty, HTTP_STATUS.OK, cors);
  const client = request.headers.get(HEADER.CONNECTING_IP) ?? UNKNOWN_CLIENT;
  if (!mayListRooms(client, Date.now())) {
    return json(errorBody(ERROR_CODE.RATE_LIMITED, "Too many requests. Try again in a moment."), HTTP_STATUS.TOO_MANY_REQUESTS, cors);
  }
  try {
    const stub = env.DIRECTORY.get(env.DIRECTORY.idFromName(DIRECTORY_OBJECT_NAME));
    const body: PublicRoomsResponse = { rooms: await stub.list() };
    return json(body, HTTP_STATUS.OK, cors);
  } catch (error) {
    console.error("listOpenRooms: the list is unavailable", error);
    return json(errorBody(ERROR_CODE.SERVICE_DEGRADED, "The list of open rooms is unavailable right now."), HTTP_STATUS.SERVICE_UNAVAILABLE, cors);
  }
}

/** `/v1/rooms/:code`, `/v1/rooms/:code/ws` or `/v1/rooms/:code/photos/:playerId` -> its parts; null for anything else. */
function matchRoomPath(pathname: string): { code: string; suffix: string | null; id: string | null } | null {
  const prefix = `${ROUTE.ROOMS}/`;
  if (!pathname.startsWith(prefix)) return null;
  const parts = pathname.slice(prefix.length).split("/");
  if (parts.length > 3 || parts[0] === undefined || parts[0] === "") return null;
  return { code: parts[0], suffix: parts[1] ?? null, id: parts[2] ?? null };
}

const PLAYER_ID_PATTERN = /^[A-Za-z0-9_-]{6,32}$/;

/** A browser fetches photos with plain `<img>` tags, which send no Origin header; the player id is the secret. */
async function servePhoto(stub: DurableObjectStub<RoomDO>, playerId: string): Promise<Response> {
  const photo = PLAYER_ID_PATTERN.test(playerId) ? await stub.photo(playerId) : null;
  if (photo === null) return json(errorBody(HTTP_ERROR.NOT_FOUND, "No such photo."), HTTP_STATUS.NOT_FOUND);
  return new Response(photo.bytes, {
    status: HTTP_STATUS.OK,
    headers: {
      [HEADER.CONTENT_TYPE]: photo.mime,
      [HEADER.CONTENT_TYPE_OPTIONS]: HEADER_VALUE.NOSNIFF,
      [HEADER.CACHE_CONTROL]: HEADER_VALUE.CACHE_PHOTO,
      [HEADER.RESOURCE_POLICY]: HEADER_VALUE.CROSS_ORIGIN,
    },
  });
}

/** Reads a request body but gives up (null) as soon as it passes `limit` bytes, so an oversized upload is never held in memory. */
async function readCapped(request: Request, limit: number): Promise<ArrayBuffer | null> {
  if (request.body === null) return new ArrayBuffer(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

async function receivePhoto(request: Request, stub: DurableObjectStub<RoomDO>, playerId: string, cors: Record<string, string>): Promise<Response> {
  const authorization = request.headers.get(HEADER.AUTHORIZATION) ?? "";
  const actorId = request.headers.get(HEADER.PLAYER_ID) ?? "";
  if (!authorization.startsWith(HEADER_VALUE.BEARER_PREFIX) || !PLAYER_ID_PATTERN.test(actorId) || !PLAYER_ID_PATTERN.test(playerId)) {
    return json(errorBody(ERROR_CODE.NOT_ALLOWED, "Sign in to the room first."), HTTP_STATUS.FORBIDDEN, cors);
  }
  const declared = Number(request.headers.get(HEADER.CONTENT_LENGTH) ?? 0);
  if (declared > PHOTO_MAX_BYTES) {
    return json(errorBody(ERROR_CODE.INVALID_PAYLOAD, "The photo is too large."), HTTP_STATUS.PAYLOAD_TOO_LARGE, cors);
  }
  const bytes = await readCapped(request, PHOTO_MAX_BYTES);
  if (bytes === null) {
    return json(errorBody(ERROR_CODE.INVALID_PAYLOAD, "The photo is too large."), HTTP_STATUS.PAYLOAD_TOO_LARGE, cors);
  }
  const result = await stub.uploadPhoto({ actorId, token: authorization.slice(HEADER_VALUE.BEARER_PREFIX.length), playerId, bytes });
  if ("error" in result) {
    const error = result.error as ProtocolError;
    return json(errorBody(error.code, error.message, error.details), statusFor(error.code), cors);
  }
  return json({ rev: result.rev }, HTTP_STATUS.OK, cors);
}

async function createRoom(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  if (env.CREATE_ROOMS_ENABLED !== ENV_FLAG.ON) {
    return json(errorBody(ERROR_CODE.SERVICE_DEGRADED, "New rooms are paused right now."), HTTP_STATUS.SERVICE_UNAVAILABLE, cors);
  }
  const client = request.headers.get(HEADER.CONNECTING_IP) ?? UNKNOWN_CLIENT;
  if (!mayCreateRoom(client, Date.now())) {
    return json(errorBody(ERROR_CODE.RATE_LIMITED, "Too many rooms created. Try again in a minute."), HTTP_STATUS.TOO_MANY_REQUESTS, cors);
  }

  const declared = Number(request.headers.get(HEADER.CONTENT_LENGTH) ?? 0);
  const text = declared > CREATE_ROOM_BODY_MAX_BYTES ? null : await request.text();
  if (text === null || new TextEncoder().encode(text).byteLength > CREATE_ROOM_BODY_MAX_BYTES) {
    return json(errorBody(ERROR_CODE.INVALID_PAYLOAD, "Request is too large."), HTTP_STATUS.PAYLOAD_TOO_LARGE, cors);
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return json(errorBody(ERROR_CODE.INVALID_PAYLOAD, "Body is not valid JSON."), HTTP_STATUS.BAD_REQUEST, cors);
  }
  const parsed = createRoomRequestSchema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const message = issue ? `${issue.path.join(".") || "body"}: ${issue.message}` : "Invalid request.";
    return json(errorBody(ERROR_CODE.INVALID_PAYLOAD, message), HTTP_STATUS.BAD_REQUEST, cors);
  }
  const request_ = parsed.data;
  if (request_.isPublic === true && env.PUBLIC_ROOMS_ENABLED !== ENV_FLAG.ON) {
    return json(errorBody(ERROR_CODE.SERVICE_DEGRADED, "Open rooms are paused right now. You can still make a private room."), HTTP_STATUS.SERVICE_UNAVAILABLE, cors);
  }

  const rng = cryptoRng();
  for (let attempt = 0; attempt < ROOM_CODE_ATTEMPTS; attempt++) {
    const code = generateRoomCode(rng);
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    const result = await stub.init({
      code,
      mode: request_.mode,
      isAdult: request_.isAdult,
      isPublic: request_.isPublic === true,
      bot: request_.bot === true,
      nickname: request_.nickname,
      deviceId: request_.deviceId,
      ageAttested: request_.ageAttested,
      ...(request_.settings === undefined ? {} : { settings: request_.settings }),
    });
    if (result.ok) {
      const body: CreateRoomResponse = { code, playerId: result.playerId, token: result.token, epoch: result.epoch };
      return json(body, HTTP_STATUS.CREATED, cors);
    }
    if ("error" in result) {
      const error = result.error as ProtocolError;
      return json(errorBody(error.code, error.message, error.details), statusFor(error.code), cors);
    }
    // the code was already in use: try another
  }
  return json(errorBody(ERROR_CODE.SERVICE_DEGRADED, "Could not find a free room code. Please try again."), HTTP_STATUS.SERVICE_UNAVAILABLE, cors);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get(HEADER.ORIGIN);
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    const cors = corsHeaders(origin, allowedOrigins);

    // A browser request from an origin we don't know is refused outright.
    // Requests without an Origin header (curl, uptime checks) may reach the health route only.
    if (origin !== null && !isOriginAllowed(origin, allowedOrigins)) {
      return json(errorBody(HTTP_ERROR.ORIGIN_NOT_ALLOWED, "Origin is not allowed."), HTTP_STATUS.FORBIDDEN, cors);
    }

    if (request.method === HTTP_METHOD.OPTIONS) {
      return new Response(null, { status: HTTP_STATUS.NO_CONTENT, headers: { ...BASE_HEADERS, ...cors } });
    }

    if (url.pathname === ROUTE.HEALTH && request.method === HTTP_METHOD.GET) {
      const body: HealthResponse = healthResponseSchema.parse({
        ok: true,
        service: SERVICE_NAME,
        protocolVersion: PROTOCOL_VERSION,
      });
      return json(body, HTTP_STATUS.OK, cors);
    }

    if (url.pathname === ROUTE.ADMIN_STATS && request.method === HTTP_METHOD.GET) {
      return handleAdminStats(request, env, url, cors);
    }

    if (url.pathname === ROUTE.PUBLIC_ROOMS && request.method === HTTP_METHOD.GET) {
      if (origin === null) {
        return json(errorBody(HTTP_ERROR.ORIGIN_REQUIRED, "Requests must come from the website."), HTTP_STATUS.FORBIDDEN, cors);
      }
      return listOpenRooms(request, env, cors);
    }

    // Everything below needs a browser origin, so scripts and crawlers cannot create or probe rooms.
    if (url.pathname === ROUTE.ROOMS && request.method === HTTP_METHOD.POST) {
      if (origin === null) {
        return json(errorBody(HTTP_ERROR.ORIGIN_REQUIRED, "Requests must come from the website."), HTTP_STATUS.FORBIDDEN, cors);
      }
      return createRoom(request, env, cors);
    }

    const room = matchRoomPath(url.pathname);
    // Photos: GET is open to `<img>` tags (no Origin), PUT is a browser request from the website.
    if (room !== null && room.suffix === ROOM_PATH_SUFFIX.PHOTOS && room.id !== null) {
      if (!mayUsePhotos(clientAddress(request), Date.now())) return slowDown(cors);
      const code = normalizeRoomCode(room.code);
      if (!isValidRoomCode(code)) return json(errorBody(ERROR_CODE.ROOM_NOT_FOUND, "No such room."), HTTP_STATUS.NOT_FOUND, cors);
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      if (request.method === HTTP_METHOD.GET) return servePhoto(stub, room.id);
      if (request.method === HTTP_METHOD.PUT) {
        if (origin === null) {
          return json(errorBody(HTTP_ERROR.ORIGIN_REQUIRED, "Requests must come from the website."), HTTP_STATUS.FORBIDDEN, cors);
        }
        return receivePhoto(request, stub, room.id, cors);
      }
    }
    if (room !== null && room.suffix !== ROOM_PATH_SUFFIX.PHOTOS && request.method === HTTP_METHOD.GET) {
      if (origin === null) {
        return json(errorBody(HTTP_ERROR.ORIGIN_REQUIRED, "Requests must come from the website."), HTTP_STATUS.FORBIDDEN, cors);
      }
      // Looking a room up is how a code would be guessed, so it is counted before anything is read.
      if (room.suffix === null && !mayLookUp(clientAddress(request), Date.now())) return slowDown(cors);
      const code = normalizeRoomCode(room.code);
      if (!isValidRoomCode(code)) {
        return json(errorBody(ERROR_CODE.ROOM_NOT_FOUND, "No such room."), HTTP_STATUS.NOT_FOUND, cors);
      }
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      if (room.suffix === null) {
        const info = await stub.info();
        return info === null
          ? json(errorBody(ERROR_CODE.ROOM_NOT_FOUND, "No such room."), HTTP_STATUS.NOT_FOUND, cors)
          : json(info, HTTP_STATUS.OK, cors);
      }
      if (room.suffix === ROOM_PATH_SUFFIX.WS) {
        if (request.headers.get(HEADER.UPGRADE)?.toLowerCase() !== HEADER_VALUE.WEBSOCKET) {
          return json(errorBody(HTTP_ERROR.UPGRADE_REQUIRED, "Expected a WebSocket upgrade."), HTTP_STATUS.UPGRADE_REQUIRED, cors);
        }
        if (!mayConnect(request.headers.get(HEADER.CONNECTING_IP) ?? UNKNOWN_CLIENT, Date.now())) {
          return json(errorBody(ERROR_CODE.RATE_LIMITED, "Too many connections. Try again in a moment."), HTTP_STATUS.TOO_MANY_REQUESTS, cors);
        }
        return stub.fetch(request);
      }
    }

    if (url.pathname === ROUTE.DEV_ECHO && env.ENABLE_DEV_ROUTES === ENV_FLAG.ON) {
      if (request.headers.get(HEADER.UPGRADE)?.toLowerCase() !== HEADER_VALUE.WEBSOCKET) {
        return json(errorBody(HTTP_ERROR.UPGRADE_REQUIRED, "Expected a WebSocket upgrade."), HTTP_STATUS.UPGRADE_REQUIRED, cors);
      }
      if (origin === null) {
        return json(
          errorBody(HTTP_ERROR.ORIGIN_REQUIRED, "WebSocket clients must send an Origin header."),
          HTTP_STATUS.FORBIDDEN,
          cors,
        );
      }
      const stub = env.ECHO.get(env.ECHO.idFromName(DEV_ECHO_OBJECT_NAME));
      return stub.fetch(request);
    }

    return json(errorBody(HTTP_ERROR.NOT_FOUND, "No such route."), HTTP_STATUS.NOT_FOUND, cors);
  },
} satisfies ExportedHandler<Env>;
