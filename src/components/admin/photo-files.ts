/**
 * Browser-side photo preparation shared by the "Add medicine" form and the product photos
 * panel: checks the file, then makes a full-size image and a thumbnail small enough to
 * upload quickly (and under Vercel's 4.5 MB request limit).
 */
import { FULL_MAX_EDGE, MAX_FULL_BYTES, MAX_SOURCE_BYTES, MAX_THUMB_BYTES, THUMB_MAX_EDGE } from "@/features/catalogue/image-files";

export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const formatBytes = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export class PhotoError extends Error {}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

async function resize(file: File, maxEdge: number, maxBytes: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new PhotoError("This browser cannot process photos.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.86, 0.78, 0.68, 0.55]) {
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") {
      // Browsers without WebP encoding: JPEG on a white background (JPEG has no transparency).
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = "source-over";
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
    }
    if (blob && blob.size <= maxBytes) return blob;
  }
  throw new PhotoError("This photo is too detailed to compress. Try a smaller one.");
}

export type PreparedPhoto = { name: string; full: Blob; thumb: Blob };

/** Validate and resize one picked file. Throws PhotoError with a message for the user. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!ACCEPTED_PHOTO_TYPES.includes(file.type)) throw new PhotoError("Not a JPEG, PNG or WebP image.");
  if (file.size > MAX_SOURCE_BYTES) throw new PhotoError(`Larger than ${formatBytes(MAX_SOURCE_BYTES)}.`);
  try {
    const [full, thumb] = await Promise.all([resize(file, FULL_MAX_EDGE, MAX_FULL_BYTES), resize(file, THUMB_MAX_EDGE, MAX_THUMB_BYTES)]);
    return { name: file.name, full, thumb };
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    throw new PhotoError("This file could not be read as an image.");
  }
}

/** FormData for uploadMedicineImage. */
export function photoFormData(medicineId: string, photo: PreparedPhoto) {
  const data = new FormData();
  data.set("medicineId", medicineId);
  data.set("originalName", photo.name);
  data.set("file", photo.full, "photo");
  data.set("thumb", photo.thumb, "thumb");
  return data;
}
