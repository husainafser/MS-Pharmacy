import Link from "next/link";
import { FileSpreadsheet, Plus } from "lucide-react";
import { EmptyState, ListToolbar, PageHeader, Pagination, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAdminMedicines, listAllCategories, type MedicineStatus } from "@/features/catalogue/admin-queries";
import { requirePermission } from "@/lib/authorization";
import { formatDate } from "@/lib/format";
import { ProductThumb } from "@/components/site/product-thumb";
import { formatMoney } from "@/lib/money";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";
import { can } from "@/lib/permissions";

export const metadata = { title: "Medicines" };

const statuses: { value: MedicineStatus; label: string }[] = [
  { value: "published", label: "Published" },
  { value: "draft", label: "Draft" },
  { value: "archived", label: "Archived" }
];

export default async function AdminCataloguePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const staff = await requirePermission("view_catalogue");
  const params = await searchParams;
  const q = firstParam(params.q);
  const statusParam = firstParam(params.status);
  const status = statuses.some((s) => s.value === statusParam) ? (statusParam as MedicineStatus) : undefined;
  const categoryParam = firstParam(params.category);
  const [result, categories] = await Promise.all([
    listAdminMedicines({ search: q, status, categoryId: categoryParam === "none" || /^[0-9a-f-]{36}$/i.test(categoryParam ?? "") ? categoryParam : undefined, page: pageParam(params.page) }),
    listAllCategories()
  ]);
  const canManage = can(staff.role, "manage_catalogue");

  return (
    <>
      <PageHeader
        eyebrow="Catalogue"
        title="Medicines"
        description="Only published medicines appear on the website. Those without a price show “Price on request”."
        actions={canManage ? (
          <>
            <Button asChild variant="outline"><Link href="/admin/catalogue/imports"><FileSpreadsheet className="size-4" aria-hidden="true" />Import</Link></Button>
            <Button asChild><Link href="/admin/catalogue/new"><Plus className="size-4" aria-hidden="true" />Add medicine</Link></Button>
          </>
        ) : null}
      />
      <ListToolbar
        search={q}
        searchPlaceholder="Name, SKU, generic or manufacturer"
        resetHref="/admin/catalogue"
        filters={[
          { name: "status", label: "Status", value: status, options: statuses },
          { name: "category", label: "Category", value: categoryParam, options: [{ value: "none", label: "No category" }, ...categories.map((c) => ({ value: c.id, label: c.name }))] }
        ]}
      />
      {result.items.length ? (
        <>
          <TableCard>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medicine</TableHead>
                  <TableHead className="hidden md:table-cell">Category</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((medicine) => (
                  <TableRow key={medicine.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <ProductThumb photoId={medicine.photoId} imageUrl={medicine.imageUrl} />
                        <div className="min-w-0">
                          <Link href={`/admin/catalogue/${medicine.id}`} className="font-medium text-primary hover:underline">{medicine.productName}</Link>
                          <p className="text-xs text-muted-foreground"><span className="font-mono">{medicine.sku}</span>{medicine.strength ? ` · ${medicine.strength}` : ""}{medicine.prescriptionRequired ? <Badge variant="outline" className="ml-2 border-red-200 px-1 py-0 text-[10px] text-red-800">Rx</Badge> : null}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{medicine.category ?? <span className="text-muted-foreground">—</span>}</TableCell>
                    <TableCell className="text-right tabular-nums">{medicine.unitPrice ? <>{formatMoney(medicine.unitPrice, medicine.currency)}<span className="block text-xs text-muted-foreground">GST {medicine.gstRate}%</span></> : <span className="text-warning">No price</span>}</TableCell>
                    <TableCell><StatusBadge status={medicine.status} /></TableCell>
                    <TableCell className="hidden whitespace-nowrap text-sm text-muted-foreground lg:table-cell">{formatDate(medicine.updatedAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/catalogue" params={{ q, status, category: categoryParam }} noun="medicines" />
        </>
      ) : (
        <div className="mt-4">
          <EmptyState
            title={q || status || categoryParam ? "No medicines match these filters" : "No medicines yet"}
            description={canManage ? "Add medicines one at a time or import a spreadsheet." : undefined}
            action={canManage ? <Button asChild><Link href="/admin/catalogue/new">Add medicine</Link></Button> : undefined}
          />
        </div>
      )}
    </>
  );
}
