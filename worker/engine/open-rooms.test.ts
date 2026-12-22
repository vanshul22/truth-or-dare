import { describe, expect, it } from "vitest";
import { JOIN_REQUEST_EXPIRES_MS, MAX_BLOCKED_DEVICES, MAX_JOIN_REQUESTS } from "@shared/game/constants";
import { ROOM_MODE } from "@shared/game/enums";
import { createPromptProvider } from "@shared/game/prompts";
import { seededRng } from "@shared/game/rng";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { CLOSE_CODES, ERROR_CODE } from "@shared/protocol/errors";
import { deadlines } from "./lifecycle";
import { DEADLINE_TYPE, EFFECT_TYPE } from "./enums";
import { buildSnapshot } from "./snapshot";
import { createRoom } from "./state";
import { fixturePrompts, TestGame } from "./testkit";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);

/** An open room with its host, and a helper that asks to join as a stranger. */
function openRoom(settings = {}) {
  const game = new TestGame({ isPublic: true, settings });
  const ask = (name: string, device: string | null = `device-${name}`) => {
    const result = game.join(name, device);
    const queued = game.lastEffects.find((effect) => effect.type === EFFECT_TYPE.QUEUED);
    return { result, requestId: queued?.type === EFFECT_TYPE.QUEUED ? queued.requestId : null };
  };
  return { game, ask };
}

describe("creating an open room", () => {
  const ctx = () => ({ now: 5, rng: seededRng(1), prompts: createPromptProvider(fixturePrompts()), newId: () => "host-1" });
  const base = { code: "ABC234", epoch: "e1", mode: ROOM_MODE.REMOTE, isAdult: false, isPublic: true, hostNickname: "Riya", hostDeviceHash: "dev-1", ageAttested: true };

  it("makes a remote, all-ages room with chat off and approval on", () => {
    const result = createRoom(base, ctx());
    expect(result.ok && result.state).toMatchObject({ isPublic: true, isAdult: false, joinRequests: [], blocked: [] });
    expect(result.ok && result.state.settings).toMatchObject({ chat: false, joinApproval: true, allowPhotos: false });
  });

  it("keeps chat off even if the request asked for it (the host can turn it on in the lobby)", () => {
    const result = createRoom({ ...base, settings: { chat: true } }, ctx());
    expect(result.ok && result.state.settings.chat).toBe(false);
  });

  it("needs the host to confirm they are an adult", () => {
    expect(createRoom({ ...base, ageAttested: false }, ctx())).toMatchObject({ ok: false, error: { code: ERROR_CODE.AGE_ATTESTATION_REQUIRED } });
  });

  it("cannot be 18+, shared-screen or have photos", () => {
    expect(createRoom({ ...base, isAdult: true }, ctx())).toMatchObject({ ok: false, error: { code: ERROR_CODE.INVALID_PAYLOAD } });
    expect(createRoom({ ...base, mode: ROOM_MODE.LOCAL }, ctx())).toMatchObject({ ok: false, error: { code: ERROR_CODE.INVALID_PAYLOAD } });
    expect(createRoom({ ...base, settings: { allowPhotos: true } }, ctx())).toMatchObject({ ok: false, error: { code: ERROR_CODE.INVALID_PAYLOAD } });
  });

  it("is a private room unless asked", () => {
    const result = createRoom({ ...base, isPublic: undefined, ageAttested: false }, ctx());
    expect(result.ok && result.state.isPublic).toBe(false);
  });
});

describe("asking to join an open room", () => {
  it("is refused without the adult confirmation", () => {
    const { game } = openRoom();
    expect(errorCode(game.join("Stranger", "device-s", false))).toBe(ERROR_CODE.AGE_ATTESTATION_REQUIRED);
  });

  it("waits with the host instead of taking a seat", () => {
    const { game, ask } = openRoom();
    const { result, requestId } = ask("Stranger");
    expect(result.ok).toBe(true);
    expect(requestId).not.toBeNull();
    expect(game.state.players).toHaveLength(1);
    expect(game.state.joinRequests).toEqual([expect.objectContaining({ id: requestId, nickname: "Stranger" })]);
  });

  it("checks the nickname straight away", () => {
    const { game } = openRoom();
    expect(errorCode(game.join("x", "device-x"))).toBe(ERROR_CODE.NICKNAME_INVALID);
    expect(game.state.joinRequests).toHaveLength(0);
  });

  it("only tells the host who is waiting, and never shows a device hash", () => {
    const { game, ask } = openRoom();
    ask("Stranger");
    const host = buildSnapshot(game.state, game.now, true);
    const others = buildSnapshot(game.state, game.now, false);
    expect(host.joinRequests).toEqual([{ id: game.state.joinRequests[0]!.id, nickname: "Stranger" }]);
    expect(others.joinRequests).toBeNull();
    expect(JSON.stringify(host)).not.toContain("device-Stranger");
    expect(host.isPublic).toBe(true);
  });

  it("replaces an earlier request from the same browser", () => {
    const { game, ask } = openRoom();
    const first = ask("Stranger", "device-same");
    const second = ask("Stranger2", "device-same");
    expect(game.state.joinRequests).toHaveLength(1);
    expect(game.state.joinRequests[0]!.id).toBe(second.requestId);
    expect(game.lastEffects).toContainEqual({ type: EFFECT_TYPE.DISCONNECT, playerId: first.requestId, closeCode: CLOSE_CODES.REPLACED });
  });

  it("holds only a few at a time", () => {
    const { game, ask } = openRoom();
    for (let i = 0; i < MAX_JOIN_REQUESTS; i++) ask(`Guest${i}x`);
    expect(errorCode(game.join("OneTooMany", "device-extra"))).toBe(ERROR_CODE.RATE_LIMITED);
  });

  it("is dropped when the person closes the page", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    game.presence(requestId!, false);
    expect(game.state.joinRequests).toHaveLength(0);
  });

  it("is turned down when the host does not answer in time", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    expect(deadlines(game.state)).toContainEqual({ type: DEADLINE_TYPE.REQUEST_EXPIRE, at: game.now + JOIN_REQUEST_EXPIRES_MS, playerId: requestId });
    game.advanceAndTick(JOIN_REQUEST_EXPIRES_MS + 1);
    expect(game.state.joinRequests).toHaveLength(0);
    expect(game.lastEffects).toContainEqual({ type: EFFECT_TYPE.DISCONNECT, playerId: requestId, closeCode: CLOSE_CODES.DECLINED });
  });

  it("joins at once when the host turns approval off", () => {
    const { game } = openRoom({ joinApproval: false });
    expect(game.join("Stranger", "device-s").ok).toBe(true);
    expect(game.state.players).toHaveLength(2);
    expect(game.state.joinRequests).toHaveLength(0);
  });

  it("is not asked for in a private room, whatever the approval setting says", () => {
    const game = new TestGame();
    expect(game.state.settings.joinApproval).toBe(true);
    game.join("Friend", "device-f", false);
    expect(game.state.players).toHaveLength(2);
  });
});

