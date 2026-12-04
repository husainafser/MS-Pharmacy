"use client";

import Link from "next/link";
import { CheckCircle2, Loader2, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useActionState, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, SubmitButton, type FormState } from "@/components/forms/form-kit";
import { cartStore, useCart } from "@/components/site/quote-cart";
import { submitQuoteRequest } from "@/features/quote-requests/actions";
import { countryOptions } from "@/lib/countries";
import { formatMoney } from "@/lib/money";

type Product = { id: string; slug: string; productName: string; strength: string | null; packSize: string | null; manufacturer: string | null; unitPrice: string | null; currency: string | null; prescriptionRequired: boolean };
type State = FormState & { reference?: string };

const initial: State = { ok: false };

async function fetchProducts(query: string): Promise<Product[]> {
  const response = await fetch(`/api/catalogue?${query}`);
  if (!response.ok) throw new Error("lookup failed");
  return ((await response.json()) as { items: Product[] }).items;
}

export function QuoteRequestForm() {
  const [state, action] = useActionState(submitQuoteRequest, initial);
  const cart = useCart();
  const cartIds = Object.keys(cart);
  const [products, setProducts] = useState<Record<string, Product>>({});
  const [loadError, setLoadError] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);

  // Load details for basket items we haven't fetched yet; drop items no longer published.
  const missing = cartIds.filter((id) => !products[id]).sort().join(",");
  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    fetchProducts(`ids=${missing}`)
      .then((items) => {
        if (cancelled) return;
        setProducts((current) => ({ ...current, ...Object.fromEntries(items.map((item) => [item.id, item])) }));
        const found = new Set(items.map((item) => item.id));
        for (const id of missing.split(",")) if (!found.has(id)) cartStore.remove(id);
      })
      .catch(() => !cancelled && setLoadError(true));
    return () => {
      cancelled = true;
    };
  }, [missing]);

  // Debounced product search.
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) return;
    const timer = setTimeout(() => {
      setSearching(true);
      fetchProducts(`q=${encodeURIComponent(term)}`)
        .then((items) => {
          setResults(items);
          setProducts((current) => ({ ...current, ...Object.fromEntries(items.map((item) => [item.id, item])) }));
        })
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (state.ok) cartStore.clear();
  }, [state.ok]);

  const lines = useMemo(() => cartIds.map((id) => ({ id, quantity: cart[id], product: products[id] })), [cartIds, cart, products]);
  const itemsJson = JSON.stringify(lines.map((line) => ({ medicineId: line.id, quantity: line.quantity })));
  const errors = state.fieldErrors ?? {};
  const v = state.values ?? {};

  if (state.ok) {
    return (
      <Card className="border-primary/30 bg-secondary/40 text-center">
        <CardContent className="py-10">
          <CheckCircle2 className="mx-auto size-12 text-primary" aria-hidden="true" />
          <h2 className="mt-4 font-serif text-2xl font-bold" tabIndex={-1} ref={(el) => el?.focus()}>Thank you — we’ve received your request</h2>
          <p className="mt-3 text-muted-foreground">Your reference number is</p>
          <p className="mt-1 font-mono text-xl font-semibold">{state.reference}</p>
          <p className="mx-auto mt-4 max-w-md text-sm text-muted-foreground">Please keep it for your records. Our team will review your request and contact you by email or phone, usually within one business day.</p>
          <Button asChild className="mt-6"><Link href="/catalogue">Back to catalogue</Link></Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="items" value={itemsJson} />
      {/* Honeypot for bots — hidden from people and assistive tech */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>Website <input type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-serif text-xl">1. Medicines and quantities</CardTitle>
          <CardDescription>Add products from the catalogue and set the quantity (number of packs) you need.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="relative">
            <label htmlFor="product-search" className="sr-only">Search products to add</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="product-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search products to add…" className="h-11 pl-9" autoComplete="off" />
            {searching ? <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Searching" /> : null}
          </div>
          {search.trim().length >= 2 ? (
            <ul className="divide-y rounded-lg border" aria-label="Search results" aria-live="polite">
              {results.length ? results.map((product) => {
                const added = Boolean(cart[product.id]);
                return (
                  <li key={product.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{product.productName}</p>
                      <p className="truncate text-xs text-muted-foreground">{[product.strength, product.packSize, product.manufacturer].filter(Boolean).join(" · ")}</p>
                    </div>
                    <Button type="button" size="sm" variant={added ? "secondary" : "outline"} disabled={added} onClick={() => cartStore.add(product.id)}>
                      {added ? "Added" : "Add"}
                    </Button>
                  </li>
                );
              }) : !searching ? <li className="p-3 text-sm text-muted-foreground">No products match “{search.trim()}”. You can describe it in the notes below.</li> : null}
            </ul>
          ) : null}

          {lines.length ? (
            <ul className="divide-y rounded-lg border" aria-label="Selected medicines">
              {lines.map((line) => (
                <li key={line.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-medium">{line.product?.productName ?? "Loading…"}</p>
                    {line.product ? <p className="text-xs text-muted-foreground">{[line.product.strength, line.product.packSize, line.product.unitPrice ? `${formatMoney(line.product.unitPrice, line.product.currency)} indicative` : null].filter(Boolean).join(" · ")}</p> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="icon" className="size-9" aria-label={`Decrease quantity of ${line.product?.productName ?? "item"}`} onClick={() => cartStore.set(line.id, line.quantity - 1)} disabled={line.quantity <= 1}>
                      <Minus className="size-4" aria-hidden="true" />
                    </Button>
                    <label className="sr-only" htmlFor={`qty-${line.id}`}>Quantity of {line.product?.productName ?? "item"}</label>
                    <Input id={`qty-${line.id}`} inputMode="numeric" value={line.quantity} onChange={(event) => { const n = Number(event.target.value.replace(/\D/g, "")); if (n > 0) cartStore.set(line.id, n); }} className="h-9 w-20 text-center" />
                    <Button type="button" variant="outline" size="icon" className="size-9" aria-label={`Increase quantity of ${line.product?.productName ?? "item"}`} onClick={() => cartStore.set(line.id, line.quantity + 1)}>
                      <Plus className="size-4" aria-hidden="true" />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="size-9 text-destructive" aria-label={`Remove ${line.product?.productName ?? "item"}`} onClick={() => cartStore.remove(line.id)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
              No medicines added yet. Search above or <Link href="/catalogue" className="font-medium text-primary underline">browse the catalogue</Link>.
            </p>
          )}
          {loadError ? <p className="text-sm text-destructive">We couldn’t load some product details. Refresh the page to try again.</p> : null}
          {errors.items ? <p className="text-sm font-medium text-destructive" role="alert">{errors.items[0]}</p> : null}
        </CardContent>
      </Card>

      {/* key: remount with the submitted values after a failed submission, so nothing typed is lost */}
      <Card key={state.at ?? "initial"}>
        <CardHeader>
          <CardTitle className="font-serif text-xl">2. Your details</CardTitle>
          <CardDescription>We use these only to respond to this request.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="fullName" required error={errors.fullName}>{(p) => <Input {...p} defaultValue={v.fullName} autoComplete="name" maxLength={160} />}</Field>
          <Field label="Company / pharmacy / hospital" name="companyName" error={errors.companyName}>{(p) => <Input {...p} defaultValue={v.companyName} autoComplete="organization" maxLength={220} />}</Field>
          <Field label="Email" name="email" required error={errors.email}>{(p) => <Input {...p} type="email" defaultValue={v.email} autoComplete="email" maxLength={320} />}</Field>
          <Field label="Phone (with country code)" name="phone" required error={errors.phone} hint="WhatsApp number preferred, e.g. +91 98765 43210">{(p) => <Input {...p} type="tel" defaultValue={v.phone} autoComplete="tel" maxLength={25} />}</Field>
          <Field label="Country" name="country" required error={errors.country}>
            {(p) => (
              <select {...p} defaultValue={v.country ?? "IN"} autoComplete="country" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs aria-invalid:border-destructive">
                {countryOptions.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="City" name="city" required error={errors.city}>{(p) => <Input {...p} defaultValue={v.city} autoComplete="address-level2" maxLength={100} />}</Field>
          <Field label="Address" name="address" error={errors.address} className="sm:col-span-2">{(p) => <Input {...p} defaultValue={v.address} autoComplete="street-address" maxLength={500} />}</Field>
          <Field label="Postal code" name="postalCode" error={errors.postalCode}>{(p) => <Input {...p} defaultValue={v.postalCode} autoComplete="postal-code" maxLength={20} />}</Field>
          <Field label="GSTIN / VAT / tax ID" name="taxId" error={errors.taxId}>{(p) => <Input {...p} defaultValue={v.taxId} maxLength={30} />}</Field>
          <Field label="Notes" name="notes" error={errors.notes} className="sm:col-span-2" hint="Delivery timelines, products not listed, or other requirements. Please do not include patient information.">
            {(p) => <Textarea {...p} defaultValue={v.notes} rows={4} maxLength={2000} />}
          </Field>
          <div className="sm:col-span-2">
            <div className="flex items-start gap-3">
              <Checkbox id="consent" name="consent" defaultChecked={v.consent === "on"} aria-invalid={errors.consent ? true : undefined} aria-describedby={errors.consent ? "consent-error" : undefined} className="mt-0.5" />
              <label htmlFor="consent" className="text-sm leading-6">
                I agree that MS Pharma Impex may use these details to respond to my request, as described in the <Link href="/legal/privacy" className="font-medium text-primary underline" target="_blank">privacy notice</Link>.
              </label>
            </div>
            {errors.consent ? <p id="consent-error" className="mt-1 text-xs font-medium text-destructive">{errors.consent[0]}</p> : null}
          </div>
        </CardContent>
      </Card>

      <FormError state={state} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">Prices shown are indicative. Your quotation confirms final prices, taxes and availability.</p>
        <SubmitButton size="lg" pendingText="Sending request…" disabled={!lines.length}>Send quote request</SubmitButton>
      </div>
    </form>
  );
}
