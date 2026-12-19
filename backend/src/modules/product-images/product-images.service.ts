import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { medicineImages } from "@/db/schema";
import { PHOTO_ID_PATTERN } from "./product-images.schema";
import type { ImageSize, ProductImageLookup } from "./product-images.types";

export async function findProductImage(id: string, size: ImageSize): Promise<ProductImageLookup> {
  if (!PHOTO_ID_PATTERN.test(id) || !isDatabaseConfigured()) return { kind: "invalid" };
  const [image] = await getDb()
    .select(size === "thumb" ? { data: medicineImages.thumbData, contentType: medicineImages.thumbContentType } : { data: medicineImages.data, contentType: medicineImages.contentType })
    .from(medicineImages)
    .where(eq(medicineImages.id, id))
    .limit(1);
  return image ? { kind: "found", image } : { kind: "missing" };
}
