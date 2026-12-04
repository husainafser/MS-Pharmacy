import Image from "next/image";
import { Pill } from "lucide-react";
import { productImagePath } from "@/features/catalogue/image-files";
import { cn } from "@/lib/utils";

/** Small square product picture for lists (uploaded photo, else placeholder, else icon). */
export function ProductThumb({ photoId, imageUrl, className }: { photoId: string | null; imageUrl: string | null; className?: string }) {
  const src = photoId ? productImagePath(photoId, "thumb") : imageUrl;
  return (
    <span className={cn("relative block size-10 shrink-0 overflow-hidden rounded-md border", photoId ? "bg-white" : "bg-secondary", className)} aria-hidden="true">
      {src ? <Image src={src} alt="" fill unoptimized sizes="48px" className={photoId ? "object-contain p-0.5" : "object-cover"} /> : <Pill className="absolute inset-0 m-auto size-4 text-primary" />}
    </span>
  );
}
