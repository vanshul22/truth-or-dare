import { describe, expect, it } from "vitest";
import { CLOSE_CODES } from "@shared/protocol/errors";
import { createRoom } from "./state";
import { fixturePrompts, TestGame } from "./testkit";
import { seededRng } from "@shared/game/rng";
import { createPromptProvider } from "@shared/game/prompts";
import type { EngineResult } from "./types";

const errorCode = (result: EngineResult) => (result.ok ? "OK" : result.error.code);

describe("createRoom", () => {
  const ctx = () => ({ now: 5, rng: seededRng(1), prompts: createPromptProvider(fixturePrompts()), newId: () => "host-1" });
  const base = {
    code: "ABC234",
    epoch: "e1",
    mode: "remote" as const,
    isAdult: false,
    hostNickname: "Riya",
    hostDeviceHash: "dev-1",
    ageAttested: false,
  };

  it("creates a lobby with the creator as a connected host", () => {
    const result = createRoom(base, ctx());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.hostId).toBe("host-1");
    expect(result.state).toMatchObject({
      status: "lobby",
      hostId: "host-1",
      version: 1,
      code: "ABC234",
      mode: "remote",
      isAdult: false,
      createdAt: 5,
      hardExpiresAt: 5 + 12 * 60 * 60_000,
    });
    expect(result.state.players).toHaveLength(1);
    expect(result.state.players[0]).toMatchObject({ nickname: "Riya", kind: "device", online: true, seat: 0, color: 0 });
  });

  it("requires the host to attest for an 18+ room", () => {
    const result = createRoom({ ...base, isAdult: true }, ctx());
    expect(result).toMatchObject({ ok: false, error: { code: "AGE_ATTESTATION_REQUIRED" } });
    expect(createRoom({ ...base, isAdult: true, ageAttested: true }, ctx()).ok).toBe(true);
  });

  it("rejects an invalid nickname", () => {
    expect(createRoom({ ...base, hostNickname: "x" }, ctx())).toMatchObject({
      ok: false,
      error: { code: "NICKNAME_INVALID", details: { reason: "TOO_SHORT" } },
    });
  });

  it("applies initial settings and rejects invalid ones", () => {
    const ok = createRoom({ ...base, settings: { spinner: "wheel", maxPlayers: 4 } }, ctx());
    expect(ok.ok && ok.state.settings).toMatchObject({ spinner: "wheel", maxPlayers: 4 });
    expect(createRoom({ ...base, settings: { deck: "couples-bold" } }, ctx())).toMatchObject({
      ok: false,
      error: { code: "INVALID_PAYLOAD" },
    });
    expect(createRoom({ ...base, isAdult: true, ageAttested: true, settings: { deck: "couples-bold" } }, ctx()).ok).toBe(true);
  });
});

