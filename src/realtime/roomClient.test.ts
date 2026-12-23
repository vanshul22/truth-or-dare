import { describe, expect, it, vi } from "vitest";
import { REACTION_EMOJI } from "../../shared/game/chat";
import { COMMAND_TYPE } from "../../shared/protocol/command-types";
import { CLOSE_CODES, ERROR_CODE } from "../../shared/protocol/errors";
import { CLIENT_MESSAGE, SERVER_MESSAGE } from "../../shared/protocol/frames";
import { NOTICE_CODE } from "../../shared/protocol/notices";
import { ECHO_MESSAGE } from "../../shared/protocol/routes";
import { PROTOCOL_VERSION } from "../../shared/protocol/version";
import { COMMAND_OFFLINE, CONNECTION, END_REASON, TIMING } from "./constants";
import { ENTRY_KIND, RoomClient, socketUrl, type Entry } from "./roomClient";
import { createHarness, type Harness } from "./testing";

const CODE = "K7M2QX";
const DEVICE = "device-aaaaaaaaaaaa";
const JOIN: Entry = { kind: ENTRY_KIND.JOIN, nickname: "Riya", ageAttested: false };
const RESUME: Entry = { kind: ENTRY_KIND.RESUME, playerId: "p1", token: "tok-resume-1234567" };

const room = (version: number, epoch = "e1") => ({ version, epoch, code: CODE, players: [] });
const welcome = (playerId = "p1", token?: string) => ({
  type: SERVER_MESSAGE.WELCOME,
  protocol: PROTOCOL_VERSION,
  playerId,
  epoch: "e1",
  serverNow: 5_000_000,
  ...(token === undefined ? {} : { token }),
});
const snapshot = (version: number, notices: unknown[] = [], epoch = "e1") => ({ type: SERVER_MESSAGE.SNAPSHOT, v: version, room: room(version, epoch), notices });

function setup(entry: Entry = JOIN, onIdentity?: (identity: { playerId: string; token: string; epoch: string }) => void) {
  const harness = createHarness();
  const client = new RoomClient({ baseUrl: "http://localhost:8787", code: CODE, deviceId: DEVICE, entry, onIdentity }, harness.deps);
  return { client, harness };
}

/** Starts the client and walks it through a successful handshake. */
function online(entry: Entry = JOIN, token = "tok-new-0123456789") {
  const context = setup(entry);
  context.client.start();
  context.harness.socket.open();
  context.harness.socket.receive(welcome("p1", entry.kind === ENTRY_KIND.JOIN ? token : undefined));
  context.harness.socket.receive(snapshot(1));
  return context;
}

describe("socketUrl", () => {
  it("maps http to ws and https to wss and targets the room socket", () => {
    expect(socketUrl("http://localhost:8787", CODE)).toBe(`ws://localhost:8787/v1/rooms/${CODE}/ws`);
    expect(socketUrl("https://tod.example.workers.dev", CODE)).toBe(`wss://tod.example.workers.dev/v1/rooms/${CODE}/ws`);
  });
});

