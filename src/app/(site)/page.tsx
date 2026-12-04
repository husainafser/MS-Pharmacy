import Link from "next/link";
import { ArrowRight, ChevronRight, ClipboardList, FileCheck2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MedicineCard } from "@/components/site/medicine-card";
import { listFeaturedMedicines, listPublishedCategories } from "@/features/catalogue/queries";

export const revalidate = 300;

const steps = [
  { icon: Search, title: "Find your medicines", text: "Search the catalogue by product, generic name, strength or manufacturer." },
  { icon: ClipboardList, title: "Send one request", text: "Add products and quantities, then share your contact details. No account needed." },
  { icon: FileCheck2, title: "Receive a quotation", text: "Our team reviews availability and pricing and replies with a formal quotation." }
];

export default async function HomePage() {
  const [items, categories] = await Promise.all([listFeaturedMedicines(6), listPublishedCategories()]);
  return (
    <>
      <section className="border-b bg-gradient-to-b from-secondary/60 to-background">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.15fr_.85fr] lg:items-center lg:px-8">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">Pharmaceutical supply</p>
            <h1 className="mt-4 max-w-2xl font-serif text-4xl font-bold leading-tight tracking-tight text-balance sm:text-5xl">
              Request a quotation for the medicines you need
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
              Browse our catalogue, add products to a single request and our team will reply with availability and a formal quotation.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg"><Link href="/catalogue">Browse the catalogue <ArrowRight className="size-4" aria-hidden="true" /></Link></Button>
              <Button asChild size="lg" variant="outline"><Link href="/request-quote">Request a quote</Link></Button>
            </div>
          </div>
          <ol className="grid gap-3" aria-label="How it works">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4 rounded-xl border bg-card p-5 shadow-xs">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground" aria-hidden="true"><step.icon className="size-5" /></span>
                <div>
                  <p className="font-semibold"><span className="sr-only">Step {index + 1}: </span>{step.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8" aria-labelledby="featured-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">Catalogue</p>
            <h2 id="featured-heading" className="mt-2 font-serif text-3xl font-bold">Featured products</h2>
          </div>
          <Link href="/catalogue" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            View full catalogue <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {items.length ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((medicine) => <MedicineCard key={medicine.id} medicine={medicine} headingLevel="h3" />)}
          </div>
        ) : (
          <div className="mt-8 rounded-xl border border-dashed bg-card p-10 text-center">
            <p className="font-serif text-xl font-semibold">Our catalogue is being prepared</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">You can still send us your requirements and we will get back to you.</p>
            <Button asChild className="mt-5"><Link href="/contact">Contact us</Link></Button>
          </div>
        )}
      </section>

      {categories.length ? (
        <section className="border-t bg-card" aria-labelledby="categories-heading">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary">Therapeutic areas</p>
            <h2 id="categories-heading" className="mt-2 font-serif text-3xl font-bold">Browse by category</h2>
            <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {categories.map((category) => (
                <li key={category.id}>
                  <Link href={`/catalogue?category=${category.slug}`} className="group flex h-full items-center justify-between gap-3 rounded-lg border bg-background px-4 py-3 transition hover:border-primary/50 hover:bg-secondary/40">
                    <span>
                      <span className="block font-medium">{category.name}</span>
                      <span className="text-sm text-muted-foreground">{category.medicineCount} {category.medicineCount === 1 ? "product" : "products"}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
