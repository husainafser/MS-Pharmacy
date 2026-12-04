import { NextResponse } from "next/server";
import { getPublishedMedicinesByIds, listPublishedMedicines } from "@/features/catalogue/queries";
import { logger } from "@/lib/logger";

/**
 * Public catalogue lookup for the quote form (published products only).
 *   GET /api/catalogue?q=para      → up to 10 search results
 *   GET /api/catalogue?ids=a,b,c   → details for basket items
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim().slice(0, 80);
  const ids = (url.searchParams.get("ids") ?? "").split(",").filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 50);
  try {
    const items = ids.length ? await getPublishedMedicinesByIds(ids) : q && q.length >= 2 ? (await listPublishedMedicines({ search: q, pageSize: 10 })).items : [];
    const body = items.map((item) => ({ id: item.id, slug: item.slug, productName: item.productName, strength: item.strength, packSize: item.packSize, dosageForm: item.dosageForm, manufacturer: item.manufacturer, unitPrice: item.unitPrice, currency: item.currency, photoId: item.photoId, imageUrl: item.imageUrl, prescriptionRequired: item.prescriptionRequired }));
    return NextResponse.json({ items: body }, { headers: { "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300" } });
  } catch (error) {
    logger.error("catalogue.lookup_failed", { error });
    return NextResponse.json({ items: [], error: "Catalogue temporarily unavailable." }, { status: 503 });
  }
}
