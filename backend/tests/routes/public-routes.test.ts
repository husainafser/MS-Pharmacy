// The public routes: health, catalogue lookup and product photos.
// They used to be Next route handlers. The expectations here are the behavior those handlers had
// (status codes, bodies, cache headers), which the site and the e2e tests rely on.
// The database and the catalogue queries are mocked.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  byIds: vi.fn(),
  images: { rows: [] as unknown[], selectArg: undefined as undefined | Record<string, unknown> },
  health: { fail: false }
}));

vi.mock("@/features/catalogue/queries", () => ({
  listPublishedMedicines: mocks.list,
  getPublishedMedicinesByIds: mocks.byIds
}));

vi.mock("@/db", () => ({
  isDatabaseConfigured: () => true,
  getDb: () => ({
    execute: async () => {
      if (mocks.health.fail) throw new Error("db down");
      return [];
    },
    select: (arg: Record<string, unknown>) => {
      mocks.images.selectArg = arg;
      return { from: () => ({ where: () => ({ limit: async () => mocks.images.rows }) }) };
    }
  })
}));

import { medicineImages } from "@/db/schema";
import { buildApp } from "../../src/build-app";

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(() => app.close());
beforeEach(() => {
  mocks.list.mockReset();
  mocks.byIds.mockReset();
  mocks.images.rows = [];
  mocks.images.selectArg = undefined;
  mocks.health.fail = false;
});

async function get(path: string) {
  const response = await app.inject({ method: "GET", url: path });
  return {
    status: response.statusCode,
    text: response.body,
    body: response.rawPayload,
    json: () => JSON.parse(response.body),
    cacheControl: first(response.headers["cache-control"]),
    contentType: first(response.headers["content-type"]),
    disposition: first(response.headers["content-disposition"]),
    csp: first(response.headers["content-security-policy"])
  };
}

const medicine = {
  id: "11111111-1111-4111-8111-111111111111", slug: "paracetamol-500", sku: "PAR500", productName: "Paracetamol 500 mg", genericName: "Paracetamol",
  strength: "500 mg", dosageForm: "Tablet", manufacturer: "Acme Pharma", packSize: "10 x 10", imageUrl: "/products/tablet.svg", photoId: null,
  prescriptionRequired: false, category: "Pain", categorySlug: "pain", unitPrice: "1.25", gstRate: "12", currency: "USD"
};

describe("GET /api/catalogue", () => {
  it("returns search results with only the public fields and a short cache", async () => {
    mocks.list.mockResolvedValue({ items: [medicine] });
    const response = await get("/api/catalogue?q=para");
    expect(response.status).toBe(200);
    expect(response.cacheControl).toBe("public, max-age=30, s-maxage=60, stale-while-revalidate=300");
    expect(mocks.list).toHaveBeenCalledWith({ search: "para", pageSize: 10 });
    const { items } = response.json();
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0]).sort()).toEqual(
      ["currency", "dosageForm", "id", "imageUrl", "manufacturer", "packSize", "photoId", "prescriptionRequired", "productName", "slug", "strength", "unitPrice"].sort()
    );
    expect(items[0]).not.toHaveProperty("sku"); // internal fields stay private
    expect(items[0]).not.toHaveProperty("gstRate");
  });

  it("returns nothing for a too-short search without querying", async () => {
    const response = await get("/api/catalogue?q=a");
    expect(response.status).toBe(200);
    expect(response.json()).toEqual({ items: [] });
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("filters bad ids, caps them at 50, and prefers ids over q", async () => {
    mocks.byIds.mockResolvedValue([medicine]);
    const good = Array.from({ length: 60 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const response = await get(`/api/catalogue?q=para&ids=${["bad", ...good].join(",")}`);
    expect(response.status).toBe(200);
    expect(response.json().items).toHaveLength(1);
    expect(mocks.byIds.mock.calls[0][0]).toHaveLength(50);
    expect(mocks.byIds.mock.calls[0][0]).not.toContain("bad");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("trims q and cuts it to 80 characters", async () => {
    mocks.list.mockResolvedValue({ items: [] });
    await get(`/api/catalogue?q=${encodeURIComponent("  " + "x".repeat(100) + "  ")}`);
    expect(mocks.list.mock.calls[0][0].search).toBe("x".repeat(80));
  });

  it("uses the first value when a parameter is repeated, and never answers 400", async () => {
    mocks.list.mockResolvedValue({ items: [] });
    const response = await get("/api/catalogue?q=para&q=zzz");
    expect(response.status).toBe(200);
    expect(mocks.list.mock.calls[0][0].search).toBe("para");
  });

  it("answers 503 with an empty list when the query fails", async () => {
    mocks.list.mockRejectedValue(new Error("boom"));
    const response = await get("/api/catalogue?q=para");
    expect(response.status).toBe(503);
    expect(response.json()).toEqual({ items: [], error: "Catalogue temporarily unavailable." });
  });
});

describe("GET /api/product-images/:id", () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const bytes = Buffer.from([137, 80, 78, 71, 1, 2, 3]);

  it("returns a plain 404 for a malformed id, with no cache header", async () => {
    const response = await get("/api/product-images/not-a-uuid");
    expect(response.status).toBe(404);
    expect(response.text).toBe("Not found");
    expect(response.cacheControl).toBeNull();
    expect(response.contentType).toContain("text/plain");
  });

  it("returns a briefly cached 404 for an unknown photo", async () => {
    const response = await get(`/api/product-images/${id}`);
    expect(response.status).toBe(404);
    expect(response.cacheControl).toBe("public, max-age=60");
    expect(response.text).toBe("Not found");
  });

  it("returns the photo with immutable cache headers and a sandboxing CSP", async () => {
    mocks.images.rows = [{ data: bytes, contentType: "image/png" }];
    const response = await get(`/api/product-images/${id}`);
    expect(response.status).toBe(200);
    expect(Buffer.compare(response.body, bytes)).toBe(0);
    expect(response.contentType).toBe("image/png");
    expect(response.cacheControl).toBe("public, max-age=31536000, s-maxage=31536000, immutable");
    expect(response.disposition).toBe("inline");
    expect(response.csp).toBe("default-src 'none'; sandbox");
    expect(mocks.images.selectArg?.data).toBe(medicineImages.data);
  });

  it("selects the thumbnail columns for ?size=thumb", async () => {
    mocks.images.rows = [{ data: bytes, contentType: "image/webp" }];
    const response = await get(`/api/product-images/${id}?size=thumb`);
    expect(response.status).toBe(200);
    expect(response.contentType).toBe("image/webp");
    expect(mocks.images.selectArg?.data).toBe(medicineImages.thumbData);
    expect(mocks.images.selectArg?.contentType).toBe(medicineImages.thumbContentType);
  });
});

describe("GET /api/health", () => {
  it("returns 200 ok with no-store when the database answers", async () => {
    const response = await get("/api/health");
    expect(response.status).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok", database: "ok" });
    expect(Number.isInteger(response.json().latencyMs)).toBe(true);
    expect(response.cacheControl).toBe("no-store");
  });

  it("returns 503 degraded when the database is down, without any detail", async () => {
    mocks.health.fail = true;
    const response = await get("/api/health");
    expect(response.status).toBe(503);
    expect(response.json()).toEqual({ status: "degraded", database: "unreachable" });
    expect(response.cacheControl).toBe("no-store");
  });
});
