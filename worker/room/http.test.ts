import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ROOM_MODE, ROOM_STATUS } from "@shared/game/enums";
import { isValidRoomCode } from "@shared/game/room-code";
import { ERROR_CODE } from "@shared/protocol/errors";
import { ROOM_PATH_SUFFIX, roomInfoPath, ROUTE } from "@shared/protocol/routes";
import { ENV_FLAG, HEADER, HEADER_VALUE, HTTP_ERROR, HTTP_METHOD, HTTP_STATUS } from "../http";
import worker from "../index";
import { LOOKUPS_PER_MINUTE, PHOTOS_PER_MINUTE } from "./limits";
import { call, createRoomOverHttp, deviceId, freshAddress, ORIGIN, roomInfo } from "./testClient";

const post = (body: unknown, headers: Record<string, string> = { [HEADER.ORIGIN]: ORIGIN }) =>
  call(ROUTE.ROOMS, {
    method: HTTP_METHOD.POST,
    headers: { [HEADER.CONNECTING_IP]: freshAddress(), ...headers, [HEADER.CONTENT_TYPE]: HEADER_VALUE.JSON },
    body: JSON.stringify(body),
  });

const validBody = { mode: ROOM_MODE.REMOTE, isAdult: false, nickname: "Riya", deviceId: deviceId(1), ageAttested: false };
const errorOf = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

