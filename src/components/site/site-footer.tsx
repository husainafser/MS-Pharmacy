import Link from "next/link";
import { Mail, MessageCircle, Phone, Send, User } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { getPublicBusinessSettings } from "@/features/admin/queries";
import { contactDetails } from "@/lib/contact";

export async function SiteFooter() {
  const contact = contactDetails(await getPublicBusinessSettings());
  return (
    <footer className="mt-16 bg-brand-ink text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr] lg:px-8">
        <div>
          <Logo inverted />
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">Pharmaceutical catalogue and quotation requests for business buyers.</p>
          <p className="mt-4 max-w-sm text-xs leading-5 text-slate-400">Product information supports commercial enquiries only and is not medical advice. Prescription medicines are supplied only where the buyer holds the required licences.</p>
        </div>
        <nav aria-label="Footer">
          <p className="text-sm font-semibold text-white">Explore</p>
          <ul className="mt-3 grid gap-2 text-sm">
            {[["Catalogue", "/catalogue"], ["Request a quote", "/request-quote"], ["About", "/about"], ["Contact", "/contact"]].map(([label, href]) => (
              <li key={href}><Link href={href} className="hover:text-white hover:underline">{label}</Link></li>
            ))}
          </ul>
        </nav>
        <div>
          <p className="text-sm font-semibold text-white">Legal</p>
          <ul className="mt-3 grid gap-2 text-sm">
            <li><Link href="/legal/privacy" className="hover:text-white hover:underline">Privacy notice</Link></li>
            <li><Link href="/legal/terms" className="hover:text-white hover:underline">Quotation terms</Link></li>
          </ul>
        </div>
        {contact.any ? (
          <div>
            <p className="text-sm font-semibold text-white">Contact</p>
            <ul className="mt-3 grid gap-2 text-sm">
              {contact.name ? <li className="flex items-center gap-2"><User className="size-4 shrink-0 text-teal-300" aria-hidden="true" />{contact.name}</li> : null}
              {contact.phones.map((phone) => (
                <li key={phone.href}><a href={phone.href} className="flex items-center gap-2 tabular-nums hover:text-white hover:underline"><Phone className="size-4 shrink-0 text-teal-300" aria-hidden="true" />{phone.label}</a></li>
              ))}
              {contact.whatsappHref ? <li><a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-white hover:underline"><MessageCircle className="size-4 shrink-0 text-teal-300" aria-hidden="true" />WhatsApp</a></li> : null}
              {contact.telegram ? <li><a href={contact.telegram.href} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-white hover:underline"><Send className="size-4 shrink-0 text-teal-300" aria-hidden="true" />Telegram {contact.telegram.label}</a></li> : null}
              {contact.email ? <li><a href={`mailto:${contact.email}`} className="flex items-center gap-2 break-all hover:text-white hover:underline"><Mail className="size-4 shrink-0 text-teal-300" aria-hidden="true" />{contact.email}</a></li> : null}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} MS Pharma Impex. All rights reserved.</div>
    </footer>
  );
}
