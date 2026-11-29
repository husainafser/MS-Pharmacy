"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { categories, importBatches, importRows, medicinePrices, medicines } from "@/db/schema";
import { failure, success, toFailure, UserFacingError, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { basisPointsToRate, paiseToDecimal, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIpHash } from "@/lib/request-context";
import { slugify } from "@/features/catalogue/schema";
import { ImportFileError, importRowSchema, parseCatalogueFile, validateImportRows, type ImportRowRaw } from "@/features/imports/validation";

/** Step 1: upload → parse → validate → stage rows for review. Nothing changes in the catalogue yet. */
export async function stageCatalogueImport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let batchId: string;
  try {
    const actor = await authorizeAction("manage_catalogue");
    await enforceRateLimit("upload", actor.id);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) return failure("Choose a CSV or XLSX file to upload.");
    let rows: ImportRowRaw[];
    try {
      rows = parseCatalogueFile(file.name, new Uint8Array(await file.arrayBuffer()));
    } catch (error) {
      if (error instanceof ImportFileError) return failure(error.message);
      return failure("We could not read that file. Save it again as .xlsx or UTF-8 .csv and retry.");
    }
    const validated = validateImportRows(rows);
    const invalid = validated.filter((entry) => entry.errors.length).length;
    const safeName = file.name.replace(/[^\w .()-]/g, "_").slice(0, 200);
    const db = getDb();
    batchId = await db.transaction(async (tx) => {
      const [batch] = await tx.insert(importBatches).values({ sourceFileName: safeName, status: invalid ? "has_errors" : "validated", totalRows: rows.length, invalidRows: invalid, createdById: actor.id }).returning({ id: importBatches.id });
      for (let start = 0; start < validated.length; start += 250) {
        await tx.insert(importRows).values(validated.slice(start, start + 250).map((entry) => ({ batchId: batch.id, rowNumber: entry.rowNumber, rawData: entry.raw, validationErrors: entry.errors })));
      }
      await recordAudit(tx, { actorId: actor.id, action: "catalogue_import.staged", entityType: "import_batch", entityId: batch.id, metadata: { fileName: safeName, total: rows.length, invalid } });
      return batch.id;
    });
    revalidatePath("/admin/catalogue/imports");
  } catch (error) {
    return toFailure(error, "import.stage_failed");
  }
  redirect(`/admin/catalogue/imports/${batchId}`);
}

/**
 * Step 2: apply a fully valid batch in one transaction (all rows or none).
 * Existing SKUs are updated; new SKUs are created as drafts unless Publish = yes.
 * Price changes create a new price record (history is kept) and are audited.
 */
