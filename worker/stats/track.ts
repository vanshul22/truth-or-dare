import { STAT_NO_KEY, type StatEvent } from "@shared/protocol/stats";
import { ENV_FLAG } from "../http";
import { STATS_OBJECT_NAME } from "./StatsDO";

/**
 * Sends counts to the stats object without ever slowing down or breaking a game: it is switched off with
 * `STATS_ENABLED=false`, runs after the response (`waitUntil`) and swallows every error.
 */
export function trackStats(env: Env, ctx: { waitUntil(promise: Promise<unknown>): void }, events: readonly StatEvent[]): void {
  if (env.STATS_ENABLED !== ENV_FLAG.ON || events.length === 0) return;
  try {
    const stub = env.STATS.get(env.STATS.idFromName(STATS_OBJECT_NAME));
    ctx.waitUntil(Promise.resolve(stub.record(events)).catch(() => undefined));
  } catch {
    // statistics are best effort
  }
}

export const countOf = (metric: StatEvent["metric"], count = 1, key: string = STAT_NO_KEY): StatEvent => ({ metric, key, count });