describe("handshake", () => {
  it("joins with the nickname and attestation, then keeps the seat details it is given", () => {
    const identity = vi.fn();
    const { client, harness } = setup(JOIN, identity);
    client.start();
    expect(client.getState().connection).toBe(CONNECTION.CONNECTING);
    harness.socket.open();
    expect(harness.socket.frames()[0]).toEqual({ type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: DEVICE, join: { nickname: "Riya", ageAttested: false } });
    harness.socket.receive(welcome("p9", "tok-abcdefghijklmnop"));
    expect(identity).toHaveBeenCalledWith({ playerId: "p9", token: "tok-abcdefghijklmnop", epoch: "e1" });
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ONLINE, playerId: "p9" });
  });

  it("resumes a stored seat without joining again", () => {
    const { client, harness } = setup(RESUME);
    client.start();
    harness.socket.open();
    expect(harness.socket.frames()[0]).toMatchObject({ type: CLIENT_MESSAGE.HELLO, resume: { playerId: "p1", token: "tok-resume-1234567" } });
    expect(harness.socket.frames()[0]).not.toHaveProperty("join");
  });

  it("accepts a snapshot that arrives before the welcome", () => {
    const { client, harness } = setup(RESUME);
    client.start();
    harness.socket.open();
    harness.socket.receive(snapshot(4));
    expect(client.getState().room?.version).toBe(4);
    harness.socket.receive(welcome());
    expect(client.getState().connection).toBe(CONNECTION.ONLINE);
    expect(client.getState().room?.version).toBe(4);
  });

  it("takes a first clock estimate from the welcome and refines it with the lowest round trip", () => {
    const { client, harness } = setup(RESUME);
    client.start();
    harness.socket.open();
    harness.socket.receive(welcome());
    expect(client.getState().clockOffsetMs).toBe(5_000_000 - 1_000_000);
    const ping = harness.socket.frames().find((frame) => frame.type === CLIENT_MESSAGE.TIME_PING);
    expect(ping).toBeDefined();
    harness.advance(100);
    harness.socket.receive({ type: SERVER_MESSAGE.TIME_PONG, t: ping?.t, serverNow: 5_000_050 });
    // rtt 100 ms: the server read 5,000,050 about 50 ms before "now" (1,000,100), so its clock is ahead by 4,000,000.
    expect(client.getState().clockOffsetMs).toBe(5_000_050 + 50 - 1_000_100);
  });
});

describe("snapshots and notices", () => {
  it("applies newer snapshots, ignores old and repeated ones, and accepts a new epoch", () => {
    const { client, harness } = online();
    harness.socket.receive(snapshot(3));
    harness.socket.receive(snapshot(2));
    harness.socket.receive(snapshot(3));
    expect(client.getState().room?.version).toBe(3);
    harness.socket.receive(snapshot(1, [], "e2"));
    expect(client.getState().room).toMatchObject({ version: 1, epoch: "e2" });
  });

  it("queues notices until they are dismissed", () => {
    const { client, harness } = online();
    harness.socket.receive(snapshot(2, [{ code: NOTICE_CODE.PLAYER_JOINED }, { code: NOTICE_CODE.HOST_CHANGED }]));
    const queued = client.getState().notices;
    expect(queued.map((entry) => entry.notice.code)).toEqual([NOTICE_CODE.PLAYER_JOINED, NOTICE_CODE.HOST_CHANGED]);
    client.dismissNotices(queued[0]?.id ?? 0);
    expect(client.getState().notices.map((entry) => entry.notice.code)).toEqual([NOTICE_CODE.HOST_CHANGED]);
  });

  it("keeps only the most recent notices", () => {
    const { client, harness } = online();
    const many = Array.from({ length: 20 }, () => ({ code: NOTICE_CODE.PLAYER_JOINED }));
    harness.socket.receive(snapshot(2, many));
    expect(client.getState().notices).toHaveLength(TIMING.MAX_QUEUED_NOTICES);
  });

  it("ignores frames it does not understand", () => {
    const { client, harness } = online();
    harness.socket.receive("not json");
    harness.socket.receive({ type: 42 });
    harness.socket.receive({ type: SERVER_MESSAGE.SNAPSHOT, room: "nope" });
    expect(client.getState().room?.version).toBe(1);
  });
});

