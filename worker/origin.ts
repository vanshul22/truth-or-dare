import { ORIGIN_LIST_SEPARATOR, ORIGIN_WILDCARD, OPAQUE_ORIGIN } from "./http";

/**
 * Origin allow-list for HTTP (CORS) and WebSocket upgrades.
 *
 * ALLOWED_ORIGINS is a comma-separated list of exact origins. A "*" inside an
 * entry matches one or more [a-z0-9-] characters (optional; production uses
 * exact origins only). The literal origin "null" is never allowed.
 */
export function parseAllowedOrigins(csv: string): string[] {
  return csv
    .split(ORIGIN_LIST_SEPARATOR)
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
  if (origin === null || origin === OPAQUE_ORIGIN) return false;
  return allowed.some((entry) => (entry.includes(ORIGIN_WILDCARD) ? toRegExp(entry).test(origin) : entry === origin));
}
