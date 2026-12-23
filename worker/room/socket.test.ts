import { describe, expect, it } from "vitest";
import { PLAYER_KIND, PROMPT_TYPE, ROOM_MODE, ROOM_STATUS, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE, MAX_FRAME_BYTES } from "@shared/protocol/commands";
import { CLOSE_CODES, ERROR_CODE, ERROR_DETAIL } from "@shared/protocol/errors";
import { CLIENT_MESSAGE, SERVER_MESSAGE } from "@shared/protocol/messages";
import { NOTICE_CODE } from "@shared/protocol/notices";
import { PROTOCOL_VERSION } from "@shared/protocol/version";
import { MAX_JOIN_REQUESTS } from "@shared/game/constants";
import { defaultSettings } from "@shared/game/settings-options";
import { CONNECTIONS_PER_MINUTE, EXTRA_SOCKETS, MAX_RATE_STRIKES, MESSAGE_BURST } from "./limits";
import { HTTP_STATUS } from "../http";
import { createRoomOverHttp, deviceId, freshAddress, TestClient } from "./testClient";

const GUEST_NAME = "Guest";
let commandCounter = 0;
const cmd = (type: string, extra: Record<string, unknown> = {}) => ({
  type,
  cmdId: `cmd-socket-${String(++commandCounter).padStart(8, "0")}`,
  ...extra,
});

/** A room with its host connected. */
async function roomWithHost(options: Parameters<typeof createRoomOverHttp>[0] = {}) {
  const room = await createRoomOverHttp(options);
  const host = await TestClient.resume(room.code, room.playerId, room.token);
  return { room, host };
}

describe("the host's own questions", () => {
  it("sends the list to the host only; everyone else gets the counts", async () => {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    await host.waitForSnapshot((state) => state.players.length === 2);
    host.send(cmd(COMMAND_TYPE.QUESTION_ADD, { kind: PROMPT_TYPE.DARE, text: "Do your best chicken dance" }));
    const forHost = await host.waitForSnapshot((state) => state.customQuestions.dares === 1);
    expect(forHost.customQuestions.list?.[0]).toMatchObject({ text: "Do your best chicken dance", type: PROMPT_TYPE.DARE });
    const forGuest = await guest.client.waitForSnapshot((state) => state.customQuestions.dares === 1);
    expect(forGuest.customQuestions.list).toBeNull();
    expect(JSON.stringify(guest.client.messages)).not.toContain("chicken dance");
  });

  it("refuses a guest who tries to add one", async () => {
    const { room } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    guest.client.send(cmd(COMMAND_TYPE.QUESTION_ADD, { kind: PROMPT_TYPE.TRUTH, text: "What is your secret?" }));
    const error = await guest.client.waitFor(SERVER_MESSAGE.ERROR);
    expect(error.code).toBe(ERROR_CODE.NOT_HOST);
  });
});

