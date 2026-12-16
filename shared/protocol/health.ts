import { z } from "zod";

/** Name this service reports in its health response. */
export const SERVICE_NAME = "tod-realtime" as const;

/** Response of GET /v1/health. Used by the status page and the smoke tests. */
export const healthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal(SERVICE_NAME),
  protocolVersion: z.number().int().positive(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
