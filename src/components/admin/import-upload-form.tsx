"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FormError, idle, SubmitButton } from "@/components/forms/form-kit";
import { stageCatalogueImport } from "@/features/imports/actions";

export function ImportUploadForm() {
  const [state, action] = useActionState(stageCatalogueImport, idle);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Spreadsheet" name="file" required hint="Nothing changes in the catalogue until you review and apply the import.">
        {(p) => <Input {...p} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="h-auto py-2" />}
      </Field>
      <FormError state={state} />
      <div><SubmitButton pendingText="Checking file…">Upload and check</SubmitButton></div>
    </form>
  );
}