describe("commands", () => {
  it("sends with a fresh id and resolves on ack", async () => {
    const { client, harness } = online();
    const result = client.send({ type: COMMAND_TYPE.GAME_START });
    const sent = harness.socket.frames().find((frame) => frame.type === COMMAND_TYPE.GAME_START);
    expect(sent?.cmdId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    harness.socket.receive({ type: SERVER_MESSAGE.ACK, cmdId: sent?.cmdId, v: 2 });
    await expect(result).resolves.toEqual({ ok: true });
  });

  it("gives every command its own id", () => {
    const { client, harness } = online();
    void client.send({ type: COMMAND_TYPE.GAME_PAUSE });
    void client.send({ type: COMMAND_TYPE.GAME_RESUME });
    const ids = harness.socket.frames().filter((frame) => "cmdId" in frame).map((frame) => frame.cmdId);
    expect(new Set(ids).size).toBe(2);
  });

  it("resolves with the server's error code when a command is refused", async () => {
    const { client, harness } = online();
    const result = client.send({ type: COMMAND_TYPE.GAME_START });
    const sent = harness.socket.frames().find((frame) => frame.type === COMMAND_TYPE.GAME_START);
    harness.socket.receive({ type: SERVER_MESSAGE.ERROR, code: ERROR_CODE.NOT_ENOUGH_PLAYERS, message: "Need two.", cmdId: sent?.cmdId });
    await expect(result).resolves.toMatchObject({ ok: false, code: ERROR_CODE.NOT_ENOUGH_PLAYERS });
  });

  it("records errors that answer no command", () => {
    const { client, harness } = online();
    harness.socket.receive({ type: SERVER_MESSAGE.ERROR, code: ERROR_CODE.RATE_LIMITED, message: "Slow down." });
    expect(client.getState().problem).toMatchObject({ code: ERROR_CODE.RATE_LIMITED });
    client.dismissProblem();
    expect(client.getState().problem).toBeNull();
  });

  it("holds a command sent before the welcome and sends it once connected", () => {
    const { client, harness } = setup(RESUME);
    client.start();
    void client.send({ type: COMMAND_TYPE.GAME_START });
    harness.socket.open();
    expect(harness.socket.frames().some((frame) => frame.type === COMMAND_TYPE.GAME_START)).toBe(false);
    harness.socket.receive(welcome());
    expect(harness.socket.frames().some((frame) => frame.type === COMMAND_TYPE.GAME_START)).toBe(true);
  });

  it("resolves as offline when the client has stopped", async () => {
    const { client } = online();
    client.stop();
    await expect(client.send({ type: COMMAND_TYPE.GAME_START })).resolves.toMatchObject({ ok: false, code: COMMAND_OFFLINE });
  });
});

describe("reconnecting", () => {
  function drop(harness: Harness, code = 1006) {
    harness.socket.drop(code);
  }

  it("reconnects with backoff and resumes with the token it was given, replaying unanswered commands under the same id", () => {
    const { client, harness } = online(JOIN, "tok-new-0123456789");
    void client.send({ type: COMMAND_TYPE.GAME_START });
    const firstId = harness.socket.frames().find((frame) => frame.type === COMMAND_TYPE.GAME_START)?.cmdId;

    drop(harness);
    expect(client.getState()).toMatchObject({ connection: CONNECTION.RECONNECTING, attempt: 1 });
    expect(harness.sockets).toHaveLength(1);
    harness.advance(TIMING.BACKOFF_MS[0]! * 1.25);
    expect(harness.sockets).toHaveLength(2);

    harness.socket.open();
    // A joiner comes back as a resume: joining twice would take a second seat.
    expect(harness.socket.frames()[0]).toMatchObject({ resume: { playerId: "p1", token: "tok-new-0123456789" } });
    harness.socket.receive(welcome());
    const replayed = harness.socket.frames().find((frame) => frame.type === COMMAND_TYPE.GAME_START);
    expect(replayed?.cmdId).toBe(firstId);
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ONLINE, attempt: 0 });
  });

  it("backs off 0.5 s, 1 s, 2 s, 4 s, 8 s and then 10 s", () => {
    const { client, harness } = online();
    harness.setRandom(0.5); // no jitter at the midpoint
    const waits: number[] = [];
    for (let i = 0; i < 7; i += 1) {
      const before = harness.sockets.length;
      drop(harness);
      let waited = 0;
      while (harness.sockets.length === before) {
        harness.advance(100);
        waited += 100;
      }
      waits.push(waited);
    }
    expect(waits).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000]);
    expect(client.getState().connection).toBe(CONNECTION.RECONNECTING);
  });

  it("never gives up once it has been in the room", () => {
    const { client, harness } = online();
    for (let i = 0; i < TIMING.MAX_FAILED_ATTEMPTS + 4; i += 1) {
      drop(harness);
      harness.advance(TIMING.BACKOFF_CAP_MS * 2);
    }
    expect(client.getState().connection).toBe(CONNECTION.RECONNECTING);
  });

  it("gives up when it never reached the room", () => {
    const { client, harness } = setup();
    client.start();
    for (let i = 0; i < TIMING.MAX_FAILED_ATTEMPTS; i += 1) {
      if (client.getState().connection === CONNECTION.ENDED) break;
      drop(harness);
      harness.advance(TIMING.BACKOFF_CAP_MS * 2);
    }
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ENDED, endReason: END_REASON.UNREACHABLE });
  });

  it("tries at once when the browser comes back online or the tab becomes visible", () => {
    const { client, harness } = online();
    drop(harness);
    expect(harness.sockets).toHaveLength(1);
    client.notifyOnline();
    expect(harness.sockets).toHaveLength(2);
    drop(harness);
    client.notifyVisible(false);
    expect(harness.sockets).toHaveLength(2);
    client.notifyVisible(true);
    expect(harness.sockets).toHaveLength(3);
  });

  it("can be restarted after stop", () => {
    const { client, harness } = online();
    client.stop();
    expect(harness.socket.closedWith).not.toBeNull();
    client.start();
    expect(harness.sockets).toHaveLength(2);
    expect(client.getState().connection).toBe(CONNECTION.CONNECTING);
  });
});

