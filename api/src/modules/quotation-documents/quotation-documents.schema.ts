import { z } from "zod";

// Loose on purpose: a bad id is a 404 (after the sign-in check), never a 400, as before.
export const quotationParamsSchema = z.object({
  id: z.string().describe("Quotation id (uuid).")
});

export const QUOTATION_ID_PATTERN = /^[0-9a-f-]{36}$/i;
