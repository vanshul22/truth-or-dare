import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { PLAYER_KIND, PROMPT_TYPE, ROOM_MODE, ROOM_STATUS, TURN_PHASE } from "@shared/game/enums";
import { COMMAND_TYPE } from "@shared/protocol/commands";
import { TestGame } from "../engine/testkit";
import { migrate, RoomStore, SCHEMA_VERSION, type TokenMap } from "./persistence";

/** Runs `body` with a RoomStore on a brand-new Durable Object's real SQLite storage. */
let storeCounter = 0;
async function withStore<T>(body: (store: RoomStore, state: DurableObjectState, writes: string[]) => T | Promise<T>): Promise<T> {
  const stub = env.ROOM.get(env.ROOM.idFromName(`store-${++storeCounter}`));
  return runInDurableObject(stub, (_instance, state) => {
    const writes: string[] = [];
    const real = state.storage.sql;
    // record every write statement so tests can count them
    const recording = {
      exec: (query: string, ...bindings: SqlStorageValue[]) => {
        if (/^\s*(INSERT|DELETE|UPDATE)/i.test(query)) writes.push(query.replace(/\s+/g, " ").slice(0, 40));
        return real.exec(query, ...bindings);
      },
    } as unknown as SqlStorage;
    const storage = {
      get sql() {
        return recording;
      },
      transactionSync: <R>(fn: () => R) => state.storage.transactionSync(fn),
    } as unknown as DurableObjectStorage;
    const store = new RoomStore(storage);
    store.migrate();
    writes.length = 0;
    return body(store, state, writes);
  });
}

function sampleGame() {
  const game = new TestGame({ mode: ROOM_MODE.MIXED });
  const [guest] = game.addPlayers(1);
  game.must(game.command(guest!, COMMAND_TYPE.SEAT_ADD, { nickname: "Kid" }));
  game.start();
  game.spinAndReveal();
  return game;
}

const tokensFor = (game: TestGame): TokenMap =>
  new Map(game.state.players.filter((player) => player.kind === PLAYER_KIND.DEVICE).map((player) => [player.id, { hash: `hash-${player.id}`, exp: 99 }]));

