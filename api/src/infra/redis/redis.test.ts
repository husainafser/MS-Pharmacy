import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cacheDel, cacheGetJson, cacheSetJson, getRedis, loadRedisConfig, redisState, resetRedisForTests } from "./index";

beforeEach(() => {
  vi.stubEnv("REDIS_URL", "");
  resetRedisForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  resetRedisForTests();
});

describe("redis without REDIS_URL", () => {
  it("is disabled and returns no client", () => {
    expect(getRedis()).toBeNull();
    expect(redisState()).toBe("disabled");
  });

  it("cache helpers do nothing and never throw", async () => {
    await expect(cacheGetJson("a")).resolves.toBeNull();
    await expect(cacheSetJson("a", { x: 1 }, 10)).resolves.toBeUndefined();
    await expect(cacheDel("a")).resolves.toBeUndefined();
  });
});

describe("loadRedisConfig", () => {
  it("accepts a valid url and an empty value", () => {
    expect(loadRedisConfig({ REDIS_URL: "redis://127.0.0.1:6379" }).url).toBe("redis://127.0.0.1:6379");
    expect(loadRedisConfig({ REDIS_URL: "" }).url).toBeUndefined();
  });

  it("rejects a bad url", () => {
    expect(() => loadRedisConfig({ REDIS_URL: "not a url" })).toThrow(/Invalid Redis config/);
  });
});
