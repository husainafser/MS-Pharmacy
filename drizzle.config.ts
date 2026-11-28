import fs from "node:fs";
import { defineConfig } from "drizzle-kit";

if (fs.existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  out: "./drizzle",
  schema: "./src/db/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    // Falls back to the local development database started by `npm run db:local`.
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54329/ms_pharma_impex"
  },
  strict: true,
  verbose: true
});
