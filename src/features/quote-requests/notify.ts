import "server-only";

import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { quoteRequestItems, quoteRequests } from "@/db/schema";
import { countryName } from "@/lib/countries";
import { formatDateTime } from "@/lib/format";
import { siteUrl } from "@/lib/env";
import { logger } from "@/lib/logger";

const TIMEOUT_MS = 8_000;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

type RequestForNotification = NonNullable<Awaited<ReturnType<typeof loadRequest>>>;

async function loadRequest(id: string) {
  const db = getDb();
  const request = await db.query.quoteRequests.findFirst({ where: eq(quoteRequests.id, id) });
  if (!request) return null;
  const items = await db.select({ productName: quoteRequestItems.productName, sku: quoteRequestItems.sku, quantity: quoteRequestItems.requestedQuantity }).from(quoteRequestItems).where(eq(quoteRequestItems.quoteRequestId, id));
  return { ...request, items };
}

async function sendEmail(request: RequestForNotification, adminUrl: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_EMAIL_TO;
  if (!apiKey || !to) return false;
  const rows = request.items.map((item) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0">${escapeHtml(item.productName)}<br><small style="color:#64748b">${escapeHtml(item.sku)}</small></td><td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:right">${item.quantity}</td></tr>`).join("");
  const details: [string, string | null][] = [
    ["Name", request.fullName], ["Company", request.companyName], ["Email", request.email], ["Phone", request.phone],
    ["Country", countryName(request.country)], ["City", request.city], ["Address", request.address], ["Postal code", request.postalCode], ["Tax ID", request.taxId]
  ];
  const html = `<div style="font-family:Arial,sans-serif;color:#0f172a;max-width:640px">
    <h2 style="margin:0 0 4px">New quote request ${escapeHtml(request.reference)}</h2>
    <p style="margin:0 0 16px;color:#475569">${request.items.length} ${request.items.length === 1 ? "item" : "items"} · ${escapeHtml(formatDateTime(request.createdAt))}</p>
    <table style="border-collapse:collapse;margin-bottom:16px">${details.filter(([, v]) => v).map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#64748b">${k}</td><td style="padding:3px 0">${escapeHtml(v!)}</td></tr>`).join("")}</table>
    <table style="border-collapse:collapse;width:100%;margin-bottom:16px"><thead><tr><th style="text-align:left;padding:6px 8px;background:#f1f5f9">Medicine</th><th style="text-align:right;padding:6px 8px;background:#f1f5f9">Qty</th></tr></thead><tbody>${rows}</tbody></table>
    ${request.notes ? `<p style="white-space:pre-wrap;background:#f8fafc;padding:12px;border-radius:8px">${escapeHtml(request.notes)}</p>` : ""}
    <p><a href="${adminUrl}" style="background:#0f766e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;display:inline-block">Open in admin</a>
    <a href="https://wa.me/${request.phone.replace(/\D/g, "")}" style="margin-left:8px;border:1px solid #cbd5e1;color:#0f172a;padding:9px 16px;border-radius:8px;text-decoration:none;display:inline-block">Reply on WhatsApp</a></p>
  </div>`;
  const text = [`New quote request ${request.reference}`, ...details.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), "", ...request.items.map((i) => `- ${i.productName} (${i.sku}) × ${i.quantity}`), request.notes ? `\nNotes: ${request.notes}` : "", `\nOpen: ${adminUrl}`].join("\n");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.NOTIFY_EMAIL_FROM || "MS Pharma Impex <onboarding@resend.dev>", to: [to], reply_to: request.email, subject: `New quote request ${request.reference} — ${request.fullName}`, html, text }),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`Resend responded ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return true;
}

async function sendWhatsApp(request: RequestForNotification, adminUrl: string): Promise<boolean> {
  const apiKey = process.env.CALLMEBOT_API_KEY;
  const phone = process.env.NOTIFY_WHATSAPP_TO;
  if (!apiKey || !phone) return false;
  // Minimal content on purpose: CallMeBot is a third-party relay, so no email/phone/address is sent.
  const text = `New quote request ${request.reference}\nFrom: ${request.fullName}${request.companyName ? ` (${request.companyName})` : ""}, ${countryName(request.country)}\nItems: ${request.items.length}\n${adminUrl}`;
  const url = new URL("https://api.callmebot.com/whatsapp.php");
  url.searchParams.set("phone", phone.startsWith("+") ? phone : `+${phone}`);
  url.searchParams.set("text", text);
  url.searchParams.set("apikey", apiKey);
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body = await response.text();
  if (!response.ok || /error|invalid|not\s+allowed/i.test(body)) throw new Error(`CallMeBot responded ${response.status}: ${body.replace(/<[^>]+>/g, " ").slice(0, 200)}`);
  return true;
}

/**
 * Notify the business about a new request by email and WhatsApp. Runs after the
 * response is sent (via next/server `after`), so a slow or failing provider never
 * blocks or fails the customer's submission. Each channel is independent.
 */
export async function notifyNewQuoteRequest(requestId: string) {
  const request = await loadRequest(requestId);
  if (!request) return;
  const adminUrl = `${siteUrl()}/admin/quote-requests/${request.id}`;
  const db = getDb();

  const [email, whatsapp] = await Promise.allSettled([sendEmail(request, adminUrl), sendWhatsApp(request, adminUrl)]);
  const now = new Date();
  const update: Partial<typeof quoteRequests.$inferInsert> = {};
  if (email.status === "fulfilled" && email.value) update.notifiedEmailAt = now;
  if (whatsapp.status === "fulfilled" && whatsapp.value) update.notifiedWhatsappAt = now;
  if (Object.keys(update).length) await db.update(quoteRequests).set(update).where(eq(quoteRequests.id, request.id));

  for (const [channel, result] of [["email", email], ["whatsapp", whatsapp]] as const) {
    if (result.status === "rejected") logger.error("notification.failed", { channel, reference: request.reference, error: result.reason });
    else if (!result.value) logger.warn("notification.not_configured", { channel, reference: request.reference });
    else logger.info("notification.sent", { channel, reference: request.reference });
  }
}