describe("POST /v1/rooms", () => {
  it("creates a room and hands the host a code, a player id and a secret token", async () => {
    const room = await createRoomOverHttp({ nickname: "Riya" });
    expect(room.status).toBe(HTTP_STATUS.CREATED);
    expect(isValidRoomCode(room.code)).toBe(true);
    expect(room.playerId).toMatch(/^[A-Za-z0-9_-]{12}$/);
    expect(room.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(room.epoch).toMatch(/^[0-9a-f]{16}$/);
  });

  it("gives every room its own code", async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 8; i++) codes.add((await createRoomOverHttp({ device: i + 1 })).code);
    expect(codes.size).toBe(8);
  });

  it("applies initial settings and rejects bad ones", async () => {
    const ok = await createRoomOverHttp({ settings: { maxPlayers: 4 } });
    expect(ok.status).toBe(HTTP_STATUS.CREATED);
    expect((await (await roomInfo(ok.code)).json()) as { maxPlayers: number }).toMatchObject({ maxPlayers: 4 });
    expect((await createRoomOverHttp({ settings: { maxPlayers: 99 } })).status).toBe(HTTP_STATUS.BAD_REQUEST);
  });

  it("requires the host of an 18+ room to attest", async () => {
    const response = await post({ ...validBody, isAdult: true, ageAttested: false });
    expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(await errorOf(response)).toBe(ERROR_CODE.AGE_ATTESTATION_REQUIRED);
    expect((await post({ ...validBody, isAdult: true, ageAttested: true })).status).toBe(HTTP_STATUS.CREATED);
  });

  it("reports a bad nickname", async () => {
    const response = await post({ ...validBody, nickname: "x" });
    expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(await errorOf(response)).toBe(ERROR_CODE.NICKNAME_INVALID);
  });

  it("rejects malformed, oversized and unexpected bodies", async () => {
    const bad = [
      await call(ROUTE.ROOMS, {
        method: HTTP_METHOD.POST,
        headers: { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: freshAddress() },
        body: "{not json",
      }),
      await post({ ...validBody, mode: "solo" }),
      await post({ ...validBody, role: "admin" }),
      await post({ ...validBody, deviceId: "short" }),
      await post({}),
    ];
    for (const response of bad) {
      expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect(await errorOf(response)).toBe(ERROR_CODE.INVALID_PAYLOAD);
    }
    const huge = await post({ ...validBody, nickname: "x".repeat(10_000) });
    expect(huge.status).toBe(HTTP_STATUS.PAYLOAD_TOO_LARGE);
  });

  it("only accepts requests from the website's origin", async () => {
    expect((await post(validBody, {})).status).toBe(HTTP_STATUS.FORBIDDEN);
    const foreign = await post(validBody, { [HEADER.ORIGIN]: "https://evil.example" });
    expect(foreign.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(await errorOf(foreign)).toBe(HTTP_ERROR.ORIGIN_NOT_ALLOWED);
  });

  it("can be switched off with the kill switch, without touching existing rooms", async () => {
    const existing = await createRoomOverHttp();
    const request = new Request(`https://worker.test${ROUTE.ROOMS}`, {
      method: HTTP_METHOD.POST,
      headers: { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: freshAddress() },
      body: JSON.stringify(validBody),
    });
    const paused = await worker.fetch(request, { ...env, CREATE_ROOMS_ENABLED: ENV_FLAG.OFF });
    expect(paused.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    expect(await errorOf(paused)).toBe(ERROR_CODE.SERVICE_DEGRADED);
    expect((await roomInfo(existing.code)).status).toBe(HTTP_STATUS.OK);
  });

  it("limits how many rooms one address can create per minute", async () => {
    const headers = { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: "203.0.113.77" };
    let limited = 0;
    for (let i = 0; i < 14; i++) {
      const response = await post({ ...validBody, deviceId: deviceId(100 + i) }, headers);
      if (response.status === HTTP_STATUS.TOO_MANY_REQUESTS) limited += 1;
    }
    expect(limited).toBeGreaterThan(0);
    // another address is unaffected
    const other = await post(validBody, { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: "203.0.113.78" });
    expect(other.status).toBe(HTTP_STATUS.CREATED);
  });
});

describe("guessing room codes", () => {
  it("is slowed down per address, for both the room lookup and photos", async () => {
    const from = (address: string) => ({ [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: address });
    const guess = async (path: string, address: string, times: number) => {
      const seen: number[] = [];
      for (let i = 0; i < times; i++) seen.push((await call(path, { headers: from(address) })).status);
      return seen;
    };
    const lookups = await guess(roomInfoPath("ZZZZZZ"), "203.0.113.90", LOOKUPS_PER_MINUTE + 1);
    expect(lookups.slice(0, -1).every((status) => status === HTTP_STATUS.NOT_FOUND)).toBe(true);
    expect(lookups.at(-1)).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    const photos = await guess(`${roomInfoPath("ZZZZZZ")}/${ROOM_PATH_SUFFIX.PHOTOS}/abcdefgh1234`, "203.0.113.91", PHOTOS_PER_MINUTE + 1);
    expect(photos.at(-1)).toBe(HTTP_STATUS.TOO_MANY_REQUESTS);
    expect((await call(roomInfoPath("ZZZZZZ"), { headers: from("203.0.113.92") })).status).toBe(HTTP_STATUS.NOT_FOUND);
  }, 30_000);
});

describe("GET /v1/rooms/:code", () => {
  it("tells a visitor what the room is, without any names", async () => {
    const room = await createRoomOverHttp({ nickname: "SecretName", isAdult: true });
    const response = await roomInfo(room.code);
    expect(response.status).toBe(HTTP_STATUS.OK);
    const text = await response.text();
    expect(text).not.toContain("SecretName");
    expect(JSON.parse(text)).toEqual({
      code: room.code,
      mode: ROOM_MODE.REMOTE,
      isAdult: true,
      isPublic: false,
      adultsOnly: true,
      needsApproval: false,
      status: ROOM_STATUS.LOBBY,
      playerCount: 1,
      maxPlayers: 8,
      joinable: true,
    });
  });

  it("answers ROOM_NOT_FOUND for an unknown or malformed code", async () => {
    for (const code of ["ZZZZZZ", "abc", "K7M2Q0"]) {
      const response = await roomInfo(code);
      expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
      expect(await errorOf(response)).toBe(ERROR_CODE.ROOM_NOT_FOUND);
    }
  });

  it("accepts a code typed in lower case", async () => {
    const room = await createRoomOverHttp();
    expect((await roomInfo(room.code.toLowerCase())).status).toBe(HTTP_STATUS.OK);
  });

  it("needs a browser origin, so scripts cannot probe for rooms", async () => {
    const room = await createRoomOverHttp();
    expect((await call(roomInfoPath(room.code))).status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("refuses a WebSocket path without an upgrade", async () => {
    const room = await createRoomOverHttp();
    const response = await call(`${roomInfoPath(room.code)}/ws`, { headers: { [HEADER.ORIGIN]: ORIGIN } });
    expect(response.status).toBe(HTTP_STATUS.UPGRADE_REQUIRED);
  });
});
