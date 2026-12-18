// Vercel builds the api/ folder when it is the project's Root Directory. These rules keep it on its normal Fastify build.
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const apiDir = fileURLToPath(new URL("..", import.meta.url));

describe("api/ layout for Vercel", () => {
  it("has no Dockerfile (Vercel would build it as a Docker project with the wrong context). It lives in ../docker", () => {
    const names = readdirSync(apiDir).filter((name) => /^dockerfile/i.test(name));
    expect(names).toEqual([]);
    expect(existsSync(fileURLToPath(new URL("../../docker/api.Dockerfile", import.meta.url)))).toBe(true);
  });

  it("has exactly one file Vercel can take for the server entry: src/server.ts", () => {
    const candidates = readdirSync(`${apiDir}/src`).filter((name) => /^(app|index|server)\.(js|mjs|cjs|ts|cts|mts)$/.test(name));
    expect(candidates).toEqual(["server.ts"]);
  });
});
