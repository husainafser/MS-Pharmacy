/**
 * Loads the owner's product spreadsheet into the catalogue.
 *
 *   npm run products:import -- --dry-run                  # show what would be added, change nothing
 *   npm run products:import                               # reads "Product List.xlsx"
 *   npm run products:import -- "path/to/other.xlsx"
 *
 * Expected columns: Sr no | Product Name | Pack size | Prices $  (prices in US dollars).
 * Rows under the same serial number form one product family and get SKUs MSP-<sr no>-<n>.
 *
 * Safe to re-run: products whose SKU already exists are left untouched, so edits made in
 * Admin → Catalogue are never overwritten. Everything is added in one transaction.
 * Products are published straight away; those without a price show "Price on request".
 */
import fs from "node:fs";
import path from "node:path";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as XLSX from "xlsx";
import * as schema from "../../src/db/schema";
import { slugify } from "../../src/features/catalogue/schema";
import { parseProductList, type ParsedProduct } from "./product-list";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const filePath = path.resolve(args.find((arg) => !arg.startsWith("--")) ?? "Product List.xlsx");

function readRows(file: string): unknown[][] {
  if (!fs.existsSync(file)) throw new Error(`File not found: ${file}`);
  const book = XLSX.read(fs.readFileSync(file), { type: "buffer" });
  const sheet = book.Sheets[book.SheetNames[0]];
  return XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: true });
}

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));
}

async function main() {
  const { products, skipped } = parseProductList(readRows(filePath));
  const priced = products.filter((product) => product.unitPrice).length;
  const byCategory = new Map<string, number>();
  for (const product of products) byCategory.set(product.category, (byCategory.get(product.category) ?? 0) + 1);

  console.log(`${path.basename(filePath)}: ${products.length} products (${priced} with a USD price, ${products.length - priced} "price on request").`);
  console.table([...byCategory].sort(([a], [b]) => a.localeCompare(b)).map(([category, count]) => ({ category, products: count })));
  for (const row of skipped) console.warn(`Row ${row.rowNumber}: ${row.reason} — ${JSON.stringify(row.values)}`);

  if (dryRun) {
    console.table(products.map((p) => ({ sku: p.sku, name: p.productName.slice(0, 48), form: p.dosageForm, category: p.category, price: p.unitPrice ?? "on request" })));
    console.log("Dry run — nothing was written.");
    return;
  }

  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (add it to .env).");
  const client = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
  const db = drizzle(client, { schema });
  try {
    const summary = await db.transaction(async (tx) => {
      // Categories: reuse any that already exist (matched by slug), create the rest.
      const categoryIds = new Map((await tx.select({ id: schema.categories.id, slug: schema.categories.slug }).from(schema.categories)).map((c) => [c.slug, c.id]));
      let categoriesCreated = 0;
      for (const name of byCategory.keys()) {
        const slug = slugify(name);
        if (categoryIds.has(slug)) continue;
        const [created] = await tx.insert(schema.categories).values({ name, slug }).returning({ id: schema.categories.id });
        categoryIds.set(slug, created.id);
        categoriesCreated++;
      }

      const existingSkus = new Set((await tx.select({ sku: schema.medicines.sku }).from(schema.medicines).where(inArray(schema.medicines.sku, products.map((p) => p.sku)))).map((m) => m.sku));
      const usedSlugs = new Set((await tx.select({ slug: schema.medicines.slug }).from(schema.medicines)).map((m) => m.slug));
      const toCreate = products.filter((product) => !existingSkus.has(product.sku));

      const slugFor = (product: ParsedProduct) => {
        const base = slugify(product.productName) || slugify(product.sku);
        let slug = base;
        for (let n = 2; usedSlugs.has(slug); n++) slug = `${base}-${n}`.slice(0, 180);
        usedSlugs.add(slug);
        return slug;
      };

      let pricesCreated = 0;
      for (const batch of chunk(toCreate, 100)) {
        const inserted = await tx.insert(schema.medicines).values(batch.map((product) => ({
          sku: product.sku,
          slug: slugFor(product),
          productName: product.productName,
          strength: product.strength,
          dosageForm: product.dosageForm,
          packSize: product.packSize,
          imageUrl: product.imageUrl,
          prescriptionRequired: product.prescriptionRequired,
          status: "published" as const,
          categoryId: categoryIds.get(slugify(product.category)) ?? null
        }))).returning({ id: schema.medicines.id, sku: schema.medicines.sku });

        const idBySku = new Map(inserted.map((row) => [row.sku, row.id]));
        const prices = batch.filter((product) => product.unitPrice).map((product) => ({
          medicineId: idBySku.get(product.sku)!,
          currency: "USD",
          unitPrice: product.unitPrice!,
          gstRate: "0.00"
        }));
        if (prices.length) await tx.insert(schema.medicinePrices).values(prices);
        pricesCreated += prices.length;
      }

      const result = { created: toCreate.length, alreadyPresent: existingSkus.size, pricesCreated, categoriesCreated };
      await tx.insert(schema.auditLogs).values({ actorId: null, action: "catalogue.product_list_loaded", entityType: "medicine", metadata: { file: path.basename(filePath), ...result } });
      return result;
    });
    console.log(`Done: ${summary.created} products added (${summary.pricesCreated} with prices), ${summary.alreadyPresent} already present and left unchanged, ${summary.categoriesCreated} new categories.`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
