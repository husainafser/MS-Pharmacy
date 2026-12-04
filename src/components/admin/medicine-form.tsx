"use client";

import { useActionState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, idle, SubmitButton, useActionToast } from "@/components/forms/form-kit";
import { saveMedicine } from "@/features/catalogue/actions";

export type MedicineFormDefaults = {
  id?: string;
  productName?: string;
  sku?: string;
  slug?: string;
  genericName?: string | null;
  strength?: string | null;
  dosageForm?: string | null;
  manufacturer?: string | null;
  packSize?: string | null;
  imageUrl?: string | null;
  composition?: string | null;
  description?: string | null;
  categoryId?: string | null;
  prescriptionRequired?: boolean;
  status?: "draft" | "published" | "archived";
  unitPrice?: string | null;
  gstRate?: string | null;
};

/** Built-in illustrations in public/products. */
const PLACEHOLDERS: [string, string][] = [
  ["/products/tablet.svg", "Tablets"], ["/products/capsule.svg", "Capsules"], ["/products/injection.svg", "Injection / vial"],
  ["/products/cream.svg", "Cream, gel or ointment tube"], ["/products/eye-drops.svg", "Eye drops"], ["/products/inhaler.svg", "Inhaler"],
  ["/products/solution.svg", "Bottle (syrup, solution, lotion)"], ["/products/spray.svg", "Nasal spray"], ["/products/soap.svg", "Soap / face wash"],
  ["/products/device.svg", "Medical device"], ["/products/oral-jelly.svg", "Oral jelly / sachet"], ["/products/veterinary.svg", "Veterinary"]
];

const selectClass = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs aria-invalid:border-destructive";

export function MedicineForm({ defaults, categories }: { defaults: MedicineFormDefaults; categories: { id: string; name: string; active: boolean }[] }) {
  const [state, action] = useActionState(saveMedicine, idle);
  useActionToast(state);
  const e = state.fieldErrors ?? {};
  const v = (name: keyof MedicineFormDefaults) => state.values?.[name] ?? (defaults[name] as string | null | undefined) ?? "";
  const rxDefault = state.values ? state.values.prescriptionRequired === "on" : defaults.prescriptionRequired ?? true;

  return (
    <form action={action} noValidate className="grid gap-6" key={state.at ?? "initial"}>
      {defaults.id ? <input type="hidden" name="id" value={defaults.id} /> : null}
      <Card>
        <CardHeader><CardTitle className="text-base">Product</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Product name" name="productName" required error={e.productName} className="sm:col-span-2">{(p) => <Input {...p} defaultValue={v("productName")} maxLength={220} />}</Field>
          <Field label="SKU" name="sku" required error={e.sku} hint="Your unique product code, e.g. MSP-0123.">{(p) => <Input {...p} defaultValue={v("sku")} maxLength={80} className="font-mono uppercase" />}</Field>
          <Field label="URL slug" name="slug" error={e.slug} hint="Leave blank to generate from the name.">{(p) => <Input {...p} defaultValue={v("slug")} maxLength={180} className="font-mono" />}</Field>
          <Field label="Generic name / salt" name="genericName" error={e.genericName}>{(p) => <Input {...p} defaultValue={v("genericName")} maxLength={220} />}</Field>
          <Field label="Strength" name="strength" error={e.strength}>{(p) => <Input {...p} defaultValue={v("strength")} maxLength={80} placeholder="e.g. 500 mg" />}</Field>
          <Field label="Dosage form" name="dosageForm" error={e.dosageForm}>{(p) => <Input {...p} defaultValue={v("dosageForm")} maxLength={80} placeholder="Tablet, capsule, syrup…" />}</Field>
          <Field label="Pack size" name="packSize" error={e.packSize}>{(p) => <Input {...p} defaultValue={v("packSize")} maxLength={80} placeholder="e.g. 10 x 10" />}</Field>
          <Field label="Manufacturer" name="manufacturer" error={e.manufacturer}>{(p) => <Input {...p} defaultValue={v("manufacturer")} maxLength={160} />}</Field>
          <Field label="Category" name="categoryId" error={e.categoryId}>
            {(p) => (
              <select {...p} defaultValue={v("categoryId")} className={selectClass}>
                <option value="">No category</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}{category.active ? "" : " (hidden)"}</option>)}
              </select>
            )}
          </Field>
          <Field label="Placeholder picture" name="imageUrl" error={e.imageUrl} hint="Shown only while the product has no uploaded photos.">
            {(p) => {
              const current = v("imageUrl");
              const custom = current && !PLACEHOLDERS.some(([value]) => value === current);
              return (
                <select {...p} defaultValue={current} className={selectClass}>
                  <option value="">None (generic icon)</option>
                  {PLACEHOLDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  {custom ? <option value={current}>Custom link: {current.slice(0, 60)}</option> : null}
                </select>
              );
            }}
          </Field>
          <Field label="Composition" name="composition" error={e.composition} className="sm:col-span-2" hint="As printed on the label. Use only verified information.">{(p) => <Textarea {...p} defaultValue={v("composition")} rows={2} maxLength={2000} />}</Field>
          <Field label="Description" name="description" error={e.description} className="sm:col-span-2" hint="Shown publicly. Commercial information only — no medical claims or dosing advice.">{(p) => <Textarea {...p} defaultValue={v("description")} rows={4} maxLength={5000} />}</Field>
          <div className="flex items-start gap-3 sm:col-span-2">
            <Checkbox id="prescriptionRequired" name="prescriptionRequired" defaultChecked={rxDefault} className="mt-0.5" />
            <label htmlFor="prescriptionRequired" className="text-sm leading-5">
              <span className="font-medium">Prescription-only medicine (Rx)</span>
              <span className="block text-muted-foreground">Shown with an Rx badge and a licensing notice. On by default — untick only for products you have verified are non-prescription.</span>
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Price and visibility</CardTitle>
          <CardDescription>Changing the price keeps the old one in the price history and records the change in the audit log.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Field label="Unit price (US$)" name="unitPrice" error={e.unitPrice} hint="Per pack, before GST. Leave empty to show “Price on request”.">{(p) => <Input {...p} inputMode="decimal" defaultValue={v("unitPrice")} placeholder="125.50" />}</Field>
          <Field label="GST rate (%)" name="gstRate" error={e.gstRate}>{(p) => <Input {...p} inputMode="decimal" defaultValue={v("gstRate")} placeholder="12" />}</Field>
          <Field label="Status" name="status" required error={e.status}>
            {(p) => (
              <select {...p} defaultValue={v("status") || "draft"} className={selectClass}>
                <option value="draft">Draft (hidden)</option>
                <option value="published">Published (visible)</option>
                <option value="archived">Archived (hidden)</option>
              </select>
            )}
          </Field>
        </CardContent>
      </Card>

      <FormError state={state} />
      <div><SubmitButton pendingText="Saving…">{defaults.id ? "Save changes" : "Create medicine"}</SubmitButton></div>
    </form>
  );
}
