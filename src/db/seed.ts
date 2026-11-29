/**
 * npm run db:seed            → first super admin + placeholder business settings
 * npm run db:seed -- --demo  → also loads clearly-labelled DEMO medicines (local databases only)
 *
 * Safe to re-run: never overwrites an existing account, password or setting.
 */
import { hash } from "@node-rs/argon2";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;
const withDemo = process.argv.includes("--demo");

function fail(message: string): never {
  process.stderr.write(`Seed aborted: ${message}\n`);
  process.exit(1);
}

function isLocalDatabase(url: string) {
  return /@(127\.0\.0\.1|localhost)(:\d+)?\//.test(url);
}

async function main() {
  if (!databaseUrl) fail("DATABASE_URL is not set.");
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.SEED_ADMIN_NAME?.trim() || "Super Admin";
  const password = process.env.SEED_ADMIN_PASSWORD ?? "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("set SEED_ADMIN_EMAIL to the first administrator's email.");
  if (password.length < 12) fail("set SEED_ADMIN_PASSWORD to a unique password of at least 12 characters.");
  if (withDemo && !isLocalDatabase(databaseUrl)) fail("--demo data can only be loaded into a local database.");

  const client = postgres(databaseUrl, { max: 1 });
  const db = drizzle(client, { schema });
  try {
    const existing = await db.query.staffUsers.findFirst({ where: eq(sql`lower(${schema.staffUsers.email})`, email) });
    let adminId = existing?.id;
    if (existing) {
      process.stdout.write(`Admin ${email} already exists — left unchanged.\n`);
    } else {
      const [created] = await db.insert(schema.staffUsers).values({ email, name, passwordHash: await hash(password), role: "super_admin" }).returning({ id: schema.staffUsers.id });
      adminId = created.id;
      await db.insert(schema.auditLogs).values({ actorId: null, action: "staff.created_by_seed", entityType: "staff_user", entityId: created.id, metadata: { email, role: "super_admin" } });
      process.stdout.write(`Created super admin ${email}. Sign in at /admin/login and enable MFA under Staff.\n`);
    }

    const settings = await db.query.businessSettings.findFirst();
    if (!settings) {
      await db.insert(schema.businessSettings).values({
        legalName: "TODO: registered legal name",
        displayName: "MS Pharma Impex",
        defaultTerms: "TODO: replace with your reviewed commercial terms (payment, delivery, taxes, validity) before sending quotations.",
        quotationValidityDays: 30
      });
      process.stdout.write("Created placeholder business settings — complete them in Admin → Settings.\n");
    }

    if (withDemo) await seedDemoCatalogue(db, adminId!);
    process.stdout.write("Seed complete.\n");
  } finally {
    await client.end();
  }
}

/** Placeholder products for local testing only. Not real product information. */
async function seedDemoCatalogue(db: ReturnType<typeof drizzle<typeof schema>>, actorId: string) {
  const categoryRows = [
    { name: "Demo tablets", slug: "demo-tablets" },
    { name: "Demo capsules", slug: "demo-capsules" }
  ];
  const categoryIds = new Map<string, string>();
  for (const category of categoryRows) {
    const found = await db.query.categories.findFirst({ where: eq(schema.categories.slug, category.slug) });
    const id = found?.id ?? (await db.insert(schema.categories).values({ ...category, description: "Demo category for local testing." }).returning({ id: schema.categories.id }))[0].id;
    categoryIds.set(category.slug, id);
  }

  const demo = Array.from({ length: 24 }, (_, index) => {
    const n = index + 1;
    const capsule = n % 3 === 0;
    return {
      sku: `DEMO-${String(n).padStart(3, "0")}`,
      slug: `demo-product-${n}`,
      productName: `Demo ${capsule ? "Capsule" : "Tablet"} ${n}`,
      genericName: "Demo generic (not a real product)",
      strength: `${(n % 5 + 1) * 5} mg`,
      dosageForm: capsule ? "Capsule" : "Tablet",
      manufacturer: "Demo Manufacturer",
      packSize: "10 x 10",
      description: "Placeholder record for local testing. Replace with verified product information.",
      prescriptionRequired: n % 4 === 0,
      categorySlug: capsule ? "demo-capsules" : "demo-tablets",
      unitPrice: `${100 + n * 12}.50`,
      gstRate: "12.00"
    };
  });

  for (const item of demo) {
    const found = await db.query.medicines.findFirst({ where: eq(schema.medicines.sku, item.sku) });
    if (found) continue;
    const { categorySlug, unitPrice, gstRate, ...fields } = item;
    const [medicine] = await db.insert(schema.medicines).values({ ...fields, status: "published", categoryId: categoryIds.get(categorySlug), createdById: actorId, updatedById: actorId }).returning({ id: schema.medicines.id });
    await db.insert(schema.medicinePrices).values({ medicineId: medicine.id, unitPrice, gstRate, createdById: actorId });
  }
  process.stdout.write(`Loaded ${demo.length} DEMO medicines (SKU prefix DEMO-).\n`);
}

main().catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
