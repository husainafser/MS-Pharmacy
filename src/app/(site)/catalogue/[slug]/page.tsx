import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/site/product-image";
import { AddToQuoteButton, CartFloatingBar } from "@/components/site/quote-cart";
import { getPublishedMedicineBySlug } from "@/features/catalogue/queries";
import { formatMoney } from "@/lib/money";

export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

/** Pages are rendered on first visit, then cached and refreshed every 5 minutes (or on edit). */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const medicine = await getPublishedMedicineBySlug((await params).slug);
  if (!medicine) return { title: "Product not found" };
  const title = [medicine.productName, medicine.strength].filter(Boolean).join(" ");
  const description = [medicine.genericName, medicine.dosageForm, medicine.packSize ? `Pack: ${medicine.packSize}` : null, medicine.manufacturer].filter(Boolean).join(" · ") || `Request a quotation for ${medicine.productName}.`;
  return { title, description, alternates: { canonical: `/catalogue/${medicine.slug}` }, openGraph: { title, description } };
}

export default async function MedicinePage({ params }: Props) {
  const medicine = await getPublishedMedicineBySlug((await params).slug);
  if (!medicine) notFound();

  const specs: [string, string | null][] = [
    ["Generic name", medicine.genericName],
    ["Strength", medicine.strength],
    ["Dosage form", medicine.dosageForm],
    ["Pack size", medicine.packSize],
    ["Manufacturer", medicine.manufacturer],
    ["SKU", medicine.sku]
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/catalogue" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to catalogue
      </Link>
      <div className="mt-6 grid gap-8 md:grid-cols-[1fr_320px]">
        <div>
          <ProductImage src={medicine.imageUrl} alt={`${medicine.productName}${medicine.dosageForm ? ` (${medicine.dosageForm.toLowerCase()})` : ""}`} priority sizes="(min-width: 768px) 600px, 100vw" className="mb-6 rounded-xl border" />
          <div className="flex flex-wrap items-center gap-2">
            {medicine.category ? <Badge variant="secondary">{medicine.category}</Badge> : null}
            {medicine.prescriptionRequired ? <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">Prescription only (Rx)</Badge> : null}
          </div>
          <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight sm:text-4xl">{medicine.productName}</h1>
          {medicine.genericName ? <p className="mt-2 text-lg text-muted-foreground">{medicine.genericName}</p> : null}

          <dl className="mt-8 grid gap-x-6 sm:grid-cols-2">
            {specs.map(([label, value]) => (
              <div key={label} className="border-b py-3">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium">{value ?? "—"}</dd>
              </div>
            ))}
          </dl>

          {medicine.composition ? (
            <section className="mt-8">
              <h2 className="font-serif text-xl font-semibold">Composition</h2>
              <p className="mt-2 whitespace-pre-line text-muted-foreground">{medicine.composition}</p>
            </section>
          ) : null}
          {medicine.description ? (
            <section className="mt-8">
              <h2 className="font-serif text-xl font-semibold">Product information</h2>
              <p className="mt-2 whitespace-pre-line text-muted-foreground">{medicine.description}</p>
            </section>
          ) : null}
        </div>

        <aside className="h-fit rounded-xl border bg-card p-6 shadow-xs md:sticky md:top-24" aria-label="Request a quote">
          <p className="text-sm text-muted-foreground">Indicative price per pack</p>
          <p className="mt-1 text-3xl font-semibold">{medicine.unitPrice ? formatMoney(medicine.unitPrice, medicine.currency) : "Price on request"}</p>
          {medicine.unitPrice ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {Number(medicine.gstRate) > 0 ? `Plus GST at ${medicine.gstRate}% where applicable. ` : ""}Final price is confirmed in your quotation.
            </p>
          ) : <p className="mt-1 text-xs text-muted-foreground">Add it to your quote request and we will send you a price.</p>}
          <div className="mt-5 grid gap-2">
            <AddToQuoteButton medicineId={medicine.id} productName={medicine.productName} size="lg" className="sm:w-full" />
            <Button asChild variant="outline" size="lg"><Link href="/request-quote">Go to quote request</Link></Button>
          </div>
          {medicine.prescriptionRequired ? (
            <p className="mt-5 flex gap-2 rounded-lg bg-red-50 p-3 text-xs leading-5 text-red-900">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              Prescription-only medicine. Supplied only to buyers holding the licences required in their country.
            </p>
          ) : null}
        </aside>
      </div>
      <CartFloatingBar />
    </div>
  );
}
