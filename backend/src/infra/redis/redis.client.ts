import { Redis } from "ioredis";
import { logger } from "../../bootstrap/logger";
import { loadRedisConfig } from "./redis.config";
import type { RedisState } from "./redis.types";

let client: Redis | null | undefined;

/** The shared Redis client, or null when REDIS_URL is not set. Connects on first use. */
export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  const { url } = loadRedisConfig();
  if (!url) {
    client = null;
    return client;
  }
  client = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 2, enableOfflineQueue: false });
  client.on("error", (error) => logger.warn("redis.error", { error: { name: error.name, message: error.message } }));
  return client;
}

export function redisState(): RedisState {
  const redis = getRedis();
  if (!redis) return "disabled";
  if (redis.status === "ready") return "ready";
  if (redis.status === "end" || redis.status === "close") return "unreachable";
  return "connecting";
}

export async function closeRedis(): Promise<void> {
  if (client) await client.quit().catch(() => client?.disconnect());
  client = undefined;
}

/** For tests: forget the cached client so the next getRedis() reads the environment again. */
export function resetRedisForTests(): void {
  client = undefined;
}
