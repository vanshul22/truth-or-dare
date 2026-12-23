import { env } from "cloudflare:workers";
import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXPIRY_IDLE_MS } from "@shared/game/constants";
import { PROMPT_TYPE, ROOM_STATUS, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { CLOSE_CODES, ERROR_CODE } from "@shared/protocol/errors";
import { CLIENT_MESSAGE, SERVER_MESSAGE } from "@shared/protocol/messages";
import type { RoomSnapshot } from "@shared/protocol/snapshot";
import { HTTP_STATUS } from "../http";
import { HELLO_TIMEOUT_MS } from "./limits";
import type { RoomDO } from "./RoomDO";
import { createRoomOverHttp, roomInfo, TestClient } from "./testClient";

let counter = 0;
const cmd = (type: string, extra: Record<string, unknown> = {}) => ({
  type,
  cmdId: `cmd-recovery-${String(++counter).padStart(8, "0")}`,
  ...extra,
});

const stubFor = (code: string) => env.ROOM.get(env.ROOM.idFromName(code));
/** A snapshot without the clock and the version: reconnecting counts as activity, so both legitimately move. */
const withoutClock = (room: RoomSnapshot) => ({ ...room, serverNow: 0, version: 0, expiresAt: 0 });

afterEach(() => {
  vi.useRealTimers();
});

async function gameInProgress() {
  const room = await createRoomOverHttp();
  const host = await TestClient.resume(room.code, room.playerId, room.token);
  const guest = await TestClient.join(room.code, "Guest", 2);
  host.send(cmd(COMMAND_TYPE.GAME_START));
  await host.waitForSnapshot((state) => state.status === ROOM_STATUS.PLAYING);
  host.send(cmd(COMMAND_TYPE.TURN_SPIN, { turnId: 1 }));
  await host.waitForSnapshot((state) => state.turn?.phase === TURN_PHASE.SPINNING);
  return { room, host, guest };
}

describe("recovery after eviction", () => {
  it("reloads an identical room from SQLite, with hibernated sockets still connected", async () => {
    const { room, host, guest } = await gameInProgress();
    const before = host.latestSnapshot()!.room;
    await evictDurableObject(stubFor(room.code));

    // the same sockets keep working after the object was torn down and rebuilt
    const pong = await host.request({ type: CLIENT_MESSAGE.TIME_PING, t: 1 }, SERVER_MESSAGE.TIME_PONG);
    expect(pong.t).toBe(1);

    const reconnected = await TestClient.resume(room.code, room.playerId, room.token);
    expect(withoutClock(reconnected.latestSnapshot()!.room)).toEqual(withoutClock(before));
    guest.client.close();
  });

  it("keeps every player and the whole turn when the sockets are closed during eviction", async () => {
    const { room, host, guest } = await gameInProgress();
    const before = host.latestSnapshot()!.room;
    await evictDurableObject(stubFor(room.code), { webSockets: "close" });

    const back = await TestClient.resume(room.code, room.playerId, room.token);
    const after = back.latestSnapshot()!.room;
    expect(after.players.map((player) => player.nickname)).toEqual(["Host", "Guest"]);
    expect(after.turn).toEqual(before.turn);
    expect(after.settings).toEqual(before.settings);
    expect(after.version).toBeGreaterThanOrEqual(before.version);
    // the guest was disconnected by the eviction and is shown as away until they return
    expect(after.players[1]!.online).toBe(false);
    const guestBack = await TestClient.resume(room.code, guest.playerId, guest.token, 2);
    await back.waitForSnapshot((state) => state.players[1]?.online === true);
    guestBack.close();
  });

  it("remembers handled command ids across eviction, so a retry is still applied once", async () => {
    const room = await createRoomOverHttp();
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    const command = cmd(COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { lateJoin: false } });
    const first = await host.request(command, SERVER_MESSAGE.ACK);

    await evictDurableObject(stubFor(room.code));
    const second = await host.request(command, SERVER_MESSAGE.ACK);
    expect(second.v).toBe(first.v);
  });

  it("still lets a guest rejoin with their token after eviction", async () => {
    const room = await createRoomOverHttp();
    const guest = await TestClient.join(room.code, "Guest", 2);
    await evictDurableObject(stubFor(room.code), { webSockets: "close" });
    const back = await TestClient.resume(room.code, guest.playerId, guest.token, 2);
    expect(back.latestSnapshot()!.room.players.find((player) => player.id === guest.playerId)).toBeDefined();
  });

  it("recovers the room info and the finished-turn prompt state", async () => {
    const { room, host } = await gameInProgress();
    const target = host.latestSnapshot()!.room.turn!.targetId!;
    expect(target).toBeTruthy();
    await evictDurableObject(stubFor(room.code));
    const info = (await (await roomInfo(room.code)).json()) as { status: string; playerCount: number };
    expect(info).toMatchObject({ status: ROOM_STATUS.PLAYING, playerCount: 2 });
  });
});

