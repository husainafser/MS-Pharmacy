import Link from "next/link";
import { EmptyState, ListToolbar, PageHeader, Pagination, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listQuoteRequests, type QuoteRequestStatus } from "@/features/quote-requests/queries";
import { requirePermission } from "@/lib/authorization";
import { countryName } from "@/lib/countries";
import { formatDateTime } from "@/lib/format";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";

export const metadata = { title: "Quote requests" };

const statuses: { value: QuoteRequestStatus; label: string }[] = [
  { value: "submitted", label: "New" },
  { value: "under_review", label: "Under review" },
  { value: "converted", label: "Quotation created" },
  { value: "closed", label: "Closed" }
];

export default async function QuoteRequestsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("view_quotes");
  const params = await searchParams;
  const q = firstParam(params.q);
  const statusParam = firstParam(params.status);
  const status = statuses.some((s) => s.value === statusParam) ? (statusParam as QuoteRequestStatus) : undefined;
  const result = await listQuoteRequests({ search: q, status, page: pageParam(params.page) });

  return (
    <>
      <PageHeader eyebrow="Sales" title="Quote requests" description="Requests submitted on the website. Open one to review it and create a quotation." />
      <ListToolbar search={q} searchPlaceholder="Reference, name, company or email" resetHref="/admin/quote-requests" filters={[{ name: "status", label: "Status", value: status, options: statuses }]} />
      {result.items.length ? (
        <>
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="hidden md:table-cell">Country</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">Received</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell><Link href={`/admin/quote-requests/${request.id}`} className="font-mono text-sm font-medium text-primary hover:underline">{request.reference}</Link></TableCell>
                    <TableCell>
                      <p className="font-medium">{request.companyName ?? request.fullName}</p>
                      <p className="text-xs text-muted-foreground">{request.companyName ? `${request.fullName} · ` : ""}{request.email}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{countryName(request.country)}</TableCell>
                    <TableCell className="text-right tabular-nums">{request.itemCount}</TableCell>
                    <TableCell><StatusBadge status={request.status} label={statuses.find((s) => s.value === request.status)?.label} /></TableCell>
                    <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground sm:table-cell">{formatDateTime(request.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/quote-requests" params={{ q, status }} noun="requests" />
        </>
      ) : (
        <div className="mt-4"><EmptyState title={q || status ? "No requests match these filters" : "No quote requests yet"} description={q || status ? "Try clearing the filters." : "Requests appear here as soon as a customer submits the form on the website."} /></div>
      )}
    </>
  );
}
