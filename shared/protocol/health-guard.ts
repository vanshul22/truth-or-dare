/**
 * The health response check without the validation library, for the browser (the status page). `health.ts`
 * holds the real schema the Worker uses; a test keeps the two in agreement.
 */

/** Name this service reports in its health response. */
export const SERVICE_NAME = "tod-realtime" as const;

export type HealthResponse = { ok: true; service: typeof SERVICE_NAME; protocolVersion: number };

export function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== "object" || value === null) return false;
  const { ok, service, protocolVersion } = value as Record<string, unknown>;
  return ok === true && service === SERVICE_NAME && typeof protocolVersion === "number" && Number.isInteger(protocolVersion) && protocolVersion > 0;
}
