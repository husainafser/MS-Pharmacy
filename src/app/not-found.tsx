import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <SearchX className="mx-auto size-10 text-primary" aria-hidden="true" />
        <p className="mt-4 text-sm font-semibold uppercase tracking-[0.14em] text-primary">Error 404</p>
        <h1 className="mt-2 font-serif text-3xl font-bold">We couldn’t find that page</h1>
        <p className="mt-3 text-muted-foreground">The link may be out of date, or the product may no longer be listed.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild><Link href="/catalogue">Browse the catalogue</Link></Button>
          <Button asChild variant="outline"><Link href="/">Go to home page</Link></Button>
        </div>
      </div>
    </main>
  );
}
