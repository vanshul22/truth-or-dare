import { defaultSettings } from "@shared/game/settings-options";
import type { PlayerKind, RoomMode, RoomStatus } from "@shared/game/enums";
import type { CustomQuestion } from "@shared/game/custom-questions";
import type { PhotoMime } from "@shared/game/photo";
import type { RoomSettings } from "@shared/game/settings";
import type { PlayerStats } from "@shared/protocol/snapshot";
import type { JoinRequest, Player, RoomState, Turn, TurnResult } from "../engine/types";

/**
 * Durable Object SQLite storage for one room (PROJECT.md §3).
 *
 * Two tables: `room` (one row, everything about the game) and `players`. Memory is the working copy;
 * every accepted change is written here first (write-through), inside one transaction, and only then
 * becomes the live state. A save touches the room row plus the players whose data actually changed,
 * which keeps rows written per action at about one (free tier: 100k rows/day).
 */

/** Bump when the tables change; `migrate` upgrades older databases step by step. */
export const SCHEMA_VERSION = 4;
const ROOM_ROW_ID = 1;

export type TokenRecord = { hash: string; exp: number };
/** Guest-token hashes by player id. Kept beside the engine state, never inside it. */
export type TokenMap = Map<string, TokenRecord>;
export type LoadedRoom = { state: RoomState; tokens: TokenMap };

type Row = Record<string, SqlStorageValue>;

const SCHEMA_VERSION_KEY = "schema_version";

