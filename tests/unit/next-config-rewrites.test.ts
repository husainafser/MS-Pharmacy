import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config";

afterEach(() => vi.unstubAllEnvs());

type Rules = { beforeFiles: { source: string; destination: string }[] };
const rewrites = async () => (await nextConfig.rewrites?.()) as Rules;

const MOVED = ["/api/health", "/api/catalogue", "/api/product-images/:id", "/api/admin/import-template", "/api/documents/quotes/:id", "/api/docs/:path*"];

describe("Fastify proxy rewrites (the old Next route handlers are gone, so the proxy is always on)", () => {
  it("forward exactly the moved routes to the configured API", async () => {
    vi.stubEnv("FASTIFY_API_URL", "https://ms-pharma-api.example.com/");
    const { beforeFiles } = await rewrites();
    expect(beforeFiles).toEqual(MOVED.map((source) => ({ source, destination: `https://ms-pharma-api.example.com${source}` })));
  });

  it("never proxy Auth.js, so sign-in stays in Next", async () => {
    vi.stubEnv("FASTIFY_API_URL", "https://ms-pharma-api.example.com");
    const { beforeFiles } = await rewrites();
    expect(beforeFiles.some((rule) => rule.source.startsWith("/api/auth"))).toBe(false);
  });

  it("default to the local API when nothing is set (npm run api:dev)", async () => {
    vi.stubEnv("FASTIFY_API_URL", "");
    vi.stubEnv("VERCEL", "");
    const { beforeFiles } = await rewrites();
    expect(beforeFiles[0]).toEqual({ source: "/api/health", destination: "http://127.0.0.1:4000/api/health" });
  });

  it("make a Vercel build fail when the address is missing, instead of deploying a dead catalogue", async () => {
    vi.stubEnv("FASTIFY_API_URL", "");
    vi.stubEnv("VERCEL", "1");
    await expect(rewrites()).rejects.toThrow(/FASTIFY_API_URL is required on Vercel/);
  });

  it("reject an address that is not http(s)", async () => {
    vi.stubEnv("FASTIFY_API_URL", "not a url");
    await expect(rewrites()).rejects.toThrow(/must be an http\(s\) address/);
    vi.stubEnv("FASTIFY_API_URL", "ftp://example.com");
    await expect(rewrites()).rejects.toThrow(/must be an http\(s\) address/);
  });
});
