import { BadgeCheck, ExternalLink, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The TrustSEAL was issued to this legal entity. It is fixed here (not read from Settings)
 * so the claim always names the business that was actually verified.
 */
const VERIFIED_ENTITY = "Royal Falcon Exports";
/** Redacted copy of the IndiaMART TrustSEAL profile card (PAN and bank details removed). */
const PROOF_IMAGE = "/verification/indiamart-trustseal.jpg";
const VERIFIED_ITEMS = ["Business name", "GSTIN", "PAN", "Mobile", "Email", "Bank account"];

/**
 * "Verified business" panel: the brand is operated by the legal entity that holds an
 * IndiaMART TrustSEAL. The proof opens in a new tab so buyers can see it for themselves.
 */
export function VerifiedBusiness({ brandName, gstin, className }: { brandName: string; gstin: string | null; className?: string }) {
  return (
    <section aria-labelledby="verified-heading" className={cn("rounded-xl border border-primary/25 bg-secondary/40 p-6", className)}>
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground" aria-hidden="true"><BadgeCheck className="size-5" /></span>
        <div className="min-w-0">
          <h2 id="verified-heading" className="font-serif text-xl font-semibold">Verified business</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {brandName} is a brand of <strong className="font-semibold text-foreground">{VERIFIED_ENTITY}</strong>, a TrustSEAL-verified seller on IndiaMART.
          </p>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3" aria-label="Details verified by IndiaMART">
        {VERIFIED_ITEMS.map((item) => (
          <li key={item} className="flex items-center gap-1.5"><BadgeCheck className="size-4 shrink-0 text-primary" aria-hidden="true" />{item}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1"><Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" /><span className="font-medium text-foreground">4.4</span> buyer rating (13 reviews)</span>
        {gstin ? <span>GSTIN <span className="font-mono text-foreground">{gstin}</span></span> : null}
      </div>
      <Button asChild variant="outline" size="sm" className="mt-5 bg-background">
        <a href={PROOF_IMAGE} target="_blank" rel="noopener">
          View IndiaMART TrustSEAL verification <ExternalLink className="size-4" aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </Button>
    </section>
  );
}
