import { z } from "zod";
import { isCountryCode } from "@/lib/countries";
import { MAX_QUANTITY } from "@/lib/money";

const optionalText = (max: number, message?: string) =>
  z.string().trim().max(max, message ?? `Keep this under ${max} characters.`).optional().transform((value) => (value ? value : null));

export const MAX_ITEMS_PER_REQUEST = 50;

export const quoteRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(160),
  companyName: optionalText(220),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(320),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9()\-.\s]{7,25}$/, "Enter a phone number with country code, e.g. +91 98765 43210.")
    .refine((value) => value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15, "Enter a phone number with country code, e.g. +91 98765 43210."),
  country: z.string().trim().toUpperCase().refine(isCountryCode, "Select your country."),
  city: z.string().trim().min(2, "Enter your city.").max(100),
  address: optionalText(500),
  postalCode: optionalText(20),
  taxId: optionalText(30, "Tax ID is too long."),
  notes: optionalText(2000, "Notes must be under 2,000 characters."),
  items: z
    .array(z.object({ medicineId: z.string().uuid(), quantity: z.coerce.number().int("Quantities must be whole numbers.").min(1, "Quantity must be at least 1.").max(MAX_QUANTITY) }))
    .min(1, "Add at least one medicine to your request.")
    .max(MAX_ITEMS_PER_REQUEST, `You can request up to ${MAX_ITEMS_PER_REQUEST} medicines at a time.`)
    .refine((items) => new Set(items.map((item) => item.medicineId)).size === items.length, "Each medicine can only be listed once."),
  consent: z.literal(true, { error: "Please confirm to continue." })
});

export type QuoteRequestInput = z.infer<typeof quoteRequestSchema>;