describe("heartbeat", () => {
  it("pings every 30 s while the tab is visible and stays up when the pong arrives", () => {
    const { client, harness } = online();
    harness.advance(TIMING.HEARTBEAT_MS);
    expect(harness.socket.sent.filter((text) => text === ECHO_MESSAGE.PING)).toHaveLength(1);
    harness.socket.receive(ECHO_MESSAGE.PONG);
    harness.advance(TIMING.PONG_TIMEOUT_MS * 2);
    expect(client.getState().connection).toBe(CONNECTION.ONLINE);
  });

  it("treats a missing pong as a dead link and reconnects", () => {
    const { client, harness } = online();
    harness.advance(TIMING.HEARTBEAT_MS);
    harness.advance(TIMING.PONG_TIMEOUT_MS);
    expect(client.getState().connection).toBe(CONNECTION.RECONNECTING);
    harness.advance(TIMING.BACKOFF_CAP_MS);
    expect(harness.sockets).toHaveLength(2);
  });

  it("does not ping from a hidden tab", () => {
    const { client, harness } = online();
    client.notifyVisible(false);
    harness.advance(TIMING.HEARTBEAT_MS * 3);
    expect(harness.socket.sent.some((text) => text === ECHO_MESSAGE.PING)).toBe(false);
  });

  it("checks the link as soon as a hidden tab becomes visible", () => {
    const { client, harness } = online();
    client.notifyVisible(false);
    client.notifyVisible(true);
    expect(harness.socket.sent.filter((text) => text === ECHO_MESSAGE.PING)).toHaveLength(1);
  });
});

