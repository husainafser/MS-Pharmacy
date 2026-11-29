import "server-only";

import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { hashIdentifier } from "@/lib/request-context";

export const rateLimitRules = {
  "quote-request": { limit: 10, windowSeconds: 60 * 60 },
  "staff-login": { limit: 5, windowSeconds: 15 * 60 },
  "staff-login-ip": { limit: 30, windowSeconds: 15 * 60 },
  upload: { limit: 10, windowSeconds: 10 * 60 }
} as const;

export type RateLimitScope = keyof typeof rateLimitRules;

export class RateLimitError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("Too many attempts. Please wait a few minutes and try again.");
    this.name = "RateLimitError";
  }
}

/**
 * Fixed-window counter stored in Postgres (atomic upsert), so it works across
 * serverless instances without Redis. Identifiers are hashed before storage.
 */
export async function consumeRateLimit(scope: RateLimitScope, identifier: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const { limit, windowSeconds } = rateLimitRules[scope];
  const key = `${scope}:${hashIdentifier(identifier)}`;
  const db = getDb();
  const rows = await db.execute<{ count: number; retry_after: number }>(sql`
    INSERT INTO rate_limits (key, count, window_started_at)
    VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_started_at <= now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE rate_limits.count + 1 END,
      window_started_at = CASE WHEN rate_limits.window_started_at <= now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE rate_limits.window_started_at END
    RETURNING count, GREATEST(0, CEIL(EXTRACT(EPOCH FROM (window_started_at + make_interval(secs => ${windowSeconds}) - now()))))::int AS retry_after
  `);
  if (Math.random() < 0.02) {
    await db.execute(sql`DELETE FROM rate_limits WHERE window_started_at < now() - interval '1 day'`);
  }
  const row = rows[0];
  return { allowed: Number(row.count) <= limit, retryAfterSeconds: Number(row.retry_after) };
}

export async function enforceRateLimit(scope: RateLimitScope, identifier: string): Promise<void> {
  const result = await consumeRateLimit(scope, identifier);
  if (!result.allowed) throw new RateLimitError(result.retryAfterSeconds);
}
