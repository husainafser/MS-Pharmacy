"use client";

import Link from "next/link";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // No-op unless Sentry is configured; the digest links the error to server logs.
    Sentry.captureException(error);
  }, [error]);

  return (
    <main id="main" className="grid min-h-[70dvh] place-items-center px-4 py-16">
      <div className="max-w-md text-center">
        <TriangleAlert className="mx-auto size-10 text-warning" aria-hidden="true" />
        <p className="mt-4 text-sm font-semibold uppercase tracking-[0.14em] text-primary">Error 500</p>
        <h1 className="mt-2 font-serif text-3xl font-bold">Something went wrong</h1>
        <p className="mt-3 text-muted-foreground">Please try again. If it keeps happening, contact us and quote the reference below.</p>
        {error.digest ? <p className="mt-2 font-mono text-xs text-muted-foreground">Reference: {error.digest}</p> : null}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={reset}>Try again</Button>
          <Button asChild variant="outline"><Link href="/">Go to home page</Link></Button>
        </div>
      </div>
    </main>
  );
}
