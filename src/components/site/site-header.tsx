import Link from "next/link";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CartLink } from "@/components/site/quote-cart";
import { MobileNav } from "@/components/site/mobile-nav";
import { Logo } from "@/components/site/logo";

export const siteLinks = [
  { label: "Catalogue", href: "/catalogue" },
  { label: "Request a quote", href: "/request-quote" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" }
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {siteLinks.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-md px-3 py-2 text-sm font-medium text-foreground/80 transition hover:bg-muted hover:text-foreground">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <CartLink />
          <Button asChild className="hidden sm:inline-flex">
            <Link href="/request-quote"><FileText className="size-4" aria-hidden="true" />Request a quote</Link>
          </Button>
          <MobileNav links={siteLinks} />
        </div>
      </div>
    </header>
  );
}
