import { expect, test } from "@playwright/test";
import { signInAsAdmin } from "./helpers";

/**
 * The REST routes behind the site and admin. By default they run against the Next app.
 * Set E2E_API_URL (for example http://localhost:4000) to run the same checks against the Fastify API.
 * Cookies are shared between ports on localhost, so the admin sign-in done on the site also works on the API.
 */
const apiUrl = process.env.E2E_API_URL;
if (apiUrl) test.use({ baseURL: apiUrl });

const UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

test.describe("public routes", () => {
  test("health reports the database as ok and is never cached", async ({ request }) => {
    const response = await request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toBe("no-store");
    expect(await response.json()).toMatchObject({ status: "ok", database: "ok" });
  });

  test("catalogue search returns published products with the documented fields", async ({ request }) => {
    const response = await request.get("/api/catalogue?q=Demo+Tablet");
    expect(response.status()).toBe(200);
    expect(response.headers()["cache-control"]).toContain("public");
    const { items } = await response.json();
    expect(items.length).toBeGreaterThan(0);
    expect(Object.keys(items[0]).sort()).toEqual(
      ["currency", "dosageForm", "id", "imageUrl", "manufacturer", "packSize", "photoId", "prescriptionRequired", "productName", "slug", "strength", "unitPrice"].sort()
    );
  });

  test("catalogue ignores too-short searches and bad ids instead of failing", async ({ request }) => {
    expect(await (await request.get("/api/catalogue?q=a")).json()).toEqual({ items: [] });
    const response = await request.get("/api/catalogue?ids=not-an-id,also-bad");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ items: [] });
  });

  test("product photos answer 404 as plain text for bad and unknown ids", async ({ request }) => {
    const bad = await request.get("/api/product-images/not-a-uuid");
    expect(bad.status()).toBe(404);
    expect(await bad.text()).toBe("Not found");
    const unknown = await request.get(`/api/product-images/${UNKNOWN_ID}`);
    expect(unknown.status()).toBe(404);
    expect(unknown.headers()["cache-control"]).toBe("public, max-age=60");
  });
});

test.describe("staff routes", () => {
  test("are closed when signed out", async ({ request }) => {
    const template = await request.get("/api/admin/import-template");
    expect(template.status()).toBe(401);
    expect(await template.json()).toMatchObject({ error: "Unauthorized" });
    const quote = await request.get(`/api/documents/quotes/${UNKNOWN_ID}`);
    expect(quote.status()).toBe(401);
    expect(await quote.json()).toMatchObject({ error: "Unauthorized" });
  });

  test("open for a signed-in super admin", async ({ page, baseURL }) => {
    await signInAsAdmin(page);
    const api = apiUrl ?? baseURL!;

    const template = await page.context().request.get(`${api}/api/admin/import-template`);
    expect(template.status()).toBe(200);
    expect(template.headers()["content-type"]).toContain("text/csv");
    expect(template.headers()["content-disposition"]).toContain("medicine-import-template.csv");
    expect(await template.text()).toContain("SKU,Product Name");

    const missing = await page.context().request.get(`${api}/api/documents/quotes/${UNKNOWN_ID}`);
    expect(missing.status()).toBe(404);
    expect(await missing.json()).toMatchObject({ error: "Not found" });
  });

  test("Swagger docs are closed when signed out and open to a super admin (Fastify only)", async ({ page, request }) => {
    test.skip(!apiUrl, "Swagger is served by the Fastify API.");
    expect((await request.get("/api/docs/json")).status()).toBe(401);
    await signInAsAdmin(page);
    const response = await page.context().request.get(`${apiUrl}/api/docs/json`);
    expect(response.status()).toBe(200);
    const spec = await response.json();
    expect(spec.openapi).toBe("3.1.0");
    expect(Object.keys(spec.paths)).toContain("/api/catalogue");
  });
});
