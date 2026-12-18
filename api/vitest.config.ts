import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^server-only$/, replacement: fromRoot("./stubs/server-only.ts") },
      { find: /^@\//, replacement: fromRoot("../src") + "/" },
      // One copy of each shared package: code in ../src must not load the repo-root copy.
      { find: /^drizzle-orm(\/.*)?$/, replacement: fromRoot("./node_modules/drizzle-orm") + "$1" },
      { find: /^postgres$/, replacement: fromRoot("./node_modules/postgres") },
      { find: /^zod(\/.*)?$/, replacement: fromRoot("./node_modules/zod") + "$1" }
    ]
  },
  test: {
    environment: "node",
    env: { LOG_LEVEL: "silent", AUTH_SECRET: "test-secret-test-secret-test-secret-123" },
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"]
  }
});
