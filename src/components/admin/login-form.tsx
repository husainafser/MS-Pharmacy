"use client";

import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FormError, SubmitButton } from "@/components/forms/form-kit";
import { authenticateStaff, type LoginState } from "@/features/admin/auth-actions";

const initial: LoginState = { ok: false };

export function LoginForm() {
  const [state, action] = useActionState(authenticateStaff, initial);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="mt-6 grid gap-4" noValidate>
      <Field label="Work email" name="email" required error={errors.email}>
        {(p) => <Input {...p} type="email" autoComplete="username" defaultValue={state.values?.email} autoFocus />}
      </Field>
      <Field label="Password" name="password" required error={errors.password}>
        {(p) => <Input {...p} type="password" autoComplete="current-password" />}
      </Field>
      <Field label="Authenticator code" name="otp" error={errors.otp} hint={state.needsOtp ? undefined : "Only if you have turned on two-step verification."}>
        {(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" placeholder="123456" autoFocus={state.needsOtp} />}
      </Field>
      <FormError state={state} />
      <SubmitButton className="w-full" pendingText="Signing in…">Sign in</SubmitButton>
    </form>
  );
}
