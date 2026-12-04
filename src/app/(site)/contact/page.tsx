import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getBusinessSettings } from "@/features/admin/queries";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Contact MS Pharma Impex or send a quotation request.",
  alternates: { canonical: "/contact" }
};

export const revalidate = 300;

export default async function ContactPage() {
  const settings = await getBusinessSettings();
  const hasDetails = Boolean(settings?.email || settings?.phone || settings?.legalAddress);
  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_.9fr] lg:px-8">
      <div>
        <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">Contact us</h1>
        <p className="mt-4 max-w-xl text-lg leading-8 text-muted-foreground">
          The fastest way to get prices is a quotation request: it gives our team the products, quantities and contact details needed to reply accurately.
        </p>
        <Button asChild size="lg" className="mt-6"><Link href="/request-quote">Request a quotation</Link></Button>
      </div>
      <section aria-labelledby="details-heading" className="rounded-xl border bg-card p-6 shadow-xs">
        <h2 id="details-heading" className="font-serif text-xl font-semibold">{settings?.displayName ?? "MS Pharma Impex"}</h2>
        {hasDetails ? (
          <ul className="mt-4 grid gap-3 text-sm">
            {settings?.email ? <li className="flex gap-3"><Mail className="size-4 shrink-0 text-primary" aria-hidden="true" /><a href={`mailto:${settings.email}`} className="hover:underline">{settings.email}</a></li> : null}
            {settings?.phone ? <li className="flex gap-3"><Phone className="size-4 shrink-0 text-primary" aria-hidden="true" /><a href={`tel:${settings.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">{settings.phone}</a></li> : null}
            {settings?.legalAddress ? <li className="flex gap-3"><MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" /><span className="whitespace-pre-line">{settings.legalAddress}</span></li> : null}
          </ul>
        ) : null}
        {settings?.phone ? (
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`https://wa.me/${settings.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" aria-hidden="true" />Chat on WhatsApp</a>
            </Button>
            {settings.email ? <Button asChild variant="outline" size="sm"><a href={`mailto:${settings.email}`}><Mail className="size-4" aria-hidden="true" />Send an email</a></Button> : null}
          </div>
        ) : null}
        {hasDetails ? null : (
          // TODO(content): fill in email, phone and address in Admin → Settings.
          <p className="mt-4 text-sm text-muted-foreground">Contact details will be published here shortly. Please use the quotation request form in the meantime.</p>
        )}
        {settings?.gstin || settings?.drugLicenceNumbers ? (
          <dl className="mt-5 grid gap-1 border-t pt-4 text-xs text-muted-foreground">
            {settings.gstin ? <div><dt className="inline">GSTIN: </dt><dd className="inline font-mono">{settings.gstin}</dd></div> : null}
            {settings.drugLicenceNumbers ? <div><dt className="inline">Drug licence: </dt><dd className="inline font-mono">{settings.drugLicenceNumbers}</dd></div> : null}
          </dl>
        ) : null}
      </section>
    </div>
  );
}
