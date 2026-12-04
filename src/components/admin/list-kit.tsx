import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p> : null}
        <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

type FilterOption = { value: string; label: string };

/**
 * Search + filter bar. A plain GET form: works without JavaScript, keeps state
 * in the URL (shareable, back-button friendly) and resets to page 1.
 */
export function ListToolbar({ search, searchPlaceholder, filters = [], resetHref }: { search?: string; searchPlaceholder: string; filters?: { name: string; label: string; value?: string; options: FilterOption[] }[]; resetHref: string }) {
  const active = Boolean(search || filters.some((filter) => filter.value));
  return (
    <form role="search" className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <label className="relative flex-1 sm:min-w-64">
        <span className="sr-only">Search</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input name="q" defaultValue={search} placeholder={searchPlaceholder} className="h-10 bg-card pl-9" />
      </label>
      {filters.map((filter) => (
        <label key={filter.name} className="sm:w-48">
          <span className="sr-only">{filter.label}</span>
          <select name={filter.name} defaultValue={filter.value ?? ""} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring">
            <option value="">{filter.label}: all</option>
            {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ))}
      <div className="flex gap-2">
        <Button type="submit" variant="secondary" className="h-10">Apply</Button>
        {active ? <Button asChild variant="ghost" className="h-10"><Link href={resetHref}>Clear</Link></Button> : null}
      </div>
    </form>
  );
}

/** "products" → "product", "entries" → "entry". */
const singular = (noun: string) => noun.replace(/ies$/, "y").replace(/s$/, "");

export function Pagination({ page, pageCount, total, basePath, params, noun = "results" }: { page: number; pageCount: number; total: number; basePath: string; params: Record<string, string | undefined>; noun?: string }) {
  const href = (target: number) => {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
    if (target > 1) query.set("page", String(target));
    const qs = query.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <nav aria-label="Pagination" className="mt-4 flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
      <p>{total.toLocaleString("en-US")} {total === 1 ? singular(noun) : noun}{pageCount > 1 ? ` · page ${page} of ${pageCount}` : ""}</p>
      {pageCount > 1 ? (
        <div className="flex gap-2">
          {page > 1 ? <Button asChild variant="outline" size="sm"><Link href={href(page - 1)} rel="prev"><ChevronLeft className="size-4" aria-hidden="true" />Previous</Link></Button> : <Button variant="outline" size="sm" disabled><ChevronLeft className="size-4" aria-hidden="true" />Previous</Button>}
          {page < pageCount ? <Button asChild variant="outline" size="sm"><Link href={href(page + 1)} rel="next">Next<ChevronRight className="size-4" aria-hidden="true" /></Link></Button> : <Button variant="outline" size="sm" disabled>Next<ChevronRight className="size-4" aria-hidden="true" /></Button>}
        </div>
      ) : null}
    </nav>
  );
}

const tones: Record<string, string> = {
  // quote requests
  submitted: "bg-sky-50 text-sky-800 ring-sky-200",
  under_review: "bg-amber-50 text-amber-900 ring-amber-200",
  converted: "bg-teal-50 text-teal-800 ring-teal-200",
  closed: "bg-slate-100 text-slate-700 ring-slate-200",
  // quotations
  draft: "bg-slate-100 text-slate-700 ring-slate-200",
  sent: "bg-sky-50 text-sky-800 ring-sky-200",
  accepted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  rejected: "bg-red-50 text-red-800 ring-red-200",
  expired: "bg-orange-50 text-orange-900 ring-orange-200",
  cancelled: "bg-slate-100 text-slate-600 ring-slate-200",
  // medicines / imports / misc
  published: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  archived: "bg-slate-100 text-slate-600 ring-slate-200",
  validated: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  has_errors: "bg-red-50 text-red-800 ring-red-200",
  committed: "bg-teal-50 text-teal-800 ring-teal-200",
  discarded: "bg-slate-100 text-slate-600 ring-slate-200",
  active: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  inactive: "bg-slate-100 text-slate-600 ring-slate-200"
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge variant="outline" className={cn("border-0 font-medium ring-1 ring-inset", tones[status] ?? "bg-slate-100 text-slate-700 ring-slate-200")}>{label ?? humanize(status)}</Badge>;
}

export function EmptyState({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed bg-card px-6 py-12 text-center">
      <p className="font-serif text-xl font-semibold">{title}</p>
      {description ? <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

/** Responsive table container: horizontal scroll inside the card, never the page. */
export function TableCard({ children }: { children: ReactNode }) {
  return <div className="mt-4 overflow-hidden rounded-xl border bg-card shadow-xs"><div className="overflow-x-auto">{children}</div></div>;
}
