// Vercel builds the api/ folder when it is the project's Root Directory. These rules keep it on its normal Fastify build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const apiDir = fileURLToPath(new URL("..", import.meta.url));

describe("api/ layout for Vercel", () => {
  it("has no Dockerfile (Vercel would build it as a Docker project with the wrong context). It lives in ../docker", () => {
    const names = readdirSync(apiDir).filter((name) => /^dockerfile/i.test(name));
    expect(names).toEqual([]);
    expect(existsSync(fileURLToPath(new URL("../../docker/api.Dockerfile", import.meta.url)))).toBe(true);
  });

  it("pins the framework to fastify in vercel.json, so a saved Container preset in the project cannot take over", () => {
    const config = JSON.parse(readFileSync(`${apiDir}/vercel.json`, "utf8"));
    expect(config.framework).toBe("fastify");
    expect(config.regions).toEqual(["sin1"]);
    expect(config.services).toBeUndefined(); // vercel.json rejects "framework" when "services" is used
  });

  it("src/server.ts imports fastify and calls listen itself (Vercel checks the entry file for both)", () => {
    const source = readFileSync(`${apiDir}/src/server.ts`, "utf8");
    expect(source).toMatch(/from\s+["']fastify["']/);
    expect(source).toMatch(/\.listen\(/);
  });

  it("has exactly one file Vercel can take for the server entry: src/server.ts", () => {
    const candidates = readdirSync(`${apiDir}/src`).filter((name) => /^(app|index|server)\.(js|mjs|cjs|ts|cts|mts)$/.test(name));
    expect(candidates).toEqual(["server.ts"]);
  });
});