describe("ending", () => {
  const cases: Array<[number, string]> = [
    [CLOSE_CODES.KICKED, END_REASON.KICKED],
    [CLOSE_CODES.ROOM_CLOSED, END_REASON.ROOM_CLOSED],
    [CLOSE_CODES.GAME_ENDED, END_REASON.GAME_ENDED],
    [CLOSE_CODES.AUTH, END_REASON.SEAT_GONE],
    [CLOSE_CODES.REPLACED, END_REASON.REPLACED],
    [CLOSE_CODES.OUTDATED, END_REASON.OUTDATED],
    [CLOSE_CODES.LEAVE, END_REASON.LEFT],
  ];
  it.each(cases)("close code %i ends with its own reason and does not reconnect", (code, reason) => {
    const { client, harness } = online();
    harness.socket.drop(code);
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ENDED, endReason: reason });
    harness.advance(TIMING.BACKOFF_CAP_MS * 3);
    expect(harness.sockets).toHaveLength(1);
  });

  it("keeps the reason a join was refused", () => {
    const { client, harness } = setup(JOIN);
    client.start();
    harness.socket.open();
    harness.socket.receive({ type: SERVER_MESSAGE.ERROR, code: ERROR_CODE.ROOM_FULL, message: "Full." });
    harness.socket.drop(CLOSE_CODES.JOIN_REFUSED);
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ENDED, endReason: END_REASON.REFUSED, refusal: ERROR_CODE.ROOM_FULL });
  });

  it("treats a room.closed message followed by any close as the room being over", () => {
    const { client, harness } = online();
    harness.socket.receive({ type: SERVER_MESSAGE.ROOM_CLOSED });
    harness.socket.drop(1006);
    expect(client.getState().endReason).toBe(END_REASON.ROOM_CLOSED);
  });

  it("fails commands that were waiting when it ends", async () => {
    const { client, harness } = online();
    const waiting = client.send({ type: COMMAND_TYPE.GAME_START });
    harness.socket.drop(CLOSE_CODES.KICKED);
    await expect(waiting).resolves.toMatchObject({ ok: false, code: COMMAND_OFFLINE });
  });

  it("leaves by telling the server and ending", async () => {
    const { client, harness } = online();
    const leaving = client.leave();
    expect(harness.socket.frames().some((frame) => frame.type === COMMAND_TYPE.ROOM_LEAVE)).toBe(true);
    harness.socket.drop(CLOSE_CODES.LEAVE);
    await leaving;
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ENDED, endReason: END_REASON.LEFT });
  });

  it("leaves even if the server never answers", async () => {
    const { client, harness } = online();
    const leaving = client.leave();
    harness.advance(TIMING.LEAVE_WAIT_MS);
    await leaving;
    expect(client.getState().endReason).toBe(END_REASON.LEFT);
  });

  it("can reconnect after another tab took over", () => {
    const { client, harness } = online();
    harness.socket.drop(CLOSE_CODES.REPLACED);
    client.reconnect();
    expect(harness.sockets).toHaveLength(2);
    harness.socket.open();
    expect(harness.socket.frames()[0]).toMatchObject({ resume: { playerId: "p1" } });
    expect(client.getState()).toMatchObject({ endReason: null, connection: CONNECTION.CONNECTING });
  });
});

describe("old commands", () => {
  it("are dropped instead of replayed after a long outage", async () => {
    const { client, harness } = online();
    const stale = client.send({ type: COMMAND_TYPE.GAME_START });
    harness.socket.drop(1006);
    harness.advance(TIMING.COMMAND_TTL_MS + 5_000);
    harness.socket.open();
    harness.socket.receive(welcome());
    await expect(stale).resolves.toMatchObject({ ok: false, code: COMMAND_OFFLINE });
    expect(harness.socket.frames().filter((frame) => frame.type === COMMAND_TYPE.GAME_START)).toHaveLength(0);
  });
});

