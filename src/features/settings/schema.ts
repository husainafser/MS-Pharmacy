import { z } from "zod";

const optional = (schema: z.ZodString) => z.union([schema, z.literal("")]).transform((value) => value || null);

export const businessSettingsSchema = z.object({
  legalName: z.string().trim().min(2, "Enter the registered legal name.").max(220),
  displayName: z.string().trim().min(2, "Enter the display name.").max(120),
  gstin: optional(z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Enter a valid 15-character GSTIN.")),
  drugLicenceNumbers: optional(z.string().trim().max(300)),
  email: optional(z.string().trim().email("Enter a valid email.").max(320)),
  phone: optional(z.string().trim().regex(/^\+?[0-9()\-.\s]{7,25}$/, "Enter a valid phone number.")),
  legalAddress: optional(z.string().trim().max(1000)),
  quotationValidityDays: z.coerce.number().int("Whole days only.").min(1).max(365),
  defaultTerms: z.string().trim().min(10, "Enter your default commercial terms.").max(4000),
  authorizedSignatory: optional(z.string().trim().max(160))
});
