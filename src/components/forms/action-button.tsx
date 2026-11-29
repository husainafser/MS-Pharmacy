"use client";

import { useActionState, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { idle, SubmitButton, useActionToast, type FormState } from "@/components/forms/form-kit";

type Props = {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  fields: Record<string, string>;
  children: ReactNode;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  pendingText?: string;
  /** When set, a confirmation dialog is shown first. */
  confirm?: { title: string; description: ReactNode; confirmLabel: string };
  className?: string;
};

/** A one-click server action (status change, toggle) with toast feedback and optional confirmation. */
export function ActionButton({ action, fields, children, variant = "outline", size = "sm", pendingText, confirm, className }: Props) {
  const [state, formAction] = useActionState(action, idle);
  const [open, setOpen] = useState(false);
  useActionToast(state, { success: true, error: true });

  const form = (submitLabel: ReactNode) => (
    <form action={(formData) => { setOpen(false); formAction(formData); }} className={confirm ? undefined : className}>
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <SubmitButton variant={confirm ? (variant === "destructive" ? "destructive" : "default") : variant} size={confirm ? "default" : size} pendingText={pendingText ?? "Working…"}>
        {submitLabel}
      </SubmitButton>
    </form>
  );

  if (!confirm) return form(children);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size} className={className}>{children}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{confirm.title}</DialogTitle>
          <DialogDescription>{confirm.description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          {form(confirm.confirmLabel)}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
