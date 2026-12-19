// Parity for the staff-only routes: the old Next handlers and the new Fastify routes answer the same way.
// Next checks the session through authorizeAction (mocked here). Fastify reads the real Auth.js cookie,
// so this file builds real encrypted cookies and feeds the staff row through a mocked database.
import { encode } from "@auth/core/jwt";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "test-secret-test-secret-test-secret-123";
const STAFF_ID = "33333333-3333-4333-8333-333333333333";
const QUOTE_ID = "44444444-4444-4444-8444-444444444444";

const mocks = vi.hoisted(() => ({
  role: null as null | "super_admin" | "sales" | "catalogue_manager",
  row: { active: true, sessionVersion: 3 },
  getQuotation: vi.fn(),
  renderPdf: vi.fn()
}));

vi.mock("@/lib/authorization", () => {
  class ActionAuthError extends Error {}
  const staff = () => (mocks.role ? { id: "33333333-3333-4333-8333-333333333333", name: "Test", email: "t@example.com", role: mocks.role, mfaEnabled: false } : null);
  const allowed: Record<string, string[]> = { super_admin: ["view_quotes", "manage_catalogue"], sales: ["view_quotes"], catalogue_manager: ["manage_catalogue"] };
  return {
    ActionAuthError,
    getCurrentStaff: async () => staff(),
    authorizeAction: async (permission?: string) => {
      const current = staff();
      if (!current) throw new ActionAuthError("Your session has ended. Please sign in again.");
      if (permission && !allowed[current.role].includes(permission)) throw new ActionAuthError("You do not have permission to do that.");
      return current;
    }
  };
});

vi.mock("@/features/quotations/queries", () => ({ getQuotation: mocks.getQuotation }));
vi.mock("@/features/quotations/pdf", () => ({ renderQuotationPdf: mocks.renderPdf }));

vi.mock("@/db", () => ({
  isDatabaseConfigured: () => true,
  getDb: () => ({
    query: {
      staffUsers: {
        findFirst: async () =>
          mocks.role ? { id: "33333333-3333-4333-8333-333333333333", name: "Test", email: "t@example.com", role: mocks.role, mfaEnabled: false, active: mocks.row.active, sessionVersion: mocks.row.sessionVersion } : undefined
      }
    }
  })
}));

import { buildApp } from "../../src/build-app";
import { GET as nextTemplate } from "../../../src/app/api/admin/import-template/route";
import { GET as nextQuote } from "../../../src/app/api/documents/quotes/[id]/route";

type Snapshot = { status: number; json: unknown; text: string; cacheControl: string | null; contentType: string | null; disposition: string | null; nosniff: string | null; body: Buffer };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

async function cookieFor(options: { salt?: string; secret?: string; sub?: string; sessionVersion?: number; maxAge?: number } = {}) {
  const salt = options.salt ?? "authjs.session-token";
  const token = await encode({
    token: { sub: options.sub ?? STAFF_ID, role: "super_admin", sessionVersion: options.sessionVersion ?? 3 },
    secret: options.secret ?? SECRET,
    salt,
    maxAge: options.maxAge ?? 3600
  });
  return `${salt}=${token}`;
}

let app: Awaited<ReturnType<typeof buildApp>>;
beforeAll(async () => {
  app = await buildApp();
});
afterAll(() => app.close());
beforeEach(() => {
  mocks.role = null;
  mocks.row = { active: true, sessionVersion: 3 };
  mocks.getQuotation.mockReset();
  mocks.renderPdf.mockReset();
});

async function compare(path: string, call: () => Promise<Response>): Promise<{ next: Snapshot; fastify: Snapshot }> {
  const nextResponse = await call();
  const nextBody = Buffer.from(await nextResponse.arrayBuffer());
  const headers: Record<string, string> = mocks.role ? { cookie: await cookieFor() } : {};
  const response = await app.inject({ method: "GET", url: path, headers });
  const text = (buffer: Buffer) => buffer.toString("utf8");
  const parse = (buffer: Buffer) => {
    try {
      return JSON.parse(text(buffer));
    } catch {
      return null;
    }
  };
  return {
    next: {
      status: nextResponse.status,
      json: parse(nextBody),
      text: text(nextBody),
      cacheControl: nextResponse.headers.get("cache-control"),
      contentType: nextResponse.headers.get("content-type"),
      disposition: nextResponse.headers.get("content-disposition"),
      nosniff: nextResponse.headers.get("x-content-type-options"),
      body: nextBody
    },
    fastify: {
      status: response.statusCode,
      json: parse(response.rawPayload),
      text: text(response.rawPayload),
      cacheControl: first(response.headers["cache-control"]),
      contentType: first(response.headers["content-type"]),
      disposition: first(response.headers["content-disposition"]),
      nosniff: first(response.headers["x-content-type-options"]),
      body: response.rawPayload
    }
  };
}

