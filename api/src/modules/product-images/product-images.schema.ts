import { z } from "zod";

// Deliberately loose: an unknown id or size is a plain 404 / full-size image, never a 400, as before.
export const productImageParamsSchema = z.object({
  id: z.string().describe("Photo id (uuid), as given by `photoId` in the catalogue lookup.")
});

export const productImageQuerySchema = z.object({
  size: z.preprocess((value) => (Array.isArray(value) ? value[0] : value), z.string().optional()).describe("Use `thumb` for the small version.")
});

export const PHOTO_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
