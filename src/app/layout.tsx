import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import { Suspense } from "react";
import { NavigationProgress } from "@/components/navigation-progress";
import { Toaster } from "@/components/ui/sonner";
import { siteUrl } from "@/lib/env";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-source-serif", display: "swap", weight: ["600", "700"] });

const indexingAllowed = process.env.ALLOW_INDEXING === "true";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "MS Pharma Impex — Pharmaceutical supply & quotations", template: "%s | MS Pharma Impex" },
  description: "Browse the MS Pharma Impex medicine catalogue and request a quotation. Our team reviews every request and replies with a formal quotation.",
  applicationName: "MS Pharma Impex",
  openGraph: { type: "website", siteName: "MS Pharma Impex", locale: "en_IN" },
  robots: indexingAllowed ? { index: true, follow: true } : { index: false, follow: false },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${serif.variable}`} data-scroll-behavior="smooth">
      <body className="min-h-dvh font-sans">
        {/* Suspense: reading the URL must not stop static pages from being prerendered. */}
        <Suspense fallback={null}><NavigationProgress /></Suspense>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
          Skip to main content
        </a>
        {children}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
