import { logger } from "../../bootstrap/logger";
import { getRedis } from "./redis.client";

const PREFIX = "msp:";

/** A cache must never break a request: without Redis, or on any error, these return null or do nothing. */
export async function cacheGetJson<T>(key: string): Promise<T | null> {
  const redis = getRedis();
  if (!redis) return null;
  try {
    const raw = await redis.get(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (error) {
    logger.warn("redis.cache_get_failed", { error });
    return null;
  }
}

export async function cacheSetJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.set(PREFIX + key, JSON.stringify(value), "EX", ttlSeconds);
  } catch (error) {
    logger.warn("redis.cache_set_failed", { error });
  }
}

export async function cacheDel(key: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    await redis.del(PREFIX + key);
  } catch (error) {
    logger.warn("redis.cache_del_failed", { error });
  }
}
