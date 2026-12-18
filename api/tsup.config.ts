import { defineConfig } from "tsup";

// One bundle per entry. Packages listed in package.json "dependencies" stay external
// and are installed next to the bundle. Code shared from ../src is bundled in.
// tsconfig "paths" (the @/ alias and the server-only stub) are applied by esbuild.
export default defineConfig({
  entry: { index: "src/index.ts", main: "src/main.ts" },
  format: ["esm"],
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false
});
