import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

export { ListToolbar } from "@/components/admin/list-toolbar";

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
