import { getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { countryOptions } from "@/lib/countries";

/** "+91" for "IN", or null when the country has no dialling code. */
export function dialCode(country: string): string | null {
  try {
    return `+${getCountryCallingCode(country as CountryCode)}`;
  } catch {
    return null;
  }
}

/** Countries with dialling codes, for the phone code picker (same order as the country list). */
export const phoneCountryOptions = countryOptions
  .map((country) => ({ ...country, dial: dialCode(country.code) }))
  .filter((country): country is { code: string; name: string; dial: string } => Boolean(country.dial));

/**
 * Validate a phone number for a country and return it in international format
 * ("+91 98765 43210"). A number typed with its own "+code" is accepted as-is.
 * Returns null if it is not a valid number.
 */
export function normalizePhone(country: string, input: string): string | null {
  const value = input.trim();
  if (!/^[+0-9()\-.\s]{4,25}$/.test(value)) return null;
  const parsed = parsePhoneNumberFromString(value, country as CountryCode);
  return parsed?.isValid() ? parsed.formatInternational() : null;
}
