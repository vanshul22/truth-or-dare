/**
 * Origin allow-list for HTTP (CORS) and WebSocket upgrades.
 *
 * ALLOWED_ORIGINS is a comma-separated list of exact origins. A "*" inside an
 * entry matches one or more [a-z0-9-] characters (used for Vercel preview
 * hosts in staging only). The literal origin "null" is never allowed.
 */
export function parseAllowedOrigins(csv: string): string[] {
  return csv
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

const patternCache = new Map<string, RegExp>();

function toRegExp(pattern: string): RegExp {
  let cached = patternCache.get(pattern);
  if (!cached) {
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[a-z0-9-]+");
    cached = new RegExp(`^${escaped}$`);
    patternCache.set(pattern, cached);
  }
  return cached;
}

export function isOriginAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (origin === null || origin === "null") return false;
  return allowed.some((entry) => (entry.includes("*") ? toRegExp(entry).test(origin) : entry === origin));
}
