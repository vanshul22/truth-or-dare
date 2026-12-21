import { ROUTE } from "../../../shared/protocol/routes";
import type { StatsReport } from "../../../shared/protocol/stats";

const HEADER = { AUTHORIZATION: "Authorization" } as const;
const STATUS = { FORBIDDEN: 403, NOT_FOUND: 404 } as const;

export type StatsResult = { ok: true; report: StatsReport } | { ok: false; message: string };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** True when a value has the shape of a report (the page only draws what it can trust). */
export function isStatsReport(value: unknown): value is StatsReport {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Record<string, unknown>;
  return (
    Array.isArray(report.days) &&
    report.days.every((day) => typeof day === "object" && day !== null && typeof (day as Record<string, unknown>).day === "string" && isNumber((day as Record<string, unknown>).rooms)) &&
    Array.isArray(report.emoji) &&
    Array.isArray(report.unusedReactions) &&
    isNumber(report.windowDays)
  );
}

/** Reads the usage counts. Never throws: a problem comes back as a sentence fit to show. */
export async function fetchStats(baseUrl: string, token: string, days: number, fetcher: typeof fetch = fetch): Promise<StatsResult> {
  try {
    const response = await fetcher(`${baseUrl}${ROUTE.ADMIN_STATS}?days=${days}`, { headers: { [HEADER.AUTHORIZATION]: `Bearer ${token.trim()}` } });
    if (response.status === STATUS.NOT_FOUND) return { ok: false, message: "The numbers are not switched on yet. The ADMIN_TOKEN secret has not been set on the server." };
    if (response.status === STATUS.FORBIDDEN) return { ok: false, message: "That token is not right." };
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !isStatsReport(body)) return { ok: false, message: "The server did not send numbers. Try again." };
    return { ok: true, report: body };
  } catch {
    return { ok: false, message: "Could not reach the server." };
  }
}
