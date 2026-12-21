import { DurableObject } from "cloudflare:workers";
import { buildReport, CHAT_EMOJI_KEYS_PER_DAY, istDay, STAT_METRIC, STATS_RETENTION_DAYS, type StatEvent, type StatRow, type StatsReport } from "@shared/protocol/stats";

/** The name of the one object that holds every count. */
export const STATS_OBJECT_NAME = "global";

/**
 * Daily usage counts (ADR-032): one row per day, metric and key, in this object's own SQLite. Counts only.
 * It never sees message text, names or room codes. Old days are removed after `STATS_RETENTION_DAYS`.
 */
export class StatsDO extends DurableObject<Env> {
  private lastPrunedDay = "";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS daily (
      day TEXT NOT NULL, metric TEXT NOT NULL, key TEXT NOT NULL DEFAULT '', count INTEGER NOT NULL,
      PRIMARY KEY (day, metric, key)
    )`);
  }

  /** Adds counts to today's rows (IST). Called by rooms; failures there never reach the players. */
  record(events: readonly StatEvent[], now: number = Date.now()): void {
    const day = istDay(now);
    const sql = this.ctx.storage.sql;
    for (const event of events) {
      if (!Number.isFinite(event.count) || event.count <= 0) continue;
      if (event.metric === STAT_METRIC.CHAT_EMOJI && this.chatEmojiKeys(day, event.key) >= CHAT_EMOJI_KEYS_PER_DAY) continue;
      sql.exec(
        "INSERT INTO daily (day, metric, key, count) VALUES (?, ?, ?, ?) ON CONFLICT(day, metric, key) DO UPDATE SET count = count + excluded.count",
        day,
        event.metric,
        event.key,
        Math.floor(event.count),
      );
    }
    if (day !== this.lastPrunedDay) {
      this.lastPrunedDay = day;
      const cutoff = istDay(now - STATS_RETENTION_DAYS * 86_400_000);
      sql.exec("DELETE FROM daily WHERE day < ?", cutoff);
    }
  }

  /** How many different chat emoji are already counted today, or 0 when `key` is one of them (it may keep counting). */
  private chatEmojiKeys(day: string, key: string): number {
    const sql = this.ctx.storage.sql;
    const known = sql.exec("SELECT 1 FROM daily WHERE day = ? AND metric = ? AND key = ?", day, STAT_METRIC.CHAT_EMOJI, key).toArray().length > 0;
    if (known) return 0;
    return Number(sql.exec("SELECT COUNT(*) AS n FROM daily WHERE day = ? AND metric = ?", day, STAT_METRIC.CHAT_EMOJI).one()["n"]);
  }

  report(windowDays: number, now: number = Date.now()): StatsReport {
    const today = istDay(now);
    const rows = this.ctx.storage.sql.exec("SELECT day, metric, key, count FROM daily").toArray() as unknown as StatRow[];
    return buildReport(rows, today, windowDays);
  }
}
