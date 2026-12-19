import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson, HttpError } from "./http";

const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("returns parsed JSON on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { ok: true })));
    await expect(fetchJson("https://example.com/x")).resolves.toEqual({ status: 200, data: { ok: true } });
  });

  it("retries on 503 then succeeds", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(503)).mockResolvedValueOnce(json(200, { a: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await fetchJson("https://example.com/x", { retries: 2 });
    expect(result.data).toEqual({ a: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry on 400 and exposes only the host", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(400));
    vi.stubGlobal("fetch", fetchMock);
    const error = await fetchJson("https://example.com/secret/path?token=abc").catch((e) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.message).toBe("HTTP 400 from example.com");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
