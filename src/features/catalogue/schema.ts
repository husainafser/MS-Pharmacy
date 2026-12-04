import { z } from "zod";
import { parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";

/** Product images: a path on this site (/products/tablet.svg) or an https:// link. */
export const IMAGE_URL_PATTERN = /^\/(?!\/)\S*$|^https:\/\/\S+$/;
export const IMAGE_URL_MESSAGE = "Use a site path like /products/tablet.svg or an https:// link.";

const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep this under ${max} characters.`).optional().transform((value) => (value ? value : null));

export const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only.").max(180);

export const medicineFormSchema = z
  .object({
    productName: z.string().trim().min(2, "Enter the product name.").max(220),
    sku: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._-]{1,79}$/, "Use 2–80 letters, numbers, dots, dashes or underscores."),
    slug: z.union([slugSchema, z.literal("")]).optional(),
    genericName: optionalText(220),
    strength: optionalText(80),
    dosageForm: optionalText(80),
    manufacturer: optionalText(160),
    packSize: optionalText(80),
    imageUrl: optionalText(500).refine((value) => value === null || IMAGE_URL_PATTERN.test(value), IMAGE_URL_MESSAGE),
    composition: optionalText(2000),
    description: optionalText(5000),
    categoryId: z.union([z.string().uuid(), z.literal("")]).optional().transform((value) => value || null),
    prescriptionRequired: z.boolean(),
    status: z.enum(["draft", "published", "archived"]),
    unitPrice: z.string().trim().optional(),
    gstRate: z.string().trim().optional()
  })
  .superRefine((value, ctx) => {
    if (value.unitPrice && parseMoneyToPaise(value.unitPrice) === null) ctx.addIssue({ code: "custom", path: ["unitPrice"], message: "Enter an amount like 125 or 125.50." });
    if (value.gstRate && parseRateToBasisPoints(value.gstRate) === null) ctx.addIssue({ code: "custom", path: ["gstRate"], message: "Enter a GST rate between 0 and 100." });
    if (value.unitPrice && !value.gstRate) ctx.addIssue({ code: "custom", path: ["gstRate"], message: "Enter the GST rate for this price (0 if exempt)." });
  });

export type MedicineFormInput = z.infer<typeof medicineFormSchema>;

export const categoryFormSchema = z.object({
  name: z.string().trim().min(2, "Enter a category name.").max(120),
  description: optionalText(500)
});

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 180);
}