describe("joining", () => {
  it("adds a connected player with a seat, a colour and notices", () => {
    const game = new TestGame();
    const result = game.join("Sam");
    expect(result.ok && result.changed).toBe(true);
    const sam = game.state.players[1]!;
    expect(sam).toMatchObject({ nickname: "Sam", kind: "device", online: true, seat: 1, color: 1, joinedAt: game.now });
    expect(game.state.version).toBe(2);
    expect(game.lastEffects).toContainEqual({ type: "joined", playerId: sam.id });
    expect(game.lastEffects).toContainEqual({
      type: "notice",
      code: "player.joined",
      params: { playerId: sam.id, nickname: "Sam" },
    });
  });

  it("gives duplicate names a number", () => {
    const game = new TestGame();
    game.join("Sam", "d1");
    game.join("sam", "d2");
    game.join("SAM", "d3");
    expect(game.state.players.map((p) => p.nickname)).toEqual(["Host", "Sam", "sam 2", "SAM 3"]);
  });

  it("rejects bad nicknames with the reason", () => {
    const game = new TestGame();
    const result = game.join("a");
    expect(result).toMatchObject({ ok: false, error: { code: "NICKNAME_INVALID", details: { reason: "TOO_SHORT" } } });
    expect(game.state.players).toHaveLength(1);
  });

  it("refuses a second seat from the same browser and says which seat it already has", () => {
    const game = new TestGame();
    game.join("Sam", "same-browser");
    const again = game.join("Other", "same-browser");
    expect(again).toMatchObject({ ok: false, error: { code: "ALREADY_IN_ROOM" } });
    expect(!again.ok && again.error.details).toEqual({ playerId: game.state.players[1]!.id });
    expect(game.join("Host2", "device-host").ok).toBe(false); // the host's own browser too
  });

  it("reports ALREADY_IN_ROOM even when the room is full", () => {
    const game = new TestGame({ settings: { maxPlayers: 2 } });
    game.join("Sam", "d1");
    expect(errorCode(game.join("Sam again", "d1"))).toBe("ALREADY_IN_ROOM");
    expect(errorCode(game.join("Zed", "d2"))).toBe("ROOM_FULL");
  });

  it("enforces maxPlayers and the hard limit of 16", () => {
    const game = new TestGame({ settings: { maxPlayers: 16 } });
    game.addPlayers(15);
    expect(game.state.players).toHaveLength(16);
    expect(errorCode(game.join("One more", "extra"))).toBe("ROOM_FULL");
    const colors = game.state.players.map((p) => p.color);
    expect(new Set(colors).size).toBe(16);
  });

  it("requires age attestation in an 18+ room", () => {
    const game = new TestGame({ isAdult: true });
    expect(errorCode(game.join("Sam", "d1", false))).toBe("AGE_ATTESTATION_REQUIRED");
    expect(errorCode(game.join("Sam", "d1", true))).toBe("OK");
    expect(game.state.players[1]!.ageAttested).toBe(true);
  });

  it("allows joining the lobby always, and a running game only with late join on", () => {
    const game = new TestGame({ settings: { lateJoin: false } });
    game.addPlayers(1);
    expect(errorCode(game.join("Early", "d-early"))).toBe("OK");
    game.start();
    expect(errorCode(game.join("Late", "d-late"))).toBe("LATE_JOIN_DISABLED");
    game.must(game.command(game.hostId, "room.updateSettings", { patch: { lateJoin: true } }));
    expect(errorCode(game.join("Late", "d-late"))).toBe("OK");
  });

  it("reuses the lowest free colour after someone leaves", () => {
    const game = new TestGame();
    const [a, b] = game.addPlayers(2) as [string, string];
    expect(game.player(a).color).toBe(1);
    expect(game.player(b).color).toBe(2);
    game.must(game.command(a, "room.leave"));
    game.join("Newcomer", "d-new");
    expect(game.state.players.at(-1)!.color).toBe(1);
  });

  it("refuses joins once the room has expired", () => {
    const game = new TestGame();
    game.must(game.presence(game.hostId, false));
    game.advanceAndTick(11 * 60_000);
    expect(game.state.status).toBe("expired");
    expect(errorCode(game.join("Sam"))).toBe("ROOM_EXPIRED");
  });
});

describe("shared-screen seats", () => {
  it("lets the host add and remove seats in Local mode", () => {
    const game = new TestGame({ mode: "local" });
    game.must(game.command(game.hostId, "seat.add", { nickname: "Aman" }));
    game.must(game.command(game.hostId, "seat.add", { nickname: "Bela" }));
    const [, aman, bela] = game.state.players;
    expect(aman).toMatchObject({ kind: "local", controllerId: game.hostId, deviceHash: null, online: true });
    expect(bela!.seat).toBe(2);
    game.must(game.command(game.hostId, "seat.remove", { playerId: aman!.id }));
    expect(game.state.players.map((p) => p.nickname)).toEqual(["Host", "Bela"]);
  });

  it("is refused in Remote mode, and only the host may add seats in Local mode", () => {
    const remote = new TestGame({ mode: "remote" });
    expect(errorCode(remote.command(remote.hostId, "seat.add", { nickname: "Aman" }))).toBe("NOT_ALLOWED");

    const local = new TestGame({ mode: "local" });
    const [guest] = local.addPlayers(1);
    expect(errorCode(local.command(guest!, "seat.add", { nickname: "Aman" }))).toBe("NOT_HOST");
  });

  it("lets any device add seats in Mixed mode and only that device (or the host) remove them", () => {
    const game = new TestGame({ mode: "mixed" });
    const [guest, other] = game.addPlayers(2) as [string, string];
    game.must(game.command(guest, "seat.add", { nickname: "Aman" }));
    const seat = game.state.players.at(-1)!;
    expect(seat.controllerId).toBe(guest);
    expect(errorCode(game.command(other, "seat.remove", { playerId: seat.id }))).toBe("NOT_ALLOWED");
    expect(errorCode(game.command(game.hostId, "seat.remove", { playerId: seat.id }))).toBe("OK");
  });

  it("will not remove a device player through seat.remove", () => {
    const game = new TestGame({ mode: "local" });
    const [guest] = game.addPlayers(1);
    expect(errorCode(game.command(game.hostId, "seat.remove", { playerId: guest }))).toBe("NOT_ALLOWED");
  });

  it("counts seats toward the player limit and checks nicknames", () => {
    const game = new TestGame({ mode: "local", settings: { maxPlayers: 3 } });
    expect(errorCode(game.command(game.hostId, "seat.add", { nickname: "!" }))).toBe("NICKNAME_INVALID");
    game.must(game.command(game.hostId, "seat.add", { nickname: "Aman" }));
    expect(errorCode(game.command(game.hostId, "seat.add", { nickname: "Aman" }))).toBe("OK");
    expect(game.state.players.map((p) => p.nickname)).toContain("Aman 2");
    expect(errorCode(game.command(game.hostId, "seat.add", { nickname: "Cara" }))).toBe("ROOM_FULL");
  });

  it("follows the late-join setting once the game is running", () => {
    const game = new TestGame({ mode: "local", settings: { lateJoin: false } });
    game.must(game.command(game.hostId, "seat.add", { nickname: "Aman" }));
    game.start();
    expect(errorCode(game.command(game.hostId, "seat.add", { nickname: "Bela" }))).toBe("LATE_JOIN_DISABLED");
  });

  it("removes a device's seats when that device leaves", () => {
    const game = new TestGame({ mode: "mixed" });
    const [guest] = game.addPlayers(1);
    game.must(game.command(guest!, "seat.add", { nickname: "Aman" }));
    game.must(game.command(guest!, "seat.add", { nickname: "Bela" }));
    expect(game.state.players).toHaveLength(4);
    game.must(game.command(guest!, "room.leave"));
    expect(game.state.players.map((p) => p.nickname)).toEqual(["Host"]);
  });
});

