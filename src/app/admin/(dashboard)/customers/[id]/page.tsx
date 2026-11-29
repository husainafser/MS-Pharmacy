import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCustomer } from "@/features/admin/queries";
import { requirePermission } from "@/lib/authorization";
import { countryName } from "@/lib/countries";
import { formatDate, formatDateTime } from "@/lib/format";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("view_quotes");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getCustomer(id);
  if (!data) notFound();
  const { customer, requests } = data;
  return (
    <>
      <Link href="/admin/customers" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />All customers</Link>
      <h1 className="mt-4 font-serif text-3xl font-bold">{customer.companyName ?? customer.fullName}</h1>
      <p className="mt-1 text-sm text-muted-foreground">First request {formatDate(customer.createdAt)}</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit">
          <CardHeader><CardTitle className="text-base">Details from first request</CardTitle></CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <p>{customer.fullName}</p>
            <p className="break-words">{customer.email}</p>
            <p>{customer.phone}</p>
            <p className="text-muted-foreground">{countryName(customer.country)}</p>
            <p className="mt-2 text-xs text-muted-foreground">Each request below keeps the details exactly as submitted, which may differ.</p>
          </CardContent>
        </Card>
        <div className="min-w-0">
          <h2 className="font-serif text-xl font-semibold">Requests</h2>
          <TableCard>
            <Table>
              <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead className="hidden md:table-cell">Submitted as</TableHead><TableHead>Status</TableHead><TableHead className="hidden sm:table-cell">Received</TableHead></TableRow></TableHeader>
              <TableBody>
                {requests.map((request) => (
                  <TableRow key={request.id}>
                    <TableCell><Link href={`/admin/quote-requests/${request.id}`} className="font-mono text-sm text-primary hover:underline">{request.reference}</Link></TableCell>
                    <TableCell className="hidden text-sm md:table-cell">{request.fullName}{request.companyName ? ` · ${request.companyName}` : ""} · {request.city}</TableCell>
                    <TableCell><StatusBadge status={request.status} /></TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">{formatDateTime(request.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        </div>
      </div>
    </>
  );
}
