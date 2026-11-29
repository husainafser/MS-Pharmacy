"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FormError, idle, SubmitButton, useActionToast } from "@/components/forms/form-kit";
import { saveCategory } from "@/features/catalogue/actions";

type Category = { id: string; name: string; description: string | null };

function CategoryFields({ category, onSaved }: { category?: Category; onSaved?: () => void }) {
  const [state, action] = useActionState(saveCategory, idle);
  useActionToast(state);
  useEffect(() => {
    if (state.ok) onSaved?.();
  }, [state, onSaved]);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3" key={state.ok ? state.at : "form"} noValidate>
      {category ? <input type="hidden" name="id" value={category.id} /> : null}
      <Field label="Name" name="name" required error={e.name}>{(p) => <Input {...p} defaultValue={state.ok ? (category?.name ?? "") : state.values?.name ?? category?.name} maxLength={120} placeholder="e.g. Antibiotics" />}</Field>
      <Field label="Description" name="description" error={e.description}>{(p) => <Input {...p} defaultValue={state.ok ? (category?.description ?? "") : state.values?.description ?? category?.description ?? ""} maxLength={500} />}</Field>
      <FormError state={state} />
      <div><SubmitButton>{category ? "Save" : "Add category"}</SubmitButton></div>
    </form>
  );
}

export function CategoryForm({ category, compact }: { category?: Category; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!compact) return <CategoryFields />;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm">Edit</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Edit category</DialogTitle></DialogHeader>
        <CategoryFields category={category} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
