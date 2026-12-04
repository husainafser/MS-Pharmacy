import { z } from "zod";
import { isCountryCode } from "@/lib/countries";
import { MAX_QUANTITY } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";

const optionalText = (max: number, message?: string) =>
  z.string().trim().max(max, message ?? `Keep this under ${max} characters.`).optional().transform((value) => (value ? value : null));

export const MAX_ITEMS_PER_REQUEST = 50;

const phoneFields = z.object({
  phoneCountry: z.string().trim().toUpperCase().refine(isCountryCode),
  phone: z.string().trim().min(1).max(25)
});

export const quoteRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(160),
  companyName: optionalText(220),
  email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(320),
  /** Country whose dialling code is used for the phone number. */
  phoneCountry: z.string().trim().toUpperCase().refine(isCountryCode, "Select a country code."),
  phone: z.string().trim().min(1, "Enter your phone number.").max(25, "Enter a valid phone number."),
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
})
  .refine((value) => normalizePhone(value.phoneCountry, value.phone) !== null, {
    path: ["phone"],
    message: "Enter a valid phone number for the selected country code.",
    // Check the number even when other fields have errors, so all problems show at once.
    when: (payload) => phoneFields.safeParse(payload.value).success
  })
  .transform((value) => ({ ...value, phone: normalizePhone(value.phoneCountry, value.phone)! }));