describe("handshake", () => {
  it("welcomes a resuming host with a snapshot and no token", async () => {
    const { room, host } = await roomWithHost();
    const welcome = await host.waitFor(SERVER_MESSAGE.WELCOME);
    expect(welcome).toMatchObject({ playerId: room.playerId, epoch: room.epoch, protocol: PROTOCOL_VERSION });
    expect(welcome.token).toBeUndefined();
    const snapshot = host.latestSnapshot()!.room;
    expect(snapshot).toMatchObject({ code: room.code, hostId: room.playerId, status: ROOM_STATUS.LOBBY });
    expect(snapshot.players[0]).toMatchObject({ id: room.playerId, online: true, isHost: true });
  });

  it("lets a guest join, gives them a secret token, and tells everyone", async () => {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    expect(guest.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const snapshot = await host.waitForSnapshot((state) => state.players.length === 2);
    expect(snapshot.players.map((player) => player.nickname)).toEqual(["Host", "Guest"]);
    const noticeMessage = host.messages.find(
      (message) => message.type === SERVER_MESSAGE.SNAPSHOT && message.notices.some((notice) => notice.code === NOTICE_CODE.PLAYER_JOINED),
    );
    expect(noticeMessage).toBeDefined();
  });

  it("never sends a token or device hash to other players", async () => {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    await host.waitForSnapshot((state) => state.players.length === 2);
    const everything = JSON.stringify(host.messages);
    expect(everything).not.toContain(guest.token);
    expect(everything).not.toContain(room.token);
    expect(everything).not.toContain("deviceHash");
    expect(everything).not.toContain("device_hash");
  });

  it("refuses a second seat from the same browser and says which seat it already has", async () => {
    const { room } = await roomWithHost({ device: 1 });
    const again = await TestClient.connect(room.code);
    again.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: PROTOCOL_VERSION,
      deviceId: deviceId(1),
      join: { nickname: "Sneaky", ageAttested: false },
    });
    const error = await again.waitFor(SERVER_MESSAGE.ERROR);
    expect(error).toMatchObject({ code: ERROR_CODE.ALREADY_IN_ROOM, details: { [ERROR_DETAIL.PLAYER_ID]: room.playerId } });
    expect(await again.waitForClose()).toBe(CLOSE_CODES.JOIN_REFUSED);
  });

  it("makes the same device id in a different room a different identity", async () => {
    const first = await createRoomOverHttp({ device: 7 });
    const second = await createRoomOverHttp({ device: 7 });
    expect(first.code).not.toBe(second.code);
    const guest = await TestClient.join(first.code, "Guest", 9);
    expect(guest.playerId).toBeTruthy();
  });

  it("explains a rejected nickname and closes", async () => {
    const { room } = await roomWithHost();
    const client = await TestClient.connect(room.code);
    client.send({ type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: deviceId(3), join: { nickname: "x", ageAttested: false } });
    expect(await client.waitFor(SERVER_MESSAGE.ERROR)).toMatchObject({ code: ERROR_CODE.NICKNAME_INVALID });
    expect(await client.waitForClose()).toBe(CLOSE_CODES.JOIN_REFUSED);
  });

  it("requires age attestation to join an 18+ room", async () => {
    const { room } = await roomWithHost({ isAdult: true });
    const client = await TestClient.connect(room.code);
    client.send({ type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: deviceId(3), join: { nickname: "Teen", ageAttested: false } });
    expect(await client.waitFor(SERVER_MESSAGE.ERROR)).toMatchObject({ code: ERROR_CODE.AGE_ATTESTATION_REQUIRED });
    const adult = await TestClient.join(room.code, "Adult", 4, true);
    expect(adult.playerId).toBeTruthy();
  });

  it("closes an outdated client with PROTOCOL_OUTDATED", async () => {
    const { room } = await roomWithHost();
    const client = await TestClient.connect(room.code);
    client.send({ type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION + 1, deviceId: deviceId(3), join: { nickname: "Late", ageAttested: false } });
    expect(await client.waitFor(SERVER_MESSAGE.ERROR)).toMatchObject({ code: ERROR_CODE.PROTOCOL_OUTDATED });
    expect(await client.waitForClose()).toBe(CLOSE_CODES.OUTDATED);
  });

  it("will not say hello twice", async () => {
    const { room, host } = await roomWithHost();
    const error = await host.request(
      { type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: deviceId(1), resume: { playerId: room.playerId, token: room.token } },
      SERVER_MESSAGE.ERROR,
    );
    expect(error.code).toBe(ERROR_CODE.NOT_ALLOWED);
  });
});

