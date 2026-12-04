import Link from "next/link";
import { EmptyState, ListToolbar, PageHeader, Pagination, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listQuotations } from "@/features/quotations/queries";
import { quotationStatuses, type QuotationStatus } from "@/features/quotations/status";
import { requirePermission } from "@/lib/authorization";
import { formatDate, humanize, todayIso } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";

export const metadata = { title: "Quotations" };

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("view_quotes");
  const params = await searchParams;
  const q = firstParam(params.q);
  const statusParam = firstParam(params.status);
  const status = (quotationStatuses as readonly string[]).includes(statusParam ?? "") ? (statusParam as QuotationStatus) : undefined;
  const result = await listQuotations({ search: q, status, page: pageParam(params.page) });
  const today = todayIso();

  return (
    <>
      <PageHeader eyebrow="Sales" title="Quotations" description="Create quotations from quote requests. Drafts can be edited; sent quotations are locked." />
      <ListToolbar search={q} searchPlaceholder="Quote number, request, customer" resetHref="/admin/quotations" filters={[{ name: "status", label: "Status", value: status, options: quotationStatuses.map((s) => ({ value: s, label: humanize(s) })) }]} />
      {result.items.length ? (
        <>
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quotation</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="hidden md:table-cell">Valid until</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((quotation) => (
                  <TableRow key={quotation.id}>
                    <TableCell>
                      <Link href={`/admin/quotations/${quotation.id}`} className="font-mono text-sm font-medium text-primary hover:underline">{quotation.quoteNumber}</Link>
                      <p className="font-mono text-xs text-muted-foreground">{quotation.reference}</p>
                    </TableCell>
                    <TableCell>{quotation.companyName ?? quotation.fullName}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatMoney(quotation.grandTotal, quotation.currency)}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className={quotation.status === "sent" && quotation.validUntil < today ? "font-medium text-warning" : undefined}>{formatDate(quotation.validUntil)}</span>
                    </TableCell>
                    <TableCell><StatusBadge status={quotation.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/quotations" params={{ q, status }} noun="quotations" />
        </>
      ) : (
        <div className="mt-4"><EmptyState title={q || status ? "No quotations match these filters" : "No quotations yet"} description="Open a quote request and choose “Create quotation”." action={<Link href="/admin/quote-requests" className="text-sm font-medium text-primary hover:underline">Go to quote requests</Link>} /></div>
      )}
    </>
  );
}