/** Durable Object SQLite does not allow `PRAGMA user_version`, so the version lives in a one-row `meta` table. */
export function migrate(sql: SqlStorage): void {
  sql.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const stored = sql.exec("SELECT value FROM meta WHERE key = ?", SCHEMA_VERSION_KEY).toArray()[0];
  const current = stored === undefined ? 0 : Number(stored["value"]);
  if (current > SCHEMA_VERSION) {
    throw new Error(`Room database is version ${current}, but this code only understands ${SCHEMA_VERSION}.`);
  }
  if (current < 1) {
    sql.exec(`CREATE TABLE IF NOT EXISTS room (
      id INTEGER PRIMARY KEY CHECK (id = ${ROOM_ROW_ID}),
      code TEXT NOT NULL, epoch TEXT NOT NULL, version INTEGER NOT NULL,
      status TEXT NOT NULL, mode TEXT NOT NULL, is_adult INTEGER NOT NULL,
      host_id TEXT, settings_json TEXT NOT NULL, turn_json TEXT,
      next_seat INTEGER NOT NULL, turn_counter INTEGER NOT NULL,
      last_result_json TEXT, cursor_json TEXT NOT NULL,
      used_prompts TEXT NOT NULL, recent_cmds TEXT NOT NULL,
      host_offline_since INTEGER, all_offline_since INTEGER,
      created_at INTEGER NOT NULL, last_activity_at INTEGER NOT NULL,
      ended_at INTEGER, hard_expires_at INTEGER NOT NULL
    )`);
    sql.exec(`CREATE TABLE IF NOT EXISTS players (
      id TEXT PRIMARY KEY, seat INTEGER NOT NULL, nickname TEXT NOT NULL, color INTEGER NOT NULL,
      kind TEXT NOT NULL, controller_id TEXT, device_hash TEXT, age_attested INTEGER NOT NULL,
      joined_at INTEGER NOT NULL, online INTEGER NOT NULL, offline_since INTEGER,
      stats_json TEXT NOT NULL, token_hash TEXT, token_exp INTEGER
    )`);
  }
  if (current < 2) {
    // v2 (ADR-024): a preset avatar and a photo version per player, and the photo thumbnails themselves.
    sql.exec("ALTER TABLE players ADD COLUMN avatar INTEGER NOT NULL DEFAULT 0");
    sql.exec("ALTER TABLE players ADD COLUMN photo_rev INTEGER NOT NULL DEFAULT 0");
    sql.exec("CREATE TABLE IF NOT EXISTS photos (player_id TEXT PRIMARY KEY, rev INTEGER NOT NULL, mime TEXT NOT NULL, data BLOB NOT NULL)");
  }
  if (current < 3) {
    // v3 (ADR-031): the host's own questions. They live in the room's own storage and are deleted with it.
    sql.exec("ALTER TABLE room ADD COLUMN custom_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (current < 4) {
    // v4 (ADR-033): open rooms. Whether the room is listed, who waits to be let in, and the browsers the host turned away.
    sql.exec("ALTER TABLE room ADD COLUMN is_public INTEGER NOT NULL DEFAULT 0");
    sql.exec("ALTER TABLE room ADD COLUMN requests_json TEXT NOT NULL DEFAULT '[]'");
    sql.exec("ALTER TABLE room ADD COLUMN blocked_json TEXT NOT NULL DEFAULT '[]'");
    // A waiting request already has a guest token (it becomes the seat key if the host lets them in), so it must survive a restart too.
    sql.exec("CREATE TABLE IF NOT EXISTS request_tokens (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL, token_exp INTEGER NOT NULL)");
  }
  sql.exec("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", SCHEMA_VERSION_KEY, String(SCHEMA_VERSION));
}

const bool = (value: boolean): number => (value ? 1 : 0);
const json = (value: unknown): string => JSON.stringify(value);

function roomValues(state: RoomState): SqlStorageValue[] {
  return [
    ROOM_ROW_ID,
    state.code,
    state.epoch,
    state.version,
    state.status,
    state.mode,
    bool(state.isAdult),
    state.hostId,
    json(state.settings),
    state.turn === null ? null : json(state.turn),
    state.nextSeat,
    state.turnCounter,
    state.lastResult === null ? null : json(state.lastResult),
    json(state.cursor),
    json(state.usedPrompts),
    json(state.recentCmds),
    state.hostOfflineSince,
    state.allOfflineSince,
    state.createdAt,
    state.lastActivityAt,
    state.endedAt,
    state.hardExpiresAt,
    json(state.customQuestions),
    bool(state.isPublic),
    json(state.joinRequests),
    json(state.blocked),
  ];
}

function playerValues(player: Player, token: TokenRecord | undefined): SqlStorageValue[] {
  return [
    player.id,
    player.seat,
    player.nickname,
    player.color,
    player.avatar,
    player.photoRev,
    player.kind,
    player.controllerId,
    player.deviceHash,
    bool(player.ageAttested),
    player.joinedAt,
    bool(player.online),
    player.offlineSince,
    json(player.stats),
    token?.hash ?? null,
    token?.exp ?? null,
  ];
}

const ROOM_UPSERT = `INSERT OR REPLACE INTO room (
  id, code, epoch, version, status, mode, is_adult, host_id, settings_json, turn_json,
  next_seat, turn_counter, last_result_json, cursor_json, used_prompts, recent_cmds,
  host_offline_since, all_offline_since, created_at, last_activity_at, ended_at, hard_expires_at, custom_json,
  is_public, requests_json, blocked_json
) VALUES (${Array.from({ length: 26 }, () => "?").join(", ")})`;

const PLAYER_UPSERT = `INSERT OR REPLACE INTO players (
  id, seat, nickname, color, avatar, photo_rev, kind, controller_id, device_hash, age_attested,
  joined_at, online, offline_since, stats_json, token_hash, token_exp
) VALUES (${Array.from({ length: 16 }, () => "?").join(", ")})`;

const str = (value: SqlStorageValue): string => String(value);
const num = (value: SqlStorageValue): number => Number(value);
const maybeNum = (value: SqlStorageValue): number | null => (value === null ? null : Number(value));
const maybeStr = (value: SqlStorageValue): string | null => (value === null ? null : String(value));

function rowToPlayer(row: Row): Player {
  return {
    id: str(row["id"]!),
    seat: num(row["seat"]!),
    nickname: str(row["nickname"]!),
    color: num(row["color"]!),
    avatar: num(row["avatar"]!),
    photoRev: num(row["photo_rev"]!),
    kind: str(row["kind"]!) as PlayerKind,
    controllerId: maybeStr(row["controller_id"]!),
    deviceHash: maybeStr(row["device_hash"]!),
    ageAttested: num(row["age_attested"]!) === 1,
    joinedAt: num(row["joined_at"]!),
    online: num(row["online"]!) === 1,
    offlineSince: maybeNum(row["offline_since"]!),
    stats: JSON.parse(str(row["stats_json"]!)) as PlayerStats,
  };
}

function rowToState(row: Row, players: Player[]): RoomState {
  return {
    version: num(row["version"]!),
    code: str(row["code"]!),
    epoch: str(row["epoch"]!),
    mode: str(row["mode"]!) as RoomMode,
    isAdult: num(row["is_adult"]!) === 1,
    isPublic: num(row["is_public"] ?? 0) === 1,
    status: str(row["status"]!) as RoomStatus,
    hostId: maybeStr(row["host_id"]!),
    // Rooms saved before a setting existed get its default (rooms live hours, so this is a short-lived concern).
    settings: { ...defaultSettings(), ...(JSON.parse(str(row["settings_json"]!)) as RoomSettings) },
    players,
    joinRequests: JSON.parse(str(row["requests_json"] ?? "[]")) as JoinRequest[],
    blocked: JSON.parse(str(row["blocked_json"] ?? "[]")) as string[],
    nextSeat: num(row["next_seat"]!),
    turn:
      row["turn_json"] === null
        ? null
        : ({ promptEndsAt: null, promptLeftMs: null, timedOut: false, ...(JSON.parse(str(row["turn_json"]!)) as Partial<Turn>) } as Turn),
    turnCounter: num(row["turn_counter"]!),
    lastResult: row["last_result_json"] === null ? null : (JSON.parse(str(row["last_result_json"]!)) as TurnResult),
    cursor: JSON.parse(str(row["cursor_json"]!)) as RoomState["cursor"],
    customQuestions: JSON.parse(str(row["custom_json"] ?? "[]")) as CustomQuestion[],
    usedPrompts: JSON.parse(str(row["used_prompts"]!)) as string[],
    recentCmds: JSON.parse(str(row["recent_cmds"]!)) as string[],
    hostOfflineSince: maybeNum(row["host_offline_since"]!),
    allOfflineSince: maybeNum(row["all_offline_since"]!),
    createdAt: num(row["created_at"]!),
    lastActivityAt: num(row["last_activity_at"]!),
    endedAt: maybeNum(row["ended_at"]!),
    hardExpiresAt: num(row["hard_expires_at"]!),
  };
}

export type StoredPhoto = { rev: number; mime: PhotoMime; data: Uint8Array };

export class RoomStore {
  /** Signature of each player's row as last written, so unchanged players are not rewritten. */
  private readonly written = new Map<string, string>();
  /** Which players had a photo when the photos table was last tidied (so tidying only runs when that changes). */
  private photoSignature = "";
  /** Signature of each waiting request's token row as last written. */
  private readonly writtenRequests = new Map<string, string>();

  constructor(private readonly storage: DurableObjectStorage) {}

  private get sql(): SqlStorage {
    return this.storage.sql;
  }

  /** Whether this object has ever been given a room (an empty probe object has no tables at all). */
  hasSchema(): boolean {
    return this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'room'").toArray().length > 0;
  }

  /** Creates the tables if needed (safe to call repeatedly, e.g. when a code is reused after expiry). */
  migrate(): void {
    migrate(this.sql);
  }

  /** The stored room, or null when this object has never been initialised (or has expired). */
  load(): LoadedRoom | null {
    this.written.clear();
    this.writtenRequests.clear();
    this.photoSignature = "";
    const room = this.sql.exec("SELECT * FROM room WHERE id = ?", ROOM_ROW_ID).toArray()[0];
    if (room === undefined) return null;
    const rows = this.sql.exec("SELECT * FROM players ORDER BY seat").toArray();
    const players = rows.map(rowToPlayer);
    const tokens: TokenMap = new Map();
    rows.forEach((row, index) => {
      const player = players[index]!;
      if (row["token_hash"] !== null) tokens.set(player.id, { hash: str(row["token_hash"]!), exp: num(row["token_exp"]!) });
      this.written.set(player.id, json(playerValues(player, tokens.get(player.id))));
    });
    for (const row of this.sql.exec("SELECT id, token_hash, token_exp FROM request_tokens").toArray()) {
      const record = { hash: str(row["token_hash"]!), exp: num(row["token_exp"]!) };
      tokens.set(str(row["id"]!), record);
      this.writtenRequests.set(str(row["id"]!), json(record));
    }
    return { state: rowToState(room, players), tokens };
  }

  /** Stores (or replaces) a player's photo thumbnail. The player's `photoRev` is set by the engine afterwards. */
  putPhoto(playerId: string, photo: StoredPhoto): void {
    this.sql.exec("INSERT OR REPLACE INTO photos (player_id, rev, mime, data) VALUES (?, ?, ?, ?)", playerId, photo.rev, photo.mime, photo.data);
  }

  /** Deletes a photo that was stored but never became part of the room (the engine refused it). */
  dropPhoto(playerId: string, rev: number): void {
    this.sql.exec("DELETE FROM photos WHERE player_id = ? AND rev = ?", playerId, rev);
  }

  getPhoto(playerId: string): StoredPhoto | null {
    const row = this.sql.exec("SELECT rev, mime, data FROM photos WHERE player_id = ?", playerId).toArray()[0];
    if (row === undefined) return null;
    return { rev: num(row["rev"]!), mime: str(row["mime"]!) as PhotoMime, data: new Uint8Array(row["data"] as ArrayBuffer) };
  }

  /**
   * Writes the whole room durably, atomically. Throws if the write fails; the caller then keeps its
   * previous in-memory state, so memory and storage never disagree.
   */
  save(state: RoomState, tokens: TokenMap): void {
    const nextSignatures = new Map<string, string>();
    for (const player of state.players) {
      nextSignatures.set(player.id, json(playerValues(player, tokens.get(player.id))));
    }
    const photoSignature = json(state.players.filter((player) => player.photoRev > 0).map((player) => [player.id, player.photoRev]));
    const nextRequests = new Map<string, string>();
    for (const request of state.joinRequests) {
      const token = tokens.get(request.id);
      if (token !== undefined) nextRequests.set(request.id, json(token));
    }
    this.storage.transactionSync(() => {
      this.sql.exec(ROOM_UPSERT, ...roomValues(state));
      for (const player of state.players) {
        const signature = nextSignatures.get(player.id)!;
        if (this.written.get(player.id) !== signature) {
          this.sql.exec(PLAYER_UPSERT, ...playerValues(player, tokens.get(player.id)));
        }
      }
      for (const id of this.written.keys()) {
        if (!nextSignatures.has(id)) this.sql.exec("DELETE FROM players WHERE id = ?", id);
      }
      for (const [id, signature] of nextRequests) {
        if (this.writtenRequests.get(id) === signature) continue;
        const token = tokens.get(id)!;
        this.sql.exec("INSERT OR REPLACE INTO request_tokens (id, token_hash, token_exp) VALUES (?, ?, ?)", id, token.hash, token.exp);
      }
      for (const id of this.writtenRequests.keys()) {
        if (!nextRequests.has(id)) this.sql.exec("DELETE FROM request_tokens WHERE id = ?", id);
      }
      // A photo lives only as long as its player has one: removal, "photos off" and leaving all land here.
      if (photoSignature !== this.photoSignature) {
        this.sql.exec("DELETE FROM photos WHERE player_id NOT IN (SELECT id FROM players WHERE photo_rev > 0)");
      }
    });
    this.photoSignature = photoSignature;
    this.writtenRequests.clear();
    for (const [id, signature] of nextRequests) this.writtenRequests.set(id, signature);
    this.written.clear();
    for (const [id, signature] of nextSignatures) this.written.set(id, signature);
  }
}
