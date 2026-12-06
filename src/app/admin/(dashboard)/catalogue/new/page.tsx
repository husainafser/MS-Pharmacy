import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/admin/list-kit";
import { MedicineForm } from "@/components/admin/medicine-form";
import { listAllCategories } from "@/features/catalogue/admin-queries";
import { requirePermission } from "@/lib/authorization";

export const metadata = { title: "Add medicine" };

export default async function NewMedicinePage() {
  await requirePermission("manage_catalogue");
  const categories = await listAllCategories();
  return (
    <>
      <Link href="/admin/catalogue" className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"><ArrowLeft className="size-4" aria-hidden="true" />All medicines</Link>
      <div className="mt-4"><PageHeader title="Add medicine" description="Add the details and photos, then publish when everything is verified. New medicines start as drafts." /></div>
      <div className="mt-6 max-w-4xl"><MedicineForm defaults={{ status: "draft", prescriptionRequired: true }} categories={categories} /></div>
    </>
  );
}
