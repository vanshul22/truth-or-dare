import { z } from "zod";
import { SERVICE_NAME } from "./health-guard";

export { SERVICE_NAME };

/** Response of GET /v1/health. Used by the status page and the smoke tests. */
export const healthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal(SERVICE_NAME),
  protocolVersion: z.number().int().positive(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
