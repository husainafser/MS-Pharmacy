import { EmptyState, ListToolbar, PageHeader, Pagination, TableCard } from "@/components/admin/list-kit";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listAuditLogs } from "@/features/admin/queries";
import { requirePermission } from "@/lib/authorization";
import { formatDateTime, humanize } from "@/lib/format";
import { firstParam, pageParam, type SearchParams } from "@/lib/pagination";

export const metadata = { title: "Audit log" };

const entityTypes = ["medicine", "category", "quote_request", "quotation", "staff_user", "business_settings", "import_batch"];

function summarize(metadata: unknown): string {
  if (!metadata || typeof metadata !== "object") return "";
  return Object.entries(metadata as Record<string, unknown>)
    .slice(0, 6)
    .map(([key, value]) => `${key}: ${typeof value === "object" && value !== null ? JSON.stringify(value) : String(value)}`)
    .join(" · ");
}

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePermission("view_audit");
  const params = await searchParams;
  const q = firstParam(params.q);
  const entityParam = firstParam(params.entity);
  const entityType = entityTypes.includes(entityParam ?? "") ? entityParam : undefined;
  const result = await listAuditLogs({ search: q, entityType, page: pageParam(params.page) });
  return (
    <>
      <PageHeader eyebrow="Administration" title="Audit log" description="Every change to medicines, prices, quotations, staff and settings. Records cannot be edited or deleted." />
      <ListToolbar search={q} searchPlaceholder="Action or staff name" resetHref="/admin/audit-log" filters={[{ name: "entity", label: "Type", value: entityType, options: entityTypes.map((type) => ({ value: type, label: humanize(type) })) }]} />
      {result.items.length ? (
        <>
          <TableCard>
            <Table>
              <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Who</TableHead><TableHead>Action</TableHead><TableHead className="hidden lg:table-cell">Details</TableHead></TableRow></TableHeader>
              <TableBody>
                {result.items.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{formatDateTime(log.createdAt)}</TableCell>
                    <TableCell className="text-sm">{log.actorName ?? <span className="text-muted-foreground">Website / system</span>}</TableCell>
                    <TableCell className="font-mono text-xs">{log.action}</TableCell>
                    <TableCell className="hidden max-w-md truncate text-xs text-muted-foreground lg:table-cell" title={summarize(log.metadata)}>{summarize(log.metadata)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
          <Pagination page={result.page} pageCount={result.pageCount} total={result.total} basePath="/admin/audit-log" params={{ q, entity: entityType }} noun="entries" />
        </>
      ) : <div className="mt-4"><EmptyState title="No entries" /></div>}
    </>
  );
}
