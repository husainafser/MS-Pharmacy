import type { Metadata } from "next";
import { notFound } from "next/navigation";

// TODO(legal): both documents are working drafts written to match how the site
// actually handles data. They MUST be reviewed by a qualified lawyer (India DPDP
// Act 2023, and the laws of countries you accept requests from) before launch.
const documents = {
  privacy: {
    title: "Privacy notice",
    intro: "This notice explains what personal information we collect through this website when you request a quotation, and how we use it.",
    sections: [
      ["What we collect", "Your name, company, email address, phone number, country, city, and optionally your address, postal code and tax ID; the products and quantities you request; any notes you add; and the date of your request. We store a one-way hash of your IP address to prevent abuse. We do not ask for, and you should not send, patient or prescription information."],
      ["Why we use it", "To review your request, prepare and send a quotation, contact you about it, keep business and tax records, and protect the website from misuse."],
      ["Who processes it", "Your information is stored in our database hosting provider and website hosting provider. When you submit a request, our team is notified by email (through an email delivery provider) and by WhatsApp (through a messaging service that receives only the request reference, your name, company and country). TODO: list the named providers and their locations once confirmed."],
      ["How long we keep it", "TODO: set retention periods (for example, requests that do not lead to business deleted after a set number of months; commercial records kept as required by tax law)."],
      ["Your choices", "You can ask us to access, correct or delete your information by contacting us using the details on the Contact page. TODO: name a contact person or grievance officer."],
      ["Data sources", "The city suggestions in the quotation form use place names from GeoNames (geonames.org), licensed under Creative Commons Attribution 4.0."]
    ]
  },
  terms: {
    title: "Quotation terms",
    intro: "These terms explain what a quotation request and a quotation mean.",
    sections: [
      ["A request is not an order", "Submitting a request does not create an order, reserve stock or create any obligation to pay."],
      ["Prices on the website", "Prices shown in the catalogue are indicative. The price, taxes, validity and availability that apply are those stated in the quotation we issue."],
      ["Validity", "Each quotation states its validity date. After that date the quotation may be revised or withdrawn."],
      ["Licensing and regulation", "Prescription and other regulated medicines are supplied only to buyers who hold the licences required where they operate. You are responsible for confirming that you may lawfully buy, import and distribute the products you request."],
      ["Medical information", "Product information is provided for commercial purposes only and is not medical advice."]
    ]
  }
} as const;

type Props = { params: Promise<{ document: string }> };

export function generateStaticParams() {
  return Object.keys(documents).map((document) => ({ document }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = documents[(await params).document as keyof typeof documents];
  return doc ? { title: doc.title, alternates: { canonical: `/legal/${(await params).document}` } } : { title: "Not found" };
}

export default async function LegalPage({ params }: Props) {
  const doc = documents[(await params).document as keyof typeof documents];
  if (!doc) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">{doc.title}</h1>
      <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Draft under legal review.</p>
      <p className="mt-6 text-lg leading-8 text-muted-foreground">{doc.intro}</p>
      <div className="mt-8 grid gap-8">
        {doc.sections.map(([title, text]) => (
          <section key={title}>
            <h2 className="font-serif text-xl font-semibold">{title}</h2>
            <p className="mt-2 leading-7 text-muted-foreground">{text}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