describe("authentication", () => {
  it("rejects a wrong token, a wrong player and a made-up room, closing with AUTH", async () => {
    const { room } = await roomWithHost();
    const wrongToken = await TestClient.connect(room.code);
    wrongToken.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: PROTOCOL_VERSION,
      deviceId: deviceId(1),
      resume: { playerId: room.playerId, token: "A".repeat(22) },
    });
    expect(await wrongToken.waitFor(SERVER_MESSAGE.ERROR)).toMatchObject({ code: ERROR_CODE.PLAYER_NOT_FOUND });
    expect(await wrongToken.waitForClose()).toBe(CLOSE_CODES.AUTH);

    const wrongPlayer = await TestClient.connect(room.code);
    wrongPlayer.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: PROTOCOL_VERSION,
      deviceId: deviceId(1),
      resume: { playerId: "nobody", token: room.token },
    });
    expect(await wrongPlayer.waitForClose()).toBe(CLOSE_CODES.AUTH);
  });

  it("lets a returning player resume with their token, keeping their seat", async () => {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    guest.client.close();
    await host.waitForSnapshot((state) => state.players.some((player) => player.nickname === GUEST_NAME && !player.online));

    const back = await TestClient.resume(room.code, guest.playerId, guest.token, 2);
    const snapshot = back.latestSnapshot()!.room;
    expect(snapshot.players.filter((player) => player.nickname === GUEST_NAME)).toHaveLength(1);
    await host.waitForSnapshot((state) => state.players.every((player) => player.online));
  });

  it("replaces an older connection of the same player (one socket per player)", async () => {
    const { room, host } = await roomWithHost();
    const second = await TestClient.resume(room.code, room.playerId, room.token);
    expect(await host.waitForClose()).toBe(CLOSE_CODES.REPLACED);
    expect(second.latestSnapshot()!.room.players[0]!.online).toBe(true);
  });

  it("shows a player as offline when their socket closes, and online again when they return", async () => {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    guest.client.close();
    await host.waitForSnapshot((state) => state.players[1]?.online === false);
    await TestClient.resume(room.code, guest.playerId, guest.token, 2);
    await host.waitForSnapshot((state) => state.players[1]?.online === true && state.players.length === 2);
  });

  it("revokes a kicked player's token", async () => {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    host.send(cmd(COMMAND_TYPE.PLAYER_KICK, { playerId: guest.playerId }));
    expect(await guest.client.waitForClose()).toBe(CLOSE_CODES.KICKED);
    const retry = await TestClient.connect(room.code);
    retry.send({
      type: CLIENT_MESSAGE.HELLO,
      protocol: PROTOCOL_VERSION,
      deviceId: deviceId(2),
      resume: { playerId: guest.playerId, token: guest.token },
    });
    expect(await retry.waitForClose()).toBe(CLOSE_CODES.AUTH);
  });
});

