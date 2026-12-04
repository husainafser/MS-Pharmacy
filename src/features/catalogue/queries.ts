import "server-only";

import { and, asc, count, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { categories, medicineImages, medicinePrices, medicines } from "@/db/schema";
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
  /** First uploaded photo, if any (takes precedence over imageUrl). */
  photoId: string | null;
  prescriptionRequired: boolean;
  category: string | null;
  categorySlug: string | null;
  unitPrice: string | null;
  gstRate: string | null;
  currency: string | null;
};

export type CatalogueCategory = { id: string; name: string; slug: string; medicineCount: number };

/** Id of a medicine's main uploaded photo (position 0), or null. */
export function mainPhotoId() {
  return sql<string | null>`(select ${medicineImages.id} from ${medicineImages} where ${medicineImages.medicineId} = ${medicines.id} order by ${medicineImages.position}, ${medicineImages.createdAt} limit 1)`;
}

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
  photoId: mainPhotoId(),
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

/** Uploaded photos of one medicine, main photo first. */
export async function listMedicinePhotos(medicineId: string) {
  if (!isDatabaseConfigured()) return [];
  return getDb()
    .select({ id: medicineImages.id, width: medicineImages.width, height: medicineImages.height })
    .from(medicineImages)
    .where(eq(medicineImages.medicineId, medicineId))
    .orderBy(asc(medicineImages.position), asc(medicineImages.createdAt));
}

/**
 * Home page showcase: one priced product from each category (products with photos first),
 * so the first impression shows variety and real prices rather than the alphabetically first items.
 */
export async function listFeaturedMedicines(limit = 6): Promise<CatalogueMedicine[]> {
  if (!isDatabaseConfigured()) return [];
  const db = getDb();
  const hasPhoto = sql`exists (select 1 from ${medicineImages} where ${medicineImages.medicineId} = ${medicines.id})`;
  const rows = await db
    .selectDistinctOn([medicines.categoryId], publicColumns)
    .from(medicines)
    .innerJoin(categories, and(eq(medicines.categoryId, categories.id), eq(categories.active, true)))
    .innerJoin(medicinePrices, and(eq(medicinePrices.medicineId, medicines.id), eq(medicinePrices.isCurrent, true)))
    .where(and(eq(medicines.status, "published"), isNotNull(medicines.categoryId)))
    .orderBy(medicines.categoryId, desc(hasPhoto), asc(medicines.productName));
  const featured = rows.sort((a, b) => Number(Boolean(b.photoId)) - Number(Boolean(a.photoId)) || (a.category ?? "").localeCompare(b.category ?? "")).slice(0, limit);
  if (featured.length >= limit) return featured;
  const { items } = await listPublishedMedicines({ pageSize: limit * 2 });
  const seen = new Set(featured.map((item) => item.id));
  return [...featured, ...items.filter((item) => !seen.has(item.id))].slice(0, limit);
}
