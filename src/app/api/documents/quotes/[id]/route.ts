import { NextResponse } from "next/server";
import { ActionAuthError, authorizeAction } from "@/lib/authorization";
import { logger } from "@/lib/logger";
import { getQuotation } from "@/features/quotations/queries";
import { renderQuotationPdf } from "@/features/quotations/pdf";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await authorizeAction("view_quotes");
  } catch (error) {
    const status = error instanceof ActionAuthError && error.message.includes("permission") ? 403 : 401;
    return NextResponse.json({ error: status === 403 ? "Forbidden" : "Unauthorized" }, { status, headers: noStore });
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  try {
    const detail = await getQuotation(id);
    if (!detail) return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
    const buffer = await renderQuotationPdf(detail);
    const safeNumber = detail.quotation.quoteNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        ...noStore,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="quotation-${safeNumber}${detail.quotation.status === "draft" ? "-DRAFT" : ""}.pdf"`,
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch (error) {
    logger.error("quotation.pdf_failed", { id, error });
    return NextResponse.json({ error: "Could not generate the PDF." }, { status: 500, headers: noStore });
  }
}
