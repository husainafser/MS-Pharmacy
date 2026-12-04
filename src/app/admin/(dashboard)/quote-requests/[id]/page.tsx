import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, MessageCircle, Phone } from "lucide-react";
import { ActionButton } from "@/components/forms/action-button";
import { StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createQuotationFromRequest } from "@/features/quotations/actions";
import { resendQuoteRequestNotification, setQuoteRequestStatus } from "@/features/quote-requests/actions";
import { getQuoteRequest } from "@/features/quote-requests/queries";
import { requirePermission } from "@/lib/authorization";
import { countryName } from "@/lib/countries";
import { formatDateTime } from "@/lib/format";
import { formatMoney, parseMoneyToPaise } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Quote request" };

export default async function QuoteRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePermission("view_quotes");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getQuoteRequest(id);
  if (!data) notFound();
  const { request, items } = data;
  const canManage = can(staff.role, "manage_quotes");
  const whatsappNumber = request.phone.replace(/[^\d]/g, "");

  const details: [string, string | null][] = [
    ["Full name", request.fullName],
    ["Company", request.companyName],
    ["Email", request.email],
    ["Phone", request.phone],
    ["Country", countryName(request.country)],
    ["City", request.city],
    ["Address", request.address],
    ["Postal code", request.postalCode],
    ["Tax ID", request.taxId]
  ];

  return (
    <>
      <Link href="/admin/quote-requests" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />All requests</Link>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold sm:text-3xl">{request.reference}</h1>
            <StatusBadge status={request.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Received {formatDateTime(request.createdAt)}{data.reviewerName ? ` · last handled by ${data.reviewerName}` : ""}</p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            {request.status !== "closed" && !data.hasActiveQuotation ? (
              <ActionButton action={createQuotationFromRequest} fields={{ quoteRequestId: request.id }} variant="default" size="default" pendingText="Creating…">Create quotation</ActionButton>
            ) : null}
            {request.status === "submitted" ? <ActionButton action={setQuoteRequestStatus} fields={{ id: request.id, status: "under_review" }} size="default">Mark under review</ActionButton> : null}
            {request.status === "closed" ? <ActionButton action={setQuoteRequestStatus} fields={{ id: request.id, status: "under_review" }} size="default">Reopen</ActionButton> : null}
            {request.status !== "closed" ? (
              <ActionButton action={setQuoteRequestStatus} fields={{ id: request.id, status: "closed" }} size="default" variant="outline"
                confirm={{ title: "Close this request?", description: "Use this when no quotation will be sent (for example, a duplicate or spam). You can reopen it later.", confirmLabel: "Close request" }}>
                Close
              </ActionButton>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Requested medicines ({items.length})</CardTitle></CardHeader>
            <CardContent className="px-0 pb-0">
              <TableCard>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Medicine</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Current price</TableHead>
                      <TableHead className="hidden text-right sm:table-cell">Indicative total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <p className="font-medium">{item.productName}</p>
                          <p className="text-xs text-muted-foreground">{[item.sku, item.strength, item.packSize].filter(Boolean).join(" · ")}{item.medicineStatus && item.medicineStatus !== "published" ? ` · now ${item.medicineStatus}` : ""}</p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{item.quantity.toLocaleString("en-IN")}</TableCell>
                        <TableCell className="text-right tabular-nums">{item.unitPrice ? formatMoney(item.unitPrice, item.currency) : <span className="text-warning">No price</span>}</TableCell>
                        <TableCell className="hidden text-right tabular-nums sm:table-cell">{item.unitPrice ? formatMoney((parseMoneyToPaise(item.unitPrice) ?? 0n) * BigInt(item.quantity), item.currency) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableCard>
              <p className="px-6 py-3 text-xs text-muted-foreground">Indicative totals use today’s catalogue prices before GST. The quotation fixes prices when it is created.</p>
            </CardContent>
          </Card>
          {request.notes ? (
            <Card>
              <CardHeader><CardTitle className="text-base">Customer notes</CardTitle></CardHeader>
              <CardContent><p className="whitespace-pre-wrap text-sm">{request.notes}</p></CardContent>
            </Card>
          ) : null}
          {data.quotations.length ? (
            <Card>
              <CardHeader><CardTitle className="text-base">Quotations</CardTitle></CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {data.quotations.map((quotation) => (
                    <li key={quotation.id} className="flex items-center justify-between py-2 text-sm">
                      <Link href={`/admin/quotations/${quotation.id}`} className="font-mono font-medium text-primary hover:underline">{quotation.quoteNumber}</Link>
                      <span className="flex items-center gap-3"><span className="tabular-nums">{formatMoney(quotation.grandTotal, quotation.currency)}</span><StatusBadge status={quotation.status} /></span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Contact details</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-2 text-sm">
                {details.filter(([, value]) => value).map(([label, value]) => (
                  <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={`mailto:${request.email}?subject=${encodeURIComponent(`Your quote request ${request.reference}`)}`} className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted"><Mail className="size-4" aria-hidden="true" />Email</a>
                <a href={`tel:${request.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted"><Phone className="size-4" aria-hidden="true" />Call</a>
                <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm hover:bg-muted"><MessageCircle className="size-4" aria-hidden="true" />WhatsApp</a>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Team notifications</CardTitle></CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <p>Email: {request.notifiedEmailAt ? <span className="text-success">sent {formatDateTime(request.notifiedEmailAt)}</span> : <span className="text-warning">not sent</span>}</p>
              <p>WhatsApp: {request.notifiedWhatsappAt ? <span className="text-success">sent {formatDateTime(request.notifiedWhatsappAt)}</span> : <span className="text-warning">not sent</span>}</p>
              {canManage && (!request.notifiedEmailAt || !request.notifiedWhatsappAt) ? <div><ActionButton action={resendQuoteRequestNotification} fields={{ id: request.id }}>Retry notifications</ActionButton></div> : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
