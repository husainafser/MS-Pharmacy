import { z } from "zod";
import type { RedisConfig } from "./redis.types";

const schema = z.object({
  REDIS_URL: z.preprocess((value) => (typeof value === "string" && value.trim() === "" ? undefined : value), z.string().url().optional())
});

export function loadRedisConfig(source: Record<string, string | undefined> = process.env): RedisConfig {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid Redis config:\n${z.prettifyError(result.error)}`);
  return { url: result.data.REDIS_URL };
}
