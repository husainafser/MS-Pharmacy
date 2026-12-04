import "server-only";

import { and, count, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { medicinePrices, medicines, quotations, quoteRequestItems, quoteRequests, staffUsers } from "@/db/schema";
import { DEFAULT_PAGE_SIZE, likePattern, toPage } from "@/lib/pagination";

export type QuoteRequestStatus = "submitted" | "under_review" | "converted" | "closed";

export async function listQuoteRequests(options: { search?: string; status?: QuoteRequestStatus; page: number }) {
  const db = getDb();
  const filters: SQL[] = [];
  if (options.search) {
    const pattern = likePattern(options.search);
    filters.push(or(ilike(quoteRequests.reference, pattern), ilike(quoteRequests.fullName, pattern), ilike(quoteRequests.companyName, pattern), ilike(quoteRequests.email, pattern))!);
  }
  if (options.status) filters.push(eq(quoteRequests.status, options.status));
  const where = filters.length ? and(...filters) : undefined;
  const itemCounts = db.select({ quoteRequestId: quoteRequestItems.quoteRequestId, itemCount: count().as("item_count") }).from(quoteRequestItems).groupBy(quoteRequestItems.quoteRequestId).as("item_counts");

  const [items, [{ total }]] = await Promise.all([
    db.select({
      id: quoteRequests.id,
      reference: quoteRequests.reference,
      status: quoteRequests.status,
      fullName: quoteRequests.fullName,
      companyName: quoteRequests.companyName,
      email: quoteRequests.email,
      country: quoteRequests.country,
      createdAt: quoteRequests.createdAt,
      itemCount: itemCounts.itemCount
    }).from(quoteRequests)
      .leftJoin(itemCounts, eq(itemCounts.quoteRequestId, quoteRequests.id))
      .where(where)
      .orderBy(desc(quoteRequests.createdAt))
      .limit(DEFAULT_PAGE_SIZE)
      .offset((options.page - 1) * DEFAULT_PAGE_SIZE),
    db.select({ total: count() }).from(quoteRequests).where(where)
  ]);
  return toPage(items.map((item) => ({ ...item, itemCount: Number(item.itemCount ?? 0) })), total, options.page);
}

export async function getQuoteRequest(id: string) {
  const db = getDb();
  const request = await db.query.quoteRequests.findFirst({ where: eq(quoteRequests.id, id) });
  if (!request) return null;
  const [items, linkedQuotations, reviewer] = await Promise.all([
    db.select({
      id: quoteRequestItems.id,
      medicineId: quoteRequestItems.medicineId,
      productName: quoteRequestItems.productName,
      sku: quoteRequestItems.sku,
      quantity: quoteRequestItems.requestedQuantity,
      strength: medicines.strength,
      packSize: medicines.packSize,
      medicineStatus: medicines.status,
      unitPrice: medicinePrices.unitPrice,
      gstRate: medicinePrices.gstRate,
      currency: medicinePrices.currency
    }).from(quoteRequestItems)
      .leftJoin(medicines, eq(quoteRequestItems.medicineId, medicines.id))
      .leftJoin(medicinePrices, and(eq(medicinePrices.medicineId, medicines.id), eq(medicinePrices.isCurrent, true)))
      .where(eq(quoteRequestItems.quoteRequestId, id)),
    db.select({ id: quotations.id, quoteNumber: quotations.quoteNumber, status: quotations.status, grandTotal: quotations.grandTotal, currency: quotations.currency, createdAt: quotations.createdAt })
      .from(quotations).where(eq(quotations.quoteRequestId, id)).orderBy(desc(quotations.createdAt)),
    request.reviewedById ? db.query.staffUsers.findFirst({ where: eq(staffUsers.id, request.reviewedById), columns: { name: true } }) : null
  ]);
  const hasActiveQuotation = linkedQuotations.some((quotation) => inArrayStatus(quotation.status));
  return { request, items, quotations: linkedQuotations, reviewerName: reviewer?.name ?? null, hasActiveQuotation };
}

function inArrayStatus(status: string) {
  return status === "draft" || status === "sent" || status === "accepted";
}

export async function countOpenRequests() {
  const [{ value }] = await getDb().select({ value: count() }).from(quoteRequests).where(inArray(quoteRequests.status, ["submitted", "under_review"]));
  return value;
}
