import { ActionButton } from "@/components/forms/action-button";
import { CategoryForm } from "@/components/admin/category-form";
import { EmptyState, PageHeader, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toggleCategoryActive } from "@/features/catalogue/actions";
import { listAllCategories } from "@/features/catalogue/admin-queries";
import { requirePermission } from "@/lib/authorization";

export const metadata = { title: "Categories" };

export default async function CategoriesPage() {
  await requirePermission("manage_catalogue");
  const categories = await listAllCategories();
  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Categories" description="Categories group medicines in the public catalogue filters." />
      <Card className="mt-6 max-w-2xl">
        <CardHeader><CardTitle className="text-base">Add a category</CardTitle></CardHeader>
        <CardContent><CategoryForm /></CardContent>
      </Card>
      {categories.length ? (
        <TableCard>
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead className="text-right">Medicines</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {categories.map((category) => (
                <TableRow key={category.id}>
                  <TableCell>
                    <p className="font-medium">{category.name}</p>
                    {category.description ? <p className="text-xs text-muted-foreground">{category.description}</p> : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{category.medicineCount}</TableCell>
                  <TableCell><StatusBadge status={category.active ? "active" : "inactive"} label={category.active ? "Shown" : "Hidden"} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <CategoryForm category={category} compact />
                      <ActionButton action={toggleCategoryActive} fields={{ id: category.id }}>{category.active ? "Hide" : "Show"}</ActionButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableCard>
      ) : <div className="mt-6"><EmptyState title="No categories yet" description="Add your first category above." /></div>}
    </>
  );
}
