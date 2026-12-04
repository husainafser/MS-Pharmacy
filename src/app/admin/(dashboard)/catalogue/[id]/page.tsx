import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { StatusBadge } from "@/components/admin/list-kit";
import { MedicineForm } from "@/components/admin/medicine-form";
import { MedicinePhotos } from "@/components/admin/medicine-photos";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAdminMedicine, listAllCategories } from "@/features/catalogue/admin-queries";
import { requirePermission } from "@/lib/authorization";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";

export const metadata = { title: "Medicine" };

export default async function MedicinePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePermission("view_catalogue");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [data, categories] = await Promise.all([getAdminMedicine(id), listAllCategories()]);
  if (!data) notFound();
  const { medicine, prices, photos, currentPrice } = data;
  const canManage = can(staff.role, "manage_catalogue");

  return (
    <>
      <Link href="/admin/catalogue" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />All medicines</Link>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1 className="font-serif text-3xl font-bold">{medicine.productName}</h1><StatusBadge status={medicine.status} /></div>
          <p className="mt-1 font-mono text-sm text-muted-foreground">{medicine.sku}</p>
        </div>
        {medicine.status === "published" ? <Link href={`/catalogue/${medicine.slug}`} target="_blank" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">View on website <ExternalLink className="size-4" aria-hidden="true" /></Link> : null}
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="grid min-w-0 gap-6">
          <MedicinePhotos medicineId={medicine.id} productName={medicine.productName} photos={photos} canManage={canManage} />
          {canManage ? (
            <MedicineForm
              categories={categories}
              defaults={{ ...medicine, unitPrice: currentPrice?.unitPrice ?? null, gstRate: currentPrice?.gstRate ?? null }}
            />
          ) : (
            <Card><CardContent className="pt-6 text-sm text-muted-foreground">You have read-only access to the catalogue.</CardContent></Card>
          )}
        </div>
        <Card className="h-fit">
          <CardHeader><CardTitle className="text-base">Price history</CardTitle></CardHeader>
          <CardContent>
            {prices.length ? (
              <ol className="grid gap-3 text-sm">
                {prices.map((price) => (
                  <li key={price.id} className="border-l-2 pl-3" style={{ borderColor: price.isCurrent ? "var(--primary)" : "var(--border)" }}>
                    <p className="font-medium tabular-nums">{formatMoney(price.unitPrice, price.currency)} <span className="text-muted-foreground">+ {price.gstRate}% GST</span>{price.isCurrent ? <span className="ml-2 text-xs text-primary">current</span> : null}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(price.createdAt)}{price.createdBy ? ` · ${price.createdBy}` : ""}</p>
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-muted-foreground">No price yet.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
