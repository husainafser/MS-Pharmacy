import type { Metadata } from "next";
import { QuoteRequestForm } from "@/components/site/quote-request-form";
import { countryOptions } from "@/lib/countries";
import { phoneCountryOptions } from "@/lib/phone";

export const metadata: Metadata = {
  title: "Request a quotation",
  description: "Send us the medicines and quantities you need. Our team reviews every request and replies with a formal quotation.",
  alternates: { canonical: "/request-quote" }
};

export default function RequestQuotePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="max-w-2xl">
        <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">Request a quotation</h1>
        <p className="mt-3 text-muted-foreground">
          Tell us what you need and how to reach you. We review every request and reply with availability and a formal quotation. Sending a request does not create an order or any payment obligation.
        </p>
      </header>
      <div className="mt-8">
        <QuoteRequestForm countries={countryOptions} phoneCountries={phoneCountryOptions} />
      </div>
    </div>
  );
}
