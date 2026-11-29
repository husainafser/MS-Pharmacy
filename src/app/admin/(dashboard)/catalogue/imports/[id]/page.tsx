import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ActionButton } from "@/components/forms/action-button";
import { Pagination, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { commitCatalogueImport, discardCatalogueImport } from "@/features/imports/actions";
import { getImportBatch } from "@/features/imports/queries";
import type { ImportRowRaw, RowError } from "@/features/imports/validation";
import { requirePermission } from "@/lib/authorization";
import { formatDateTime } from "@/lib/format";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";

export const metadata = { title: "Review import" };
export const maxDuration = 60;

export default async function ImportBatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SearchParams> }) {
  await requirePermission("manage_catalogue");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const errorsOnly = firstParam(sp.errors) === "1";
  const data = await getImportBatch(id, { errorsOnly, page: pageParam(sp.page) });
  if (!data) notFound();
  const { batch, rows } = data;
  const open = batch.status === "validated" || batch.status === "has_errors";

  return (
    <>
      <Link href="/admin/catalogue/imports" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />Imports</Link>
      <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1 className="font-serif text-2xl font-bold sm:text-3xl">{batch.sourceFileName}</h1><StatusBadge status={batch.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">{batch.totalRows} rows · {batch.invalidRows} with errors · uploaded {formatDateTime(batch.createdAt)}</p>
        </div>
        {open ? (
          <div className="flex flex-wrap gap-2">
            {batch.status === "validated" ? (
              <ActionButton action={commitCatalogueImport} fields={{ batchId: batch.id }} variant="default" size="default" pendingText="Applying…"
                confirm={{ title: `Apply ${batch.totalRows} rows to the catalogue?`, description: "Medicines are created or updated and price changes are recorded. This runs as one step: if anything fails, nothing changes.", confirmLabel: "Apply import" }}>
                Apply import
              </ActionButton>
            ) : null}
            <ActionButton action={discardCatalogueImport} fields={{ batchId: batch.id }} size="default" variant="outline"
              confirm={{ title: "Discard this import?", description: "The catalogue will not be changed.", confirmLabel: "Discard" }}>
              Discard
            </ActionButton>
          </div>
        ) : null}
      </div>
      {batch.status === "has_errors" ? <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-900">Fix the rows below in your spreadsheet and upload it again. Imports with errors cannot be applied.</p> : null}

      <div className="mt-6 flex gap-2 text-sm">
        <Link href={`/admin/catalogue/imports/${id}`} aria-current={!errorsOnly ? "page" : undefined} className={!errorsOnly ? "font-semibold text-foreground" : "text-primary hover:underline"}>All rows</Link>
        <span aria-hidden="true">·</span>
        <Link href={`/admin/catalogue/imports/${id}?errors=1`} aria-current={errorsOnly ? "page" : undefined} className={errorsOnly ? "font-semibold text-foreground" : "text-primary hover:underline"}>Rows with errors ({batch.invalidRows})</Link>
      </div>
      <TableCard>
        <Table>
          <TableHeader><TableRow><TableHead className="w-16">Row</TableHead><TableHead>SKU</TableHead><TableHead>Product</TableHead><TableHead className="hidden md:table-cell">Price / GST</TableHead><TableHead>Problems</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.items.map((row) => {
              const raw = row.rawData as ImportRowRaw;
              const errors = row.validationErrors as RowError[];
              return (
                <TableRow key={row.id} className={errors.length ? "bg-red-50/50" : undefined}>
                  <TableCell className="tabular-nums">{row.rowNumber}</TableCell>
                  <TableCell className="font-mono text-xs">{raw.sku || "—"}</TableCell>
                  <TableCell>{raw.productName || "—"}</TableCell>
                  <TableCell className="hidden tabular-nums md:table-cell">{raw.unitPrice || "—"} / {raw.gstRate || "—"}</TableCell>
                  <TableCell>{errors.length ? <ul className="text-xs text-destructive">{errors.map((error, i) => <li key={i}><span className="font-medium">{error.field}:</span> {error.message}</li>)}</ul> : <span className="text-xs text-success">OK</span>}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>
      <Pagination page={rows.page} pageCount={rows.pageCount} total={rows.total} basePath={`/admin/catalogue/imports/${id}`} params={{ errors: errorsOnly ? "1" : undefined }} noun="rows" />
    </>
  );
}
