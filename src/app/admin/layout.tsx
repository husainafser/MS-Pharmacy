import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Staff workspace", template: "%s · Staff | MS Pharma Impex" },
  robots: { index: false, follow: false, nocache: true }
};

export default function AdminRootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
