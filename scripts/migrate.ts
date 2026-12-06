/**
 * npm run db:migrate — applies the SQL migrations in ./drizzle to DATABASE_URL.
 *
 * Used instead of `drizzle-kit migrate`, which hides the real error when something goes
 * wrong (it just stops). This prints what is already applied, what it applies, and either
 * "Database is up to date" or the actual database / network error.
 */
import fs from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (add it to .env).");
  process.exit(1);
}

const journal: { tag: string; when: number }[] = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8")).entries;
const host = (() => {
  try {
    return new URL(url).host;
  } catch {
    return "(invalid DATABASE_URL)";
  }
})();

async function applied(sql: postgres.Sql): Promise<Set<number>> {
  const [{ exists }] = await sql`select to_regclass('drizzle.__drizzle_migrations') is not null as exists`;
  if (!exists) return new Set();
  return new Set((await sql`select created_at from drizzle.__drizzle_migrations`).map((row) => Number(row.created_at)));
}

async function main() {
  console.log(`Database: ${host}`);
  const sql = postgres(url!, { max: 1, onnotice: () => undefined, connect_timeout: 20 });
  try {
    const before = await applied(sql);
    const pending = journal.filter((entry) => !before.has(entry.when));
    if (!pending.length) {
      console.log(`Database is up to date (${journal.length} migrations applied).`);
      return;
    }
    console.log(`Applying ${pending.length} migration(s): ${pending.map((entry) => entry.tag).join(", ")}`);
    await migrate(drizzle(sql), { migrationsFolder: "drizzle" });
    const after = await applied(sql);
    const missing = journal.filter((entry) => !after.has(entry.when));
    if (missing.length) throw new Error(`Still not applied: ${missing.map((entry) => entry.tag).join(", ")}`);
    console.log("Migrations applied successfully. Database is up to date.");
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  const err = error as { code?: string; message?: string; cause?: { code?: string; message?: string } };
  const code = err.cause?.code ?? err.code;
  const text = `${err.message ?? ""} ${err.cause?.message ?? ""}`;
  console.error("\nMigration FAILED — nothing after the failing step was applied.");
  console.error(`Reason: ${err.cause?.message ?? err.message ?? String(error)}`);
  if (code === "ENOTFOUND" || code === "ECONNREFUSED" || code === "ETIMEDOUT" || /getaddrinfo|timeout|ECONNRESET/i.test(text)) {
    console.error("This is a network problem: your computer cannot reach the database. Check your internet (try the mobile hotspot) and run it again.");
  } else if (code === "42P07" || code === "42710" || /already exists/i.test(text)) {
    console.error("The database already has these tables but no migration history. Run `npm run db:repair-migrations` (report only) and share the output.");
  }
  process.exit(1);
});
