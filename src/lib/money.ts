/**
 * Exact money arithmetic. Amounts are handled as integer paise (BigInt inside
 * calculations) and as fixed 2-decimal strings at the database boundary, so no
 * floating-point rounding ever touches a price, tax or total.
 */

export const MAX_UNIT_PRICE_PAISE = 9_999_999_999_99n; // numeric(12,2)
export const MAX_QUANTITY = 1_000_000;

const MONEY_PATTERN = /^\d{1,12}(?:\.\d{1,2})?$/;
const RATE_PATTERN = /^\d{1,3}(?:\.\d{1,2})?$/;

/** Site currency for new prices and quotations. Older rows may still be INR and carry their own currency. */
export const CURRENCY = "USD";
export type Currency = "USD" | "INR";

/**
 * Parse "$1,234.5", "1234.50" or "125" to integer minor units (cents/paise —
 * named "paise" throughout for historical reasons). Returns null when invalid or negative.
 */
export function parseMoneyToPaise(input: string | number | null | undefined): bigint | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).replace(/^\s*(?:US\$|\$|USD|₹|INR|Rs\.?)\s*/i, "").replaceAll(",", "").trim();
  if (!MONEY_PATTERN.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}

/** Parse a GST percentage such as "12", "12.5" or "18.00" to basis points (12% → 1200). */
export function parseRateToBasisPoints(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).replace(/%$/, "").trim();
  if (!RATE_PATTERN.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const bp = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return bp <= 10_000 ? bp : null;
}

export function paiseToDecimal(paise: bigint | number): string {
  const value = BigInt(paise);
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  return `${sign}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}

export function basisPointsToRate(bp: number): string {
  return `${Math.floor(bp / 100)}.${String(bp % 100).padStart(2, "0")}`;
}

const formatters: Record<Currency, Intl.NumberFormat> = {
  USD: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  INR: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 })
};

/** Display a stored decimal string (or minor units) as money. Display only — never use the result in maths. */
export function formatMoney(value: string | bigint | number, currency: string | null | undefined = CURRENCY): string {
  const paise = typeof value === "bigint" ? value : typeof value === "string" ? parseMoneyToPaise(value) ?? 0n : BigInt(Math.round(value * 100));
  const decimal = paiseToDecimal(paise);
  return (formatters[currency as Currency] ?? formatters.USD).format(Number(decimal));
}

export type QuoteLineInput = {
  quantity: number;
  unitPricePaise: bigint;
  gstRateBasisPoints: number;
};

export type QuoteLineTotals = {
  lineSubtotalPaise: bigint;
  discountSharePaise: bigint;
  taxPaise: bigint;
};

export type QuoteTotals = {
  lines: QuoteLineTotals[];
  subtotalPaise: bigint;
  discountPaise: bigint;
  taxablePaise: bigint;
  taxPaise: bigint;
  grandTotalPaise: bigint;
};

/** Round a non-negative rational numerator/denominator half-up. */
function divideHalfUp(numerator: bigint, denominator: bigint) {
  return (numerator * 2n + denominator) / (denominator * 2n);
}

/**
 * Calculate quotation totals.
 * - Subtotal = Σ quantity × unit price.
 * - The discount (capped at the subtotal) is split across lines in proportion to
 *   their subtotal; shares always add up exactly to the discount.
 * - GST is charged per line on (line subtotal − discount share), rounded half-up to the paisa.
 */
export function calculateQuoteTotals(lines: QuoteLineInput[], discountPaise: bigint = 0n): QuoteTotals {
  if (!lines.length) throw new Error("A quotation needs at least one line.");
  const subtotals = lines.map((line) => {
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QUANTITY) throw new Error("Quantity must be a whole number between 1 and 1,000,000.");
    if (line.unitPricePaise < 0n || line.unitPricePaise > MAX_UNIT_PRICE_PAISE) throw new Error("Unit price is out of range.");
    if (!Number.isInteger(line.gstRateBasisPoints) || line.gstRateBasisPoints < 0 || line.gstRateBasisPoints > 10_000) throw new Error("GST rate must be between 0% and 100%.");
    return BigInt(line.quantity) * line.unitPricePaise;
  });
  const subtotalPaise = subtotals.reduce((sum, value) => sum + value, 0n);
  const discount = discountPaise < 0n ? 0n : discountPaise > subtotalPaise ? subtotalPaise : discountPaise;

  // Largest-remainder allocation of the discount.
  const shares = subtotals.map((value) => (subtotalPaise ? (discount * value) / subtotalPaise : 0n));
  let remaining = discount - shares.reduce((sum, value) => sum + value, 0n);
  const order = subtotals
    .map((value, index) => ({ index, remainder: subtotalPaise ? (discount * value) % subtotalPaise : 0n }))
    .sort((a, b) => (a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1));
  for (const { index } of order) {
    if (remaining <= 0n) break;
    shares[index] += 1n;
    remaining -= 1n;
  }

  const lineTotals = lines.map((line, index) => {
    const taxable = subtotals[index] - shares[index];
    return { lineSubtotalPaise: subtotals[index], discountSharePaise: shares[index], taxPaise: divideHalfUp(taxable * BigInt(line.gstRateBasisPoints), 10_000n) };
  });
  const taxPaise = lineTotals.reduce((sum, line) => sum + line.taxPaise, 0n);
  const taxablePaise = subtotalPaise - discount;
  return { lines: lineTotals, subtotalPaise, discountPaise: discount, taxablePaise, taxPaise, grandTotalPaise: taxablePaise + taxPaise };
}