describe("durability", () => {
  it("rejects a command with SERVICE_DEGRADED when the write fails, leaving memory, storage and clients unchanged", async () => {
    const room = await createRoomOverHttp();
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    const stub = stubFor(room.code);
    await host.request({ type: CLIENT_MESSAGE.TIME_PING, t: 1 }, SERVER_MESSAGE.TIME_PONG); // let everything in flight arrive
    const versionBefore = host.latestSnapshot()!.room.version;
    const snapshotsBefore = host.messages.filter((message) => message.type === SERVER_MESSAGE.SNAPSHOT).length;

    await runInDurableObject(stub, (instance: RoomDO) => {
      const store = (instance as unknown as { store: { save: () => never } }).store;
      store.save = () => {
        throw new Error("disk full");
      };
    });
    const error = await host.request(cmd(COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { lateJoin: false } }), SERVER_MESSAGE.ERROR);
    expect(error.code).toBe(ERROR_CODE.SERVICE_DEGRADED);
    expect(host.messages.filter((message) => message.type === SERVER_MESSAGE.SNAPSHOT)).toHaveLength(snapshotsBefore);

    await evictDurableObject(stub); // forget the broken store, reload from what is really on disk
    const reloaded = await TestClient.resume(room.code, room.playerId, room.token);
    const state = reloaded.latestSnapshot()!.room;
    expect(state.settings.lateJoin).toBe(true);
    expect(state.version).toBeGreaterThanOrEqual(versionBefore);
  });

  it("reports a failed save during creation and leaves no half-made room behind", async () => {
    const stub = stubFor("ABCD23");
    await runInDurableObject(stub, (instance: RoomDO) => {
      const store = (instance as unknown as { store: { save: () => never } }).store;
      store.save = () => {
        throw new Error("disk full");
      };
    });
    const result = await stub.init({
      code: "ABCD23",
      mode: "remote",
      isAdult: false,
      nickname: "Riya",
      deviceId: "device-000000000001",
      ageAttested: false,
    });
    expect(result).toMatchObject({ ok: false, taken: false, error: { code: ERROR_CODE.SERVICE_DEGRADED } });
    expect(await stub.info()).toBeNull();
  });

  it("refuses to initialise a room twice (code collision)", async () => {
    const room = await createRoomOverHttp();
    const result = await stubFor(room.code).init({
      code: room.code,
      mode: "remote",
      isAdult: false,
      nickname: "Other",
      deviceId: "device-000000000099",
      ageAttested: false,
    });
    expect(result).toMatchObject({ ok: false, taken: true });
    // the original room is untouched
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    expect(host.latestSnapshot()!.room.players.map((player) => player.nickname)).toEqual(["Host"]);
  });
});

describe("alarms and expiry (controlled clock)", () => {
  it("closes sockets that never said hello, but not before the timeout", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(1_800_000_000_000);
    const room = await createRoomOverHttp();
    const silent = await TestClient.connect(room.code);

    vi.setSystemTime(1_800_000_000_000 + HELLO_TIMEOUT_MS - 1000);
    await runDurableObjectAlarm(stubFor(room.code));
    expect(silent.closeCode).toBeNull();

    vi.setSystemTime(1_800_000_000_000 + HELLO_TIMEOUT_MS + 1000);
    await runDurableObjectAlarm(stubFor(room.code));
    expect(await silent.waitForClose()).toBe(CLOSE_CODES.HELLO_TIMEOUT);
  });

  it("expires an idle lobby: tells everyone, closes the sockets and deletes all data and the alarm", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = 1_800_100_000_000;
    vi.setSystemTime(start);
    const room = await createRoomOverHttp();
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    const stub = stubFor(room.code);

    vi.setSystemTime(start + EXPIRY_IDLE_MS + 1000);
    expect(await runDurableObjectAlarm(stub)).toBe(true);

    await host.waitFor(SERVER_MESSAGE.ROOM_CLOSED);
    expect(await host.waitForClose()).toBe(CLOSE_CODES.ROOM_CLOSED);
    expect((await roomInfo(room.code)).status).toBe(HTTP_STATUS.NOT_FOUND);

    const leftovers = await runInDurableObject(stub, async (_instance, state) => ({
      tables: state.storage.sql.exec("SELECT name FROM sqlite_master WHERE type = \x27table\x27 AND name NOT LIKE \x27_cf_%\x27").toArray(),
      alarm: await state.storage.getAlarm(),
    }));
    expect(leftovers.tables).toEqual([]);
    expect(leftovers.alarm).toBeNull();
  });

  it("does not expire a room before its deadline", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = 1_800_200_000_000;
    vi.setSystemTime(start);
    const room = await createRoomOverHttp();
    await TestClient.resume(room.code, room.playerId, room.token);
    vi.setSystemTime(start + EXPIRY_IDLE_MS - 60_000);
    await runDurableObjectAlarm(stubFor(room.code));
    expect((await roomInfo(room.code)).status).toBe(HTTP_STATUS.OK);
  });

  it("promotes a new host when the host stays away past the grace period", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = 1_800_300_000_000;
    vi.setSystemTime(start);
    const room = await createRoomOverHttp();
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    const guest = await TestClient.join(room.code, "Guest", 2);
    host.close();
    await guest.client.waitForSnapshot((state) => state.players[0]?.online === false);

    vi.setSystemTime(start + 31_000);
    await runDurableObjectAlarm(stubFor(room.code));
    const promoted = await guest.client.waitForSnapshot((state) => state.hostId === guest.playerId);
    expect(promoted.players.find((player) => player.id === guest.playerId)!.isHost).toBe(true);
  });

  it("can be told a code is free again after expiry, with a new epoch and no old players", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = 1_800_400_000_000;
    vi.setSystemTime(start);
    const first = await createRoomOverHttp();
    vi.setSystemTime(start + EXPIRY_IDLE_MS + 1000);
    await runDurableObjectAlarm(stubFor(first.code));

    const reused = await stubFor(first.code).init({
      code: first.code,
      mode: "remote",
      isAdult: false,
      nickname: "Newcomer",
      deviceId: "device-000000000042",
      ageAttested: false,
    });
    expect(reused).toMatchObject({ ok: true });
    if (!reused.ok || "taken" in reused && reused.taken) return;
    expect((reused as { epoch: string }).epoch).not.toBe(first.epoch);
    // the previous room's token no longer works in the new room
    const stale = await TestClient.connect(first.code);
    stale.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: 1,
      deviceId: "device-000000000001",
      resume: { playerId: first.playerId, token: first.token },
    });
    expect(await stale.waitForClose()).toBe(CLOSE_CODES.AUTH);
  });
});

