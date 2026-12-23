import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { DECK_ID, QUESTION_SOURCE, ROOM_STATUS } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/command-types";
import { CLOSE_CODES, ERROR_CODE } from "@shared/protocol/errors";
import { SERVER_MESSAGE } from "@shared/protocol/messages";
import { isPublicRoomsResponse, LISTING_MAX_ROOMS, LISTING_TTL_MS, type PublicRoomEntry, type PublicRoomsResponse } from "@shared/protocol/public-rooms";
import { ROUTE } from "@shared/protocol/routes";
import { HEADER, HTTP_STATUS } from "../http";
import { call, createRoomOverHttp, freshAddress, ORIGIN, TestClient } from "../room/testClient";

let counter = 0;
const isolated = () => env.DIRECTORY.get(env.DIRECTORY.idFromName(`directory-test-${++counter}`));
const NOW = 1_800_000_000_000;
const FIRST = "AAAAAA";
const SECOND = "BBBBBB";
let commandCounter = 0;
const cmd = (type: string, extra: Record<string, unknown> = {}) => ({ type, cmdId: `cmd-open-${String(++commandCounter).padStart(8, "0")}`, ...extra });

const entry = (code: string, overrides: Partial<PublicRoomEntry> = {}): PublicRoomEntry => ({
  code,
  host: "Riya",
  deck: DECK_ID.FRIENDS_NORMAL,
  source: QUESTION_SOURCE.READY_MADE,
  turns: 6,
  players: 1,
  maxPlayers: 8,
  approval: true,
  createdAt: NOW,
  ...overrides,
});

async function listed(): Promise<PublicRoomEntry[]> {
  const response = await call(ROUTE.PUBLIC_ROOMS, { headers: { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: freshAddress() } });
  expect(response.status).toBe(HTTP_STATUS.OK);
  const body = (await response.json()) as PublicRoomsResponse;
  expect(isPublicRoomsResponse(body)).toBe(true);
  return body.rooms;
}

/** The list is told after the answer is sent, so give it a moment instead of assuming it is instant. */
async function eventually(check: () => Promise<boolean>, what: string): Promise<void> {
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error(`timed out waiting for: ${what}`);
}

describe("DirectoryDO", () => {
  it("lists rooms newest first and replaces an entry that changes", async () => {
    const directory = isolated();
    await directory.publish(entry(FIRST, { createdAt: NOW }), NOW);
    await directory.publish(entry(SECOND, { createdAt: NOW + 10 }), NOW);
    await directory.publish(entry(FIRST, { createdAt: NOW, players: 3 }), NOW);
    const rooms = await directory.list(NOW);
    expect(rooms.map((room) => room.code)).toEqual([SECOND, FIRST]);
    expect(rooms.find((room) => room.code === FIRST)?.players).toBe(3);
  });

  it("removes a room, and forgets one that went quiet", async () => {
    const directory = isolated();
    await directory.publish(entry(FIRST), NOW);
    await directory.publish(entry(SECOND), NOW + LISTING_TTL_MS - 1);
    await directory.remove(SECOND);
    expect(await directory.list(NOW + 1)).toHaveLength(1);
    expect(await directory.list(NOW + LISTING_TTL_MS + 1)).toHaveLength(0);
  });

  it("never returns more rooms than one answer may carry", async () => {
    const directory = isolated();
    for (let i = 0; i < LISTING_MAX_ROOMS + 5; i++) await directory.publish(entry(`R${String(i).padStart(5, "0")}`, { createdAt: NOW + i }), NOW);
    expect(await directory.list(NOW)).toHaveLength(LISTING_MAX_ROOMS);
  });
});

describe(`GET ${ROUTE.PUBLIC_ROOMS}`, () => {
  it("needs a browser origin", async () => {
    const response = await call(ROUTE.PUBLIC_ROOMS, { headers: { [HEADER.CONNECTING_IP]: freshAddress() } });
    expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it("is limited per address", async () => {
    const headers = { [HEADER.ORIGIN]: ORIGIN, [HEADER.CONNECTING_IP]: freshAddress() };
    let limited = 0;
    for (let i = 0; i < 30; i++) {
      if ((await call(ROUTE.PUBLIC_ROOMS, { headers })).status === HTTP_STATUS.TOO_MANY_REQUESTS) limited += 1;
    }
    expect(limited).toBeGreaterThan(0);
  });
});

describe("an open room in the list", () => {
  it("shows up with only what a stranger needs, and a private room never does", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Listed", device: 21 });
    const privateRoom = await createRoomOverHttp({ nickname: "Hidden", device: 22 });
    expect(open.status).toBe(HTTP_STATUS.CREATED);
    // The host's own connection makes them "online", which is when the room is listed.
    const host = await TestClient.resume(open.code, open.playerId, open.token, 21);
    await eventually(async () => (await listed()).some((room) => room.code === open.code), "the open room to be listed");
    const rooms = await listed();
    const mine = rooms.find((room) => room.code === open.code)!;
    expect(mine).toMatchObject({ host: "Listed", players: 1, maxPlayers: 8, approval: true, source: QUESTION_SOURCE.READY_MADE });
    expect(rooms.some((room) => room.code === privateRoom.code)).toBe(false);
    expect(JSON.stringify(rooms)).not.toContain(open.token);
    host.close();
  });

  it("keeps its count up to date and leaves the list when the game starts", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Counter", device: 23 });
    const host = await TestClient.resume(open.code, open.playerId, open.token, 23);
    const stranger = await TestClient.ask(open.code, "Stranger", 24);
    const waiting = await host.waitForSnapshot((room) => (room.joinRequests?.length ?? 0) === 1);
    host.send(cmd(COMMAND_TYPE.JOIN_APPROVE, { requestId: waiting.joinRequests![0]!.id }));
    await stranger.client.waitFor(SERVER_MESSAGE.SNAPSHOT);
    await eventually(async () => (await listed()).find((room) => room.code === open.code)?.players === 2, "the count to reach 2");

    host.send(cmd(COMMAND_TYPE.GAME_START));
    await host.waitForSnapshot((room) => room.status !== ROOM_STATUS.LOBBY);
    await eventually(async () => !(await listed()).some((room) => room.code === open.code), "the started room to leave the list");
    host.close();
    stranger.client.close();
  });

  it("leaves the list when the host goes offline", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Blinker", device: 25 });
    const host = await TestClient.resume(open.code, open.playerId, open.token, 25);
    await eventually(async () => (await listed()).some((room) => room.code === open.code), "the open room to be listed");
    host.close();
    await eventually(async () => !(await listed()).some((room) => room.code === open.code), "the room to leave the list");
  });

  it("refuses to open a room that is 18+", async () => {
    const response = await call(ROUTE.ROOMS, {
      method: "POST",
      headers: { [HEADER.ORIGIN]: ORIGIN, "Content-Type": "application/json", [HEADER.CONNECTING_IP]: freshAddress() },
      body: JSON.stringify({ mode: "remote", isAdult: true, isPublic: true, nickname: "Nope", deviceId: "device-000000000026", ageAttested: true }),
    });
    expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
  });
});

