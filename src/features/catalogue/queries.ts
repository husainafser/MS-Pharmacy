import "server-only";

import { and, asc, count, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { categories, medicinePrices, medicines } from "@/db/schema";
import { DEFAULT_PAGE_SIZE, likePattern, toPage, type Page } from "@/lib/pagination";

/** Public catalogue — only published medicines in active (or no) categories. */

export type CatalogueMedicine = {
  id: string;
  slug: string;
  sku: string;
  productName: string;
  genericName: string | null;
  strength: string | null;
  dosageForm: string | null;
  manufacturer: string | null;
  packSize: string | null;
  imageUrl: string | null;
  prescriptionRequired: boolean;
  category: string | null;
  categorySlug: string | null;
  unitPrice: string | null;
  gstRate: string | null;
  currency: string | null;
};

export type CatalogueCategory = { id: string; name: string; slug: string; medicineCount: number };

const publicColumns = {
  id: medicines.id,
  slug: medicines.slug,
  sku: medicines.sku,
  productName: medicines.productName,
  genericName: medicines.genericName,
  strength: medicines.strength,
  dosageForm: medicines.dosageForm,
  manufacturer: medicines.manufacturer,
  packSize: medicines.packSize,
  imageUrl: medicines.imageUrl,
  prescriptionRequired: medicines.prescriptionRequired,
  category: categories.name,
  categorySlug: categories.slug,
  unitPrice: medicinePrices.unitPrice,
  gstRate: medicinePrices.gstRate,
  currency: medicinePrices.currency
};

function publishedFilter(search?: string, categorySlug?: string, rxOnly?: boolean): SQL {
  const filters: SQL[] = [eq(medicines.status, "published")];
  if (search) {
    const pattern = likePattern(search);
    filters.push(or(ilike(medicines.productName, pattern), ilike(medicines.genericName, pattern), ilike(medicines.manufacturer, pattern), ilike(medicines.strength, pattern), ilike(medicines.sku, pattern))!);
  }
  if (categorySlug) filters.push(eq(categories.slug, categorySlug));
  if (rxOnly !== undefined) filters.push(eq(medicines.prescriptionRequired, rxOnly));
  return and(...filters)!;
}

export async function listPublishedMedicines(options: { search?: string; categorySlug?: string; rx?: boolean; page?: number; pageSize?: number } = {}): Promise<Page<CatalogueMedicine>> {
  const page = options.page ?? 1;
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  if (!isDatabaseConfigured()) return toPage([], 0, page, pageSize);
  const db = getDb();
  const where = publishedFilter(options.search, options.categorySlug, options.rx);
  const [items, [{ total }]] = await Promise.all([
    db.select(publicColumns).from(medicines)
      .leftJoin(categories, eq(medicines.categoryId, categories.id))
      .leftJoin(medicinePrices, and(eq(medicinePrices.medicineId, medicines.id), eq(medicinePrices.isCurrent, true)))
      .where(where)
      .orderBy(asc(medicines.productName), asc(medicines.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: count() }).from(medicines).leftJoin(categories, eq(medicines.categoryId, categories.id)).where(where)
  ]);
  return toPage(items, total, page, pageSize);
}

export async function getPublishedMedicineBySlug(slug: string) {
  if (!isDatabaseConfigured()) return null;
  const [row] = await getDb()
    .select({ ...publicColumns, composition: medicines.composition, description: medicines.description, updatedAt: medicines.updatedAt })
    .from(medicines)
    .leftJoin(categories, eq(medicines.categoryId, categories.id))
    .leftJoin(medicinePrices, and(eq(medicinePrices.medicineId, medicines.id), eq(medicinePrices.isCurrent, true)))
    .where(and(eq(medicines.slug, slug), eq(medicines.status, "published")))
    .limit(1);
  return row ?? null;
}

export async function getPublishedMedicinesByIds(ids: string[]): Promise<CatalogueMedicine[]> {
  if (!isDatabaseConfigured() || !ids.length) return [];
  return getDb()
    .select(publicColumns)
    .from(medicines)
    .leftJoin(categories, eq(medicines.categoryId, categories.id))
    .leftJoin(medicinePrices, and(eq(medicinePrices.medicineId, medicines.id), eq(medicinePrices.isCurrent, true)))
    .where(and(inArray(medicines.id, ids.slice(0, 50)), eq(medicines.status, "published")));
}

export async function listPublishedCategories(): Promise<CatalogueCategory[]> {
  if (!isDatabaseConfigured()) return [];
  return getDb()
    .select({ id: categories.id, name: categories.name, slug: categories.slug, medicineCount: count(medicines.id) })
    .from(categories)
    .innerJoin(medicines, and(eq(medicines.categoryId, categories.id), eq(medicines.status, "published")))
    .where(eq(categories.active, true))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));
}

export async function listPublishedSlugs(): Promise<{ slug: string; updatedAt: Date }[]> {
  if (!isDatabaseConfigured()) return [];
  return getDb().select({ slug: medicines.slug, updatedAt: medicines.updatedAt }).from(medicines).where(eq(medicines.status, "published")).limit(5000);
}
