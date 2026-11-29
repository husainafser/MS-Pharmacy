import "server-only";

import type { Database, Transaction } from "@/db";
import { auditLogs } from "@/db/schema";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipHash?: string | null;
};

/** Append an audit record. Pass the transaction so the record commits (or rolls back) with the change. */
export async function recordAudit(db: Database | Transaction, entry: AuditEntry) {
  await db.insert(auditLogs).values({
    actorId: entry.actorId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    metadata: entry.metadata ?? {},
    ipHash: entry.ipHash ?? null
  });
}
