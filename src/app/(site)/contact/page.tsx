import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone, Send, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerifiedBusiness } from "@/components/site/verified-business";
import { getPublicBusinessSettings } from "@/features/admin/queries";
import { contactDetails } from "@/lib/contact";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Contact MS Pharma Impex or send a quotation request.",
  alternates: { canonical: "/contact" }
};

export const revalidate = 300;

export default async function ContactPage() {
  const settings = await getPublicBusinessSettings();
  const contact = contactDetails(settings);
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_.9fr] lg:gap-x-10 lg:gap-y-8 lg:px-8">
      <div className="lg:col-start-1 lg:row-start-1">
        <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">Contact us</h1>
        <p className="mt-4 max-w-xl text-lg leading-8 text-muted-foreground">
          Call, message us on WhatsApp or Telegram, or send an email. For prices, a quotation request is fastest: it gives our team the products, quantities and contact details needed to reply accurately.
        </p>
        <Button asChild size="lg" className="mt-6"><Link href="/request-quote">Request a quotation</Link></Button>
      </div>
      <section aria-labelledby="details-heading" className="h-fit rounded-xl border bg-card p-6 shadow-xs lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 id="details-heading" className="font-serif text-xl font-semibold">{settings?.displayName ?? "MS Pharma Impex"}</h2>
        {contact.any ? (
          <ul className="mt-4 grid gap-4 text-sm">
            {contact.name ? (
              <li className="flex gap-3"><User className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div><p className="text-xs text-muted-foreground">Contact person</p><p className="font-medium">{contact.name}</p></div></li>
            ) : null}
            {contact.phones.length ? (
              <li className="flex gap-3"><Phone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div><p className="text-xs text-muted-foreground">Phone</p>{contact.phones.map((phone) => <p key={phone.href}><a href={phone.href} className="inline-flex min-h-7 items-center font-medium tabular-nums hover:underline">{phone.label}</a></p>)}</div></li>
            ) : null}
            {contact.email ? (
              <li className="flex gap-3"><Mail className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div className="min-w-0"><p className="text-xs text-muted-foreground">Email</p><p><a href={`mailto:${contact.email}`} className="break-all font-medium hover:underline">{contact.email}</a></p></div></li>
            ) : null}
            {contact.telegram ? (
              <li className="flex gap-3"><Send className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div><p className="text-xs text-muted-foreground">Telegram</p><p><a href={contact.telegram.href} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{contact.telegram.label}</a></p></div></li>
            ) : null}
            {settings?.legalAddress ? (
              <li className="flex gap-3"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><div><p className="text-xs text-muted-foreground">Address</p><p className="whitespace-pre-line">{settings.legalAddress}</p></div></li>
            ) : null}
          </ul>
        ) : (
          // TODO(content): fill in the contact details in Admin → Settings.
          <p className="mt-4 text-sm text-muted-foreground">Contact details will be published here shortly. Please use the quotation request form in the meantime.</p>
        )}
        {contact.whatsappHref || contact.telegram || contact.email ? (
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            {contact.whatsappHref ? (
              <Button asChild className="bg-[#0e7a3e] text-white hover:bg-[#0b6b36] sm:col-span-2">
                <a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" aria-hidden="true" />Chat on WhatsApp</a>
              </Button>
            ) : null}
            {contact.telegram ? <Button asChild variant="outline"><a href={contact.telegram.href} target="_blank" rel="noopener noreferrer"><Send className="size-4" aria-hidden="true" />Telegram</a></Button> : null}
            {contact.email ? <Button asChild variant="outline"><a href={`mailto:${contact.email}`}><Mail className="size-4" aria-hidden="true" />Email</a></Button> : null}
          </div>
        ) : null}
        {settings?.gstin || settings?.drugLicenceNumbers ? (
          <dl className="mt-5 grid gap-1 border-t pt-4 text-xs text-muted-foreground">
            {settings.gstin ? <div><dt className="inline">GSTIN: </dt><dd className="inline font-mono">{settings.gstin}</dd></div> : null}
            {settings.drugLicenceNumbers ? <div><dt className="inline">Drug licence: </dt><dd className="inline font-mono">{settings.drugLicenceNumbers}</dd></div> : null}
          </dl>
        ) : null}
      </section>
      <VerifiedBusiness brandName={settings?.displayName ?? "MS Pharma Impex"} gstin={null} className="h-fit lg:col-start-1 lg:row-start-2" />
    </div>
  );
}
