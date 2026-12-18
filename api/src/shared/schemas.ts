import { z } from "zod";

/** Error body for the docs and for response serialization. Same shape as ApiErrorBody in types.ts. */
export const apiErrorSchema = z.object({
  error: z.string(),
  code: z.string().optional()
});
