import Link from "next/link";
import { Pill } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AddToQuoteButton } from "@/components/site/quote-cart";
import type { CatalogueMedicine } from "@/features/catalogue/queries";
import { formatInr } from "@/lib/money";

export function MedicineCard({ medicine, headingLevel = "h2" }: { medicine: CatalogueMedicine; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <article className="group relative flex h-full flex-col rounded-xl border bg-card p-5 shadow-xs transition hover:border-primary/40 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary text-primary" aria-hidden="true">
          <Pill className="size-5" />
        </span>
        <div className="flex flex-wrap justify-end gap-1.5">
          {medicine.dosageForm ? <Badge variant="secondary">{medicine.dosageForm}</Badge> : null}
          {medicine.prescriptionRequired ? <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">Rx</Badge> : null}
        </div>
      </div>
      <p className="mt-4 text-xs font-medium text-primary">{medicine.category ?? "Uncategorised"}</p>
      <Heading className="mt-1 font-serif text-lg font-semibold leading-snug">
        {/* Stretched link: the whole card is clickable, the button stays separately focusable */}
        <Link href={`/catalogue/${medicine.slug}`} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
          {medicine.productName}
        </Link>
      </Heading>
      {medicine.genericName ? <p className="mt-1 text-sm text-muted-foreground">{medicine.genericName}</p> : null}
      <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Strength</dt>
          <dd className="font-medium">{medicine.strength ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Pack</dt>
          <dd className="font-medium">{medicine.packSize ?? "—"}</dd>
        </div>
      </dl>
      <div className="mt-auto flex flex-col gap-3 pt-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Indicative price</p>
          <p className="text-lg font-semibold text-foreground">{medicine.unitPrice ? formatInr(medicine.unitPrice) : "On request"}</p>
        </div>
        <AddToQuoteButton medicineId={medicine.id} productName={medicine.productName} size="sm" className="relative z-10" />
      </div>
    </article>
  );
}
