import "server-only";

import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { categories, medicineImages, medicinePrices, medicines, staffUsers } from "@/db/schema";
import { mainPhotoId } from "@/features/catalogue/queries";
import { DEFAULT_PAGE_SIZE, likePattern, toPage } from "@/lib/pagination";

export type MedicineStatus = "draft" | "published" | "archived";

export async function listAdminMedicines(options: { search?: string; status?: MedicineStatus; categoryId?: string | "none"; page: number }) {
  const db = getDb();
  const filters: SQL[] = [];
  if (options.search) {
    const pattern = likePattern(options.search);
    filters.push(or(ilike(medicines.productName, pattern), ilike(medicines.sku, pattern), ilike(medicines.genericName, pattern), ilike(medicines.manufacturer, pattern))!);
  }
  if (options.status) filters.push(eq(medicines.status, options.status));
  if (options.categoryId === "none") filters.push(isNull(medicines.categoryId));
  else if (options.categoryId) filters.push(eq(medicines.categoryId, options.categoryId));
  const where = filters.length ? and(...filters) : undefined;

  const [items, [{ total }]] = await Promise.all([
    db.select({
      id: medicines.id,
      sku: medicines.sku,
      productName: medicines.productName,
      strength: medicines.strength,
      imageUrl: medicines.imageUrl,
      photoId: mainPhotoId(),
      status: medicines.status,
      prescriptionRequired: medicines.prescriptionRequired,
      category: categories.name,
      unitPrice: medicinePrices.unitPrice,
      gstRate: medicinePrices.gstRate,
      currency: medicinePrices.currency,
      updatedAt: medicines.updatedAt
    }).from(medicines)
      .leftJoin(categories, eq(medicines.categoryId, categories.id))
      .leftJoin(medicinePrices, and(eq(medicinePrices.medicineId, medicines.id), eq(medicinePrices.isCurrent, true)))
      .where(where)
      .orderBy(desc(medicines.updatedAt), asc(medicines.id))
      .limit(DEFAULT_PAGE_SIZE)
      .offset((options.page - 1) * DEFAULT_PAGE_SIZE),
    db.select({ total: count() }).from(medicines).where(where)
  ]);
  return toPage(items, total, options.page);
}

export async function getAdminMedicine(id: string) {
  const db = getDb();
  const medicine = await db.query.medicines.findFirst({ where: eq(medicines.id, id) });
  if (!medicine) return null;
  const prices = await db
    .select({ id: medicinePrices.id, unitPrice: medicinePrices.unitPrice, gstRate: medicinePrices.gstRate, currency: medicinePrices.currency, isCurrent: medicinePrices.isCurrent, createdAt: medicinePrices.createdAt, createdBy: staffUsers.name })
    .from(medicinePrices)
    .leftJoin(staffUsers, eq(medicinePrices.createdById, staffUsers.id))
    .where(eq(medicinePrices.medicineId, id))
    .orderBy(desc(medicinePrices.createdAt))
    .limit(50);
  const photos = await db
    .select({ id: medicineImages.id, width: medicineImages.width, height: medicineImages.height, byteSize: medicineImages.byteSize, originalName: medicineImages.originalName, createdAt: medicineImages.createdAt })
    .from(medicineImages)
    .where(eq(medicineImages.medicineId, id))
    .orderBy(asc(medicineImages.position), asc(medicineImages.createdAt));
  return { medicine, prices, photos, currentPrice: prices.find((price) => price.isCurrent) ?? null };
}

export async function listAllCategories() {
  const db = getDb();
  return db
    .select({ id: categories.id, name: categories.name, slug: categories.slug, description: categories.description, active: categories.active, createdAt: categories.createdAt, medicineCount: count(medicines.id) })
    .from(categories)
    .leftJoin(medicines, eq(medicines.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));
}
