"use client";

import { useActionState, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, idle, SubmitButton, useActionToast } from "@/components/forms/form-kit";
import { saveQuotationDraft } from "@/features/quotations/actions";
import { calculateQuoteTotals, formatMoney, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";

type Line = { id: string; name: string; detail: string; quantity: number; unitPrice: string; gstRate: string };

export function QuotationEditor({ quotationId, currency, lines: initialLines, discount: initialDiscount, validUntil, terms }: { quotationId: string; currency: string; lines: Line[]; discount: string; validUntil: string; terms: string }) {
  const symbol = currency === "INR" ? "₹" : "$";
  const [state, action] = useActionState(saveQuotationDraft, idle);
  useActionToast(state);
  const [lines, setLines] = useState(initialLines.map((line) => ({ ...line, quantity: String(line.quantity) })));
  const [discount, setDiscount] = useState(initialDiscount === "0.00" ? "" : initialDiscount);
  const errors = state.fieldErrors ?? {};

  // Live preview only — the server recalculates everything on save.
  const preview = useMemo(() => {
    try {
      return calculateQuoteTotals(
        lines.map((line) => ({ quantity: Number(line.quantity) || 1, unitPricePaise: parseMoneyToPaise(line.unitPrice) ?? 0n, gstRateBasisPoints: parseRateToBasisPoints(line.gstRate) ?? 0 })),
        parseMoneyToPaise(discount || "0") ?? 0n
      );
    } catch {
      return null;
    }
  }, [lines, discount]);

  const update = (index: number, field: "quantity" | "unitPrice" | "gstRate", value: string) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, [field]: value } : line)));

  return (
    <form action={action} noValidate>
      <input type="hidden" name="quotationId" value={quotationId} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Edit draft</CardTitle>
          <CardDescription>Set quantities, unit prices (per pack, before GST) and GST rates. Totals update as you type and are recalculated when you save.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ul className="grid gap-3">
            {lines.map((line, index) => {
              const zero = (parseMoneyToPaise(line.unitPrice) ?? 0n) === 0n;
              return (
                <li key={line.id} className="rounded-lg border p-3">
                  <input type="hidden" name={`lines.${index}.id`} value={line.id} />
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                    <p className="font-medium">{line.name}</p>
                    <p className="text-sm tabular-nums text-muted-foreground">{preview ? formatMoney(preview.lines[index].lineSubtotalPaise, currency) : "—"}</p>
                  </div>
                  {line.detail ? <p className="text-xs text-muted-foreground">{line.detail}</p> : null}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <label className="grid gap-1 text-xs font-medium">Quantity
                      <Input name={`lines.${index}.quantity`} inputMode="numeric" value={line.quantity} onChange={(e) => update(index, "quantity", e.target.value)} className="tabular-nums" />
                    </label>
                    <label className="grid gap-1 text-xs font-medium">Unit price ({symbol})
                      <Input name={`lines.${index}.unitPrice`} inputMode="decimal" value={line.unitPrice} onChange={(e) => update(index, "unitPrice", e.target.value)} aria-invalid={zero || undefined} className="tabular-nums" />
                    </label>
                    <label className="grid gap-1 text-xs font-medium">GST %
                      <Input name={`lines.${index}.gstRate`} inputMode="decimal" value={line.gstRate} onChange={(e) => update(index, "gstRate", e.target.value)} className="tabular-nums" />
                    </label>
                  </div>
                  {zero ? <p className="mt-1 text-xs text-warning">Set a price before sending.</p> : null}
                </li>
              );
            })}
          </ul>
          {errors.lines ? <p className="text-sm text-destructive" role="alert">Check the quantities, prices and GST rates above.</p> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Discount (${symbol}, before GST)`} name="discount" error={errors.discount}>
              {(p) => <Input {...p} inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0.00" />}
            </Field>
            <Field label="Valid until" name="validUntil" required error={errors.validUntil}>
              {(p) => <Input {...p} type="date" defaultValue={state.values?.validUntil ?? validUntil} />}
            </Field>
          </div>
          <Field label="Terms shown on the quotation" name="terms" required error={errors.terms}>
            {(p) => <Textarea {...p} rows={5} defaultValue={state.values?.terms ?? terms} maxLength={4000} />}
          </Field>

          {preview ? (
            <dl className="grid gap-1 rounded-lg bg-muted/50 p-4 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{formatMoney(preview.subtotalPaise, currency)}</dd></div>
              {preview.discountPaise > 0n ? <div className="flex justify-between"><dt>Discount</dt><dd className="tabular-nums">−{formatMoney(preview.discountPaise, currency)}</dd></div> : null}
              <div className="flex justify-between"><dt>GST</dt><dd className="tabular-nums">{formatMoney(preview.taxPaise, currency)}</dd></div>
              <div className="flex justify-between border-t pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatMoney(preview.grandTotalPaise, currency)}</dd></div>
            </dl>
          ) : <p className="text-sm text-warning">Fix the highlighted values to see totals.</p>}

          <FormError state={state} />
          <div><SubmitButton pendingText="Saving draft…">Save draft</SubmitButton></div>
        </CardContent>
      </Card>
    </form>
  );
}