const errorOf = (snapshot: Snapshot) => (snapshot.json as { error?: string } | null)?.error;

describe("GET /api/admin/import-template", () => {
  const run = () => compare("/api/admin/import-template", () => nextTemplate());

  it("401 when signed out", async () => {
    const { next, fastify } = await run();
    expect(fastify.status).toBe(401);
    expect(fastify.status).toBe(next.status);
    expect(errorOf(fastify)).toBe("Unauthorized");
    expect(errorOf(fastify)).toBe(errorOf(next));
    expect(fastify.cacheControl).toBe("private, no-store");
  });

  it("403 for a role without manage_catalogue (same wording as before)", async () => {
    mocks.role = "sales";
    const { next, fastify } = await run();
    expect(fastify.status).toBe(403);
    expect(fastify.status).toBe(next.status);
    expect(errorOf(fastify)).toBe("Unauthorized");
    expect(errorOf(fastify)).toBe(errorOf(next));
  });

  it("200 CSV with a byte order mark for a catalogue manager", async () => {
    mocks.role = "catalogue_manager";
    const { next, fastify } = await run();
    expect(fastify.status).toBe(200);
    expect(fastify.status).toBe(next.status);
    expect(fastify.text).toBe(next.text);
    expect(fastify.text.startsWith("\uFEFFSKU,Product Name")).toBe(true);
    expect(fastify.contentType).toBe(next.contentType);
    expect(fastify.disposition).toBe(next.disposition);
    expect(fastify.cacheControl).toBe("private, no-store");
  });
});

describe("GET /api/documents/quotes/:id", () => {
  const run = (id = QUOTE_ID) => compare(`/api/documents/quotes/${id}`, () => nextQuote(new Request(`http://localhost/api/documents/quotes/${id}`), { params: Promise.resolve({ id }) }));
  const pdf = Buffer.from("%PDF-1.7 fake");
  const detail = (status: string, quoteNumber: string) => ({ quotation: { quoteNumber, status } });

  it("401 when signed out", async () => {
    const { next, fastify } = await run();
    expect(fastify.status).toBe(401);
    expect(fastify.status).toBe(next.status);
    expect(errorOf(fastify)).toBe("Unauthorized");
    expect(errorOf(fastify)).toBe(errorOf(next));
    expect(fastify.cacheControl).toBe(next.cacheControl);
  });

  it("403 Forbidden for a role without view_quotes", async () => {
    mocks.role = "catalogue_manager";
    const { next, fastify } = await run();
    expect(fastify.status).toBe(403);
    expect(fastify.status).toBe(next.status);
    expect(errorOf(fastify)).toBe("Forbidden");
    expect(errorOf(fastify)).toBe(errorOf(next));
  });

  it("404 for a malformed id and for an unknown quotation", async () => {
    mocks.role = "sales";
    const bad = await run("not-a-uuid");
    expect(bad.fastify.status).toBe(404);
    expect(bad.fastify.status).toBe(bad.next.status);
    expect(errorOf(bad.fastify)).toBe("Not found");
    expect(mocks.getQuotation).not.toHaveBeenCalled();

    mocks.getQuotation.mockResolvedValue(null);
    const unknown = await run();
    expect(unknown.fastify.status).toBe(404);
    expect(unknown.fastify.status).toBe(unknown.next.status);
    expect(errorOf(unknown.fastify)).toBe(errorOf(unknown.next));
  });

  it("200 PDF download with the same headers and bytes", async () => {
    mocks.role = "sales";
    mocks.getQuotation.mockResolvedValue(detail("sent", "QT-2026/001"));
    mocks.renderPdf.mockResolvedValue(pdf);
    const { next, fastify } = await run();
    expect(fastify.status).toBe(200);
    expect(fastify.status).toBe(next.status);
    expect(Buffer.compare(fastify.body, pdf)).toBe(0);
    expect(Buffer.compare(fastify.body, next.body)).toBe(0);
    expect(fastify.contentType).toBe("application/pdf");
    expect(fastify.contentType).toBe(next.contentType);
    expect(fastify.disposition).toBe('attachment; filename="quotation-QT-2026_001.pdf"');
    expect(fastify.disposition).toBe(next.disposition);
    expect(fastify.cacheControl).toBe(next.cacheControl);
    expect(fastify.nosniff).toBe("nosniff");
  });

  it("marks drafts in the file name", async () => {
    mocks.role = "super_admin";
    mocks.getQuotation.mockResolvedValue(detail("draft", "QT-7"));
    mocks.renderPdf.mockResolvedValue(pdf);
    const { next, fastify } = await run();
    expect(fastify.disposition).toBe('attachment; filename="quotation-QT-7-DRAFT.pdf"');
    expect(fastify.disposition).toBe(next.disposition);
  });

  it("500 with the same message when the PDF cannot be built", async () => {
    mocks.role = "sales";
    mocks.getQuotation.mockResolvedValue(detail("sent", "QT-1"));
    mocks.renderPdf.mockRejectedValue(new Error("render failed"));
    const { next, fastify } = await run();
    expect(fastify.status).toBe(500);
    expect(fastify.status).toBe(next.status);
    expect(errorOf(fastify)).toBe("Could not generate the PDF.");
    expect(errorOf(fastify)).toBe(errorOf(next));
  });
});

