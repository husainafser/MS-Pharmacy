"use client";

import Link from "next/link";
import { Check, ShoppingBasket } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Quote basket kept in localStorage: { medicineId: quantity }. Only IDs and quantities — never prices. */
const KEY = "msp_quote_cart_v2";
const EVENT = "msp-cart-updated";
const MAX_ITEMS = 50;

function read(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [id, qty] of Object.entries(parsed)) {
      if (/^[0-9a-f-]{36}$/i.test(id) && Number.isInteger(qty) && (qty as number) > 0) out[id] = Math.min(qty as number, 1_000_000);
    }
    return out;
  } catch {
    return {};
  }
}

function write(cart: Record<string, number>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cart));
  } catch {
    // storage full or blocked (private mode) — the cart simply won't persist
  }
  window.dispatchEvent(new Event(EVENT));
}

export const cartStore = {
  get: read,
  set(id: string, quantity: number) {
    const cart = read();
    if (quantity <= 0) delete cart[id];
    else if (cart[id] || Object.keys(cart).length < MAX_ITEMS) cart[id] = Math.min(Math.floor(quantity), 1_000_000);
    write(cart);
  },
  add(id: string) {
    const cart = read();
    if (!cart[id]) this.set(id, 1);
  },
  remove(id: string) {
    this.set(id, 0);
  },
  clear() {
    write({});
  }
};

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => event.key === KEY && callback();
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot() {
  try {
    return localStorage.getItem(KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

/** Subscribe to the cart; returns {} during server render. */
export function useCart(): Record<string, number> {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "{}");
  // Parsing the raw string keeps the snapshot stable between renders.
  return raw === "{}" ? {} : read();
}

export function AddToQuoteButton({ medicineId, productName, className, size = "default" }: { medicineId: string; productName: string; className?: string; size?: "default" | "sm" | "lg" }) {
  const cart = useCart();
  const inCart = Boolean(cart[medicineId]);
  return (
    <Button
      type="button"
      size={size}
      variant={inCart ? "secondary" : "default"}
      aria-pressed={inCart}
      aria-label={inCart ? `Added to quote: ${productName}` : `Add to quote: ${productName}`}
      onClick={() => (inCart ? cartStore.remove(medicineId) : cartStore.add(medicineId))}
      className={cn("w-full sm:w-auto", className)}
    >
      {inCart ? <Check className="size-4" aria-hidden="true" /> : <ShoppingBasket className="size-4" aria-hidden="true" />}
      {inCart ? "Added to quote" : "Add to quote"}
    </Button>
  );
}

export function CartLink({ className }: { className?: string }) {
  const count = Object.keys(useCart()).length;
  return (
    <Link href="/request-quote" className={cn("relative inline-grid size-10 place-items-center rounded-md text-foreground/80 transition hover:bg-muted hover:text-foreground", className)} aria-label={`Quote request basket, ${count} ${count === 1 ? "item" : "items"}`}>
      <ShoppingBasket className="size-5" aria-hidden="true" />
      {count > 0 ? <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold leading-5 text-primary-foreground" aria-hidden="true">{count}</span> : null}
    </Link>
  );
}

/** Floating "review request" button on catalogue pages (mobile-friendly). */
export function CartFloatingBar() {
  const count = Object.keys(useCart()).length;
  if (!count) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <Button asChild size="lg" className="pointer-events-auto shadow-lg">
        <Link href="/request-quote"><ShoppingBasket className="size-5" aria-hidden="true" />Review quote request ({count})</Link>
      </Button>
    </div>
  );
}
