import { z } from "zod";
import type { CatalogueLookupItem } from "./catalogue.types";

/** A query value that may arrive once or repeated (?q=a&q=b). The first one wins, as in the Next route. */
const firstValue = z.preprocess((value) => (Array.isArray(value) ? value[0] : value), z.string().optional());

export const catalogueQuerySchema = z.object({
  q: firstValue.describe("Search text (2 to 80 characters). Returns up to 10 published medicines."),
  ids: firstValue.describe("Comma-separated medicine ids (up to 50). Returns those medicines. Takes priority over q.")
});

export const catalogueItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  productName: z.string(),
  strength: z.string().nullable(),
  packSize: z.string().nullable(),
  dosageForm: z.string().nullable(),
  manufacturer: z.string().nullable(),
  unitPrice: z.string().nullable(),
  currency: z.string().nullable(),
  photoId: z.string().nullable(),
  imageUrl: z.string().nullable(),
  prescriptionRequired: z.boolean()
}) satisfies z.ZodType<CatalogueLookupItem>;

export const catalogueOkSchema = z.object({ items: z.array(catalogueItemSchema) });

export const catalogueUnavailableSchema = z.object({ items: z.array(catalogueItemSchema).length(0), error: z.string() });
