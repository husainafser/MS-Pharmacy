import { normalizePhone } from "@/lib/phone";

type ContactSettings = {
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  secondaryPhone?: string | null;
  whatsappUrl?: string | null;
  telegram?: string | null;
} | null;

/** "+919322778731" → "+91 93227 78731" (left as typed if it can't be parsed). */
export function displayPhone(value: string) {
  return normalizePhone("IN", value) ?? value;
}

export const telHref = (value: string) => `tel:${value.replace(/[^\d+]/g, "")}`;

/** Public contact details in display form, with ready-made links. */
export function contactDetails(settings: ContactSettings) {
  const phones = [settings?.phone, settings?.secondaryPhone].filter((value): value is string => Boolean(value)).map((value) => ({ label: displayPhone(value), href: telHref(value) }));
  const whatsappHref = settings?.whatsappUrl || (settings?.phone ? `https://wa.me/${settings.phone.replace(/\D/g, "")}` : null);
  const telegram = settings?.telegram ? { label: settings.telegram, href: `https://t.me/${settings.telegram.replace(/^@/, "")}` } : null;
  return {
    name: settings?.contactName || null,
    email: settings?.email || null,
    phones,
    whatsappHref,
    telegram,
    any: Boolean(settings?.contactName || settings?.email || phones.length || whatsappHref || telegram)
  };
}
