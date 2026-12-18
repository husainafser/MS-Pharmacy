import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { logger } from "../../bootstrap/logger";
import type { HealthResult } from "./health.types";

/**
 * Uptime check: 200 when the API and the database respond, 503 otherwise.
 * Reveals no configuration. (`@/db` is the Next app's database module, shared on purpose.)
 */
export async function checkHealth(): Promise<HealthResult> {
  const started = Date.now();
  try {
    await getDb().execute(sql`SELECT 1`);
    return { httpStatus: 200, body: { status: "ok", database: "ok", latencyMs: Date.now() - started } };
  } catch (error) {
    logger.error("health.database_unreachable", { error });
    return { httpStatus: 503, body: { status: "degraded", database: "unreachable" } };
  }
}
