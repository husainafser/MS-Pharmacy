import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadEmailConfig, resetEmailProviderForTests, sendEmail } from "./index";

const fetchMock = vi.fn(() => {
  throw new Error("network must not be used");
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  resetEmailProviderForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockClear();
});

describe("email integration", () => {
  it("defaults to the console provider", () => {
    expect(loadEmailConfig({}).provider).toBe("console");
  });

  it("rejects an unknown provider", () => {
    expect(() => loadEmailConfig({ EMAIL_PROVIDER: "nope" })).toThrow(/Invalid email config/);
  });

  it("sends through the console provider without any network call", async () => {
    const result = await sendEmail({ to: "buyer@example.com", subject: "Quote", text: "Hello" });
    expect(result.provider).toBe("console");
    expect(result.id).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates the input before sending", async () => {
    await expect(sendEmail({ to: "not-an-email", subject: "Quote", text: "Hello" })).rejects.toThrow();
    await expect(sendEmail({ to: "buyer@example.com", subject: "", text: "Hello" })).rejects.toThrow();
  });
});
