import { env } from "cloudflare:workers";
import { evictDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { PHOTO_MAX_BYTES } from "@shared/game/constants";
import { PHOTO_MIME } from "@shared/game/photo";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { roomPhotoPath } from "@shared/protocol/routes";
import { HEADER, HEADER_VALUE, HTTP_METHOD, HTTP_STATUS } from "../http";
import { call, createRoomOverHttp, ORIGIN, TestClient } from "./testClient";

let counter = 0;
const cmd = (type: string, extra: Record<string, unknown> = {}) => ({ type, cmdId: `cmd-photo-${String(++counter).padStart(8, "0")}`, ...extra });

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

type Who = { playerId: string; token: string };
const put = (code: string, who: Who, playerId: string, body: BodyInit, headers: Record<string, string> = {}) =>
  call(roomPhotoPath(code, playerId), {
    method: HTTP_METHOD.PUT,
    headers: { [HEADER.ORIGIN]: ORIGIN, [HEADER.AUTHORIZATION]: `Bearer ${who.token}`, [HEADER.PLAYER_ID]: who.playerId, [HEADER.CONTENT_TYPE]: PHOTO_MIME.JPEG, ...headers },
    body,
  });
const get = (code: string, playerId: string) => call(roomPhotoPath(code, playerId), { method: HTTP_METHOD.GET });
const errorOf = async (response: Response) => ((await response.json()) as { error: { code: string } }).error.code;

async function roomWithPhotos(allowPhotos = true) {
  const room = await createRoomOverHttp({ settings: { allowPhotos } });
  const host = await TestClient.resume(room.code, room.playerId, room.token);
  return { room, host, hostWho: { playerId: room.playerId, token: room.token } };
}

describe("player photos over HTTP", () => {
  it("stores a thumbnail, tells everyone its version, and serves it with long-lived caching", async () => {
    const { room, host, hostWho } = await roomWithPhotos();
    const response = await put(room.code, hostWho, room.playerId, JPEG);
    expect(response.status).toBe(HTTP_STATUS.OK);
    const { rev } = (await response.json()) as { rev: number };
    const snapshot = await host.waitForSnapshot((state) => state.players[0]!.photoRev === rev);
    expect(snapshot.players[0]!.photoRev).toBe(rev);

    const served = await get(room.code, room.playerId);
    expect(served.status).toBe(HTTP_STATUS.OK);
    expect(served.headers.get(HEADER.CONTENT_TYPE)).toBe(PHOTO_MIME.JPEG);
    expect(served.headers.get(HEADER.CACHE_CONTROL)).toBe(HEADER_VALUE.CACHE_PHOTO);
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(JPEG);
  });

  it("refuses uploads while the host has photos off, and serves nothing", async () => {
    const { room, hostWho } = await roomWithPhotos(false);
    const response = await put(room.code, hostWho, room.playerId, JPEG);
    expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(await errorOf(response)).toBe(ERROR_CODE.NOT_ALLOWED);
    expect((await get(room.code, room.playerId)).status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("checks the guest token and that you may only change your own picture", async () => {
    const { room } = await roomWithPhotos();
    const guest = await TestClient.join(room.code, "Guest", 2);
    const guestWho = { playerId: guest.playerId, token: guest.token };
    expect(await errorOf(await put(room.code, { ...guestWho, token: "x".repeat(22) }, guest.playerId, JPEG))).toBe(ERROR_CODE.NOT_ALLOWED);
    expect(await errorOf(await put(room.code, guestWho, room.playerId, JPEG))).toBe(ERROR_CODE.NOT_ALLOWED);
    expect((await put(room.code, guestWho, guest.playerId, JPEG)).status).toBe(HTTP_STATUS.OK);
    const missing = await call(roomPhotoPath(room.code, guest.playerId), { method: HTTP_METHOD.PUT, headers: { [HEADER.ORIGIN]: ORIGIN }, body: JPEG });
    expect(missing.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("rejects files that are too big or not pictures", async () => {
    const { room, hostWho } = await roomWithPhotos();
    const big = await put(room.code, hostWho, room.playerId, new Uint8Array(PHOTO_MAX_BYTES + 1).fill(0xff));
    expect(big.status).toBe(HTTP_STATUS.PAYLOAD_TOO_LARGE);
    const text = await put(room.code, hostWho, room.playerId, new TextEncoder().encode("<svg onload=alert(1)></svg>"));
    expect(text.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect((await get(room.code, room.playerId)).status).toBe(HTTP_STATUS.NOT_FOUND);
  });

  it("needs a browser origin to upload", async () => {
    const { room, hostWho } = await roomWithPhotos();
    const response = await call(roomPhotoPath(room.code, room.playerId), {
      method: HTTP_METHOD.PUT,
      headers: { [HEADER.AUTHORIZATION]: `Bearer ${hostWho.token}`, [HEADER.PLAYER_ID]: hostWho.playerId },
      body: JPEG,
    });
    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("deletes the bytes when the photo is removed, and when photos are turned off", async () => {
    const { room, host, hostWho } = await roomWithPhotos();
    await put(room.code, hostWho, room.playerId, JPEG);
    host.send(cmd(COMMAND_TYPE.PLAYER_REMOVE_PHOTO, { playerId: room.playerId }));
    await host.waitForSnapshot((state) => state.players[0]!.photoRev === 0);
    expect((await get(room.code, room.playerId)).status).toBe(HTTP_STATUS.NOT_FOUND);

    await put(room.code, hostWho, room.playerId, JPEG);
    expect((await get(room.code, room.playerId)).status).toBe(HTTP_STATUS.OK);
    host.send(cmd(COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { allowPhotos: false } }));
    await host.waitForSnapshot((state) => !state.settings.allowPhotos);
    expect((await get(room.code, room.playerId)).status).toBe(HTTP_STATUS.NOT_FOUND);
    const stub = env.ROOM.get(env.ROOM.idFromName(room.code));
    expect(await stub.photo(room.playerId)).toBeNull();
  });

  it("survives the room object being evicted from memory", async () => {
    const { room, hostWho } = await roomWithPhotos();
    await put(room.code, hostWho, room.playerId, JPEG);
    await evictDurableObject(env.ROOM.get(env.ROOM.idFromName(room.code)));
    const served = await get(room.code, room.playerId);
    expect(served.status).toBe(HTTP_STATUS.OK);
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(JPEG);
  });
});
