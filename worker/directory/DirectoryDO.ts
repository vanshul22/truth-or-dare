import { DurableObject } from "cloudflare:workers";
import { LISTING_MAX_ROOMS, LISTING_TTL_MS, type PublicRoomEntry } from "@shared/protocol/public-rooms";

/** The name of the one object that holds the list. */
export const DIRECTORY_OBJECT_NAME = "open-rooms";

type Row = Record<string, SqlStorageValue>;

/**
 * The list of open rooms (ADR-033): one row per listed room, in this object's own SQLite. A room sends an
 * update only when what the list shows changes, and removes itself when it fills up, starts, or closes.
 * A room that vanishes without saying so (a deploy, a crash) drops off after `LISTING_TTL_MS`.
 * Nothing here is private: it is exactly what the join page shows to anyone.
 */
export class DirectoryDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS listing (
      code TEXT PRIMARY KEY, host TEXT NOT NULL, deck TEXT NOT NULL, source TEXT NOT NULL,
      turns INTEGER NOT NULL, players INTEGER NOT NULL, max_players INTEGER NOT NULL,
      approval INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    )`);
  }

  publish(entry: PublicRoomEntry, now: number = Date.now()): void {
    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO listing (code, host, deck, source, turns, players, max_players, approval, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      entry.code,
      entry.host,
      entry.deck,
      entry.source,
      entry.turns,
      entry.players,
      entry.maxPlayers,
      entry.approval ? 1 : 0,
      entry.createdAt,
      now,
    );
  }

  remove(code: string): void {
    this.ctx.storage.sql.exec("DELETE FROM listing WHERE code = ?", code);
  }

  /** The rooms people can ask to join, newest first. Stale rows are removed on the way. */
  list(now: number = Date.now()): PublicRoomEntry[] {
    const sql = this.ctx.storage.sql;
    sql.exec("DELETE FROM listing WHERE updated_at < ?", now - LISTING_TTL_MS);
    const rows = sql.exec("SELECT * FROM listing ORDER BY created_at DESC LIMIT ?", LISTING_MAX_ROOMS).toArray() as Row[];
    return rows.map(
      (row): PublicRoomEntry => ({
        code: String(row["code"]),
        host: String(row["host"]),
        deck: String(row["deck"]) as PublicRoomEntry["deck"],
        source: String(row["source"]) as PublicRoomEntry["source"],
        turns: Number(row["turns"]),
        players: Number(row["players"]),
        maxPlayers: Number(row["max_players"]),
        approval: Number(row["approval"]) === 1,
        createdAt: Number(row["created_at"]),
      }),
    );
  }
}