describe("kick, leave and host transfer", () => {
  it("kicks a player, disconnecting them with the kicked code", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.must(game.command(game.hostId, "player.kick", { playerId: guest }));
    expect(game.state.players).toHaveLength(1);
    expect(game.lastEffects).toContainEqual({ type: "disconnect", playerId: guest, closeCode: CLOSE_CODES.KICKED });
    expect(game.lastEffects).toContainEqual(expect.objectContaining({ type: "notice", code: "player.kicked" }));
  });

  it("only lets the host kick, never themselves, and only real players", () => {
    const game = new TestGame();
    const [a, b] = game.addPlayers(2) as [string, string];
    expect(errorCode(game.command(a, "player.kick", { playerId: b }))).toBe("NOT_HOST");
    expect(errorCode(game.command(game.hostId, "player.kick", { playerId: game.hostId }))).toBe("NOT_ALLOWED");
    expect(errorCode(game.command(game.hostId, "player.kick", { playerId: "nobody" }))).toBe("PLAYER_NOT_FOUND");
  });

  it("lets a player leave with the leave close code", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.must(game.command(guest!, "room.leave"));
    expect(game.lastEffects).toContainEqual({ type: "disconnect", playerId: guest, closeCode: CLOSE_CODES.LEAVE });
    expect(game.state.players).toHaveLength(1);
  });

  it("hands the host role to the earliest-joined connected player when the host leaves", () => {
    const game = new TestGame();
    const [first, second] = game.addPlayers(2) as [string, string];
    game.must(game.command(game.hostId, "room.leave"));
    expect(game.state.hostId).toBe(first);
    expect(game.lastEffects).toContainEqual(expect.objectContaining({ type: "notice", code: "host.changed" }));
    expect(game.state.players.map((p) => p.id)).toEqual([first, second]);
  });

  it("skips offline players when choosing the new host", () => {
    const game = new TestGame();
    const [first, second] = game.addPlayers(2) as [string, string];
    game.must(game.presence(first, false));
    game.must(game.command(game.hostId, "room.leave"));
    expect(game.state.hostId).toBe(second);
  });

  it("closes the room when the last player leaves", () => {
    const game = new TestGame();
    game.must(game.command(game.hostId, "room.leave"));
    expect(game.state.status).toBe("expired");
    expect(game.lastEffects).toContainEqual({ type: "expired" });
  });

  it("pauses a running game when too few players remain", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.start();
    game.must(game.command(guest!, "room.leave"));
    expect(game.state.status).toBe("paused");
    expect(game.lastEffects).toContainEqual({ type: "notice", code: "room.notEnoughPlayers" });
  });

  it("transfers the host role to a connected device player", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    game.must(game.command(game.hostId, "host.transfer", { playerId: guest }));
    expect(game.state.hostId).toBe(guest);
    expect(errorCode(game.command(game.hostId, "game.pause"))).toBe("NOT_HOST");
  });

  it("refuses to transfer to a seat, an offline player, oneself or a non-host's request", () => {
    const game = new TestGame({ mode: "mixed" });
    const [a, b] = game.addPlayers(2) as [string, string];
    game.must(game.command(a, "seat.add", { nickname: "Seat" }));
    const seat = game.state.players.at(-1)!;
    game.must(game.presence(b, false));
    expect(errorCode(game.command(game.hostId, "host.transfer", { playerId: seat.id }))).toBe("NOT_ALLOWED");
    expect(errorCode(game.command(game.hostId, "host.transfer", { playerId: b }))).toBe("NOT_ALLOWED");
    expect(errorCode(game.command(game.hostId, "host.transfer", { playerId: game.hostId }))).toBe("NOT_ALLOWED");
    expect(errorCode(game.command(a, "host.transfer", { playerId: a }))).toBe("NOT_HOST");
  });
});
