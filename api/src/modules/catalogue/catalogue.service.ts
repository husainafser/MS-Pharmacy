import { getPublishedMedicinesByIds, listPublishedMedicines } from "@/features/catalogue/queries";
import type { CatalogueLookupItem, CatalogueLookupQuery } from "./catalogue.types";

const ID_PATTERN = /^[0-9a-f-]{36}$/i;

/** Same lenient rules as the old Next route: trim, cut to 80, drop bad ids, keep at most 50. Never rejects. */
export function parseLookupQuery(raw: { q?: string; ids?: string }): CatalogueLookupQuery {
  const q = raw.q?.trim().slice(0, 80) || undefined;
  const ids = (raw.ids ?? "")
    .split(",")
    .filter((id) => ID_PATTERN.test(id))
    .slice(0, 50);
  return { q, ids };
}

/** Published medicines only. ids win over q. Fewer than 2 characters of q returns nothing. */
export async function lookupCatalogue(query: CatalogueLookupQuery): Promise<CatalogueLookupItem[]> {
  const items = query.ids.length
    ? await getPublishedMedicinesByIds(query.ids)
    : query.q && query.q.length >= 2
      ? (await listPublishedMedicines({ search: query.q, pageSize: 10 })).items
      : [];
  return items.map((item) => ({
    id: item.id,
    slug: item.slug,
    productName: item.productName,
    strength: item.strength,
    packSize: item.packSize,
    dosageForm: item.dosageForm,
    manufacturer: item.manufacturer,
    unitPrice: item.unitPrice,
    currency: item.currency,
    photoId: item.photoId,
    imageUrl: item.imageUrl,
    prescriptionRequired: item.prescriptionRequired
  }));
}
