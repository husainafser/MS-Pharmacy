import { renderQuotationPdf } from "@/features/quotations/pdf";
import { getQuotation } from "@/features/quotations/queries";
import { QUOTATION_ID_PATTERN } from "./quotation-documents.schema";
import type { QuotationPdfResult } from "./quotation-documents.types";

/** Loads a quotation and renders its PDF. Throws when the database or the renderer fails. */
export async function buildQuotationPdf(id: string): Promise<QuotationPdfResult> {
  if (!QUOTATION_ID_PATTERN.test(id)) return { kind: "not_found" };
  const detail = await getQuotation(id);
  if (!detail) return { kind: "not_found" };
  const buffer = await renderQuotationPdf(detail);
  const safeNumber = detail.quotation.quoteNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
  const filename = `quotation-${safeNumber}${detail.quotation.status === "draft" ? "-DRAFT" : ""}.pdf`;
  return { kind: "ok", buffer, filename };
}
