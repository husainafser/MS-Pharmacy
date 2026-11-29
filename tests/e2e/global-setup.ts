import fs from "node:fs";
import postgres from "postgres";

/** Clears rate-limit counters so repeated local runs don't lock the test accounts out. Test databases only. */
export default async function globalSetup() {
  if (fs.existsSync(".env")) process.loadEnvFile(".env");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL must point at the test database.");
  const isTestDb = /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url) || process.env.CI === "true";
  if (!isTestDb) throw new Error("Refusing to run end-to-end tests against a non-local database. Set CI=true only in CI with a throwaway database.");
  const sql = postgres(url, { max: 1 });
  try {
    await sql`DELETE FROM rate_limits`;
  } finally {
    await sql.end();
  }
}
