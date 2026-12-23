import { DECK_IDS, QUESTION_SOURCE } from "../../../shared/game/enums";
import { ROUTE } from "../../../shared/protocol/routes";
import { describe, expect, it, vi } from "vitest";
import { ROOM_MODE, ROOM_STATUS } from "../../../shared/game/enums";
import { ERROR_CODE } from "../../../shared/protocol/errors";
import { API_FAILURE, createRoomsApi, describeFailure, isRetryable, type ApiFailure } from "./api";
import { defaultSettings } from "../../../shared/game/settings-options";

const BASE = "https://realtime.example";
const REQUEST = { mode: ROOM_MODE.REMOTE, isAdult: false, nickname: "Riya", deviceId: "device-id-0123456789ab", ageAttested: false, settings: defaultSettings() };
const CREATED = { code: "K7M2QX", playerId: "p1", token: "tok", epoch: "e1" };
const INFO = { code: "K7M2QX", mode: ROOM_MODE.LOCAL, isAdult: true, status: ROOM_STATUS.LOBBY, playerCount: 1, maxPlayers: 8, joinable: true };

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fakeFetch = (response: () => Response | Promise<Response>) => vi.fn<typeof fetch>(async () => response());

describe("create room", () => {
  it("posts the request as JSON and returns the new seat", async () => {
    const fetchFn = fakeFetch(() => reply(CREATED, 201));
    const result = await createRoomsApi(BASE, fetchFn).createRoom(REQUEST);
    expect(result).toEqual({ ok: true, data: CREATED });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(`${BASE}/v1/rooms`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(REQUEST);
  });

  it("reports a server error with its code", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => reply({ error: { code: ERROR_CODE.AGE_ATTESTATION_REQUIRED, message: "x" } }, 400)));
    const result = await api.createRoom(REQUEST);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.failure).toMatchObject({ kind: API_FAILURE.SERVER, status: 400, code: ERROR_CODE.AGE_ATTESTATION_REQUIRED });
  });

  it("treats an unknown error code as a generic failure", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => reply({ error: { code: "SOMETHING_NEW", message: "x" } }, 500)));
    const result = await api.createRoom(REQUEST);
    if (!result.ok) expect(result.failure).toMatchObject({ kind: API_FAILURE.SERVER, code: null });
  });

  it("rejects a success response with the wrong shape", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => reply({ code: "nope" }, 201)));
    expect((await api.createRoom(REQUEST)).ok).toBe(false);
  });

  it("copes with a body that is not JSON", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => new Response("<html>bad gateway</html>", { status: 502 })));
    const result = await api.createRoom(REQUEST);
    if (!result.ok) expect(result.failure).toMatchObject({ kind: API_FAILURE.SERVER, status: 502, code: null });
  });

  it("reports a network failure", async () => {
    const api = createRoomsApi(BASE, vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const result = await api.createRoom(REQUEST);
    if (!result.ok) expect(result.failure.kind).toBe(API_FAILURE.NETWORK);
  });

  it("gives up on a request that never answers", async () => {
    vi.useFakeTimers();
    try {
      const never = vi.fn<typeof fetch>((_url, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))));
      const pending = createRoomsApi(BASE, never).createRoom(REQUEST);
      await vi.advanceTimersByTimeAsync(10_001);
      const result = await pending;
      if (!result.ok) expect(result.failure.kind).toBe(API_FAILURE.TIMEOUT);
      expect(result.ok).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("room info", () => {
  it("fetches a room by code", async () => {
    const fetchFn = fakeFetch(() => reply(INFO));
    const result = await createRoomsApi(BASE, fetchFn).roomInfo("K7M2QX");
    expect(result).toEqual({ ok: true, data: { ...INFO, isPublic: false, adultsOnly: INFO.isAdult, needsApproval: false } });
    expect(fetchFn.mock.calls[0]?.[0]).toBe(`${BASE}/v1/rooms/K7M2QX`);
    expect(fetchFn.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("reports a missing room", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => reply({ error: { code: ERROR_CODE.ROOM_NOT_FOUND, message: "No such room." } }, 404)));
    const result = await api.roomInfo("K7M2QX");
    if (!result.ok) expect(result.failure).toMatchObject({ code: ERROR_CODE.ROOM_NOT_FOUND, status: 404 });
    expect(result.ok).toBe(false);
  });

  it("rejects a response with an unknown mode", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => reply({ ...INFO, mode: "sideways" })));
    expect((await api.roomInfo("K7M2QX")).ok).toBe(false);
  });
});

describe("open rooms", () => {
  const entry = { code: "K7M2QX", host: "Aman", deck: DECK_IDS[0], source: QUESTION_SOURCE.READY_MADE, turns: 20, players: 1, maxPlayers: 6, approval: true, createdAt: 1 };

  it("reads the list", async () => {
    const fetchFn = fakeFetch(() => reply({ rooms: [entry] }));
    expect(await createRoomsApi(BASE, fetchFn).openRooms()).toEqual({ ok: true, data: { rooms: [entry] } });
    expect(fetchFn.mock.calls[0]?.[0]).toBe(`${BASE}${ROUTE.PUBLIC_ROOMS}`);
  });

  it("rejects a list with a room it cannot draw", async () => {
    const api = createRoomsApi(BASE, fakeFetch(() => reply({ rooms: [{ ...entry, deck: "no-such-deck" }] })));
    expect((await api.openRooms()).ok).toBe(false);
  });
});

describe("failure text", () => {
  const server = (code: ApiFailure extends infer F ? (F extends { code: infer C } ? C : never) : never): ApiFailure => ({ kind: API_FAILURE.SERVER, status: 400, code, message: "internal detail" });

  it("is written for players and never echoes server messages", () => {
    const text = describeFailure(server(ERROR_CODE.ROOM_FULL));
    expect(text).toMatch(/full/i);
    expect(text).not.toContain("internal detail");
  });

  it("covers network, timeout and unknown failures", () => {
    expect(describeFailure({ kind: API_FAILURE.NETWORK })).toMatch(/reach/i);
    expect(describeFailure({ kind: API_FAILURE.TIMEOUT })).toMatch(/too long/i);
    expect(describeFailure(server(null))).toMatch(/went wrong/i);
  });

  it("every code the entry flows can meet has its own wording", () => {
    for (const code of [ERROR_CODE.ROOM_NOT_FOUND, ERROR_CODE.ROOM_EXPIRED, ERROR_CODE.ROOM_FULL, ERROR_CODE.AGE_ATTESTATION_REQUIRED, ERROR_CODE.NICKNAME_INVALID, ERROR_CODE.SERVICE_DEGRADED]) {
      expect(describeFailure(server(code))).not.toMatch(/went wrong/i);
    }
  });

  it("offers a retry only for failures that can pass", () => {
    expect(isRetryable({ kind: API_FAILURE.NETWORK })).toBe(true);
    expect(isRetryable(server(ERROR_CODE.SERVICE_DEGRADED))).toBe(true);
    expect(isRetryable(server(ERROR_CODE.ROOM_NOT_FOUND))).toBe(false);
    expect(isRetryable(server(ERROR_CODE.AGE_ATTESTATION_REQUIRED))).toBe(false);
  });
});
