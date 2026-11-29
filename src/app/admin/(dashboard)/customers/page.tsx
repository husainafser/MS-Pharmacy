import Link from "next/link";
import { EmptyState, ListToolbar, PageHeader, Pagination, TableCard } from "@/components/admin/list-kit";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listCustomers } from "@/features/admin/queries";
import { requirePermission } from "@/lib/authorization";
import { countryName } from "@/lib/countries";
import { formatDate } from "@/lib/format";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("view_quotes");
  const params = await searchParams;
  const q = firstParam(params.q);
  const result = await listCustomers({ search: q, page: pageParam(params.page) });
  return (
    <>
      <PageHeader eyebrow="Sales" title="Customers" description="Everyone who has sent a quote request, grouped by email address." />
      <ListToolbar search={q} searchPlaceholder="Name, company or email" resetHref="/admin/customers" />
      {result.items.length ? (
        <>
          <TableCard>
            <Table>
              <TableHeader><TableRow><TableHead>Customer</TableHead><TableHead className="hidden md:table-cell">Phone</TableHead><TableHead className="hidden sm:table-cell">Country</TableHead><TableHead className="text-right">Requests</TableHead><TableHead className="hidden lg:table-cell">Last request</TableHead></TableRow></TableHeader>
              <TableBody>
                {result.items.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>
                      <Link href={`/admin/customers/${customer.id}`} className="font-medium text-primary hover:underline">{customer.companyName ?? customer.fullName}</Link>
                      <p className="text-xs text-muted-foreground">{customer.companyName ? `${customer.fullName} · ` : ""}{customer.email}</p>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{customer.phone}</TableCell>
                    <TableCell className="hidden sm:table-cell">{countryName(customer.country)}</TableCell>
                    <TableCell className="text-right tabular-nums">{customer.requestCount}</TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{formatDate(customer.lastRequestAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/customers" params={{ q }} noun="customers" />
        </>
      ) : <div className="mt-4"><EmptyState title={q ? "No customers match your search" : "No customers yet"} description="Customers are added automatically when they send a quote request." /></div>}
    </>
  );
}
