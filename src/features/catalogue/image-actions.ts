"use server";

import { asc, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb, type Transaction } from "@/db";
import { medicineImages, medicines } from "@/db/schema";
import { failure, success, toFailure, UserFacingError, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { clientIpHash } from "@/lib/request-context";
import { inspectImage, MAX_FULL_BYTES, MAX_IMAGES_PER_MEDICINE, MAX_THUMB_BYTES } from "@/features/catalogue/image-files";

const idSchema = z.string().uuid();

async function revalidateMedicine(medicineId: string) {
  const db = getDb();
  const [row] = await db.select({ slug: medicines.slug }).from(medicines).where(eq(medicines.id, medicineId)).limit(1);
  revalidatePath("/");
  revalidatePath("/catalogue");
  if (row) revalidatePath(`/catalogue/${row.slug}`);
  revalidatePath("/admin/catalogue");
  revalidatePath(`/admin/catalogue/${medicineId}`);
}

async function readFile(value: FormDataEntryValue | null, maxBytes: number, label: string) {
  if (!(value instanceof File) || value.size === 0) throw new UserFacingError(`The ${label} is missing. Please try again.`);
  if (value.size > maxBytes) throw new UserFacingError(`The ${label} is too large after resizing. Try a smaller photo.`);
  const bytes = new Uint8Array(await value.arrayBuffer());
  const info = inspectImage(bytes);
  if (!info) throw new UserFacingError("Only JPEG, PNG or WebP photos can be uploaded.");
  return { bytes, info };
}

/** Rewrite positions as 0, 1, 2… in the given order. */
async function renumber(tx: Transaction, orderedIds: string[]) {
  for (const [position, id] of orderedIds.entries()) {
    await tx.update(medicineImages).set({ position }).where(eq(medicineImages.id, id));
  }
}

async function orderedImageIds(tx: Transaction, medicineId: string) {
  // Lock the medicine row so concurrent uploads/reorders for one product run one at a time.
  await tx.select({ id: medicines.id }).from(medicines).where(eq(medicines.id, medicineId)).for("update");
  const rows = await tx.select({ id: medicineImages.id }).from(medicineImages).where(eq(medicineImages.medicineId, medicineId)).orderBy(asc(medicineImages.position), asc(medicineImages.createdAt));
  return rows.map((row) => row.id);
}

export async function uploadMedicineImage(formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_catalogue");
    const medicineId = idSchema.parse(formData.get("medicineId"));
    const full = await readFile(formData.get("file"), MAX_FULL_BYTES, "photo");
    const thumb = await readFile(formData.get("thumb"), MAX_THUMB_BYTES, "thumbnail");
    const originalName = String(formData.get("originalName") ?? "").replace(/[\u0000-\u001f]/g, "").slice(0, 255) || null;
    const ipHash = await clientIpHash();

    await getDb().transaction(async (tx) => {
      const [medicine] = await tx.select({ id: medicines.id, sku: medicines.sku }).from(medicines).where(eq(medicines.id, medicineId)).for("update");
      if (!medicine) throw new UserFacingError("This medicine no longer exists.");
      const [{ total }] = await tx.select({ total: count() }).from(medicineImages).where(eq(medicineImages.medicineId, medicineId));
      if (total >= MAX_IMAGES_PER_MEDICINE) throw new UserFacingError(`A product can have up to ${MAX_IMAGES_PER_MEDICINE} photos. Delete one first.`);
      const [image] = await tx.insert(medicineImages).values({
        medicineId,
        position: total,
        contentType: full.info.contentType,
        data: Buffer.from(full.bytes),
        byteSize: full.bytes.length,
        thumbContentType: thumb.info.contentType,
        thumbData: Buffer.from(thumb.bytes),
        width: full.info.width,
        height: full.info.height,
        originalName,
        createdById: actor.id
      }).returning({ id: medicineImages.id });
      await recordAudit(tx, { actorId: actor.id, action: "medicine.image_added", entityType: "medicine", entityId: medicineId, ipHash, metadata: { sku: medicine.sku, imageId: image.id, bytes: full.bytes.length, originalName } });
    });
    await revalidateMedicine(medicineId);
    return success("Photo uploaded.");
  } catch (error) {
    return toFailure(error, "medicine.image_upload_failed");
  }
}

export async function moveMedicineImage(formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_catalogue");
    const imageId = idSchema.parse(formData.get("imageId"));
    const direction = z.enum(["first", "left", "right"]).parse(formData.get("direction"));
    const db = getDb();
    const [image] = await db.select({ medicineId: medicineImages.medicineId }).from(medicineImages).where(eq(medicineImages.id, imageId)).limit(1);
    if (!image) return failure("This photo no longer exists.");
    await db.transaction(async (tx) => {
      const ids = await orderedImageIds(tx, image.medicineId);
      const from = ids.indexOf(imageId);
      if (from < 0) throw new UserFacingError("This photo no longer exists.");
      const to = direction === "first" ? 0 : direction === "left" ? Math.max(0, from - 1) : Math.min(ids.length - 1, from + 1);
      if (to === from) return;
      ids.splice(from, 1);
      ids.splice(to, 0, imageId);
      await renumber(tx, ids);
      if (to === 0) await recordAudit(tx, { actorId: actor.id, action: "medicine.main_image_changed", entityType: "medicine", entityId: image.medicineId, ipHash: await clientIpHash(), metadata: { imageId } });
    });
    await revalidateMedicine(image.medicineId);
    return success(direction === "first" ? "Main photo updated." : "Photo order updated.");
  } catch (error) {
    return toFailure(error, "medicine.image_move_failed");
  }
}

export async function deleteMedicineImage(formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_catalogue");
    const imageId = idSchema.parse(formData.get("imageId"));
    const db = getDb();
    const [image] = await db.select({ medicineId: medicineImages.medicineId, originalName: medicineImages.originalName }).from(medicineImages).where(eq(medicineImages.id, imageId)).limit(1);
    if (!image) return success("Photo deleted.");
    const ipHash = await clientIpHash();
    await db.transaction(async (tx) => {
      const ids = await orderedImageIds(tx, image.medicineId);
      await tx.delete(medicineImages).where(eq(medicineImages.id, imageId));
      await renumber(tx, ids.filter((id) => id !== imageId));
      await recordAudit(tx, { actorId: actor.id, action: "medicine.image_deleted", entityType: "medicine", entityId: image.medicineId, ipHash, metadata: { imageId, originalName: image.originalName } });
    });
    await revalidateMedicine(image.medicineId);
    return success("Photo deleted.");
  } catch (error) {
    return toFailure(error, "medicine.image_delete_failed");
  }
}