describe("the host's answer", () => {
  it("lets someone in with the id they were given, so their token keeps working", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    const result = game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId });
    expect(result.ok).toBe(true);
    expect(game.state.joinRequests).toHaveLength(0);
    expect(game.state.players.map((player) => player.id)).toContain(requestId);
    expect(game.player(requestId!)).toMatchObject({ nickname: "Stranger", ageAttested: true, deviceHash: "device-Stranger" });
    expect(game.lastEffects).toContainEqual({ type: EFFECT_TYPE.JOINED, playerId: requestId });
  });

  it("gives a clashing nickname a number", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Host", "device-other");
    game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId }));
    expect(game.player(requestId!).nickname).not.toBe("Host");
  });

  it("can say no, and the person is closed out", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    expect(game.command(game.hostId, COMMAND_TYPE.JOIN_DECLINE, { requestId, block: false }).ok).toBe(true);
    expect(game.state.joinRequests).toHaveLength(0);
    expect(game.state.players).toHaveLength(1);
    expect(game.lastEffects).toContainEqual({ type: EFFECT_TYPE.DISCONNECT, playerId: requestId, closeCode: CLOSE_CODES.DECLINED });
    // without a block they may ask again
    expect(ask("Stranger").result.ok).toBe(true);
  });

  it("can block a browser for good", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_DECLINE, { requestId, block: true }));
    expect(errorCode(game.join("Stranger", "device-Stranger"))).toBe(ERROR_CODE.JOIN_DECLINED);
    // a different browser is not affected
    expect(ask("Other", "device-other").result.ok).toBe(true);
  });

  it("only the host can answer", () => {
    const { game, ask } = openRoom();
    const first = ask("First").requestId;
    game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId: first }));
    const second = ask("Second").requestId;
    expect(errorCode(game.command(first!, COMMAND_TYPE.JOIN_APPROVE, { requestId: second }))).toBe(ERROR_CODE.NOT_HOST);
    expect(errorCode(game.command(first!, COMMAND_TYPE.JOIN_DECLINE, { requestId: second, block: false }))).toBe(ERROR_CODE.NOT_HOST);
    expect(game.state.joinRequests).toHaveLength(1);
  });

  it("a person who is still waiting cannot send commands", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    expect(errorCode(game.command(requestId!, COMMAND_TYPE.GAME_START))).toBe(ERROR_CODE.PLAYER_NOT_FOUND);
  });

  it("answers PLAYER_NOT_FOUND for a request that is gone", () => {
    const { game } = openRoom();
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId: "gone-one" }))).toBe(ERROR_CODE.PLAYER_NOT_FOUND);
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.JOIN_DECLINE, { requestId: "gone-one", block: true }))).toBe(ERROR_CODE.PLAYER_NOT_FOUND);
  });

  it("will not seat more people than the room holds, and keeps the request", () => {
    const { game, ask } = openRoom({ maxPlayers: 2 });
    const first = ask("First").requestId;
    const second = ask("Second").requestId;
    game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId: first }));
    expect(errorCode(game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId: second }))).toBe(ERROR_CODE.ROOM_FULL);
    expect(game.state.joinRequests.map((request) => request.id)).toEqual([second]);
  });

  it("a removed stranger cannot walk straight back in", () => {
    const { game, ask } = openRoom();
    const { requestId } = ask("Stranger");
    game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_APPROVE, { requestId }));
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_KICK, { playerId: requestId }));
    expect(errorCode(game.join("Stranger", "device-Stranger"))).toBe(ERROR_CODE.JOIN_DECLINED);
  });

  it("keeps only the most recent blocked browsers", () => {
    const { game, ask } = openRoom();
    for (let i = 0; i < MAX_BLOCKED_DEVICES + 3; i++) {
      const { requestId } = ask(`Guest${i}x`, `device-${i}`);
      game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_DECLINE, { requestId, block: true }));
    }
    expect(game.state.blocked).toHaveLength(MAX_BLOCKED_DEVICES);
  });

  it("a private room does not block a kicked player", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_KICK, { playerId: guest }));
    expect(game.state.blocked).toEqual([]);
  });
});
