import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ProductImage } from "@/components/site/product-image";
import { AddToQuoteButton } from "@/components/site/quote-cart";
import type { CatalogueMedicine } from "@/features/catalogue/queries";
import { productImagePath } from "@/features/catalogue/image-files";
import { formatMoney } from "@/lib/money";

export function MedicineCard({ medicine, headingLevel = "h2" }: { medicine: CatalogueMedicine; headingLevel?: "h2" | "h3" }) {
  const Heading = headingLevel;
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition hover:border-primary/40 hover:shadow-md">
      <div className="relative">
        <ProductImage src={medicine.photoId ? productImagePath(medicine.photoId, "thumb") : medicine.imageUrl} photo={Boolean(medicine.photoId)} alt="" className="aspect-[16/10] border-b" />
        <div className="absolute right-3 top-3 flex flex-wrap justify-end gap-1.5">
          {medicine.dosageForm ? <Badge variant="secondary" className="border-border bg-white/95">{medicine.dosageForm}</Badge> : null}
          {medicine.prescriptionRequired ? <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">Rx</Badge> : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-medium text-primary">{medicine.category ?? "Uncategorised"}</p>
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
            <p className="text-lg font-semibold text-foreground">{medicine.unitPrice ? formatMoney(medicine.unitPrice, medicine.currency) : "Price on request"}</p>
          </div>
          <AddToQuoteButton medicineId={medicine.id} productName={medicine.productName} size="sm" className="relative z-10" />
        </div>
      </div>
    </article>
  );
}
