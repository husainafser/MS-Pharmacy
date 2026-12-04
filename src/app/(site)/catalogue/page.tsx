import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { Pagination } from "@/components/admin/list-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MedicineCard } from "@/components/site/medicine-card";
import { CartFloatingBar } from "@/components/site/quote-cart";
import { listPublishedCategories, listPublishedMedicines } from "@/features/catalogue/queries";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Medicine catalogue",
  description: "Search our pharmaceutical catalogue by product, generic name, strength or manufacturer and request a quotation.",
  alternates: { canonical: "/catalogue" }
};

const PAGE_SIZE = 24;

export default async function CataloguePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = firstParam(params.q);
  const category = firstParam(params.category);
  const rxParam = firstParam(params.rx);
  const rx = rxParam === "yes" ? true : rxParam === "no" ? false : undefined;
  const page = pageParam(params.page);

  const [result, categories] = await Promise.all([
    listPublishedMedicines({ search: q, categorySlug: category, rx, page, pageSize: PAGE_SIZE }),
    listPublishedCategories()
  ]);
  const activeCategory = categories.find((item) => item.slug === category);
  const linkFor = (slug?: string) => {
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    if (slug) query.set("category", slug);
    if (rxParam) query.set("rx", rxParam);
    const qs = query.toString();
    return qs ? `/catalogue?${qs}` : "/catalogue";
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="max-w-3xl">
        <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">Medicine catalogue</h1>
        <p className="mt-3 text-muted-foreground">Search by product, generic name, strength, manufacturer or SKU. Add items to your quote request and send them together.</p>
      </header>

      <form role="search" action="/catalogue" className="mt-6 flex max-w-3xl flex-col gap-2 sm:flex-row">
        {category ? <input type="hidden" name="category" value={category} /> : null}
        <label className="relative flex-1">
          <span className="sr-only">Search medicines</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input name="q" type="search" defaultValue={q} placeholder="e.g. paracetamol 500 mg" className="h-11 bg-card pl-9" />
        </label>
        <label>
          <span className="sr-only">Prescription status</span>
          <select name="rx" defaultValue={rxParam ?? ""} className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm sm:w-48">
            <option value="">All products</option>
            <option value="no">Non-prescription only</option>
            <option value="yes">Prescription (Rx) only</option>
          </select>
        </label>
        <Button type="submit" size="lg" className="h-11">Search</Button>
      </form>

      {categories.length ? (
        <nav aria-label="Categories" className="mt-6 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible">
          <Link href={linkFor()} aria-current={!category ? "page" : undefined} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition", !category ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50")}>All</Link>
          {categories.map((item) => (
            <Link key={item.id} href={linkFor(item.slug)} aria-current={category === item.slug ? "page" : undefined} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition", category === item.slug ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50")}>
              {item.name} <span className={category === item.slug ? "opacity-90" : "text-muted-foreground"}>({item.medicineCount})</span>
            </Link>
          ))}
        </nav>
      ) : null}

      <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
        {result.total.toLocaleString("en-US")} {result.total === 1 ? "product" : "products"}
        {activeCategory ? ` in ${activeCategory.name}` : ""}
        {q ? ` matching “${q}”` : ""}
      </p>

      {result.items.length ? (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.items.map((medicine) => <MedicineCard key={medicine.id} medicine={medicine} />)}
          </div>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/catalogue" params={{ q, category, rx: rxParam }} noun="products" />
        </>
      ) : (
        <div className="mt-6 rounded-xl border border-dashed bg-card p-10 text-center">
          <h2 className="font-serif text-xl font-semibold">No products found</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Try a different spelling or fewer words. If you can’t find a product, describe it in the notes of a quote request.</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {q || category || rxParam ? <Button asChild variant="outline"><Link href="/catalogue">Clear filters</Link></Button> : null}
            <Button asChild><Link href="/request-quote">Request a quote</Link></Button>
          </div>
        </div>
      )}
      <CartFloatingBar />
    </div>
  );
}
