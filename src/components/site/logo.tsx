import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", inverted = false, className }: { href?: string; inverted?: boolean; className?: string }) {
  return (
    <Link href={href} className={cn("flex items-center gap-2.5 rounded-md", className)}>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground" aria-hidden="true">
        {/* Simple cross mark — no third-party or regulated symbols */}
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span className="leading-tight">
        <span className={cn("block font-serif text-lg font-bold tracking-tight", inverted ? "text-white" : "text-foreground")}>MS Pharma Impex</span>
        <span className={cn("hidden text-[10px] font-semibold uppercase tracking-[0.16em] sm:block", inverted ? "text-teal-200" : "text-primary")}>Pharmaceutical supply</span>
      </span>
    </Link>
  );
}
