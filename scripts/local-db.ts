/**
 * Starts a real PostgreSQL 17 server for local development, with data kept in
 * ./.local/pgdata (gitignored). No Docker or Homebrew needed.
 *
 *   npm run db:local        # leave running in its own terminal
 *
 * This is for development only. Production uses a managed Postgres (Neon).
 */
import fs from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

const PORT = Number(process.env.LOCAL_DB_PORT ?? 54329);
const DATABASE = "ms_pharma_impex";
const TEST_DATABASE = "ms_pharma_impex_test"; // used only by the end-to-end tests
const dataDir = path.resolve(process.cwd(), ".local/pgdata");
const firstRun = !fs.existsSync(path.join(dataDir, "PG_VERSION"));

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: PORT,
  persistent: true,
  onLog: () => undefined
});

async function main() {
  if (firstRun) await pg.initialise();
  await pg.start();

  const client = pg.getPgClient();
  await client.connect();
  for (const name of [DATABASE, TEST_DATABASE]) {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (!exists.rowCount) await pg.createDatabase(name);
  }
  if (!fs.existsSync(path.resolve(process.cwd(), ".env"))) {
    process.stdout.write("No .env found — copy .env.example to .env first.\n");
  }
  await client.end();

  process.stdout.write(`Local Postgres running.\nDATABASE_URL=postgresql://postgres:postgres@127.0.0.1:${PORT}/${DATABASE}\nPress Ctrl+C to stop.\n`);

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch(async (error: unknown) => {
  process.stderr.write(`Could not start local Postgres: ${error instanceof Error ? error.message : String(error)}\n`);
  await pg.stop().catch(() => undefined);
  process.exit(1);
});
