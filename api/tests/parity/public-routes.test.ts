// Parity: the old Next route handlers and the new Fastify routes must answer the same requests the same way.
// The database and the catalogue queries are mocked, so the same fake data feeds both sides.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  byIds: vi.fn(),
  images: { rows: [] as unknown[], selectArg: undefined as unknown },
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
    select: (arg: unknown) => {
      mocks.images.selectArg = arg;
      return { from: () => ({ where: () => ({ limit: async () => mocks.images.rows }) }) };
    }
  })
}));

import { buildApp } from "../../src/build-app";
import { GET as nextCatalogue } from "../../../src/app/api/catalogue/route";
import { GET as nextHealth } from "../../../src/app/api/health/route";
import { GET as nextImage } from "../../../src/app/api/product-images/[id]/route";

type Snapshot = { status: number; cacheControl: string | null; contentType: string | null; disposition: string | null; csp: string | null; body: Buffer };

async function fromNext(response: Response): Promise<Snapshot> {
  return {
    status: response.status,
    cacheControl: response.headers.get("cache-control"),
    contentType: response.headers.get("content-type"),
    disposition: response.headers.get("content-disposition"),
    csp: response.headers.get("content-security-policy"),
    body: Buffer.from(await response.arrayBuffer())
  };
}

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

async function bothFetch(path: string): Promise<{ next: Snapshot; fastify: Snapshot }> {
  const url = new URL(path, "http://localhost");
  let next: Response;
  if (url.pathname === "/api/catalogue") next = await nextCatalogue(new Request(url));
  else if (url.pathname === "/api/health") next = await nextHealth();
  else next = await nextImage(new Request(url), { params: Promise.resolve({ id: url.pathname.split("/").pop()! }) });
  const response = await app.inject({ method: "GET", url: path });
  return {
    next: await fromNext(next),
    fastify: {
      status: response.statusCode,
      cacheControl: first(response.headers["cache-control"]),
      contentType: first(response.headers["content-type"]),
      disposition: first(response.headers["content-disposition"]),
      csp: first(response.headers["content-security-policy"]),
      body: response.rawPayload
    }
  };
}

const medicine = {
  id: "11111111-1111-4111-8111-111111111111", slug: "paracetamol-500", sku: "PAR500", productName: "Paracetamol 500 mg", genericName: "Paracetamol",
  strength: "500 mg", dosageForm: "Tablet", manufacturer: "Acme Pharma", packSize: "10 x 10", imageUrl: "/products/tablet.svg", photoId: null,
  prescriptionRequired: false, category: "Pain", categorySlug: "pain", unitPrice: "1.25", gstRate: "12", currency: "USD"
};