export async function commitCatalogueImport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_catalogue");
    const batchId = z.string().uuid().parse(formData.get("batchId"));
    const ipHash = await clientIpHash();
    const db = getDb();
    const summary = await db.transaction(async (tx) => {
      const [batch] = await tx.select().from(importBatches).where(eq(importBatches.id, batchId)).for("update");
      if (!batch) throw new UserFacingError("This import no longer exists.");
      if (batch.status !== "validated") throw new UserFacingError(batch.status === "committed" ? "This import was already applied." : "Only imports without errors can be applied.");
      const staged = await tx.select().from(importRows).where(eq(importRows.batchId, batchId)).orderBy(importRows.rowNumber);
      const rows = staged.map((entry) => {
        const parsed = importRowSchema.safeParse(entry.rawData);
        if (!parsed.success) throw new UserFacingError(`Row ${entry.rowNumber} is no longer valid. Upload the file again.`);
        return parsed.data;
      });

      // Preload to avoid one query per row.
      const skus = rows.map((row) => row.sku);
      const existing = skus.length ? await tx.select().from(medicines).where(inArray(medicines.sku, skus)) : [];
      const bySku = new Map(existing.map((medicine) => [medicine.sku, medicine]));
      const currentPrices = existing.length ? await tx.select().from(medicinePrices).where(and(inArray(medicinePrices.medicineId, existing.map((m) => m.id)), eq(medicinePrices.isCurrent, true))) : [];
      const priceByMedicine = new Map(currentPrices.map((price) => [price.medicineId, price]));
      const categoryRows = await tx.select({ id: categories.id, slug: categories.slug }).from(categories);
      const categoryBySlug = new Map(categoryRows.map((category) => [category.slug, category.id]));
      const usedSlugs = new Set((await tx.select({ slug: medicines.slug }).from(medicines)).map((m) => m.slug));

      let created = 0, updated = 0, priceChanges = 0;
      for (const row of rows) {
        let categoryId: string | null = null;
        if (row.category) {
          const slug = slugify(row.category);
          categoryId = categoryBySlug.get(slug) ?? null;
          if (!categoryId && slug) {
            const [category] = await tx.insert(categories).values({ name: row.category, slug }).returning({ id: categories.id });
            categoryId = category.id;
            categoryBySlug.set(slug, categoryId);
          }
        }
        const fields = {
          productName: row.productName,
          genericName: row.genericName,
          strength: row.strength,
          dosageForm: row.dosageForm,
          manufacturer: row.manufacturer,
          packSize: row.packSize,
          description: row.description,
          composition: row.composition,
          ...(row.prescriptionRequired !== null ? { prescriptionRequired: row.prescriptionRequired } : {}),
          ...(categoryId ? { categoryId } : {})
        };
        const current = bySku.get(row.sku);
        let medicineId: string;
        if (current) {
          await tx.update(medicines).set({ ...fields, ...(row.publish === true ? { status: "published" as const } : {}), updatedById: actor.id, updatedAt: new Date() }).where(eq(medicines.id, current.id));
          medicineId = current.id;
          updated++;
        } else {
          let slug = slugify(row.productName) || slugify(row.sku);
          for (let n = 2; usedSlugs.has(slug); n++) slug = `${slugify(row.productName)}-${n}`;
          usedSlugs.add(slug);
          const [inserted] = await tx.insert(medicines).values({ sku: row.sku, slug, ...fields, status: row.publish ? "published" : "draft", createdById: actor.id, updatedById: actor.id }).returning({ id: medicines.id });
          medicineId = inserted.id;
          created++;
        }
        if (row.unitPrice !== null && row.gstRate !== null) {
          const price = priceByMedicine.get(medicineId);
          const same = price && parseMoneyToPaise(price.unitPrice) === row.unitPrice && parseRateToBasisPoints(price.gstRate) === row.gstRate;
          if (!same) {
            if (price) await tx.update(medicinePrices).set({ isCurrent: false }).where(eq(medicinePrices.id, price.id));
            const to = { unitPrice: paiseToDecimal(row.unitPrice), gstRate: basisPointsToRate(row.gstRate) };
            await tx.insert(medicinePrices).values({ medicineId, ...to, createdById: actor.id });
            await recordAudit(tx, { actorId: actor.id, action: "medicine.price_changed", entityType: "medicine", entityId: medicineId, ipHash, metadata: { sku: row.sku, via: "import", batchId, from: price ? { unitPrice: price.unitPrice, gstRate: price.gstRate } : null, to } });
            priceChanges++;
          }
        } else if (row.publish === true || (current?.status === "published" && !priceByMedicine.has(medicineId))) {
          throw new UserFacingError(`SKU ${row.sku} would be published without a price.`);
        }
      }
      await tx.update(importBatches).set({ status: "committed", committedById: actor.id, committedAt: new Date() }).where(eq(importBatches.id, batchId));
      await recordAudit(tx, { actorId: actor.id, action: "catalogue_import.committed", entityType: "import_batch", entityId: batchId, ipHash, metadata: { created, updated, priceChanges } });
      return { created, updated, priceChanges };
    });
    revalidatePath("/admin/catalogue");
    revalidatePath(`/admin/catalogue/imports/${batchId}`);
    revalidatePath("/catalogue");
    revalidatePath("/");
    return success(`Import applied: ${summary.created} created, ${summary.updated} updated, ${summary.priceChanges} price changes.`);
  } catch (error) {
    return toFailure(error, "import.commit_failed");
  }
}

export async function discardCatalogueImport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_catalogue");
    const batchId = z.string().uuid().parse(formData.get("batchId"));
    const db = getDb();
    await db.transaction(async (tx) => {
      const updatedRows = await tx.update(importBatches).set({ status: "discarded" }).where(and(eq(importBatches.id, batchId), inArray(importBatches.status, ["validated", "has_errors"]))).returning({ id: importBatches.id });
      if (!updatedRows.length) throw new UserFacingError("This import can no longer be discarded.");
      await recordAudit(tx, { actorId: actor.id, action: "catalogue_import.discarded", entityType: "import_batch", entityId: batchId });
    });
    revalidatePath(`/admin/catalogue/imports/${batchId}`);
    revalidatePath("/admin/catalogue/imports");
    return success("Import discarded. The catalogue was not changed.");
  } catch (error) {
    return toFailure(error, "import.discard_failed");
  }
}
