import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWhatsappConfig, resetWhatsappProviderForTests, sendWhatsapp } from "./index";

const fetchMock = vi.fn(() => {
  throw new Error("network must not be used");
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  resetWhatsappProviderForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
});

describe("whatsapp integration", () => {
  it("defaults to the console provider and rejects unknown ones", () => {
    expect(loadWhatsappConfig({}).provider).toBe("console");
    expect(() => loadWhatsappConfig({ WHATSAPP_PROVIDER: "nope" })).toThrow(/Invalid WhatsApp config/);
  });

  it("sends through the console provider without any network call", async () => {
    const result = await sendWhatsapp({ to: "+919876543210", message: "New quote request" });
    expect(result.provider).toBe("console");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires an international number and a message", async () => {
    await expect(sendWhatsapp({ to: "12345", message: "Hi" })).rejects.toThrow();
  });
});
