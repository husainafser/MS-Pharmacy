import { z } from "zod";
import { MAX_QUANTITY, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";

const money = z.string().trim().refine((value) => parseMoneyToPaise(value) !== null, "Enter an amount like 125 or 125.50.");
const rate = z.string().trim().refine((value) => parseRateToBasisPoints(value) !== null, "GST must be between 0 and 100.");

export const quotationDraftSchema = z.object({
  quotationId: z.string().uuid(),
  lines: z
    .array(z.object({
      id: z.string().uuid(),
      quantity: z.coerce.number().int("Whole numbers only.").min(1, "At least 1.").max(MAX_QUANTITY),
      unitPrice: money,
      gstRate: rate
    }))
    .min(1),
  discount: z.string().trim().transform((value) => value || "0").pipe(money),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  terms: z.string().trim().min(10, "Enter the commercial terms.").max(4000)
});

export type QuotationDraftInput = z.infer<typeof quotationDraftSchema>;

/** Read `lines.<index>.<field>` fields from a form into an array. */
export function linesFromFormData(formData: FormData) {
  const lines: Record<string, Record<string, string>> = {};
  for (const [key, value] of formData.entries()) {
    const match = /^lines\.(\d{1,3})\.(id|quantity|unitPrice|gstRate)$/.exec(key);
    if (match && typeof value === "string") (lines[match[1]] ??= {})[match[2]] = value;
  }
  return Object.keys(lines).sort((a, b) => Number(a) - Number(b)).map((index) => lines[index]);
}
