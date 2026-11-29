import "server-only";

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";

export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { msPharmaDb?: Database };

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export function getDb(): Database {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for database operations.");
  }
  if (!globalForDb.msPharmaDb) {
    const client = postgres(process.env.DATABASE_URL, {
      // Serverless: few connections per instance; use Neon's *pooled* URL in production.
      max: process.env.VERCEL ? 1 : 5,
      prepare: false,
      idle_timeout: 20,
      connect_timeout: 10
    });
    // Reused across hot reloads in development so connections are not leaked.
    globalForDb.msPharmaDb = drizzle(client, { schema });
  }
  return globalForDb.msPharmaDb;
}
