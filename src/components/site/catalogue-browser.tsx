"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type MouseEvent, type ReactNode } from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { startNavigationProgress } from "@/components/navigation-progress";
import { cn } from "@/lib/utils";

type Filters = { q?: string; category?: string; rx?: string };
type CategoryChip = { id: string; name: string; slug: string; medicineCount: number };

const SEARCH_DELAY_MS = 350;

function catalogueUrl({ q, category, rx }: Filters) {
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (category) query.set("category", category);
  if (rx) query.set("rx", rx);
  const qs = query.toString();
  return qs ? `/catalogue?${qs}` : "/catalogue";
}

const isPlainClick = (event: MouseEvent) => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * Catalogue search and filters. Results update as you type (after a short pause) and as
 * soon as a category or prescription filter is chosen; current results are dimmed while the
 * new ones load. The URL stays the source of truth, and it all still works as a plain form
 * and links without JavaScript.
 */
export function CatalogueBrowser({ q = "", category, rx, categories, children }: { q?: string; category?: string; rx?: string; categories: CategoryChip[]; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(q);
  const [lastSent, setLastSent] = useState(q);
  const [selected, setSelected] = useState(category);
  const [seen, setSeen] = useState({ q, category });

  // URL changed (our own update, or back/forward): keep the inputs in step with it.
  if (seen.q !== q || seen.category !== category) {
    setSeen({ q, category });
    setSelected(category);
    if (q !== lastSent) {
      setText(q);
      setLastSent(q);
    }
  }

  const navigate = (next: Filters, mode: "push" | "replace") => {
    const url = catalogueUrl({ q: next.q ?? q, category: "category" in next ? next.category : category, rx: "rx" in next ? next.rx : rx });
    if (url === `${pathname}${window.location.search}`) return;
    if (next.q !== undefined) setLastSent(next.q);
    startNavigationProgress();
    startTransition(() => {
      if (mode === "push") router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    });
  };

  // Search as you type.
  useEffect(() => {
    const value = text.trim();
    if (value === lastSent) return;
    const timer = setTimeout(() => navigate({ q: value }, "replace"), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
    // navigate is recreated each render; the inputs below are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, lastSent]);

  const chipClass = (isActive: boolean) => cn("shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition", isActive ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50");
  const onChipClick = (slug: string | undefined) => (event: MouseEvent) => {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    setSelected(slug);
    navigate({ category: slug }, "push");
  };

  return (
    <>
      <form
        role="search"
        action="/catalogue"
        onSubmit={(event) => {
          event.preventDefault();
          navigate({ q: text.trim() }, "push");
        }}
        className="mt-6 flex max-w-3xl flex-col gap-2 sm:flex-row"
      >
        {category ? <input type="hidden" name="category" value={category} /> : null}
        <label className="relative flex-1">
          <span className="sr-only">Search medicines</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input name="q" type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder="Search by name, strength or SKU, e.g. tadalafil 20 mg" autoComplete="off" className="h-11 bg-card pl-9 pr-9" />
          {pending ? <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden="true" /> : null}
        </label>
        <label>
          <span className="sr-only">Prescription status</span>
          <select key={rx ?? "all"} name="rx" defaultValue={rx ?? ""} onChange={(event) => navigate({ rx: event.target.value || undefined }, "push")} className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm sm:w-56">
            <option value="">All products</option>
            <option value="no">Non-prescription only</option>
            <option value="yes">Prescription (Rx) only</option>
          </select>
        </label>
      </form>

      {/* No prefetch: 20 category links would each be requested again after every search. */}
      {categories.length ? (
        <nav aria-label="Categories" className="mt-6 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible">
          <Link href={catalogueUrl({ q, rx })} prefetch={false} onClick={onChipClick(undefined)} aria-current={!selected ? "page" : undefined} className={chipClass(!selected)}>All</Link>
          {categories.map((item) => (
            <Link key={item.id} href={catalogueUrl({ q, rx, category: item.slug })} prefetch={false} onClick={onChipClick(item.slug)} aria-current={selected === item.slug ? "page" : undefined} className={chipClass(selected === item.slug)}>
              {item.name} <span className={selected === item.slug ? "opacity-90" : "text-muted-foreground"}>({item.medicineCount})</span>
            </Link>
          ))}
        </nav>
      ) : null}

      <div aria-busy={pending} className="relative">
        {pending ? (
          <p role="status" className="absolute right-0 top-6 z-10 flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />Updating…
          </p>
        ) : null}
        <div className={cn("transition-opacity duration-200", pending && "pointer-events-none opacity-50")}>{children}</div>
      </div>
    </>
  );
}