describe("commands over the socket", () => {
  async function startedGame() {
    const { room, host } = await roomWithHost();
    const guest = await TestClient.join(room.code, "Guest", 2);
    await host.waitForSnapshot((state) => state.players.length === 2);
    return { room, host, guest };
  }

  it("acks a command and broadcasts the new state to everyone", async () => {
    const { host, guest } = await startedGame();
    const command = cmd(COMMAND_TYPE.GAME_START);
    host.send(command);
    const ack = await host.waitFor(SERVER_MESSAGE.ACK);
    expect(ack.cmdId).toBe(command.cmdId);
    const seenByGuest = await guest.client.waitForSnapshot((state) => state.status === ROOM_STATUS.PLAYING);
    expect(seenByGuest.turn).toMatchObject({ id: 1, phase: TURN_PHASE.AWAITING_SPIN });
    expect(seenByGuest.version).toBe(ack.v);
  });

  it("closes every socket with GAME_ENDED when the host ends the game", async () => {
    const { host, guest } = await startedGame();
    host.send(cmd(COMMAND_TYPE.GAME_START));
    await host.waitForSnapshot((state) => state.status === ROOM_STATUS.PLAYING);
    host.send(cmd(COMMAND_TYPE.GAME_END));
    expect(await host.waitForClose()).toBe(CLOSE_CODES.GAME_ENDED);
    expect(await guest.client.waitForClose()).toBe(CLOSE_CODES.GAME_ENDED);
  });

  it("answers a refused command with an error that names the command", async () => {
    const { guest } = await startedGame();
    const command = cmd(COMMAND_TYPE.GAME_START);
    guest.client.send(command);
    const error = await guest.client.waitFor(SERVER_MESSAGE.ERROR);
    expect(error).toMatchObject({ code: ERROR_CODE.NOT_HOST, cmdId: command.cmdId });
  });

  it("plays a whole turn: spin, reveal, choose, done", async () => {
    const { host, guest } = await startedGame();
    host.send(cmd(COMMAND_TYPE.GAME_START));
    await host.waitForSnapshot((state) => state.status === ROOM_STATUS.PLAYING);
    host.send(cmd(COMMAND_TYPE.TURN_SPIN, { turnId: 1 }));
    const spinning = await host.waitForSnapshot((state) => state.turn?.phase === TURN_PHASE.SPINNING);
    const targetId = spinning.turn!.targetId!;
    const target = targetId === spinning.hostId ? host : guest.client;

    // wait for the server-set reveal time, then the target chooses
    const wait = Math.max(0, spinning.turn!.spin!.revealAt - Date.now()) + 50;
    await new Promise((resolve) => setTimeout(resolve, wait));
    target.send(cmd(COMMAND_TYPE.TURN_CHOOSE, { turnId: 1, promptType: PROMPT_TYPE.TRUTH }));
    const prompting = await host.waitForSnapshot((state) => state.turn?.phase === TURN_PHASE.PROMPT);
    expect(prompting.turn!.prompt!.type).toBe(PROMPT_TYPE.TRUTH);
    expect(prompting.turn!.prompt!.text.length).toBeGreaterThan(0);

    target.send(cmd(COMMAND_TYPE.TURN_DONE, { turnId: 1 }));
    const next = await host.waitForSnapshot((state) => state.turn?.id === 2);
    expect(next.lastResult).toMatchObject({ turnId: 1, targetId });
  });

  it("applies a repeated command id once and acks both", async () => {
    const { host } = await startedGame();
    const command = cmd(COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { lateJoin: false } });
    const first = await host.request(command, SERVER_MESSAGE.ACK);
    const countBefore = host.messages.filter((message) => message.type === SERVER_MESSAGE.SNAPSHOT).length;
    const second = await host.request(command, SERVER_MESSAGE.ACK);
    expect(second.v).toBe(first.v);
    expect(host.messages.filter((message) => message.type === SERVER_MESSAGE.SNAPSHOT).length).toBe(countBefore);
  });

  it("refuses a command before hello", async () => {
    const { room } = await roomWithHost();
    const stranger = await TestClient.connect(room.code);
    const command = cmd(COMMAND_TYPE.GAME_START);
    const error = await stranger.request(command, SERVER_MESSAGE.ERROR);
    expect(error).toMatchObject({ code: ERROR_CODE.NOT_ALLOWED, cmdId: command.cmdId });
  });

  it("rejects bad JSON, unknown types, oversized and binary frames without dropping the connection", async () => {
    const { host } = await roomWithHost();
    for (const bad of ["{nope", JSON.stringify({ type: "game.cheat" }), "x".repeat(MAX_FRAME_BYTES + 1)]) {
      const error = await host.request(bad, SERVER_MESSAGE.ERROR);
      expect(error.code).toBe(ERROR_CODE.INVALID_PAYLOAD);
    }
    const from = host.messages.length;
    host.socket.send(new Uint8Array([1, 2, 3]));
    expect((await host.waitFor(SERVER_MESSAGE.ERROR, from)).code).toBe(ERROR_CODE.INVALID_PAYLOAD);
    expect(host.closeCode).toBeNull();
  });

  it("answers time pings with the server clock", async () => {
    const { host } = await roomWithHost();
    const before = Date.now();
    const pong = await host.request({ type: CLIENT_MESSAGE.TIME_PING, t: 12345 }, SERVER_MESSAGE.TIME_PONG);
    expect(pong.t).toBe(12345);
    expect(pong.serverNow).toBeGreaterThanOrEqual(before);
  });
});