describe("chat and reactions", () => {
  const chatMessage = (id: string, text = "hi", from = "p2") => ({ id, from, text, at: 1 });

  it("sends a chat frame and resolves when the echo with its ref arrives", async () => {
    const { client, harness } = online();
    const result = client.sendChat("hello");
    const frame = harness.socket.frames().find((candidate) => candidate.type === CLIENT_MESSAGE.CHAT);
    expect(frame).toMatchObject({ text: "hello" });
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT, message: chatMessage("m1", "hello", "p1"), ref: frame?.ref });
    await expect(result).resolves.toEqual({ ok: true });
    expect(client.getState().chat.map((message) => message.id)).toEqual(["m1"]);
  });

  it("resolves with the server's reason when the message is refused", async () => {
    const { client, harness } = online();
    const result = client.sendChat("see http://x.com");
    const frame = harness.socket.frames().find((candidate) => candidate.type === CLIENT_MESSAGE.CHAT);
    harness.socket.receive({ type: SERVER_MESSAGE.ERROR, code: ERROR_CODE.CHAT_REFUSED, message: "Links aren't allowed in chat.", cmdId: frame?.ref });
    await expect(result).resolves.toEqual({ ok: false, message: "Links aren't allowed in chat." });
    expect(client.getState().problem).toBeNull();
  });

  it("gives up on a message the room never answers", async () => {
    const { client, harness } = online();
    const result = client.sendChat("anyone there?");
    harness.advance(TIMING.CHAT_WAIT_MS + 1);
    await expect(result).resolves.toMatchObject({ ok: false });
  });

  it("never queues a message while offline", async () => {
    const { client } = setup();
    await expect(client.sendChat("hello")).resolves.toMatchObject({ ok: false });
  });

  it("shows other people's messages once, in order, ignoring a repeat", () => {
    const { client, harness } = online();
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT, message: chatMessage("a", "one") });
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT, message: chatMessage("b", "two") });
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT, message: chatMessage("a", "one") });
    expect(client.getState().chat.map((message) => message.text)).toEqual(["one", "two"]);
  });

  it("replaces what is shown with the server's history after connecting", () => {
    const { client, harness } = online();
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT, message: chatMessage("old", "stale") });
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT_HISTORY, messages: [chatMessage("a", "one"), chatMessage("b", "two")] });
    expect(client.getState().chat.map((message) => message.id)).toEqual(["a", "b"]);
  });

  it("ignores malformed chat messages", () => {
    const { client, harness } = online();
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT, message: { id: 5 } });
    harness.socket.receive({ type: SERVER_MESSAGE.CHAT_HISTORY, messages: "nope" });
    expect(client.getState().chat).toEqual([]);
  });

  it("keeps the newest reactions, each with a rising sequence number", () => {
    const { client, harness } = online();
    for (let i = 0; i < TIMING.MAX_QUEUED_REACTIONS + 3; i++) harness.socket.receive({ type: SERVER_MESSAGE.REACTION, id: `r${i}`, from: "p2", emoji: "🔥" });
    const reactions = client.getState().reactions;
    expect(reactions).toHaveLength(TIMING.MAX_QUEUED_REACTIONS);
    expect(reactions[reactions.length - 1]?.seq).toBe(TIMING.MAX_QUEUED_REACTIONS + 3);
  });

  it("sends a reaction only while online", () => {
    const { client, harness } = online();
    client.sendReaction(REACTION_EMOJI[0]);
    expect(harness.socket.frames().some((frame) => frame.type === CLIENT_MESSAGE.REACTION && frame.emoji === REACTION_EMOJI[0])).toBe(true);
    const offline = setup();
    offline.client.sendReaction(REACTION_EMOJI[0]);
    expect(offline.harness.sockets).toHaveLength(0);
  });
});

describe("asking to join an open room", () => {
  const pending = { ...welcome("r1", "tok-request-0123456789"), pending: true };

  function asking() {
    const identity = vi.fn();
    const context = setup(JOIN, identity);
    context.client.start();
    context.harness.socket.open();
    context.harness.socket.receive(pending);
    return { ...context, identity };
  }

  it("waits, and keeps no seat until the host says yes", () => {
    const { client, harness, identity } = asking();
    expect(client.getState()).toMatchObject({ waiting: true, room: null });
    expect(identity).not.toHaveBeenCalled();
    harness.socket.receive(snapshot(2));
    expect(client.getState().waiting).toBe(false);
    expect(identity).toHaveBeenCalledWith({ playerId: "r1", token: "tok-request-0123456789", epoch: "e1" });
  });

  it("ends when the host does not let them in", () => {
    const { client, harness } = asking();
    harness.socket.drop(CLOSE_CODES.DECLINED);
    expect(client.getState()).toMatchObject({ connection: CONNECTION.ENDED, endReason: END_REASON.DECLINED });
  });
});
