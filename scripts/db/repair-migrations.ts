/**
 * For a database whose tables were created without `npm run db:migrate` (so Drizzle's
 * migration history is missing and `db:migrate` fails trying to create tables that exist).
 *
 *   npm run db:repair-migrations            # report only — changes nothing
 *   npm run db:repair-migrations -- --apply # fix, in one transaction
 *
 * It checks that the existing tables match migration 0000, applies 0001 (audit trigger) and
 * 0002 (USD prices, image_url) if they are missing, and records all migrations as applied so
 * future `npm run db:migrate` runs work normally. Data is never deleted.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import postgres from "postgres";

const apply = process.argv.includes("--apply");
const url = process.env.DATABASE_URL;

type JournalEntry = { tag: string; when: number };
type Snapshot = { tables: Record<string, { name: string; schema: string; columns: Record<string, unknown> }> };

/**
 * Only these migrations can be recorded by this script, because it checks or applies
 * their effects itself. Anything newer is left for `npm run db:migrate` to actually run.
 */
const REPAIRABLE = new Set(["0000_initial_schema", "0001_audit_log_append_only", "0002_usd_prices_and_images"]);
const journal: JournalEntry[] = (JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8")).entries as JournalEntry[]).filter((entry) => REPAIRABLE.has(entry.tag));
const initialSnapshot: Snapshot = JSON.parse(fs.readFileSync("drizzle/meta/0000_snapshot.json", "utf8"));
const fileOf = (tag: string) => fs.readFileSync(`drizzle/${tag}.sql`, "utf8");
const hashOf = (tag: string) => crypto.createHash("sha256").update(fileOf(tag)).digest("hex");

/** 0002 written so it is safe to run whether or not parts of it already exist. */
const MIGRATION_0002 = `
ALTER TABLE "medicine_prices" DROP CONSTRAINT IF EXISTS "medicine_prices_currency_check";
ALTER TABLE "quotations" DROP CONSTRAINT IF EXISTS "quotations_currency_check";
ALTER TABLE "medicine_prices" ALTER COLUMN "currency" SET DEFAULT 'USD';
ALTER TABLE "quotations" ALTER COLUMN "currency" SET DEFAULT 'USD';
ALTER TABLE "medicines" ADD COLUMN IF NOT EXISTS "image_url" varchar(500);
ALTER TABLE "medicine_prices" ADD CONSTRAINT "medicine_prices_currency_check" CHECK ("medicine_prices"."currency" IN ('USD', 'INR'));
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_currency_check" CHECK ("quotations"."currency" IN ('USD', 'INR'));
`;

async function main() {
  if (!url) throw new Error("DATABASE_URL is not set (add it to .env).");
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    const [{ exists: historyExists }] = await sql`select to_regclass('drizzle.__drizzle_migrations') is not null as exists`;
    const recorded = new Set<number>(historyExists ? (await sql`select created_at from drizzle.__drizzle_migrations`).map((r) => Number(r.created_at)) : []);

    // Does the existing database match the initial schema?
    const columns = await sql`select table_name, column_name from information_schema.columns where table_schema = 'public'`;
    const present = new Map<string, Set<string>>();
    for (const { table_name, column_name } of columns) {
      if (!present.has(table_name)) present.set(table_name, new Set());
      present.get(table_name)!.add(column_name);
    }
    const problems: string[] = [];
    for (const table of Object.values(initialSnapshot.tables)) {
      const have = present.get(table.name);
      if (!have) { problems.push(`table "${table.name}" is missing`); continue; }
      for (const column of Object.keys(table.columns)) if (!have.has(column)) problems.push(`column "${table.name}.${column}" is missing`);
    }
    const [{ exists: triggerExists }] = await sql`select exists (select 1 from pg_trigger where tgname = 'audit_logs_no_update_delete') as exists`;
    const hasImageUrl = present.get("medicines")?.has("image_url") ?? false;

    console.log(`Migration history: ${historyExists ? `${recorded.size} recorded` : "missing"}`);
    console.log(`Initial schema (0000): ${problems.length ? "DIFFERENT" : "matches"}`);
    console.log(`Audit trigger (0001): ${triggerExists ? "present" : "missing"}`);
    console.log(`USD + image_url (0002): ${hasImageUrl ? "present" : "missing"}`);

    if (problems.length) {
      console.log("\nThe existing tables do not match the app's schema, so nothing was changed:");
      for (const problem of problems) console.log(`  - ${problem}`);
      process.exitCode = 1;
      return;
    }

    const unrecorded = journal.filter((entry) => !recorded.has(entry.when));
    if (!unrecorded.length && hasImageUrl) {
      console.log("\nNothing to repair. Run `npm run db:migrate` to apply any newer migrations.");
      return;
    }
    console.log(`\nPlan:${triggerExists ? "" : " add the audit trigger;"}${hasImageUrl ? "" : " apply the USD/image_url change;"} record ${unrecorded.map((e) => e.tag).join(", ") || "nothing"} as applied.`);
    if (!apply) {
      console.log("Report only. Run again with --apply to make these changes.");
      return;
    }

    await sql.begin(async (tx) => {
      if (!triggerExists) await tx.unsafe(fileOf("0001_audit_log_append_only").replaceAll("--> statement-breakpoint", ""));
      if (!hasImageUrl) await tx.unsafe(MIGRATION_0002);
      await tx.unsafe(`CREATE SCHEMA IF NOT EXISTS drizzle; CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`);
      for (const entry of unrecorded) await tx`insert into drizzle.__drizzle_migrations (hash, created_at) values (${hashOf(entry.tag)}, ${entry.when})`;
    });
    console.log("Repaired. Now run `npm run db:migrate` to apply any newer migrations.");
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
