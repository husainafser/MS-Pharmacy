"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Client-side mirror of the server ActionState (kept structural to avoid importing server code). */
export type FormState = {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  values?: Record<string, string>;
  createdId?: string;
  at?: number;
};

/** Label + control + hint + inline error, wired with aria-describedby / aria-invalid. */
export function Field({
  label,
  name,
  error,
  hint,
  required,
  className,
  children
}: {
  label: ReactNode;
  name: string;
  error?: string[] | string;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  children: (props: { id: string; name: string; "aria-invalid"?: boolean; "aria-describedby"?: string; required?: boolean }) => ReactNode;
}) {
  const id = `field-${name.replace(/[^\w-]/g, "-")}`;
  const message = Array.isArray(error) ? error[0] : error;
  const describedBy = [hint ? `${id}-hint` : null, message ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
        {required ? <span className="text-destructive" aria-hidden="true">*</span> : <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children({ id, name, "aria-invalid": message ? true : undefined, "aria-describedby": describedBy, required })}
      {hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p> : null}
      {message ? <p id={`${id}-error`} className="text-xs font-medium text-destructive">{message}</p> : null}
    </div>
  );
}

/** Submit button that disables itself while the form is submitting (prevents double submission). */
export function SubmitButton({ children, pendingText, ...props }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-disabled={pending || props.disabled} {...props}>
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
      {pending ? pendingText ?? "Saving…" : children}
    </Button>
  );
}

/** Form-level error banner (announced to screen readers). */
export function FormError({ state }: { state: FormState }) {
  if (state.ok || !state.error) return null;
  return (
    <Alert variant="destructive" role="alert">
      <AlertDescription>{state.error}</AlertDescription>
    </Alert>
  );
}

/** Show a toast once per action result. */
export function useActionToast(state: FormState, options: { success?: boolean; error?: boolean } = { success: true, error: false }) {
  const last = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state.at || state.at === last.current) return;
    last.current = state.at;
    if (state.ok && state.message && options.success !== false) toast.success(state.message);
    if (!state.ok && state.error && options.error) toast.error(state.error);
  }, [state, options.success, options.error]);
}

export const idle: FormState = { ok: false };
