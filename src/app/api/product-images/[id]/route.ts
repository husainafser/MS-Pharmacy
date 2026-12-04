import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { medicineImages } from "@/db/schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Serves an uploaded product photo (?size=thumb for the small version).
 * Photos never change once uploaded (a new upload gets a new id), so browsers and the
 * CDN may cache them for a year and the database is read only on the first request.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id) || !isDatabaseConfigured()) return new Response("Not found", { status: 404 });
  const thumb = new URL(request.url).searchParams.get("size") === "thumb";
  const [image] = await getDb()
    .select(thumb ? { data: medicineImages.thumbData, contentType: medicineImages.thumbContentType } : { data: medicineImages.data, contentType: medicineImages.contentType })
    .from(medicineImages)
    .where(eq(medicineImages.id, id))
    .limit(1);
  if (!image) return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(image.data.length),
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "Content-Disposition": "inline",
      "Content-Security-Policy": "default-src 'none'; sandbox"
    }
  });
}