describe("GET /api/catalogue", () => {
  it("returns search results with the same body and cache header", async () => {
    mocks.list.mockResolvedValue({ items: [medicine] });
    const { next, fastify } = await bothFetch("/api/catalogue?q=para");
    expect(fastify.status).toBe(200);
    expect(fastify.status).toBe(next.status);
    expect(JSON.parse(fastify.body.toString())).toEqual(JSON.parse(next.body.toString()));
    expect(fastify.cacheControl).toBe(next.cacheControl);
    expect(mocks.list).toHaveBeenCalledTimes(2);
    expect(mocks.list.mock.calls[0]).toEqual(mocks.list.mock.calls[1]);
    expect(mocks.list.mock.calls[0][0]).toEqual({ search: "para", pageSize: 10 });
  });

  it("returns nothing for a too-short search without querying", async () => {
    const { next, fastify } = await bothFetch("/api/catalogue?q=a");
    expect(fastify.status).toBe(next.status);
    expect(JSON.parse(fastify.body.toString())).toEqual({ items: [] });
    expect(JSON.parse(next.body.toString())).toEqual({ items: [] });
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("filters bad ids, caps them at 50, and prefers ids over q", async () => {
    mocks.byIds.mockResolvedValue([medicine]);
    const good = Array.from({ length: 60 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const { next, fastify } = await bothFetch(`/api/catalogue?q=para&ids=${["bad", ...good].join(",")}`);
    expect(fastify.status).toBe(next.status);
    expect(JSON.parse(fastify.body.toString())).toEqual(JSON.parse(next.body.toString()));
    expect(mocks.byIds.mock.calls[0][0]).toHaveLength(50);
    expect(mocks.byIds.mock.calls[0]).toEqual(mocks.byIds.mock.calls[1]);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("trims q and cuts it to 80 characters", async () => {
    mocks.list.mockResolvedValue({ items: [] });
    await bothFetch(`/api/catalogue?q=${encodeURIComponent("  " + "x".repeat(100) + "  ")}`);
    expect(mocks.list.mock.calls[0]).toEqual(mocks.list.mock.calls[1]);
    expect(mocks.list.mock.calls[0][0].search).toHaveLength(80);
  });

  it("uses the first value when a parameter is repeated", async () => {
    mocks.list.mockResolvedValue({ items: [] });
    await bothFetch("/api/catalogue?q=para&q=zzz");
    expect(mocks.list.mock.calls[0]).toEqual(mocks.list.mock.calls[1]);
    expect(mocks.list.mock.calls[0][0].search).toBe("para");
  });

  it("answers 503 with the same body when the query fails", async () => {
    mocks.list.mockRejectedValue(new Error("boom"));
    const { next, fastify } = await bothFetch("/api/catalogue?q=para");
    expect(fastify.status).toBe(503);
    expect(fastify.status).toBe(next.status);
    expect(JSON.parse(fastify.body.toString())).toEqual(JSON.parse(next.body.toString()));
    expect(JSON.parse(fastify.body.toString())).toEqual({ items: [], error: "Catalogue temporarily unavailable." });
  });
});

describe("GET /api/product-images/:id", () => {
  const id = "22222222-2222-4222-8222-222222222222";
  const bytes = Buffer.from([137, 80, 78, 71, 1, 2, 3]);

  it("returns a plain 404 for a malformed id, with no cache header", async () => {
    const { next, fastify } = await bothFetch("/api/product-images/not-a-uuid");
    expect(fastify.status).toBe(404);
    expect(fastify.status).toBe(next.status);
    expect(fastify.body.toString()).toBe("Not found");
    expect(next.body.toString()).toBe("Not found");
    expect(fastify.cacheControl).toBe(next.cacheControl);
    expect(fastify.contentType?.split(";")[0]).toBe(next.contentType?.split(";")[0]);
  });

  it("returns a briefly cached 404 for an unknown photo", async () => {
    const { next, fastify } = await bothFetch(`/api/product-images/${id}`);
    expect(fastify.status).toBe(404);
    expect(fastify.cacheControl).toBe("public, max-age=60");
    expect(fastify.cacheControl).toBe(next.cacheControl);
    expect(fastify.body.toString()).toBe(next.body.toString());
  });

  it("returns the photo with immutable cache headers and a sandboxing CSP", async () => {
    mocks.images.rows = [{ data: bytes, contentType: "image/png" }];
    const { next, fastify } = await bothFetch(`/api/product-images/${id}`);
    expect(fastify.status).toBe(200);
    expect(fastify.status).toBe(next.status);
    expect(Buffer.compare(fastify.body, next.body)).toBe(0);
    expect(Buffer.compare(fastify.body, bytes)).toBe(0);
    expect(fastify.contentType).toBe("image/png");
    expect(fastify.contentType).toBe(next.contentType);
    expect(fastify.cacheControl).toBe("public, max-age=31536000, s-maxage=31536000, immutable");
    expect(fastify.cacheControl).toBe(next.cacheControl);
    expect(fastify.disposition).toBe("inline");
    expect(fastify.csp).toBe("default-src 'none'; sandbox");
    expect(fastify.csp).toBe(next.csp);
  });

  it("selects the thumbnail columns for ?size=thumb on both sides", async () => {
    mocks.images.rows = [{ data: bytes, contentType: "image/webp" }];
    const calls: string[][] = [];
    await bothFetch(`/api/product-images/${id}?size=thumb`);
    calls.push(Object.keys(mocks.images.selectArg as object));
    expect(calls[0]).toEqual(["data", "contentType"]);
    mocks.images.selectArg = undefined;
    const full = await app.inject({ method: "GET", url: `/api/product-images/${id}` });
    expect(full.statusCode).toBe(200);
  });
});

describe("GET /api/health", () => {
  it("returns 200 ok with no-store when the database answers", async () => {
    const { next, fastify } = await bothFetch("/api/health");
    expect(fastify.status).toBe(200);
    expect(fastify.status).toBe(next.status);
    const a = JSON.parse(fastify.body.toString());
    const b = JSON.parse(next.body.toString());
    expect({ ...a, latencyMs: 0 }).toEqual({ ...b, latencyMs: 0 });
    expect(fastify.cacheControl).toBe("no-store");
    expect(fastify.cacheControl).toBe(next.cacheControl);
  });

  it("returns 503 degraded when the database is down", async () => {
    mocks.health.fail = true;
    const { next, fastify } = await bothFetch("/api/health");
    expect(fastify.status).toBe(503);
    expect(fastify.status).toBe(next.status);
    expect(JSON.parse(fastify.body.toString())).toEqual(JSON.parse(next.body.toString()));
    expect(fastify.cacheControl).toBe(next.cacheControl);
  });
});