describe("waiting for the host", () => {
  it("tells the stranger their request is pending and shows them nothing of the room", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Gate", device: 31 });
    const host = await TestClient.resume(open.code, open.playerId, open.token, 31);
    const stranger = await TestClient.ask(open.code, "Outsider", 32);
    expect(stranger.pending).toBe(true);
    // The host sees who is waiting; the stranger is sent no snapshot, and nobody else is told their name.
    const seen = await host.waitForSnapshot((room) => (room.joinRequests?.length ?? 0) === 1);
    expect(seen.joinRequests![0]).toMatchObject({ nickname: "Outsider" });
    expect(seen.players).toHaveLength(1);
    expect(stranger.client.messages.some((message) => message.type === SERVER_MESSAGE.SNAPSHOT)).toBe(false);
    // They cannot chat, react or send commands from outside.
    stranger.client.send(cmd(COMMAND_TYPE.GAME_START));
    const refused = await stranger.client.waitFor(SERVER_MESSAGE.ERROR);
    expect(refused.code).toBe(ERROR_CODE.PLAYER_NOT_FOUND);
    host.close();
    stranger.client.close();
  });

  it("lets them in when the host approves: they get the room and their old token works", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Gate", device: 33 });
    const host = await TestClient.resume(open.code, open.playerId, open.token, 33);
    const stranger = await TestClient.ask(open.code, "Outsider", 34);
    const waiting = await host.waitForSnapshot((room) => (room.joinRequests?.length ?? 0) === 1);
    host.send(cmd(COMMAND_TYPE.JOIN_APPROVE, { requestId: waiting.joinRequests![0]!.id }));
    const inside = await stranger.client.waitFor(SERVER_MESSAGE.SNAPSHOT);
    expect(inside.room.players.map((player) => player.nickname)).toEqual(["Gate", "Outsider"]);
    expect(inside.room.joinRequests).toBeNull();
    const everyone = await host.waitForSnapshot((room) => room.players.length === 2);
    // Nobody is waiting any more, so the host is told nothing about requests either.
    expect(everyone.joinRequests ?? []).toEqual([]);
    // Coming back later with the token from the request works as a normal seat.
    stranger.client.close();
    const back = await TestClient.resume(open.code, stranger.playerId, stranger.token, 34);
    expect(back.latestSnapshot()!.room.players).toHaveLength(2);
    host.close();
    back.close();
  });

  it("closes the door when the host says no, and keeps a blocked browser out", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Gate", device: 35 });
    const host = await TestClient.resume(open.code, open.playerId, open.token, 35);
    const stranger = await TestClient.ask(open.code, "Outsider", 36);
    const waiting = await host.waitForSnapshot((room) => (room.joinRequests?.length ?? 0) === 1);
    host.send(cmd(COMMAND_TYPE.JOIN_DECLINE, { requestId: waiting.joinRequests![0]!.id, block: true }));
    expect(await stranger.client.waitForClose()).toBe(CLOSE_CODES.DECLINED);
    const again = await TestClient.connect(open.code);
    again.send({ type: "hello", protocol: 1, deviceId: "device-000000000036", join: { nickname: "Outsider", ageAttested: true } });
    const refused = await again.waitFor(SERVER_MESSAGE.ERROR);
    expect(refused.code).toBe(ERROR_CODE.JOIN_DECLINED);
    host.close();
  });

  it("drops the request when the stranger closes the page", async () => {
    const open = await createRoomOverHttp({ isPublic: true, nickname: "Gate", device: 37 });
    const host = await TestClient.resume(open.code, open.playerId, open.token, 37);
    const stranger = await TestClient.ask(open.code, "Outsider", 38);
    await host.waitForSnapshot((room) => (room.joinRequests?.length ?? 0) === 1);
    stranger.client.close();
    await host.waitForSnapshot((room) => room.joinRequests?.length === 0);
    host.close();
  });
});
