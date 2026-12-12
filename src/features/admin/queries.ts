import "server-only";

import { and, count, desc, eq, gte, ilike, inArray, max, or, type SQL } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDb, isDatabaseConfigured } from "@/db";
import { auditLogs, businessSettings, customers, medicines, quotations, quoteRequests, staffUsers } from "@/db/schema";
import { DEFAULT_PAGE_SIZE, likePattern, toPage } from "@/lib/pagination";

export async function getBusinessSettings() {
  if (!isDatabaseConfigured()) return null;
  return (await getDb().query.businessSettings.findFirst()) ?? null;
}

export const SETTINGS_CACHE_TAG = "business-settings";

/**
 * Public business details (footer, Contact, About). Shown on every page, so cached; saving
 * Settings clears the cache at once, and it refreshes at least every 5 minutes anyway.
 */
export const getPublicBusinessSettings = unstable_cache(
  async () => {
    if (!isDatabaseConfigured()) return null;
    const [row] = await getDb()
      .select({
        displayName: businessSettings.displayName,
        legalName: businessSettings.legalName,
        gstin: businessSettings.gstin,
        drugLicenceNumbers: businessSettings.drugLicenceNumbers,
        email: businessSettings.email,
        phone: businessSettings.phone,
        contactName: businessSettings.contactName,
        secondaryPhone: businessSettings.secondaryPhone,
        whatsappUrl: businessSettings.whatsappUrl,
        telegram: businessSettings.telegram,
        legalAddress: businessSettings.legalAddress
      })
      .from(businessSettings)
      .limit(1);
    return row ?? null;
  },
  ["public-business-settings"],
  { tags: [SETTINGS_CACHE_TAG], revalidate: 300 }
);

export async function getDashboardMetrics() {
  const db = getDb();
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [[published], [drafts], [openRequests], [requests30], [draftQuotes], [sentQuotes], recentRequests] = await Promise.all([
    db.select({ value: count() }).from(medicines).where(eq(medicines.status, "published")),
    db.select({ value: count() }).from(medicines).where(eq(medicines.status, "draft")),
    db.select({ value: count() }).from(quoteRequests).where(inArray(quoteRequests.status, ["submitted", "under_review"])),
    db.select({ value: count() }).from(quoteRequests).where(gte(quoteRequests.createdAt, since)),
    db.select({ value: count() }).from(quotations).where(eq(quotations.status, "draft")),
    db.select({ value: count() }).from(quotations).where(eq(quotations.status, "sent")),
    db.select({ id: quoteRequests.id, reference: quoteRequests.reference, fullName: quoteRequests.fullName, companyName: quoteRequests.companyName, country: quoteRequests.country, status: quoteRequests.status, createdAt: quoteRequests.createdAt })
      .from(quoteRequests).orderBy(desc(quoteRequests.createdAt)).limit(5)
  ]);
  return { published: published.value, drafts: drafts.value, openRequests: openRequests.value, requests30: requests30.value, draftQuotes: draftQuotes.value, sentQuotes: sentQuotes.value, recentRequests };
}

export async function listCustomers(options: { search?: string; page: number }) {
  const db = getDb();
  const where = options.search ? or(ilike(customers.fullName, likePattern(options.search)), ilike(customers.companyName, likePattern(options.search)), ilike(customers.email, likePattern(options.search))) : undefined;
  const [items, [{ total }]] = await Promise.all([
    db.select({ id: customers.id, fullName: customers.fullName, companyName: customers.companyName, email: customers.email, phone: customers.phone, country: customers.country, createdAt: customers.createdAt, requestCount: count(quoteRequests.id), lastRequestAt: max(quoteRequests.createdAt) })
      .from(customers).leftJoin(quoteRequests, eq(quoteRequests.customerId, customers.id))
      .where(where).groupBy(customers.id).orderBy(desc(max(quoteRequests.createdAt)), desc(customers.createdAt))
      .limit(DEFAULT_PAGE_SIZE).offset((options.page - 1) * DEFAULT_PAGE_SIZE),
    db.select({ total: count() }).from(customers).where(where)
  ]);
  return toPage(items, total, options.page);
}

export async function getCustomer(id: string) {
  const db = getDb();
  const customer = await db.query.customers.findFirst({ where: eq(customers.id, id) });
  if (!customer) return null;
  const requests = await db.select({ id: quoteRequests.id, reference: quoteRequests.reference, status: quoteRequests.status, fullName: quoteRequests.fullName, companyName: quoteRequests.companyName, phone: quoteRequests.phone, city: quoteRequests.city, createdAt: quoteRequests.createdAt })
    .from(quoteRequests).where(eq(quoteRequests.customerId, id)).orderBy(desc(quoteRequests.createdAt)).limit(100);
  return { customer, requests };
}

export async function listAuditLogs(options: { search?: string; entityType?: string; page: number }) {
  const db = getDb();
  const filters: SQL[] = [];
  if (options.search) filters.push(or(ilike(auditLogs.action, likePattern(options.search)), ilike(staffUsers.name, likePattern(options.search)))!);
  if (options.entityType) filters.push(eq(auditLogs.entityType, options.entityType));
  const where = filters.length ? and(...filters) : undefined;
  const [items, [{ total }]] = await Promise.all([
    db.select({ id: auditLogs.id, action: auditLogs.action, entityType: auditLogs.entityType, entityId: auditLogs.entityId, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt, actorName: staffUsers.name })
      .from(auditLogs).leftJoin(staffUsers, eq(auditLogs.actorId, staffUsers.id))
      .where(where).orderBy(desc(auditLogs.createdAt)).limit(50).offset((options.page - 1) * 50),
    db.select({ total: count() }).from(auditLogs).leftJoin(staffUsers, eq(auditLogs.actorId, staffUsers.id)).where(where)
  ]);
  return toPage(items, total, options.page, 50);
}
