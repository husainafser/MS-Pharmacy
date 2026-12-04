"use server";

import { and, asc, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { businessSettings, medicinePrices, medicines, quotationItems, quotations, quoteRequestItems, quoteRequests } from "@/db/schema";
import { failure, formValues, success, toFailure, UserFacingError, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { addDaysIso, todayIso } from "@/lib/format";
import { publicReference } from "@/lib/ids";
import { calculateQuoteTotals, paiseToDecimal, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";
import { linesFromFormData, quotationDraftSchema } from "@/features/quotations/schema";
import { ACTIVE_QUOTATION_STATUSES, canTransitionQuotation, quotationStatuses, type QuotationStatus } from "@/features/quotations/status";

function money(value: string) {
  return parseMoneyToPaise(value) ?? 0n;
}
function rate(value: string) {
  return parseRateToBasisPoints(value) ?? 0;
}

/**
 * Create a draft quotation from a request. Idempotent: the request row is locked
 * and a partial unique index allows only one active quotation per request, so a
 * double click returns the existing draft instead of creating a duplicate.
 */
export async function createQuotationFromRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let quotationId: string;
  try {
    const actor = await authorizeAction("manage_quotes");
    const requestId = z.string().uuid().parse(formData.get("quoteRequestId"));
    const db = getDb();
    quotationId = await db.transaction(async (tx) => {
      const [request] = await tx.select().from(quoteRequests).where(eq(quoteRequests.id, requestId)).for("update");
      if (!request) throw new UserFacingError("This request no longer exists.");
      if (request.status === "closed") throw new UserFacingError("Reopen this request before creating a quotation.");
      const [active] = await tx.select({ id: quotations.id }).from(quotations).where(and(eq(quotations.quoteRequestId, requestId), inArray(quotations.status, [...ACTIVE_QUOTATION_STATUSES]))).limit(1);
      if (active) return active.id;

      const settings = await tx.query.businessSettings.findFirst();
      if (!settings) throw new UserFacingError("Complete Admin → Settings before creating quotations.");
      const items = await tx.select({
        medicineId: quoteRequestItems.medicineId,
        productName: quoteRequestItems.productName,
        sku: quoteRequestItems.sku,
        quantity: quoteRequestItems.requestedQuantity,
        strength: medicines.strength,
        packSize: medicines.packSize,
        unitPrice: medicinePrices.unitPrice,
        gstRate: medicinePrices.gstRate
      }).from(quoteRequestItems)
        .leftJoin(medicines, eq(quoteRequestItems.medicineId, medicines.id))
        .leftJoin(medicinePrices, and(eq(medicinePrices.medicineId, quoteRequestItems.medicineId), eq(medicinePrices.isCurrent, true)))
        .where(eq(quoteRequestItems.quoteRequestId, requestId))
        .orderBy(asc(quoteRequestItems.createdAt));
      if (!items.length) throw new UserFacingError("This request has no items.");

      // Lines without a catalogue price start at zero and must be priced before sending.
      const lines = items.map((item) => ({ ...item, unitPricePaise: money(item.unitPrice ?? "0"), gstBp: rate(item.gstRate ?? "0") }));
      const totals = calculateQuoteTotals(lines.map((line) => ({ quantity: line.quantity, unitPricePaise: line.unitPricePaise, gstRateBasisPoints: line.gstBp })));
      const [quotation] = await tx.insert(quotations).values({
        quoteNumber: publicReference("Q"),
        quoteRequestId: request.id,
        customerId: request.customerId,
        status: "draft",
        subtotal: paiseToDecimal(totals.subtotalPaise),
        discount: "0.00",
        taxTotal: paiseToDecimal(totals.taxPaise),
        grandTotal: paiseToDecimal(totals.grandTotalPaise),
        termsSnapshot: settings.defaultTerms,
        validUntil: addDaysIso(settings.quotationValidityDays),
        createdById: actor.id,
        updatedById: actor.id
      }).returning({ id: quotations.id, quoteNumber: quotations.quoteNumber });
      await tx.insert(quotationItems).values(lines.map((line, index) => ({
        quotationId: quotation.id,
        medicineId: line.medicineId,
        skuSnapshot: line.sku,
        productNameSnapshot: line.productName,
        strengthSnapshot: line.strength,
        packSizeSnapshot: line.packSize,
        quantity: line.quantity,
        unitPrice: paiseToDecimal(line.unitPricePaise),
        gstRate: paiseToDecimal(BigInt(line.gstBp)),
        lineSubtotal: paiseToDecimal(totals.lines[index].lineSubtotalPaise),
        sortOrder: index
      })));
      await tx.update(quoteRequests).set({ status: "converted", reviewedById: actor.id, reviewedAt: new Date(), updatedAt: new Date() }).where(eq(quoteRequests.id, request.id));
      await recordAudit(tx, { actorId: actor.id, action: "quotation.created", entityType: "quotation", entityId: quotation.id, metadata: { quoteNumber: quotation.quoteNumber, request: request.reference, grandTotal: paiseToDecimal(totals.grandTotalPaise) } });
      return quotation.id;
    });
    revalidatePath("/admin/quote-requests");
    revalidatePath("/admin/quotations");
  } catch (error) {
    return toFailure(error, "quotation.create_failed");
  }
  redirect(`/admin/quotations/${quotationId}`);
}

/** Save a draft: quantities, unit prices, GST, discount, validity and terms. Totals are always recalculated here. */
export async function saveQuotationDraft(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  try {
    const actor = await authorizeAction("manage_quotes");
    const parsed = quotationDraftSchema.safeParse({ quotationId: formData.get("quotationId"), lines: linesFromFormData(formData), discount: formData.get("discount") ?? "0", validUntil: formData.get("validUntil"), terms: formData.get("terms") });
    if (!parsed.success) return failure("Please fix the highlighted fields.", { fieldErrors: z.flattenError(parsed.error).fieldErrors, values });
    const input = parsed.data;
    if (input.validUntil < todayIso()) return failure("Please fix the highlighted fields.", { fieldErrors: { validUntil: ["Validity must be today or later."] }, values });

    const db = getDb();
    await db.transaction(async (tx) => {
      const [quotation] = await tx.select().from(quotations).where(eq(quotations.id, input.quotationId)).for("update");
      if (!quotation) throw new UserFacingError("This quotation no longer exists.");
      if (quotation.status !== "draft") throw new UserFacingError("Only draft quotations can be edited.");
      const existing = await tx.select({ id: quotationItems.id }).from(quotationItems).where(eq(quotationItems.quotationId, quotation.id));
      const existingIds = new Set(existing.map((item) => item.id));
      if (input.lines.length !== existing.length || input.lines.some((line) => !existingIds.has(line.id))) throw new UserFacingError("The quotation changed while you were editing. Reload and try again.");

      const lineInputs = input.lines.map((line) => ({ quantity: line.quantity, unitPricePaise: money(line.unitPrice), gstRateBasisPoints: rate(line.gstRate) }));
      const discountPaise = money(input.discount);
      const totals = calculateQuoteTotals(lineInputs, discountPaise);
      if (discountPaise > totals.subtotalPaise) throw new UserFacingError("The discount cannot be more than the subtotal.");

      for (const [index, line] of input.lines.entries()) {
        await tx.update(quotationItems).set({
          quantity: line.quantity,
          unitPrice: paiseToDecimal(lineInputs[index].unitPricePaise),
          gstRate: paiseToDecimal(BigInt(lineInputs[index].gstRateBasisPoints)),
          lineSubtotal: paiseToDecimal(totals.lines[index].lineSubtotalPaise)
        }).where(and(eq(quotationItems.id, line.id), eq(quotationItems.quotationId, quotation.id)));
      }
      await tx.update(quotations).set({
        subtotal: paiseToDecimal(totals.subtotalPaise),
        discount: paiseToDecimal(totals.discountPaise),
        taxTotal: paiseToDecimal(totals.taxPaise),
        grandTotal: paiseToDecimal(totals.grandTotalPaise),
        validUntil: input.validUntil,
        termsSnapshot: input.terms,
        updatedById: actor.id,
        updatedAt: new Date()
      }).where(eq(quotations.id, quotation.id));
      await recordAudit(tx, { actorId: actor.id, action: "quotation.draft_updated", entityType: "quotation", entityId: quotation.id, metadata: { quoteNumber: quotation.quoteNumber, grandTotalFrom: quotation.grandTotal, grandTotalTo: paiseToDecimal(totals.grandTotalPaise), discount: paiseToDecimal(totals.discountPaise) } });
    });
    revalidatePath(`/admin/quotations/${input.quotationId}`);
    revalidatePath("/admin/quotations");
    return success("Draft saved and totals recalculated.");
  } catch (error) {
    return toFailure(error, "quotation.save_failed", values);
  }
}

const transitionSchema = z.object({ quotationId: z.string().uuid(), nextStatus: z.enum(quotationStatuses) });

export async function transitionQuotation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_quotes");
    const { quotationId, nextStatus } = transitionSchema.parse({ quotationId: formData.get("quotationId"), nextStatus: formData.get("nextStatus") });
    const db = getDb();
    await db.transaction(async (tx) => {
      const [quotation] = await tx.select().from(quotations).where(eq(quotations.id, quotationId)).for("update");
      if (!quotation) throw new UserFacingError("This quotation no longer exists.");
      const from = quotation.status as QuotationStatus;
      if (!canTransitionQuotation(from, nextStatus)) throw new UserFacingError(`A ${from} quotation cannot be marked ${nextStatus}.`);
      if (nextStatus === "sent") {
        const items = await tx.select({ unitPrice: quotationItems.unitPrice }).from(quotationItems).where(eq(quotationItems.quotationId, quotationId));
        if (items.some((item) => money(item.unitPrice) === 0n)) throw new UserFacingError("Every line needs a unit price above zero before sending.");
        if (quotation.validUntil < todayIso()) throw new UserFacingError("The validity date has passed. Update it in the draft first.");
        const settings = await tx.select({ legalName: businessSettings.legalName }).from(businessSettings).limit(1);
        if (!settings[0] || settings[0].legalName.startsWith("TODO")) throw new UserFacingError("Complete your legal business details in Admin → Settings before sending quotations.");
      }
      const now = new Date();
      await tx.update(quotations).set({
        status: nextStatus,
        sentAt: nextStatus === "sent" ? now : quotation.sentAt,
        decidedAt: ["accepted", "rejected", "expired", "cancelled"].includes(nextStatus) ? now : quotation.decidedAt,
        updatedById: actor.id,
        updatedAt: now
      }).where(eq(quotations.id, quotationId));
      await recordAudit(tx, { actorId: actor.id, action: "quotation.status_changed", entityType: "quotation", entityId: quotationId, metadata: { quoteNumber: quotation.quoteNumber, from, to: nextStatus, grandTotal: quotation.grandTotal } });
    });
    revalidatePath(`/admin/quotations/${quotationId}`);
    revalidatePath("/admin/quotations");
    return success(`Quotation marked ${nextStatus}.`);
  } catch (error) {
    return toFailure(error, "quotation.transition_failed", formValues(formData));
  }
}
