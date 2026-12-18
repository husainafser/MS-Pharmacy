import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../build-app";

beforeEach(() => {
  // No database configured: the route must report "degraded" with 503, exactly like the Next route.
  vi.stubEnv("DATABASE_URL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/health", () => {
  it("returns 503 degraded without a database and is never cached", async () => {
    const app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: "degraded", database: "unreachable" });
    expect(response.headers["cache-control"]).toBe("no-store");
    await app.close();
  });

  it("returns a JSON 404 for unknown routes", async () => {
    const app = await buildApp();
    const response = await app.inject({ method: "GET", url: "/api/nope" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Not found", code: "not_found" });
    await app.close();
  });
});