describe("Auth.js cookie handling in Fastify", () => {
  const get = (cookie?: string) => app.inject({ method: "GET", url: "/api/admin/import-template", headers: cookie ? { cookie } : {} });
  beforeEach(() => {
    mocks.role = "super_admin";
  });

  it("accepts a valid cookie", async () => {
    expect((await get(await cookieFor())).statusCode).toBe(200);
  });

  it("accepts the secure cookie name used on https", async () => {
    expect((await get(await cookieFor({ salt: "__Secure-authjs.session-token" }))).statusCode).toBe(200);
  });

  it("joins a chunked cookie", async () => {
    const whole = (await cookieFor()).replace("authjs.session-token=", "");
    const half = Math.floor(whole.length / 2);
    const chunked = `authjs.session-token.0=${whole.slice(0, half)}; authjs.session-token.1=${whole.slice(half)}`;
    expect((await get(chunked)).statusCode).toBe(200);
  });

  it("rejects no cookie, garbage, a wrong secret, a wrong salt and an expired token", async () => {
    expect((await get()).statusCode).toBe(401);
    expect((await get("authjs.session-token=garbage")).statusCode).toBe(401);
    expect((await get(await cookieFor({ secret: "another-secret-another-secret-12345" }))).statusCode).toBe(401);
    const wrongSalt = (await cookieFor({ salt: "other.cookie" })).replace("other.cookie=", "authjs.session-token=");
    expect((await get(wrongSalt)).statusCode).toBe(401);
    expect((await get(await cookieFor({ maxAge: -100 }))).statusCode).toBe(401);
  });

  it("rejects a token whose user id is not a uuid", async () => {
    expect((await get(await cookieFor({ sub: "admin" }))).statusCode).toBe(401);
  });

  it("rejects a changed sessionVersion and a deactivated user at once", async () => {
    mocks.row = { active: true, sessionVersion: 4 };
    expect((await get(await cookieFor({ sessionVersion: 3 }))).statusCode).toBe(401);
    mocks.row = { active: false, sessionVersion: 3 };
    expect((await get(await cookieFor())).statusCode).toBe(401);
  });

  it("takes the role from the database, never from the cookie", async () => {
    mocks.role = "sales"; // the cookie claims super_admin, the database says sales
    expect((await get(await cookieFor())).statusCode).toBe(403);
  });
});

describe("Swagger in production", () => {
  it("needs a signed-in super admin", async () => {
    const protectedApp = await buildApp({ docs: { enabled: true, protect: true } });
    const url = "/api/docs/json";
    expect((await protectedApp.inject({ method: "GET", url })).statusCode).toBe(401);
    mocks.role = "sales";
    expect((await protectedApp.inject({ method: "GET", url, headers: { cookie: await cookieFor() } })).statusCode).toBe(403);
    mocks.role = "super_admin";
    const ok = await protectedApp.inject({ method: "GET", url, headers: { cookie: await cookieFor() } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().openapi).toBe("3.1.0");
    await protectedApp.close();
  });

  it("is open in development", async () => {
    const open = await buildApp({ docs: { enabled: true, protect: false } });
    expect((await open.inject({ method: "GET", url: "/api/docs/json" })).statusCode).toBe(200);
    await open.close();
  });

  it("does not exist when disabled", async () => {
    const off = await buildApp({ docs: { enabled: false } });
    expect((await off.inject({ method: "GET", url: "/api/docs/json" })).statusCode).toBe(404);
    await off.close();
  });
});
