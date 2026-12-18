import { z } from "zod";

export const healthOkSchema = z.object({
  status: z.literal("ok"),
  database: z.literal("ok"),
  latencyMs: z.number().int().nonnegative()
});

export const healthDegradedSchema = z.object({
  status: z.literal("degraded"),
  database: z.literal("unreachable")
});