describe("RoomStore", () => {
  it("saves and loads a room exactly, including the turn, the prompt and the tokens", async () => {
    const game = sampleGame();
    const tokens = tokensFor(game);
    const loaded = await withStore((store) => {
      store.save(game.state, tokens);
      return store.load();
    });
    expect(loaded).not.toBeNull();
    expect(loaded!.state).toEqual(game.state);
    expect(loaded!.tokens).toEqual(tokens);
    expect(loaded!.state.turn!.phase).toBe(TURN_PHASE.CHOOSING);
    expect(loaded!.state.status).toBe(ROOM_STATUS.PLAYING);
  });

  it("keeps the host's own questions with the room, so a restart does not lose them", async () => {
    const game = sampleGame();
    game.state.customQuestions = [
      { id: "c-1", type: PROMPT_TYPE.TRUTH, text: "What is your secret talent?" },
      { id: "c-2", type: PROMPT_TYPE.DARE, text: "Do a silly dance" },
    ];
    const loaded = await withStore((store) => {
      store.save(game.state, tokensFor(game));
      return store.load();
    });
    expect(loaded!.state.customQuestions).toEqual(game.state.customQuestions);
  });

  it("opens a room saved before the questions existed, with an empty list", async () => {
    const game = sampleGame();
    const loaded = await withStore((store, state) => {
      store.save(game.state, tokensFor(game));
      state.storage.sql.exec("UPDATE room SET custom_json = '[]'");
      return store.load();
    });
    expect(loaded!.state.customQuestions).toEqual([]);
  });

  it("keeps an open room's waiting requests and blocked browsers, so a restart does not forget them", async () => {
    const game = new TestGame({ isPublic: true });
    const PEST = "Pest";
    game.join("Stranger", "device-s");
    game.join(PEST, "device-p");
    const pest = game.state.joinRequests.find((request) => request.nickname === PEST)!;
    game.must(game.command(game.hostId, COMMAND_TYPE.JOIN_DECLINE, { requestId: pest.id, block: true }));
    const tokens = new Map([...tokensFor(game), ...game.state.joinRequests.map((request) => [request.id, { hash: "h", exp: 99 }] as const)]);
    const loaded = await withStore((store) => {
      store.save(game.state, tokens);
      return store.load();
    });
    expect(loaded!.state.isPublic).toBe(true);
    expect(loaded!.state.joinRequests.map((request) => request.nickname)).toEqual(["Stranger"]);
    expect(loaded!.state.blocked).toEqual(["device-p"]);
    expect(loaded!.state).toEqual(game.state);
  });

  it("opens a room saved before open rooms existed as a private room", async () => {
    const game = sampleGame();
    const loaded = await withStore((store, state) => {
      store.save(game.state, tokensFor(game));
      state.storage.sql.exec("UPDATE room SET is_public = 0, requests_json = '[]', blocked_json = '[]'");
      return store.load();
    });
    expect(loaded!.state).toMatchObject({ isPublic: false, joinRequests: [], blocked: [] });
  });

  it("returns null for an object that was never given a room", async () => {
    expect(await withStore((store) => store.load())).toBeNull();
  });

  it("reports whether the tables exist at all", async () => {
    const stub = env.ROOM.get(env.ROOM.idFromName("store-bare"));
    const [before, after] = await runInDurableObject(stub, (_instance, state) => {
      const store = new RoomStore(state.storage);
      const first = store.hasSchema();
      store.migrate();
      return [first, store.hasSchema()];
    });
    expect(before).toBe(false);
    expect(after).toBe(true);
  });

  it("writes only what changed: the room row, plus the players whose data differs", async () => {
    const game = sampleGame();
    const tokens = tokensFor(game);
    const writes = await withStore((store, _state, log) => {
      store.save(game.state, tokens);
      log.length = 0;
      // an unchanged save still moves the room row but touches no player
      store.save(game.state, tokens);
      return [...log];
    });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toContain("INTO room");

    const afterChange = await withStore((store, _state, log) => {
      store.save(game.state, tokens);
      log.length = 0;
      const next = structuredClone(game.state);
      next.players[1]!.stats.turns += 1;
      store.save(next, tokens);
      return [...log];
    });
    expect(afterChange).toHaveLength(2); // room row + the one player who changed
  });

  it("deletes the rows of players who left", async () => {
    const game = new TestGame();
    game.addPlayers(2);
    const tokens = tokensFor(game);
    const remaining = await withStore((store) => {
      store.save(game.state, tokens);
      const smaller = structuredClone(game.state);
      smaller.players = smaller.players.slice(0, 2);
      store.save(smaller, tokens);
      return store.load()!.state.players.map((player) => player.nickname);
    });
    expect(remaining).toEqual(game.state.players.slice(0, 2).map((player) => player.nickname));
  });

  it("keeps the old data when a save fails midway (transaction rollback)", async () => {
    const game = sampleGame();
    const tokens = tokensFor(game);
    const result = await withStore((store, state) => {
      store.save(game.state, tokens);
      const broken = structuredClone(game.state);
      broken.version += 1;
      // an impossible value for a NOT NULL column makes the transaction fail after the room row was written
      (broken.players[1] as { nickname: unknown }).nickname = undefined;
      let failed = false;
      try {
        store.save(broken, tokens);
      } catch {
        failed = true;
      }
      const roomVersion = Number(state.storage.sql.exec("SELECT version FROM room").one()["version"]);
      return { failed, roomVersion, loaded: store.load()!.state.version };
    });
    expect(result.failed).toBe(true);
    expect(result.roomVersion).toBe(game.state.version);
    expect(result.loaded).toBe(game.state.version);
  });
});

describe("migrate", () => {
  it("is safe to run again and records the schema version", async () => {
    const version = await withStore((_store, state) => {
      migrate(state.storage.sql);
      migrate(state.storage.sql);
      return Number(state.storage.sql.exec("SELECT value FROM meta WHERE key = 'schema_version'").one()["value"]);
    });
    expect(version).toBe(SCHEMA_VERSION);
  });

  it("refuses a database written by newer code instead of corrupting it", async () => {
    const message = await withStore((_store, state) => {
      state.storage.sql.exec("UPDATE meta SET value = ? WHERE key = 'schema_version'", String(SCHEMA_VERSION + 1));
      try {
        migrate(state.storage.sql);
        return "";
      } catch (error) {
        return (error as Error).message;
      }
    });
    expect(message).toContain("only understands");
  });
});
