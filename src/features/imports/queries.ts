import "server-only";

import { asc, count, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { importBatches, importRows, staffUsers } from "@/db/schema";
import { DEFAULT_PAGE_SIZE, toPage } from "@/lib/pagination";

export async function listImportBatches(page: number) {
  const db = getDb();
  const [items, [{ total }]] = await Promise.all([
    db.select({ id: importBatches.id, sourceFileName: importBatches.sourceFileName, status: importBatches.status, totalRows: importBatches.totalRows, invalidRows: importBatches.invalidRows, createdAt: importBatches.createdAt, createdBy: staffUsers.name })
      .from(importBatches).leftJoin(staffUsers, eq(importBatches.createdById, staffUsers.id))
      .orderBy(desc(importBatches.createdAt)).limit(DEFAULT_PAGE_SIZE).offset((page - 1) * DEFAULT_PAGE_SIZE),
    db.select({ total: count() }).from(importBatches)
  ]);
  return toPage(items, total, page);
}

export async function getImportBatch(id: string, options: { errorsOnly: boolean; page: number }) {
  const db = getDb();
  const batch = await db.query.importBatches.findFirst({ where: eq(importBatches.id, id) });
  if (!batch) return null;
  const filter = options.errorsOnly ? sql`${importRows.batchId} = ${id} AND jsonb_array_length(${importRows.validationErrors}) > 0` : eq(importRows.batchId, id);
  const pageSize = 50;
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(importRows).where(filter).orderBy(asc(importRows.rowNumber)).limit(pageSize).offset((options.page - 1) * pageSize),
    db.select({ total: count() }).from(importRows).where(filter)
  ]);
  return { batch, rows: toPage(rows, total, options.page, pageSize) };
}
