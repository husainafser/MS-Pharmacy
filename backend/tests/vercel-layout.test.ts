// Vercel builds the backend/ folder when it is the project's Root Directory. These rules keep it on its normal Fastify build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const apiDir = fileURLToPath(new URL("..", import.meta.url));

describe("backend/ layout for Vercel", () => {
  it("there is no top-level api/ folder: Vercel would build its files as serverless functions in the site project", () => {
    expect(existsSync(fileURLToPath(new URL("../../api", import.meta.url)))).toBe(false);
  });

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

  it("keeps tsconfig.json small: Vercel type-checks it, and it must not reach tests or the Next app's auth and routes", () => {
    const config = JSON.parse(readFileSync(`${apiDir}/tsconfig.json`, "utf8"));
    expect(config.include).toEqual(["src", "stubs"]);
    expect(config.compilerOptions.typeRoots).toEqual(["./node_modules/@types"]);
    expect(config.compilerOptions.rootDir).toBe("..");
    expect(JSON.stringify(config.include)).not.toContain("tests");
    // The full check (tests, config files, Next types) lives in tsconfig.typecheck.json.
    const full = readFileSync(`${apiDir}/tsconfig.typecheck.json`, "utf8");
    expect(full).toContain('"tests"');
    expect(JSON.parse(readFileSync(`${apiDir}/package.json`, "utf8")).scripts.typecheck).toContain("tsconfig.typecheck.json");
  });

  it("installs the type packages the build needs as normal dependencies", () => {
    const pkg = JSON.parse(readFileSync(`${apiDir}/package.json`, "utf8"));
    expect(Object.keys(pkg.dependencies)).toEqual(expect.arrayContaining(["@types/node", "@types/react"]));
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
