import { describe, expect, it } from "vitest";
import { AVATAR_COUNT } from "@shared/game/constants";
import { ROOM_MODE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { ERROR_CODE } from "@shared/protocol/errors";
import { INPUT_TYPE } from "./enums";
import { buildSnapshot } from "./snapshot";
import { TestGame } from "./testkit";

const photo = (game: TestGame, playerId: string, rev: number) => game.run({ type: INPUT_TYPE.PHOTO, playerId, rev });
const rejectedWith = (result: ReturnType<TestGame["run"]>) => (result.ok ? null : result.error.code);

describe("avatars", () => {
  it("gives every player a preset avatar by default, spread across the set", () => {
    const game = new TestGame();
    game.addPlayers(3);
    const avatars = game.state.players.map((player) => player.avatar);
    expect(new Set(avatars).size).toBe(4);
    for (const avatar of avatars) expect(avatar).toBeLessThan(AVATAR_COUNT);
    expect(game.state.players.every((player) => player.photoRev === 0)).toBe(true);
  });

  it("lets a player pick their own avatar and shows it in the snapshot", () => {
    const game = new TestGame();
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_SET_AVATAR, { playerId: game.hostId, avatar: 7 }));
    expect(buildSnapshot(game.state, game.now).players[0]).toMatchObject({ avatar: 7, photoRev: 0 });
  });

  it("does not let one player change another's avatar", () => {
    const game = new TestGame();
    const [guest] = game.addPlayers(1);
    const result = game.command(game.hostId, COMMAND_TYPE.PLAYER_SET_AVATAR, { playerId: guest!, avatar: 3 });
    expect(rejectedWith(result)).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("lets a device change the avatar of a shared-screen seat it controls", () => {
    const game = new TestGame({ mode: ROOM_MODE.LOCAL });
    game.must(game.command(game.hostId, COMMAND_TYPE.SEAT_ADD, { nickname: "Kid" }));
    const seat = game.state.players.find((player) => player.controllerId === game.hostId)!;
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_SET_AVATAR, { playerId: seat.id, avatar: 9 }));
    expect(game.player(seat.id).avatar).toBe(9);
  });

  it("rejects an avatar that is not in the set, and unknown players", () => {
    const game = new TestGame();
    expect(game.command(game.hostId, COMMAND_TYPE.PLAYER_SET_AVATAR, { playerId: game.hostId, avatar: AVATAR_COUNT }).ok).toBe(false);
    expect(rejectedWith(game.command(game.hostId, COMMAND_TYPE.PLAYER_SET_AVATAR, { playerId: "nobody", avatar: 1 }))).toBe(ERROR_CODE.PLAYER_NOT_FOUND);
  });
});

describe("photos", () => {
  it("are off by default, and a photo is refused until the host turns them on", () => {
    const game = new TestGame();
    expect(game.state.settings.allowPhotos).toBe(false);
    expect(rejectedWith(photo(game, game.hostId, 100))).toBe(ERROR_CODE.NOT_ALLOWED);
  });

  it("record a new version, which only ever goes up", () => {
    const game = new TestGame({ settings: { allowPhotos: true } });
    game.must(photo(game, game.hostId, 100));
    expect(buildSnapshot(game.state, game.now).players[0]!.photoRev).toBe(100);
    expect(rejectedWith(photo(game, game.hostId, 100))).toBe(ERROR_CODE.INVALID_PAYLOAD);
    game.must(photo(game, game.hostId, 101));
    expect(game.player(game.hostId).photoRev).toBe(101);
  });

  it("can be removed by their owner or by the host, but not by another player", () => {
    const game = new TestGame({ settings: { allowPhotos: true } });
    const [a, b] = game.addPlayers(2);
    game.must(photo(game, a!, 100));
    expect(rejectedWith(game.command(b!, COMMAND_TYPE.PLAYER_REMOVE_PHOTO, { playerId: a! }))).toBe(ERROR_CODE.NOT_ALLOWED);
    game.must(game.command(game.hostId, COMMAND_TYPE.PLAYER_REMOVE_PHOTO, { playerId: a! }));
    expect(game.player(a!).photoRev).toBe(0);
    game.must(photo(game, b!, 100));
    game.must(game.command(b!, COMMAND_TYPE.PLAYER_REMOVE_PHOTO, { playerId: b! }));
    expect(game.player(b!).photoRev).toBe(0);
  });

  it("are all removed when the host turns photos off", () => {
    const game = new TestGame({ settings: { allowPhotos: true } });
    const [a] = game.addPlayers(1);
    game.must(photo(game, game.hostId, 100));
    game.must(photo(game, a!, 100));
    game.must(game.command(game.hostId, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { allowPhotos: false } }));
    expect(game.state.players.every((player) => player.photoRev === 0)).toBe(true);
  });

  it("can only be switched on or off by the host", () => {
    const game = new TestGame();
    const [a] = game.addPlayers(1);
    expect(rejectedWith(game.command(a!, COMMAND_TYPE.ROOM_UPDATE_SETTINGS, { patch: { allowPhotos: true } }))).toBe(ERROR_CODE.NOT_HOST);
  });
});
