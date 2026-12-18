import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/build-app";
import { parseEnv } from "../src/bootstrap/env";

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(() => app.close());

describe("Swagger", () => {
  it("serves the UI page", async () => {
    const response = await app.inject({ method: "GET", url: "/api/docs/" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
  });

  it("documents every route that exists", async () => {
    const spec = (await app.inject({ method: "GET", url: "/api/docs/json" })).json();
    expect(spec.openapi).toBe("3.1.0");
    expect(Object.keys(spec.paths).sort()).toEqual(["/api/admin/import-template", "/api/catalogue", "/api/documents/quotes/{id}", "/api/health", "/api/product-images/{id}"]);
    const catalogueParams = spec.paths["/api/catalogue"].get.parameters.map((p: { name: string }) => p.name).sort();
    expect(catalogueParams).toEqual(["ids", "q"]);
    expect(spec.paths["/api/catalogue"].get.responses["503"]).toBeTruthy();
    expect(spec.paths["/api/product-images/{id}"].get.parameters.map((p: { name: string }) => p.name).sort()).toEqual(["id", "size"]);
  });

  it("every documented route is really served (docs cannot drift)", async () => {
    const spec = (await app.inject({ method: "GET", url: "/api/docs/json" })).json();
    const sample = (path: string) => path.replace(/\{\w+\}/g, "00000000-0000-4000-8000-000000000000");
    for (const path of Object.keys(spec.paths)) {
      const response = await app.inject({ method: "GET", url: sample(path) });
      const isUnknownRoute = response.statusCode === 404 && response.headers["content-type"]?.toString().includes("application/json");
      expect(isUnknownRoute, path).toBe(false);
    }
  });
});

describe("docs switch", () => {
  it("is on in development and off in production unless DOCS_ENABLED=true", () => {
    const secret = "x".repeat(32);
    expect(parseEnv({ NODE_ENV: "development" }).docsEnabled).toBe(true);
    expect(parseEnv({ NODE_ENV: "production", AUTH_SECRET: secret }).docsEnabled).toBe(false);
    expect(parseEnv({ NODE_ENV: "production", AUTH_SECRET: secret, DOCS_ENABLED: "true" }).docsEnabled).toBe(true);
    expect(parseEnv({ NODE_ENV: "development", DOCS_ENABLED: "false" }).docsEnabled).toBe(false);
  });

  it("requires AUTH_SECRET in production and a long enough secret everywhere", () => {
    expect(() => parseEnv({ NODE_ENV: "production" })).toThrow(/AUTH_SECRET is required in production/);
    expect(() => parseEnv({ NODE_ENV: "development", AUTH_SECRET: "short" })).toThrow(/Invalid environment/);
  });

  it("rejects a bad environment with one readable message", () => {
    expect(() => parseEnv({ PORT: "abc", LOG_LEVEL: "loud" })).toThrow(/Invalid environment/);
  });
});
