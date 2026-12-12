"use server";

import { revalidatePath, updateTag } from "next/cache";
import { SETTINGS_CACHE_TAG } from "@/features/admin/queries";
import { z } from "zod";
import { getDb } from "@/db";
import { businessSettings } from "@/db/schema";
import { failure, formValues, success, toFailure, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { businessSettingsSchema } from "@/features/settings/schema";

export async function saveBusinessSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  try {
    const actor = await authorizeAction("manage_settings");
    const parsed = businessSettingsSchema.safeParse(values);
    if (!parsed.success) return failure("Please fix the highlighted fields.", { fieldErrors: z.flattenError(parsed.error).fieldErrors, values });
    const db = getDb();
    await db.transaction(async (tx) => {
      const existing = await tx.query.businessSettings.findFirst();
      const changed = existing ? (Object.keys(parsed.data) as (keyof typeof parsed.data)[]).filter((key) => (existing[key] ?? null) !== (parsed.data[key] ?? null)) : Object.keys(parsed.data);
      await tx.insert(businessSettings).values({ ...parsed.data, updatedById: actor.id }).onConflictDoUpdate({ target: businessSettings.singleton, set: { ...parsed.data, updatedById: actor.id, updatedAt: new Date() } });
      if (changed.length) await recordAudit(tx, { actorId: actor.id, action: "business_settings.updated", entityType: "business_settings", entityId: existing?.id, metadata: { changed } });
    });
    revalidatePath("/admin/settings");
    // Contact details appear in the footer of every public page.
    updateTag(SETTINGS_CACHE_TAG);
    revalidatePath("/", "layout");
    return success("Settings saved.");
  } catch (error) {
    return toFailure(error, "settings.save_failed", values);
  }
}
