import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download } from "lucide-react";
import { ActionButton } from "@/components/forms/action-button";
import { QuotationEditor } from "@/components/admin/quotation-editor";
import { StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { transitionQuotation } from "@/features/quotations/actions";
import { getQuotation } from "@/features/quotations/queries";
import { nextQuotationStatuses, transitionLabels } from "@/features/quotations/status";
import { requirePermission } from "@/lib/authorization";
import { countryName } from "@/lib/countries";
import { formatDate, formatDateTime, todayIso } from "@/lib/format";
import { calculateQuoteTotals, formatMoney, parseMoneyToPaise, parseRateToBasisPoints } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Quotation" };

const confirmations: Partial<Record<string, { title: string; description: string }>> = {
  sent: { title: "Mark this quotation as sent?", description: "It will be locked for editing. Download the PDF and send it to the customer by email or WhatsApp." },
  cancelled: { title: "Cancel this quotation?", description: "It will be kept for your records. You can then create a new quotation from the same request." },
  rejected: { title: "Record that the customer rejected it?", description: "This cannot be undone. You can create a revised quotation from the request afterwards." },
  accepted: { title: "Record that the customer accepted it?", description: "This cannot be undone." },
  expired: { title: "Mark as expired?", description: "This cannot be undone." }
};

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePermission("view_quotes");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const detail = await getQuotation(id);
  if (!detail) notFound();
  const { quotation, request, items } = detail;
  const canManage = can(staff.role, "manage_quotes");
  const isDraft = quotation.status === "draft";
  const totals = calculateQuoteTotals(items.map((item) => ({ quantity: item.quantity, unitPricePaise: parseMoneyToPaise(item.unitPrice) ?? 0n, gstRateBasisPoints: parseRateToBasisPoints(item.gstRate) ?? 0 })), parseMoneyToPaise(quotation.discount) ?? 0n);
  const pastValidity = quotation.status === "sent" && quotation.validUntil < todayIso();

  return (
    <>
      <Link href="/admin/quotations" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />All quotations</Link>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold sm:text-3xl">{quotation.quoteNumber}</h1>
            <StatusBadge status={quotation.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            For request <Link href={`/admin/quote-requests/${request.id}`} className="font-mono text-primary hover:underline">{request.reference}</Link> · created {formatDateTime(quotation.createdAt)}{detail.createdByName ? ` by ${detail.createdByName}` : ""}
          </p>
          {pastValidity ? <p className="mt-2 text-sm font-medium text-warning">The validity date has passed — consider marking it expired.</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><a href={`/api/documents/quotes/${quotation.id}`} download><Download className="size-4" aria-hidden="true" />{isDraft ? "Preview PDF" : "Download PDF"}</a></Button>
          {canManage ? nextQuotationStatuses(quotation.status).map((next) => (
            <ActionButton key={next} action={transitionQuotation} fields={{ quotationId: quotation.id, nextStatus: next }} size="default"
              variant={next === "sent" || next === "accepted" ? "default" : next === "cancelled" || next === "rejected" ? "destructive" : "outline"}
              confirm={confirmations[next] ? { ...confirmations[next]!, confirmLabel: transitionLabels[next] } : undefined}>
              {transitionLabels[next]}
            </ActionButton>
          )) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {isDraft && canManage ? (
            <QuotationEditor
              quotationId={quotation.id}
              currency={quotation.currency}
              discount={quotation.discount}
              validUntil={quotation.validUntil}
              terms={quotation.termsSnapshot}
              lines={items.map((item) => ({ id: item.id, name: item.productNameSnapshot, detail: [item.skuSnapshot, item.strengthSnapshot, item.packSizeSnapshot].filter(Boolean).join(" · "), quantity: item.quantity, unitPrice: item.unitPrice, gstRate: item.gstRate }))}
            />
          ) : (
            <Card>
              <CardHeader><CardTitle className="text-base">Items</CardTitle></CardHeader>
              <CardContent className="px-0 pb-0">
                <TableCard>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Medicine</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="hidden text-right sm:table-cell">Unit price</TableHead>
                        <TableHead className="hidden text-right sm:table-cell">GST</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item, index) => (
                        <TableRow key={item.id}>
                          <TableCell><p className="font-medium">{item.productNameSnapshot}</p><p className="text-xs text-muted-foreground">{[item.skuSnapshot, item.strengthSnapshot, item.packSizeSnapshot].filter(Boolean).join(" · ")}</p><p className="text-xs text-muted-foreground tabular-nums sm:hidden">{formatMoney(item.unitPrice, quotation.currency)} each · GST {item.gstRate}%</p></TableCell>
                          <TableCell className="text-right tabular-nums">{item.quantity.toLocaleString("en-US")}</TableCell>
                          <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatMoney(item.unitPrice, quotation.currency)}</TableCell>
                          <TableCell className="hidden text-right tabular-nums sm:table-cell">{item.gstRate}%</TableCell>
                          <TableCell className="text-right tabular-nums">{formatMoney(totals.lines[index].lineSubtotalPaise, quotation.currency)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                    <TableFooter>
                      <TableRow><TableCell colSpan={2} className="hidden sm:table-cell" /><TableCell colSpan={2} className="text-right">Subtotal</TableCell><TableCell className="text-right tabular-nums">{formatMoney(totals.subtotalPaise, quotation.currency)}</TableCell></TableRow>
                      {totals.discountPaise > 0n ? <TableRow><TableCell colSpan={2} className="hidden sm:table-cell" /><TableCell colSpan={2} className="text-right">Discount</TableCell><TableCell className="text-right tabular-nums">−{formatMoney(totals.discountPaise, quotation.currency)}</TableCell></TableRow> : null}
                      <TableRow><TableCell colSpan={2} className="hidden sm:table-cell" /><TableCell colSpan={2} className="text-right">GST</TableCell><TableCell className="text-right tabular-nums">{formatMoney(totals.taxPaise, quotation.currency)}</TableCell></TableRow>
                      <TableRow><TableCell colSpan={2} className="hidden sm:table-cell" /><TableCell colSpan={2} className="text-right font-semibold">Total</TableCell><TableCell className="text-right font-semibold tabular-nums">{formatMoney(totals.grandTotalPaise, quotation.currency)}</TableCell></TableRow>
                    </TableFooter>
                  </Table>
                </TableCard>
              </CardContent>
            </Card>
          )}
          {!isDraft ? (
            <Card className="mt-6">
              <CardHeader><CardTitle className="text-base">Terms</CardTitle></CardHeader>
              <CardContent><p className="whitespace-pre-wrap text-sm text-muted-foreground">{quotation.termsSnapshot}</p></CardContent>
            </Card>
          ) : null}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Customer</CardTitle></CardHeader>
            <CardContent className="grid gap-1 text-sm">
              <p className="font-medium">{request.companyName ?? request.fullName}</p>
              {request.companyName ? <p>{request.fullName}</p> : null}
              <p className="break-words">{request.email}</p>
              <p>{request.phone}</p>
              <p className="text-muted-foreground">{[request.city, countryName(request.country)].join(", ")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Summary</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Total</dt><dd className="font-semibold tabular-nums">{formatMoney(quotation.grandTotal, quotation.currency)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Valid until</dt><dd>{formatDate(quotation.validUntil)}</dd></div>
                {quotation.sentAt ? <div className="flex justify-between"><dt className="text-muted-foreground">Sent</dt><dd>{formatDateTime(quotation.sentAt)}</dd></div> : null}
                {quotation.decidedAt ? <div className="flex justify-between"><dt className="text-muted-foreground">Closed</dt><dd>{formatDateTime(quotation.decidedAt)}</dd></div> : null}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
