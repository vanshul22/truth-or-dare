import { describe, expect, it, vi } from "vitest";
import { PROTOCOL_VERSION } from "../../../shared/protocol/version";
import { CLOSE_CODES } from "../../../shared/protocol/errors";
import { SERVER_MESSAGE } from "../../../shared/protocol/frames";
import { CONNECTION, END_REASON } from "@/realtime/constants";
import { ENTRY_KIND, type Entry } from "@/realtime/roomClient";
import { TAB_STATE } from "@/realtime/tabGuard";
import { createHarness, FakeLocks, settle } from "@/realtime/testing";
import type { RoomSession } from "../entry/session";
import { RoomController, type SeatPersistence } from "./RoomController";

const CODE = "K7M2QX";
const SESSION: RoomSession = { code: CODE, playerId: "p1", token: "tok-resume-1234567", epoch: "e1", isHost: false };
const RESUME: Entry = { kind: ENTRY_KIND.RESUME, playerId: SESSION.playerId, token: SESSION.token };
const JOIN: Entry = { kind: ENTRY_KIND.JOIN, nickname: "Riya", ageAttested: false };

function build(entry: Entry, session: RoomSession | null, locks = new FakeLocks()) {
  const harness = createHarness();
  const persistence: SeatPersistence = { remember: vi.fn(), forget: vi.fn(), clearIntent: vi.fn() };
  const controller = new RoomController({
    baseUrl: "http://localhost:8787",
    code: CODE,
    deviceId: "device-aaaaaaaaaaaa",
    entry,
    session,
    persistence,
    clientDeps: harness.deps,
    tabDeps: { locks, createChannel: null, tabId: `t${Math.random()}`, setTimer: harness.deps.setTimer, clearTimer: harness.deps.clearTimer },
  });
  return { controller, harness, persistence, locks };
}

const welcome = (token?: string) => ({ type: SERVER_MESSAGE.WELCOME, protocol: PROTOCOL_VERSION, playerId: "p1", epoch: "e1", serverNow: 1, ...(token ? { token } : {}) });
const snapshot = (version: number, hostId: string | null) => ({ type: SERVER_MESSAGE.SNAPSHOT, v: version, notices: [], room: { version, epoch: "e1", code: CODE, hostId, players: [] } });

describe("RoomController", () => {
  it("connects only when this tab holds the lock", async () => {
    const { controller, harness } = build(RESUME, SESSION);
    controller.start();
    await settle();
    expect(controller.getState().tab).toBe(TAB_STATE.ACTIVE);
    expect(harness.sockets).toHaveLength(1);
    controller.stop();
  });

  it("keeps a second tab of the same browser off the socket until it uses 'Use here'", async () => {
    const locks = new FakeLocks();
    const first = build(RESUME, SESSION, locks);
    const second = build(RESUME, SESSION, locks);
    first.controller.start();
    await settle();
    second.controller.start();
    await settle();
    expect(second.controller.getState().tab).toBe(TAB_STATE.OTHER_TAB);
    expect(second.harness.sockets).toHaveLength(0);

    second.controller.takeOver();
    await settle();
    expect(second.harness.sockets).toHaveLength(1);
    expect(first.controller.getState().tab).toBe(TAB_STATE.OTHER_TAB);
    expect(first.controller.getState().client.connection).toBe(CONNECTION.IDLE);
    first.controller.stop();
    second.controller.stop();
  });

  it("stores the new seat when a joiner is welcomed and forgets the join intent", async () => {
    const { controller, harness, persistence } = build(JOIN, null);
    controller.start();
    await settle();
    harness.socket.open();
    harness.socket.receive(welcome("tok-new-0123456789"));
    expect(persistence.remember).toHaveBeenCalledWith({ code: CODE, playerId: "p1", token: "tok-new-0123456789", epoch: "e1", isHost: false });
    expect(persistence.clearIntent).toHaveBeenCalled();
    controller.stop();
  });

  it("updates the stored host flag when the host changes", async () => {
    const { controller, harness, persistence } = build(RESUME, SESSION);
    controller.start();
    await settle();
    harness.socket.open();
    harness.socket.receive(welcome());
    harness.socket.receive(snapshot(2, "p1"));
    expect(persistence.remember).toHaveBeenCalledWith({ ...SESSION, isHost: true });
    harness.socket.receive(snapshot(3, "p2"));
    expect(persistence.remember).toHaveBeenLastCalledWith({ ...SESSION, isHost: false });
    controller.stop();
  });

  it.each([CLOSE_CODES.KICKED, CLOSE_CODES.ROOM_CLOSED, CLOSE_CODES.AUTH])("forgets the seat when the connection ends with close code %i", async (code) => {
    const { controller, harness, persistence } = build(RESUME, SESSION);
    controller.start();
    await settle();
    harness.socket.open();
    harness.socket.receive(welcome());
    harness.socket.drop(code);
    expect(persistence.forget).toHaveBeenCalledWith(CODE);
    expect(controller.getState().client.connection).toBe(CONNECTION.ENDED);
  });

  it("keeps the seat when another device takes over, so the player can take it back", async () => {
    const { controller, harness, persistence } = build(RESUME, SESSION);
    controller.start();
    await settle();
    harness.socket.open();
    harness.socket.receive(welcome());
    harness.socket.drop(CLOSE_CODES.REPLACED);
    expect(controller.getState().client.endReason).toBe(END_REASON.REPLACED);
    expect(persistence.forget).not.toHaveBeenCalled();
    controller.reconnect();
    expect(harness.sockets).toHaveLength(2);
  });

  it("forgets the seat after leaving", async () => {
    const { controller, harness, persistence } = build(RESUME, SESSION);
    controller.start();
    await settle();
    harness.socket.open();
    harness.socket.receive(welcome());
    const leaving = controller.leave();
    harness.socket.drop(CLOSE_CODES.LEAVE);
    await leaving;
    expect(persistence.forget).toHaveBeenCalledWith(CODE);
  });

  it("can be stopped and started again without leaking a connection", async () => {
    const { controller, harness } = build(RESUME, SESSION);
    controller.start();
    await settle();
    controller.stop();
    controller.start();
    await settle();
    expect(harness.sockets.filter((socket) => socket.closedWith === null)).toHaveLength(1);
    controller.stop();
  });
});
