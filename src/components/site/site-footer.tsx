import Link from "next/link";
import { Logo } from "@/components/site/logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-brand-ink text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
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
            <li><Link href="/admin/login" className="hover:text-white hover:underline" rel="nofollow">Staff sign in</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-slate-400">© {new Date().getFullYear()} MS Pharma Impex. All rights reserved.
        <span className="mt-1 block">City names: <a href="https://www.geonames.org/" className="underline hover:text-slate-200" rel="noopener noreferrer" target="_blank">GeoNames</a> (CC BY 4.0)</span>
      </div>
    </footer>
  );
}
