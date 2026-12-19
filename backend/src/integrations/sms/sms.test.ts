import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSmsConfig, resetSmsProviderForTests, sendSms } from "./index";

const fetchMock = vi.fn(() => {
  throw new Error("network must not be used");
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  resetSmsProviderForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
});

describe("sms integration", () => {
  it("defaults to the console provider and rejects unknown ones", () => {
    expect(loadSmsConfig({}).provider).toBe("console");
    expect(() => loadSmsConfig({ SMS_PROVIDER: "nope" })).toThrow(/Invalid SMS config/);
  });

  it("sends through the console provider without any network call", async () => {
    const result = await sendSms({ to: "+919876543210", message: "Your quote is ready" });
    expect(result.provider).toBe("console");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires an international number and a message", async () => {
    await expect(sendSms({ to: "9876543210", message: "Hi" })).rejects.toThrow();
    await expect(sendSms({ to: "+919876543210", message: "  " })).rejects.toThrow();
  });
});
