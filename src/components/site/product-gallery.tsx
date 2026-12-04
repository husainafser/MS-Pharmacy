"use client";

import { useState } from "react";
import { ProductImage } from "@/components/site/product-image";
import { productImagePath } from "@/features/catalogue/image-files";
import { cn } from "@/lib/utils";

/** Main photo with selectable thumbnails; falls back to the placeholder illustration. */
export function ProductGallery({ photoIds, fallbackSrc, alt }: { photoIds: string[]; fallbackSrc: string | null; alt: string }) {
  const [selected, setSelected] = useState(0);
  if (!photoIds.length) return <ProductImage src={fallbackSrc} alt={alt} priority sizes="(min-width: 768px) 600px, 100vw" className="rounded-xl border" />;
  const current = photoIds[Math.min(selected, photoIds.length - 1)];
  return (
    <div className="grid gap-3">
      <ProductImage key={current} src={productImagePath(current)} alt={photoIds.length > 1 ? `${alt} — photo ${selected + 1} of ${photoIds.length}` : alt} photo priority sizes="(min-width: 768px) 600px, 100vw" className="rounded-xl border" />
      {photoIds.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto pb-1" aria-label="More photos">
          {photoIds.map((id, index) => (
            <li key={id} className="shrink-0">
              <button
                type="button"
                onClick={() => setSelected(index)}
                aria-label={`Show photo ${index + 1}`}
                aria-pressed={index === selected}
                className={cn("block w-20 overflow-hidden rounded-md border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-24", index === selected ? "border-primary" : "border-transparent opacity-75 hover:opacity-100")}
              >
                <ProductImage src={productImagePath(id, "thumb")} alt="" photo sizes="96px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
