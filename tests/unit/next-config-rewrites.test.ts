import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";

afterEach(() => vi.unstubAllEnvs());

async function rewrites() {
  return nextConfig.rewrites?.();
}

describe("Fastify proxy rewrites", () => {
  it("are off when FASTIFY_API_URL is not set (rollback switch)", async () => {
    vi.stubEnv("FASTIFY_API_URL", "");
    expect(await rewrites()).toEqual([]);
  });

  it("forward exactly the moved routes to the API when it is set", async () => {
    vi.stubEnv("FASTIFY_API_URL", "https://ms-pharma-api.example.com/");
    const result = (await rewrites()) as { beforeFiles: { source: string; destination: string }[] };
    const base = "https://ms-pharma-api.example.com";
    expect(result.beforeFiles).toEqual(
      ["/api/health", "/api/catalogue", "/api/product-images/:id", "/api/admin/import-template", "/api/documents/quotes/:id", "/api/docs/:path*"].map((source) => ({ source, destination: `${base}${source}` }))
    );
  });

  it("never proxy Auth.js, so sign-in stays in Next", async () => {
    vi.stubEnv("FASTIFY_API_URL", "https://ms-pharma-api.example.com");
    const result = (await rewrites()) as { beforeFiles: { source: string }[] };
    expect(result.beforeFiles.some((rule) => rule.source.startsWith("/api/auth"))).toBe(false);
  });

  it("ignore a value that is not an http(s) URL", async () => {
    vi.stubEnv("FASTIFY_API_URL", "not a url");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await rewrites()).toEqual([]);
    vi.stubEnv("FASTIFY_API_URL", "ftp://example.com");
    expect(await rewrites()).toEqual([]);
  });
});
