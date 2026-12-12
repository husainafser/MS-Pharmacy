import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { VerifiedBusiness } from "@/components/site/verified-business";
import { getPublicBusinessSettings } from "@/features/admin/queries";

export const metadata: Metadata = {
  title: "About us",
  description: "How MS Pharma Impex handles catalogue information and quotation requests.",
  alternates: { canonical: "/about" }
};

// TODO(content): add verified company history, licences and team information supplied by the business.
// Do not publish claims (certifications, years in business, client counts) until they are verified.
const principles = [
  { title: "Reviewed catalogue", text: "Products are published by our catalogue team. Prices shown online are indicative and confirmed in each quotation." },
  { title: "Every request is reviewed", text: "A member of our team checks each request for availability, pricing and the documentation required for supply." },
  { title: "Clear quotations", text: "Quotations list each product, quantity, unit price, applicable taxes, validity and the terms that apply." }
];

export default async function AboutPage() {
  const settings = await getPublicBusinessSettings();
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">About MS Pharma Impex</h1>
      <p className="mt-4 max-w-2xl text-lg leading-8 text-muted-foreground">
        MS Pharma Impex supplies pharmaceutical products to business buyers. This website lets you browse our catalogue and request a quotation in one step — no account needed.
      </p>
      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {principles.map((item) => (
          <section key={item.title} className="rounded-xl border bg-card p-5 shadow-xs">
            <h2 className="font-serif text-lg font-semibold">{item.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.text}</p>
          </section>
        ))}
      </div>
      <VerifiedBusiness brandName={settings?.displayName ?? "MS Pharma Impex"} gstin={settings?.gstin ?? null} className="mt-10" />
      <p className="mt-10 text-sm text-muted-foreground">Information on this website supports commercial enquiries only. It is not medical advice.</p>
      <Button asChild className="mt-6"><Link href="/request-quote">Request a quotation</Link></Button>
    </div>
  );
}
