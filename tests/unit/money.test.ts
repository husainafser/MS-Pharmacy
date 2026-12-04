import { describe, expect, it } from "vitest";
import { basisPointsToRate, calculateQuoteTotals, formatMoney, paiseToDecimal, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";

describe("parseMoneyToPaise", () => {
  it.each([
    ["125", 12500n],
    ["125.5", 12550n],
    ["125.50", 12550n],
    ["₹125.50", 12550n],
    ["₹ 1,25,000.05", 12500005n],
    ["Rs. 10", 1000n],
    ["INR 0.01", 1n],
    ["$49.99", 4999n],
    ["USD 1,250", 125000n],
    [0, 0n],
    ["0", 0n]
  ])("parses %s", (input, expected) => {
    expect(parseMoneyToPaise(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "1.234", "1e5", "12.3.4", null, undefined, "9999999999999"])("rejects %s", (input) => {
    expect(parseMoneyToPaise(input as string)).toBeNull();
  });

  it("never introduces floating-point error", () => {
    // 0.1 + 0.2 style values must stay exact.
    expect(paiseToDecimal(parseMoneyToPaise("0.10")! + parseMoneyToPaise("0.20")!)).toBe("0.30");
  });
});

describe("parseRateToBasisPoints", () => {
  it.each([["12", 1200], ["12.5", 1250], ["18.00", 1800], ["0", 0], ["100", 10000], ["5%", 500]])("parses %s", (input, expected) => {
    expect(parseRateToBasisPoints(input)).toBe(expected);
  });
  it.each(["100.01", "-1", "abc", "12.345", ""])("rejects %s", (input) => {
    expect(parseRateToBasisPoints(input)).toBeNull();
  });
  it("round-trips", () => {
    expect(basisPointsToRate(1250)).toBe("12.50");
    expect(basisPointsToRate(5)).toBe("0.05");
  });
});

describe("calculateQuoteTotals", () => {
  it("computes subtotal, GST and total per line", () => {
    const totals = calculateQuoteTotals([
      { quantity: 3, unitPricePaise: 12550n, gstRateBasisPoints: 1200 }, // 376.50 + 45.18
      { quantity: 1, unitPricePaise: 10000n, gstRateBasisPoints: 500 } //   100.00 + 5.00
    ]);
    expect(totals.subtotalPaise).toBe(47650n);
    expect(totals.taxPaise).toBe(4518n + 500n);
    expect(totals.grandTotalPaise).toBe(47650n + 5018n);
  });

  it("rounds tax half-up to the paisa", () => {
    // 0.05 × 10% = 0.005 → 0.01
    const totals = calculateQuoteTotals([{ quantity: 1, unitPricePaise: 5n, gstRateBasisPoints: 1000 }]);
    expect(totals.taxPaise).toBe(1n);
  });

  it("splits a discount across lines so the shares add up exactly", () => {
    const totals = calculateQuoteTotals(
      [
        { quantity: 1, unitPricePaise: 100n, gstRateBasisPoints: 1200 },
        { quantity: 1, unitPricePaise: 100n, gstRateBasisPoints: 1200 },
        { quantity: 1, unitPricePaise: 100n, gstRateBasisPoints: 1200 }
      ],
      100n
    );
    const shares = totals.lines.map((line) => line.discountSharePaise);
    expect(shares.reduce((a, b) => a + b, 0n)).toBe(100n);
    expect(shares).toEqual([34n, 33n, 33n]);
    expect(totals.taxablePaise).toBe(200n);
  });

  it("caps the discount at the subtotal and ignores negatives", () => {
    expect(calculateQuoteTotals([{ quantity: 1, unitPricePaise: 1000n, gstRateBasisPoints: 0 }], 5000n).discountPaise).toBe(1000n);
    expect(calculateQuoteTotals([{ quantity: 1, unitPricePaise: 1000n, gstRateBasisPoints: 0 }], -5n).discountPaise).toBe(0n);
  });

  it("applies GST after the discount", () => {
    const totals = calculateQuoteTotals([{ quantity: 10, unitPricePaise: 10000n, gstRateBasisPoints: 1800 }], 10000n);
    expect(totals.taxablePaise).toBe(90000n);
    expect(totals.taxPaise).toBe(16200n);
    expect(totals.grandTotalPaise).toBe(106200n);
  });

  it("handles very large amounts exactly", () => {
    const totals = calculateQuoteTotals([{ quantity: 1_000_000, unitPricePaise: 999_999_999_99n, gstRateBasisPoints: 2800 }]);
    expect(totals.subtotalPaise).toBe(99_999_999_999_000_000n);
    expect(totals.taxPaise).toBe(27_999_999_999_720_000n);
  });

  it.each([
    [{ quantity: 0, unitPricePaise: 100n, gstRateBasisPoints: 0 }],
    [{ quantity: 1.5, unitPricePaise: 100n, gstRateBasisPoints: 0 }],
    [{ quantity: 1, unitPricePaise: -1n, gstRateBasisPoints: 0 }],
    [{ quantity: 1, unitPricePaise: 100n, gstRateBasisPoints: 10001 }]
  ])("rejects invalid line %o", (line) => {
    expect(() => calculateQuoteTotals([line])).toThrow();
  });

  it("rejects an empty quotation", () => {
    expect(() => calculateQuoteTotals([])).toThrow();
  });
});

describe("formatMoney", () => {
  it("formats US dollars by default", () => {
    expect(formatMoney("125000.5")).toBe("$125,000.50");
    expect(formatMoney(12550n)).toBe("$125.50");
  });

  it("formats legacy rupee amounts with Indian grouping", () => {
    expect(formatMoney("125000.5", "INR")).toBe("₹1,25,000.50");
  });
});
