import type { MetadataRoute } from "next";
import { listPublishedSlugs } from "@/features/catalogue/queries";
import { siteUrl } from "@/lib/env";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const staticPages = ["", "/catalogue", "/request-quote", "/about", "/contact", "/legal/privacy", "/legal/terms"].map((path) => ({
    url: `${base}${path}`,
    changeFrequency: path === "/catalogue" ? ("daily" as const) : ("monthly" as const),
    priority: path === "" ? 1 : path === "/catalogue" ? 0.9 : 0.5
  }));
  const medicines = (await listPublishedSlugs()).map((medicine) => ({ url: `${base}/catalogue/${medicine.slug}`, lastModified: medicine.updatedAt, changeFrequency: "weekly" as const, priority: 0.7 }));
  return [...staticPages, ...medicines];
}
