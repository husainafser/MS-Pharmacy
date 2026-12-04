import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { ImportUploadForm } from "@/components/admin/import-upload-form";
import { EmptyState, PageHeader, Pagination, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listImportBatches } from "@/features/imports/queries";
import { MAX_IMPORT_ROWS } from "@/features/imports/validation";
import { requirePermission } from "@/lib/authorization";
import { formatDateTime } from "@/lib/format";
import { pageParam, type SearchParams } from "@/lib/pagination";

export const metadata = { title: "Imports" };

export default async function ImportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("manage_catalogue");
  const result = await listImportBatches(pageParam((await searchParams).page));
  return (
    <>
      <Link href="/admin/catalogue" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />Medicines</Link>
      <div className="mt-4"><PageHeader eyebrow="Catalogue" title="Import medicines" description="Upload a spreadsheet to add or update many medicines at once. You review every row before anything changes." /></div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">1. Upload a file</CardTitle></CardHeader>
          <CardContent><ImportUploadForm /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">File format</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm text-muted-foreground">
            <p>.xlsx or UTF-8 .csv, up to 4 MB and {MAX_IMPORT_ROWS.toLocaleString("en-IN")} rows. The first row must contain column headings.</p>
            <p><strong className="text-foreground">Required:</strong> SKU, Product Name. <strong className="text-foreground">Optional:</strong> Generic Name, Strength, Dosage Form, Manufacturer, Pack Size, Category, Image URL, Unit Price USD, GST Rate, Prescription Required (yes/no), Publish (yes/no), Description, Composition.</p>
            <p>Existing SKUs are updated; new SKUs are added as drafts unless Publish is “yes”. A changed price is saved as a new price with history.</p>
            <a href="/api/admin/import-template" className="inline-flex w-fit items-center gap-1.5 font-medium text-primary hover:underline"><Download className="size-4" aria-hidden="true" />Download template (.csv)</a>
          </CardContent>
        </Card>
      </div>
      <h2 className="mt-10 font-serif text-xl font-semibold">Previous imports</h2>
      {result.items.length ? (
        <>
          <TableCard>
            <Table>
              <TableHeader><TableRow><TableHead>File</TableHead><TableHead className="text-right">Rows</TableHead><TableHead className="text-right">Errors</TableHead><TableHead>Status</TableHead><TableHead className="hidden md:table-cell">Uploaded</TableHead></TableRow></TableHeader>
              <TableBody>
                {result.items.map((batch) => (
                  <TableRow key={batch.id}>
                    <TableCell><Link href={`/admin/catalogue/imports/${batch.id}`} className="font-medium text-primary hover:underline">{batch.sourceFileName}</Link></TableCell>
                    <TableCell className="text-right tabular-nums">{batch.totalRows}</TableCell>
                    <TableCell className="text-right tabular-nums">{batch.invalidRows}</TableCell>
                    <TableCell><StatusBadge status={batch.status} /></TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{formatDateTime(batch.createdAt)}{batch.createdBy ? ` · ${batch.createdBy}` : ""}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/catalogue/imports" params={{}} noun="imports" />
        </>
      ) : <div className="mt-4"><EmptyState title="No imports yet" /></div>}
    </>
  );
}
