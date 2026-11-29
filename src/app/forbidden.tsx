import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Access denied", robots: { index: false } };

export default function Forbidden() {
  return (
    <main id="main" className="grid min-h-[70dvh] place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <ShieldX className="mx-auto size-10 text-destructive" aria-hidden="true" />
        <p className="mt-4 text-sm font-semibold uppercase tracking-[0.14em] text-primary">Error 403</p>
        <h1 className="mt-2 font-serif text-3xl font-bold">You don’t have access to this page</h1>
        <p className="mt-3 text-muted-foreground">Your role doesn’t include this area. Ask a super admin if you need access.</p>
        <Button asChild className="mt-6"><Link href="/admin">Back to dashboard</Link></Button>
      </div>
    </main>
  );
}
