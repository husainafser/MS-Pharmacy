import Image from "next/image";
import { Pill } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Product picture with a neutral fallback. `unoptimized` serves the file as-is: uploaded
 * photos are already resized (with a separate thumbnail) and illustrations are SVG.
 * Photos use `contain` on white so packs are never cropped; illustrations fill the frame.
 */
export function ProductImage({ src, alt, className, priority, photo = false, sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" }: { src: string | null; alt: string; className?: string; priority?: boolean; photo?: boolean; sizes?: string }) {
  return (
    <div className={cn("relative aspect-[4/3] overflow-hidden", photo ? "bg-white" : "bg-secondary", className)}>
      {src ? (
        <Image src={src} alt={alt} fill unoptimized priority={priority} sizes={sizes} className={photo ? "object-contain p-[4%]" : "object-cover"} />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-primary" aria-hidden="true"><Pill className="size-10" /></span>
      )}
    </div>
  );
}
