import { cpSync } from "node:fs";
import { defineConfig } from "tsup";

// One bundle: dist/app.js (loaded by server.js). Code shared from ../src is bundled in.
// tsconfig "paths" (the @/ alias and the server-only stub) are applied by esbuild.
//
// Packages listed in package.json "dependencies" stay external (installed next to the bundle) EXCEPT the ones below.
// Vercel's runtime loader refuses require() of an ES-module-only package, which plain Node 22+ allows.
// @fastify/swagger-ui is CommonJS and needs @fastify/static, which needs content-disposition (ES module only),
// so it crashed every request on Vercel. Bundling it removes the runtime require(). Its asset folder is copied
// next to the bundle (dist/swagger-ui-static) and bootstrap/docs.ts points Swagger UI at it.
// `npm run smoke` starts the built bundle with --no-experimental-require-module to catch this class of failure.
export default defineConfig({
  entry: { app: "src/entry.ts" },
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false,
  noExternal: ["@fastify/swagger-ui"],
  // Bundled CommonJS code expects require, __filename and __dirname, which do not exist in an ES module.
  banner: {
    js: [
      'import { createRequire as __createRequire } from "node:module";',
      'import { fileURLToPath as __fileURLToPath } from "node:url";',
      'import { dirname as __dirnameOf } from "node:path";',
      "const require = __createRequire(import.meta.url);",
      "const __filename = __fileURLToPath(import.meta.url);",
      "const __dirname = __dirnameOf(__filename);"
    ].join("\n")
  },
  onSuccess: async () => {
    cpSync("node_modules/@fastify/swagger-ui/static", "dist/swagger-ui-static", { recursive: true });
  }
});
