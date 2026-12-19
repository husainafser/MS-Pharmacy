import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const fromApi = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const installedVersion = (dir: string, name: string) => JSON.parse(readFileSync(`${dir}/node_modules/${name}/package.json`, "utf8")).version as string;

describe("code shared from ../src", () => {
  it("loads the catalogue queries (server-only stub and @/ alias work)", async () => {
    const queries = await import("@/features/catalogue/queries");
    expect(typeof queries.listPublishedMedicines).toBe("function");
    expect(typeof queries.getPublishedMedicinesByIds).toBe("function");
  });

  it("loads the database module and the role matrix", async () => {
    const db = await import("@/db");
    expect(typeof db.getDb).toBe("function");
    const permissions = await import("@/lib/permissions");
    expect(permissions.can("super_admin", "view_audit")).toBe(true);
    expect(permissions.can("sales", "view_audit")).toBe(false);
  });
});

describe("shared package versions", () => {
  const apiDir = fromApi("..");
  const rootDir = fromApi("../..");
  // Shared code runs inside the API with the API's copy of these packages. They must match the Next app.
  for (const name of ["drizzle-orm", "postgres", "zod", "react", "@react-pdf/renderer", "@auth/core"]) {
    it(`${name} is the same version in backend/ and the repo root`, () => {
      expect(installedVersion(apiDir, name)).toBe(installedVersion(rootDir, name));
    });
  }
});
