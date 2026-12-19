// Vercel's build writes its own tsconfig in another folder that extends ours and runs TypeScript with it.
// Relative settings in backend/tsconfig.json must therefore not depend on where that config lives.
// (Real failure: "TS2688: Cannot find type definition file for 'node'".)
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const apiDir = fileURLToPath(new URL("..", import.meta.url)).replace(/\/$/, "");
const tsc = join(apiDir, "node_modules", ".bin", "tsc");

function run(extra: Record<string, unknown>, args: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), "derived-tsconfig-"));
  try {
    const file = join(dir, "tsconfig.json");
    writeFileSync(file, JSON.stringify({ extends: join(apiDir, "tsconfig.json"), include: [join(apiDir, "src"), join(apiDir, "stubs")], ...extra }));
    return spawnSync(tsc, ["-p", file, ...args], { encoding: "utf8", cwd: dir });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe.skipIf(!existsSync(tsc))("a tsconfig in another folder that extends backend/tsconfig.json", () => {
  it("still finds the Node types and type-checks", () => {
    const result = run({}, ["--noEmit"]);
    expect(result.stdout + result.stderr).not.toContain("TS2688");
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it("can emit to an output folder without a rootDir error", () => {
    const out = mkdtempSync(join(tmpdir(), "derived-out-"));
    try {
      const result = run({}, ["--noEmit", "false", "--outDir", out]);
      expect(result.stdout + result.stderr).not.toMatch(/TS5011|TS6059/);
      expect(result.status, result.stdout + result.stderr).toBe(0);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
