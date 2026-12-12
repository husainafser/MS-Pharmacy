import type { Metadata } from "next";
import Link from "next/link";
import { Pagination } from "@/components/admin/list-kit";
import { Button } from "@/components/ui/button";
import { CatalogueBrowser } from "@/components/site/catalogue-browser";
import { MedicineCard } from "@/components/site/medicine-card";
import { CartFloatingBar } from "@/components/site/quote-cart";
import { listPublishedCategories, listPublishedMedicines } from "@/features/catalogue/queries";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";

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

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="max-w-3xl">
        <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">Medicine catalogue</h1>
        <p className="mt-3 text-muted-foreground">Search by product, generic name, strength, manufacturer or SKU. Add items to your quote request and send them together.</p>
      </header>

      <CatalogueBrowser q={q} category={category} rx={rxParam} categories={categories}>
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
      </CatalogueBrowser>
      <CartFloatingBar />
    </div>
  );
}
