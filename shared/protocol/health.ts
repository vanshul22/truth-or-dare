import { z } from "zod";

/** Response of GET /v1/health. Used by the status page and the smoke tests. */
export const healthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal("tod-realtime"),
  environment: z.enum(["local", "staging", "production"]),
  protocolVersion: z.number().int().positive(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
