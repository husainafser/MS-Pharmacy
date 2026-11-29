"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { categories, medicinePrices, medicines } from "@/db/schema";
import { failure, formValues, success, toFailure, UserFacingError, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { basisPointsToRate, paiseToDecimal, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";
import { clientIpHash } from "@/lib/request-context";
import { categoryFormSchema, medicineFormSchema, slugify } from "@/features/catalogue/schema";

const idSchema = z.string().uuid();

function revalidateCatalogue(slug?: string) {
  revalidatePath("/");
  revalidatePath("/catalogue");
  if (slug) revalidatePath(`/catalogue/${slug}`);
  revalidatePath("/admin/catalogue");
  revalidatePath("/sitemap.xml");
}

const trackedFields = ["productName", "sku", "slug", "genericName", "strength", "dosageForm", "manufacturer", "packSize", "composition", "description", "categoryId", "prescriptionRequired", "status"] as const;

export async function saveMedicine(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  let savedId: string;
  let created = false;
  try {
    const actor = await authorizeAction("manage_catalogue");
    const rawId = formData.get("id");
    const id = rawId ? idSchema.parse(rawId) : null;
    const parsed = medicineFormSchema.safeParse({ ...values, prescriptionRequired: formData.get("prescriptionRequired") === "on" });
    if (!parsed.success) return failure("Please fix the highlighted fields.", { fieldErrors: z.flattenError(parsed.error).fieldErrors, values });
    const { unitPrice, gstRate, ...input } = parsed.data;
    const slug = input.slug || slugify(input.productName);
    if (!slug) return failure("Please fix the highlighted fields.", { fieldErrors: { slug: ["Enter a URL slug."] }, values });
    const pricePaise = unitPrice ? parseMoneyToPaise(unitPrice) : null;
    const rateBp = gstRate ? parseRateToBasisPoints(gstRate) : null;
    const ipHash = await clientIpHash();

    const db = getDb();
    savedId = await db.transaction(async (tx) => {
      const [skuTaken] = await tx.select({ id: medicines.id }).from(medicines).where(id ? and(eq(medicines.sku, input.sku), ne(medicines.id, id)) : eq(medicines.sku, input.sku)).limit(1);
      if (skuTaken) throw new UserFacingError(`SKU ${input.sku} is already used by another medicine.`);
      const [slugTaken] = await tx.select({ id: medicines.id }).from(medicines).where(id ? and(eq(medicines.slug, slug), ne(medicines.id, id)) : eq(medicines.slug, slug)).limit(1);
      if (slugTaken) throw new UserFacingError(`The URL slug "${slug}" is already used. Choose another.`);
      if (input.categoryId) {
        const category = await tx.query.categories.findFirst({ where: eq(categories.id, input.categoryId), columns: { id: true } });
        if (!category) throw new UserFacingError("The selected category no longer exists.");
      }

      let medicineId: string;
      if (id) {
        const [existing] = await tx.select().from(medicines).where(eq(medicines.id, id)).for("update");
        if (!existing) throw new UserFacingError("This medicine no longer exists.");
        const changes = trackedFields.filter((field) => (existing[field] ?? null) !== ((field === "slug" ? slug : input[field]) ?? null));
        await tx.update(medicines).set({ ...input, slug, updatedById: actor.id, updatedAt: new Date() }).where(eq(medicines.id, id));
        if (changes.length) await recordAudit(tx, { actorId: actor.id, action: "medicine.updated", entityType: "medicine", entityId: id, ipHash, metadata: { sku: input.sku, changed: changes, ...(changes.includes("status") ? { statusFrom: existing.status, statusTo: input.status } : {}) } });
        medicineId = id;
      } else {
        const [row] = await tx.insert(medicines).values({ ...input, slug, createdById: actor.id, updatedById: actor.id }).returning({ id: medicines.id });
        await recordAudit(tx, { actorId: actor.id, action: "medicine.created", entityType: "medicine", entityId: row.id, ipHash, metadata: { sku: input.sku, status: input.status } });
        medicineId = row.id;
        created = true;
      }

      if (pricePaise !== null && rateBp !== null) {
        const newPrice = paiseToDecimal(pricePaise);
        const newRate = basisPointsToRate(rateBp);
        const [current] = await tx.select().from(medicinePrices).where(and(eq(medicinePrices.medicineId, medicineId), eq(medicinePrices.isCurrent, true))).for("update");
        const unchanged = current && parseMoneyToPaise(current.unitPrice) === pricePaise && parseRateToBasisPoints(current.gstRate) === rateBp;
        if (!unchanged) {
          if (current) await tx.update(medicinePrices).set({ isCurrent: false }).where(eq(medicinePrices.id, current.id));
          await tx.insert(medicinePrices).values({ medicineId, unitPrice: newPrice, gstRate: newRate, createdById: actor.id });
          await recordAudit(tx, { actorId: actor.id, action: "medicine.price_changed", entityType: "medicine", entityId: medicineId, ipHash, metadata: { sku: input.sku, from: current ? { unitPrice: current.unitPrice, gstRate: current.gstRate } : null, to: { unitPrice: newPrice, gstRate: newRate } } });
        }
      } else if (input.status === "published") {
        throw new UserFacingError("A price is required before publishing.");
      }
      return medicineId;
    });
    revalidateCatalogue(slug);
    if (!created) revalidatePath(`/admin/catalogue/${savedId}`);
  } catch (error) {
    return toFailure(error, "medicine.save_failed", values);
  }
  if (created) redirect(`/admin/catalogue/${savedId}?created=1`);
  return success("Medicine saved.");
}

export async function saveCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  try {
    const actor = await authorizeAction("manage_catalogue");
    const rawId = formData.get("id");
    const id = rawId ? idSchema.parse(rawId) : null;
    const parsed = categoryFormSchema.safeParse(values);
    if (!parsed.success) return failure("Please fix the highlighted fields.", { fieldErrors: z.flattenError(parsed.error).fieldErrors, values });
    const slug = slugify(parsed.data.name);
    if (!slug) return failure("Please fix the highlighted fields.", { fieldErrors: { name: ["Use letters or numbers in the name."] }, values });
    const db = getDb();
    await db.transaction(async (tx) => {
      const [clash] = await tx.select({ id: categories.id }).from(categories).where(id ? and(eq(categories.slug, slug), ne(categories.id, id)) : eq(categories.slug, slug)).limit(1);
      if (clash) throw new UserFacingError("A category with this name already exists.");
      if (id) {
        const updated = await tx.update(categories).set({ name: parsed.data.name, slug, description: parsed.data.description, updatedAt: new Date() }).where(eq(categories.id, id)).returning({ id: categories.id });
        if (!updated.length) throw new UserFacingError("This category no longer exists.");
        await recordAudit(tx, { actorId: actor.id, action: "category.updated", entityType: "category", entityId: id, metadata: { name: parsed.data.name } });
      } else {
        const [row] = await tx.insert(categories).values({ name: parsed.data.name, slug, description: parsed.data.description }).returning({ id: categories.id });
        await recordAudit(tx, { actorId: actor.id, action: "category.created", entityType: "category", entityId: row.id, metadata: { name: parsed.data.name } });
      }
    });
    revalidatePath("/admin/categories");
    revalidateCatalogue();
    return success(id ? "Category updated." : "Category created.");
  } catch (error) {
    return toFailure(error, "category.save_failed", values);
  }
}

export async function toggleCategoryActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_catalogue");
    const id = idSchema.parse(formData.get("id"));
    const db = getDb();
    const active = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(categories).where(eq(categories.id, id)).for("update");
      if (!existing) throw new UserFacingError("This category no longer exists.");
      await tx.update(categories).set({ active: !existing.active, updatedAt: new Date() }).where(eq(categories.id, id));
      await recordAudit(tx, { actorId: actor.id, action: existing.active ? "category.deactivated" : "category.activated", entityType: "category", entityId: id, metadata: { name: existing.name } });
      return !existing.active;
    });
    revalidatePath("/admin/categories");
    revalidateCatalogue();
    return success(active ? "Category shown in public catalogue filters." : "Category hidden from public catalogue filters (its medicines stay visible).");
  } catch (error) {
    return toFailure(error, "category.toggle_failed");
  }
}