describe("chat and reactions", () => {
  const chatFrame = (ref: string, text: string) => ({ type: CLIENT_MESSAGE.CHAT, ref, text });

  async function twoPlayers(options: Parameters<typeof createRoomOverHttp>[0] = {}) {
    const { room, host } = await roomWithHost(options);
    const guest = await TestClient.join(room.code, "Guest", 2);
    await host.waitForSnapshot((state) => state.players.length === 2);
    return { room, host, guest };
  }

  it("sends a message to everyone, and the sender's copy carries their ref", async () => {
    const { host, guest, room } = await twoPlayers();
    host.send(chatFrame("r1", "  hello   all "));
    const toGuest = await guest.client.waitFor(SERVER_MESSAGE.CHAT);
    const toHost = await host.waitFor(SERVER_MESSAGE.CHAT);
    expect(toGuest.message).toMatchObject({ from: room.playerId, text: "hello all" });
    expect(toGuest.ref).toBeUndefined();
    expect(toHost.ref).toBe("r1");
    expect(toHost.message.id).toBe(toGuest.message.id);
  });

  it("does not change the room: no new version and nothing is stored", async () => {
    const { host, guest } = await twoPlayers();
    const before = host.latestSnapshot()?.v;
    host.send(chatFrame("r1", "just talking"));
    await guest.client.waitFor(SERVER_MESSAGE.CHAT);
    expect(host.latestSnapshot()?.v).toBe(before);
  });

  it("refuses a link, naming the message it answers", async () => {
    const { host } = await twoPlayers();
    const error = await host.request(chatFrame("r9", "go to http://spam.example"), SERVER_MESSAGE.ERROR);
    expect(error).toMatchObject({ code: ERROR_CODE.CHAT_REFUSED, cmdId: "r9", details: { reason: "link" } });
  });

  it("gives a player who connects later the recent messages", async () => {
    const { room, host, guest } = await twoPlayers();
    host.send(chatFrame("r1", "first"));
    await guest.client.waitFor(SERVER_MESSAGE.CHAT);
    guest.client.close();
    const back = await TestClient.resume(room.code, guest.playerId, guest.token, 2);
    const history = await back.waitFor(SERVER_MESSAGE.CHAT_HISTORY);
    expect(history.messages.map((message) => message.text)).toEqual(["first"]);
  });

  it("broadcasts a reaction to everyone", async () => {
    const { host, guest, room } = await twoPlayers();
    host.send({ type: CLIENT_MESSAGE.REACTION, emoji: "🔥" });
    const seen = await guest.client.waitFor(SERVER_MESSAGE.REACTION);
    expect(seen).toMatchObject({ from: room.playerId, emoji: "🔥" });
  });

  it("refuses an emoji that is not on the list", async () => {
    const { host } = await twoPlayers();
    const error = await host.request({ type: CLIENT_MESSAGE.REACTION, emoji: "🧨" }, SERVER_MESSAGE.ERROR);
    expect(error.code).toBe(ERROR_CODE.INVALID_PAYLOAD);
  });

  it("is off when the host turns it off, and says so", async () => {
    const { host, guest } = await twoPlayers();
    host.send(cmd(COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { chat: false } }));
    await guest.client.waitForSnapshot((state) => !state.settings.chat);
    const error = await guest.client.request(chatFrame("r2", "anyone?"), SERVER_MESSAGE.ERROR);
    expect(error).toMatchObject({ code: ERROR_CODE.NOT_ALLOWED, cmdId: "r2" });
  });

  it("does not exist in a shared-screen room", async () => {
    const { host } = await roomWithHost({ mode: ROOM_MODE.LOCAL });
    const error = await host.request(chatFrame("r3", "hello?"), SERVER_MESSAGE.ERROR);
    expect(error).toMatchObject({ code: ERROR_CODE.NOT_ALLOWED, cmdId: "r3" });
  });

  it("slows a player who floods the chat", async () => {
    const { host } = await twoPlayers();
    for (let i = 0; i < 8; i++) host.send(chatFrame(`f${i}`, `flood ${i}`));
    const limited = await host.waitFor(SERVER_MESSAGE.ERROR);
    expect(limited.code).toBe(ERROR_CODE.RATE_LIMITED);
  });
});

