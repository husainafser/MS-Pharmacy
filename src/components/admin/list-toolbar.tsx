"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { startNavigationProgress } from "@/components/navigation-progress";

type FilterOption = { value: string; label: string };
export type ToolbarFilter = { name: string; label: string; value?: string; options: FilterOption[] };

const SEARCH_DELAY_MS = 350;

/**
 * Search + filter bar for admin lists. Searches as you type and applies filters straight
 * away; state lives in the URL (shareable, back-button friendly) and resets to page 1.
 * Still a plain GET form without JavaScript.
 */
export function ListToolbar({ search = "", searchPlaceholder, filters = [], resetHref }: { search?: string; searchPlaceholder: string; filters?: ToolbarFilter[]; resetHref: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, startTransition] = useTransition();
  const [text, setText] = useState(search);
  const [lastSent, setLastSent] = useState(search);
  const [seen, setSeen] = useState(search);
  const active = Boolean(search || filters.some((filter) => filter.value));

  // URL changed elsewhere (e.g. back button or Clear): show what it says.
  if (seen !== search) {
    setSeen(search);
    if (search !== lastSent) {
      setText(search);
      setLastSent(search);
    }
  }

  const apply = (mode: "push" | "replace", q = text.trim()) => {
    const form = formRef.current;
    if (!form) return;
    const query = new URLSearchParams();
    if (q) query.set("q", q);
    for (const filter of filters) {
      const value = (form.elements.namedItem(filter.name) as HTMLSelectElement | null)?.value;
      if (value) query.set(filter.name, value);
    }
    const url = query.toString() ? `${pathname}?${query}` : pathname;
    if (url === `${pathname}${window.location.search}`) return;
    setLastSent(q);
    startNavigationProgress();
    startTransition(() => (mode === "push" ? router.push(url, { scroll: false }) : router.replace(url, { scroll: false })));
  };

  useEffect(() => {
    const value = text.trim();
    if (value === lastSent) return;
    const timer = setTimeout(() => apply("replace", value), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
    // apply reads the form at call time; only the typed text should restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, lastSent]);

  return (
    <form
      ref={formRef}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        apply("push");
      }}
      className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
    >
      <label className="relative flex-1 sm:min-w-64">
        <span className="sr-only">Search</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input name="q" type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={searchPlaceholder} autoComplete="off" className="h-10 bg-card pl-9 pr-9" />
        {pending ? <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Searching" /> : null}
      </label>
      {filters.map((filter) => (
        <label key={filter.name} className="sm:w-48">
          <span className="sr-only">{filter.label}</span>
          <select key={filter.value ?? ""} name={filter.name} defaultValue={filter.value ?? ""} onChange={() => apply("push")} className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring">
            <option value="">{filter.label}: all</option>
            {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      ))}
      {active ? <Button asChild variant="ghost" className="h-10"><Link href={resetHref}>Clear</Link></Button> : null}
    </form>
  );
}