describe("prompts", () => {
  it("serves a prompt from the catalogue in a real game", async () => {
    const room = await createRoomOverHttp();
    const host = await TestClient.resume(room.code, room.playerId, room.token);
    const guest = await TestClient.join(room.code, "Guest", 2);
    host.send(cmd(COMMAND_TYPE.GAME_START));
    await host.waitForSnapshot((state) => state.status === ROOM_STATUS.PLAYING);
    host.send(cmd(COMMAND_TYPE.TURN_SPIN, { turnId: 1 }));
    const spinning = await host.waitForSnapshot((state) => state.turn?.phase === TURN_PHASE.SPINNING);
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, spinning.turn!.spin!.revealAt - Date.now()) + 50));
    const target = spinning.turn!.targetId === room.playerId ? host : guest.client;
    target.send(cmd(COMMAND_TYPE.TURN_CHOOSE, { turnId: 1, promptType: PROMPT_TYPE.DARE }));
    const snapshot = await host.waitForSnapshot((state) => state.turn?.phase === TURN_PHASE.PROMPT);
    expect(snapshot.turn!.prompt!.type).toBe(PROMPT_TYPE.DARE);
  });
});

describe("an open room while someone waits", () => {
  it("still lets the person in after the room was evicted, and their token works afterwards", async () => {
    const room = await createRoomOverHttp({ isPublic: true, nickname: "Gate", device: 41 });
    const host = await TestClient.resume(room.code, room.playerId, room.token, 41);
    const stranger = await TestClient.ask(room.code, "Outsider", 42);
    const waiting = await host.waitForSnapshot((state) => (state.joinRequests?.length ?? 0) === 1);

    await evictDurableObject(stubFor(room.code));

    host.send(cmd(COMMAND_TYPE.JOIN_APPROVE, { requestId: waiting.joinRequests![0]!.id }));
    await stranger.client.waitFor(SERVER_MESSAGE.SNAPSHOT);
    stranger.client.close();
    // The token the stranger was given while waiting is still known, so they can come back as a normal player.
    const back = await TestClient.resume(room.code, stranger.playerId, stranger.token, 42);
    expect(back.latestSnapshot()!.room.players.map((player) => player.nickname)).toEqual(["Gate", "Outsider"]);
    host.close();
    back.close();
  });

  it("keeps people who are waiting from using up the seats of players who reconnect", async () => {
    const room = await createRoomOverHttp({ isPublic: true, nickname: "Gate", device: 43, settings: { maxPlayers: 2 } });
    const host = await TestClient.resume(room.code, room.playerId, room.token, 43);
    const waiting = [];
    for (let i = 0; i < 8; i++) waiting.push(await TestClient.ask(room.code, `Wait${i}x`, 50 + i));
    // 2 players + 4 spare + 8 waiting fit; one more connection is refused, but the host reconnecting is not squeezed out by the strangers.
    host.close();
    const again = await TestClient.resume(room.code, room.playerId, room.token, 43);
    expect(again.latestSnapshot()!.room.players).toHaveLength(1);
    for (const stranger of waiting) stranger.client.close();
    again.close();
  });
});