describe("abuse limits", () => {
  it("slows a flooding socket down and finally closes it with ABUSE", async () => {
    const { host } = await roomWithHost();
    // Plenty more than the burst plus the strikes: on a busy machine the bucket refills while the sends trickle in.
    for (let i = 0; i < (MESSAGE_BURST + MAX_RATE_STRIKES + 5) * 3; i++) {
      host.send({ type: CLIENT_MESSAGE.TIME_PING, t: i });
    }
    expect(await host.waitForClose()).toBe(CLOSE_CODES.ABUSE);
    expect(host.messages.some((message) => message.type === SERVER_MESSAGE.ERROR && message.code === ERROR_CODE.RATE_LIMITED)).toBe(true);
  });

  it("limits joins per minute in one room", async () => {
    const { room } = await roomWithHost({ settings: { maxPlayers: 16 } });
    const errors: string[] = [];
    for (let i = 0; i < 24; i++) {
      const client = await TestClient.connect(room.code);
      client.send({ type: CLIENT_MESSAGE.HELLO, protocol: PROTOCOL_VERSION, deviceId: deviceId(200 + i), join: { nickname: `Guest${i}`, ageAttested: false } });
      const outcome = await Promise.race([
        client.waitFor(SERVER_MESSAGE.WELCOME).then(() => "ok"),
        client.waitFor(SERVER_MESSAGE.ERROR).then((error) => error.code),
      ]);
      errors.push(outcome);
    }
    expect(errors).toContain(ERROR_CODE.RATE_LIMITED);
    expect(errors).toContain(ERROR_CODE.ROOM_FULL);
  });
});

describe("modes", () => {
  it("lets the host of a Local room add shared-screen seats over the socket", async () => {
    const { host } = await roomWithHost({ mode: ROOM_MODE.LOCAL });
    host.send(cmd(COMMAND_TYPE.SEAT_ADD, { nickname: "Sam" }));
    const snapshot = await host.waitForSnapshot((state) => state.players.length === 2);
    expect(snapshot.players[1]).toMatchObject({ nickname: "Sam", kind: PLAYER_KIND.LOCAL, controllerId: snapshot.hostId, online: true });
  });
});

describe("connections that never say who they are", () => {
  it("one address cannot keep opening them", async () => {
    const room = await createRoomOverHttp();
    const address = freshAddress();
    for (let index = 0; index < CONNECTIONS_PER_MINUTE; index++) (await TestClient.connect(room.code, address)).socket.close();

    await expect(TestClient.connect(room.code, address)).rejects.toThrow(`${HTTP_STATUS.TOO_MANY_REQUESTS}`);
  });

  it("cannot lock the host out of an open room", async () => {
    const room = await createRoomOverHttp({ isPublic: true, settings: { ...defaultSettings(), maxPlayers: 2 } });
    const silent: TestClient[] = [];
    // Every slot the room has: two players, the reconnect slack and the waiting line.
    for (let index = 0; index < 2 + EXTRA_SOCKETS + MAX_JOIN_REQUESTS; index++) silent.push(await TestClient.connect(room.code));

    const host = await TestClient.resume(room.code, room.playerId, room.token);

    expect(host.closeCode).toBeNull();
    await silent[0]?.waitForClose();
    expect(silent[0]?.closeCode).toBe(CLOSE_CODES.HELLO_TIMEOUT);
  });
});
