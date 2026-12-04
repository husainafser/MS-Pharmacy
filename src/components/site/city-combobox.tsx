"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type City = [name: string, region: string];

const cache = new Map<string, Promise<City[]>>();
function loadCities(country: string): Promise<City[]> {
  if (!cache.has(country)) {
    cache.set(country, fetch(`/data/cities/${country}.json`).then((response) => (response.ok ? response.json() : [])).catch(() => {
      cache.delete(country);
      return [];
    }));
  }
  return cache.get(country)!;
}

const normalize = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const MAX_SHOWN = 50;

/**
 * Searchable city list for the selected country (largest cities first), following the
 * ARIA combobox pattern. Any city can still be typed if it is not in the list.
 */
export function CityCombobox({ id, name, country, value, onChange, invalid, describedBy }: {
  id: string;
  name: string;
  country: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [cities, setCities] = useState<{ country: string; list: City[] } | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    let cancelled = false;
    loadCities(country).then((list) => !cancelled && setCities({ country, list }));
    return () => {
      cancelled = true;
    };
  }, [country]);

  const loading = cities?.country !== country;
  const matches = useMemo(() => {
    const list = cities?.country === country ? cities.list : [];
    const query = normalize(value);
    if (!query) return list.slice(0, MAX_SHOWN);
    const scored: { city: City; score: number }[] = [];
    for (const city of list) {
      const cityName = normalize(city[0]);
      const score = cityName.startsWith(query) ? 0 : cityName.split(/[\s\-']/).some((word) => word.startsWith(query)) ? 1 : cityName.includes(query) ? 2 : -1;
      if (score >= 0) scored.push({ city, score });
    }
    // Stable sort keeps the population order within each score.
    return scored.sort((a, b) => a.score - b.score).slice(0, MAX_SHOWN).map((item) => item.city);
  }, [cities, country, value]);

  const exact = matches.some(([cityName]) => normalize(cityName) === normalize(value));
  const showList = open && (matches.length > 0 || loading || (value.trim().length > 1 && !exact));

  useEffect(() => {
    if (active < 0) return;
    listRef.current?.querySelector(`#${CSS.escape(`${listId}-${active}`)}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const choose = (city: City) => {
    onChange(city[0]);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        id={id}
        name={name}
        value={value}
        onChange={(event) => { onChange(event.target.value); setOpen(true); setActive(-1); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { setOpen(false); setActive(-1); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((index) => Math.min(index + 1, matches.length - 1)); }
          else if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(index - 1, -1)); }
          else if (event.key === "Enter" && open && active >= 0 && matches[active]) { event.preventDefault(); choose(matches[active]); }
          else if (event.key === "Escape" && open) { event.preventDefault(); setOpen(false); setActive(-1); }
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        maxLength={100}
        required
        placeholder="Start typing or choose"
        className="pr-9"
      />
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => { setOpen((current) => !current); inputRef.current?.focus(); }}
        className="absolute inset-y-0 right-0 grid w-9 place-items-center text-muted-foreground"
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : <ChevronDown className="size-4" />}
      </button>
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Cities"
        hidden={!showList}
        onMouseDown={(event) => event.preventDefault()}
        className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 text-sm shadow-lg"
      >
        {matches.map((city, index) => (
          <li
            key={`${city[0]}|${city[1]}`}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onClick={() => choose(city)}
            onMouseMove={() => setActive(index)}
            className={cn("flex cursor-pointer items-baseline justify-between gap-3 rounded-sm px-2 py-1.5", index === active && "bg-accent text-accent-foreground")}
          >
            <span className="truncate">{city[0]}</span>
            {city[1] ? <span className="shrink-0 truncate text-xs text-muted-foreground">{city[1]}</span> : null}
          </li>
        ))}
        {loading ? <li role="presentation" className="px-2 py-1.5 text-muted-foreground">Loading cities…</li> : null}
        {!loading && value.trim().length > 1 && !exact ? (
          <li role="presentation" className="border-t px-2 py-1.5 text-xs text-muted-foreground">
            {matches.length ? "Not in the list? " : "No matching city. "}“{value.trim()}” will be used as typed.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
