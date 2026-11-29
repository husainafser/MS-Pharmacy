"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { customers, medicines, quoteRequestItems, quoteRequests } from "@/db/schema";
import { failure, formValues, success, toFailure, UserFacingError, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { publicReference } from "@/lib/ids";
import { logger } from "@/lib/logger";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientIp, hashIdentifier } from "@/lib/request-context";
import { notifyNewQuoteRequest } from "@/features/quote-requests/notify";
import { quoteRequestSchema } from "@/features/quote-requests/schema";

export type QuoteRequestState = ActionState & { reference?: string };

export async function submitQuoteRequest(_prev: QuoteRequestState, formData: FormData): Promise<QuoteRequestState> {
  const values = formValues(formData);
  delete values.items;
  try {
    // Honeypot: real people never see or fill this field.
    if (String(formData.get("website") ?? "")) return { ok: true, reference: publicReference("QR"), at: Date.now() };

    let items: unknown = [];
    try {
      items = JSON.parse(String(formData.get("items") ?? "[]"));
    } catch {
      return failure("Your selected medicines could not be read. Please refresh the page and try again.", { values });
    }
    const parsed = quoteRequestSchema.safeParse({ ...values, items, consent: formData.get("consent") === "on" });
    if (!parsed.success) return failure("Please check the highlighted fields.", { fieldErrors: z.flattenError(parsed.error).fieldErrors, values });
    const input = parsed.data;

    const ip = await clientIp();
    await enforceRateLimit("quote-request", ip);

    const db = getDb();
    const ids = input.items.map((item) => item.medicineId);
    const available = await db.select({ id: medicines.id, productName: medicines.productName, sku: medicines.sku }).from(medicines).where(and(inArray(medicines.id, ids), eq(medicines.status, "published")));
    if (available.length !== ids.length) throw new UserFacingError("One or more selected medicines are no longer available. Remove them and try again.");
    const byId = new Map(available.map((medicine) => [medicine.id, medicine]));
    const reference = publicReference("QR");
    const ipHash = hashIdentifier(ip);

    const requestId = await db.transaction(async (tx) => {
      // One customer row per email; existing rows are never overwritten by a public form.
      await tx.insert(customers).values({ email: input.email, fullName: input.fullName, companyName: input.companyName, phone: input.phone, country: input.country }).onConflictDoNothing();
      const [customer] = await tx.select({ id: customers.id }).from(customers).where(eq(sql`lower(${customers.email})`, input.email)).limit(1);
      const [request] = await tx.insert(quoteRequests).values({
        reference,
        customerId: customer.id,
        fullName: input.fullName,
        companyName: input.companyName,
        email: input.email,
        phone: input.phone,
        country: input.country,
        city: input.city,
        address: input.address,
        postalCode: input.postalCode,
        taxId: input.taxId,
        notes: input.notes,
        consentAt: new Date(),
        ipHash
      }).returning({ id: quoteRequests.id });
      await tx.insert(quoteRequestItems).values(input.items.map((item) => ({ quoteRequestId: request.id, medicineId: item.medicineId, productName: byId.get(item.medicineId)!.productName, sku: byId.get(item.medicineId)!.sku, requestedQuantity: item.quantity })));
      await recordAudit(tx, { actorId: null, action: "quote_request.submitted", entityType: "quote_request", entityId: request.id, ipHash, metadata: { reference, itemCount: input.items.length, country: input.country } });
      return request.id;
    });

    logger.info("quote_request.submitted", { reference, items: input.items.length });
    after(async () => {
      try {
        await notifyNewQuoteRequest(requestId);
      } catch (error) {
        logger.error("notification.unhandled", { reference, error });
      }
    });
    revalidatePath("/admin/quote-requests");
    return { ok: true, reference, at: Date.now() };
  } catch (error) {
    return toFailure(error, "quote_request.submit_failed", values);
  }
}

const statusSchema = z.object({ id: z.string().uuid(), status: z.enum(["under_review", "closed"]) });

/** Staff: mark a request as being reviewed, close it, or reopen a closed one. */
export async function setQuoteRequestStatus(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_quotes");
    const { id, status } = statusSchema.parse({ id: formData.get("id"), status: formData.get("status") });
    const db = getDb();
    await db.transaction(async (tx) => {
      const [request] = await tx.select().from(quoteRequests).where(eq(quoteRequests.id, id)).for("update");
      if (!request) throw new UserFacingError("This request no longer exists.");
      const allowed = status === "closed" ? ["submitted", "under_review", "converted"] : ["submitted", "closed"];
      if (!allowed.includes(request.status)) throw new UserFacingError(`A ${request.status.replace("_", " ")} request cannot be moved to ${status.replace("_", " ")}.`);
      await tx.update(quoteRequests).set({ status, reviewedById: actor.id, reviewedAt: new Date(), updatedAt: new Date() }).where(eq(quoteRequests.id, id));
      await recordAudit(tx, { actorId: actor.id, action: "quote_request.status_changed", entityType: "quote_request", entityId: id, metadata: { reference: request.reference, from: request.status, to: status } });
    });
    revalidatePath("/admin/quote-requests");
    revalidatePath(`/admin/quote-requests/${id}`);
    return success(status === "closed" ? "Request closed." : "Request marked as under review.");
  } catch (error) {
    return toFailure(error, "quote_request.status_failed");
  }
}

/** Staff: re-send the email/WhatsApp notification (e.g. after fixing provider settings). */
export async function resendQuoteRequestNotification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    await authorizeAction("manage_quotes");
    const id = z.string().uuid().parse(formData.get("id"));
    await notifyNewQuoteRequest(id);
    revalidatePath(`/admin/quote-requests/${id}`);
    return success("Notification attempted. Check the delivery status below.");
  } catch (error) {
    return toFailure(error, "notification.resend_failed");
  }
}
