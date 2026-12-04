import "server-only";

import { and, asc, count, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { quotationItems, quotations, quoteRequests, staffUsers } from "@/db/schema";
import { DEFAULT_PAGE_SIZE, likePattern, toPage } from "@/lib/pagination";
import type { QuotationStatus } from "@/features/quotations/status";

export async function listQuotations(options: { search?: string; status?: QuotationStatus; page: number }) {
  const db = getDb();
  const filters: SQL[] = [];
  if (options.search) {
    const pattern = likePattern(options.search);
    filters.push(or(ilike(quotations.quoteNumber, pattern), ilike(quoteRequests.reference, pattern), ilike(quoteRequests.fullName, pattern), ilike(quoteRequests.companyName, pattern), ilike(quoteRequests.email, pattern))!);
  }
  if (options.status) filters.push(eq(quotations.status, options.status));
  const where = filters.length ? and(...filters) : undefined;
  const [items, [{ total }]] = await Promise.all([
    db.select({
      id: quotations.id,
      quoteNumber: quotations.quoteNumber,
      status: quotations.status,
      grandTotal: quotations.grandTotal,
      currency: quotations.currency,
      validUntil: quotations.validUntil,
      createdAt: quotations.createdAt,
      reference: quoteRequests.reference,
      fullName: quoteRequests.fullName,
      companyName: quoteRequests.companyName
    }).from(quotations)
      .innerJoin(quoteRequests, eq(quotations.quoteRequestId, quoteRequests.id))
      .where(where)
      .orderBy(desc(quotations.createdAt))
      .limit(DEFAULT_PAGE_SIZE)
      .offset((options.page - 1) * DEFAULT_PAGE_SIZE),
    db.select({ total: count() }).from(quotations).innerJoin(quoteRequests, eq(quotations.quoteRequestId, quoteRequests.id)).where(where)
  ]);
  return toPage(items, total, options.page);
}

export async function getQuotation(id: string) {
  const db = getDb();
  const [row] = await db.select({ quotation: quotations, request: quoteRequests }).from(quotations).innerJoin(quoteRequests, eq(quotations.quoteRequestId, quoteRequests.id)).where(eq(quotations.id, id)).limit(1);
  if (!row) return null;
  const [items, settings, creator] = await Promise.all([
    db.select().from(quotationItems).where(eq(quotationItems.quotationId, id)).orderBy(asc(quotationItems.sortOrder), asc(quotationItems.createdAt)),
    db.query.businessSettings.findFirst(),
    row.quotation.createdById ? db.query.staffUsers.findFirst({ where: eq(staffUsers.id, row.quotation.createdById), columns: { name: true } }) : null
  ]);
  return { ...row, items, settings: settings ?? null, createdByName: creator?.name ?? null };
}

export type QuotationDetail = NonNullable<Awaited<ReturnType<typeof getQuotation>>>;
