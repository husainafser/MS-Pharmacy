"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FormError, idle, SubmitButton, useActionToast } from "@/components/forms/form-kit";
import { changeOwnPassword, confirmMfaSetup, disableMfa, startMfaSetup } from "@/features/staff/actions";

export function MfaSetup() {
  const [setup, setSetup] = useState<{ secret: string; qrCodeUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, startTransition] = useTransition();
  const [state, action] = useActionState(confirmMfaSetup, idle);
  const router = useRouter();
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);

  if (!setup) {
    return (
      <div className="grid gap-2">
        <Button onClick={() => startTransition(async () => { const result = await startMfaSetup(); if (result.ok) setSetup(result); else setError(result.error); })} disabled={starting}>
          {starting ? "Preparing…" : "Set up two-step verification"}
        </Button>
        {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="secret" value={setup.secret} />
      <ol className="grid gap-3 text-sm">
        <li>1. Scan this code with your authenticator app.</li>
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL generated on the server */}
        <img src={setup.qrCodeUrl} alt="QR code for your authenticator app" width={180} height={180} className="rounded-md border bg-white p-2" />
        <li className="text-xs text-muted-foreground">Can’t scan? Enter this key: <code className="select-all break-all font-mono">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code></li>
        <li>2. Enter the 6-digit code it shows.</li>
      </ol>
      <Field label="Code" name="token" required error={state.fieldErrors?.token}>{(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="w-40 font-mono" />}</Field>
      <FormError state={state} />
      <div><SubmitButton pendingText="Checking…">Turn on</SubmitButton></div>
    </form>
  );
}

export function DisableMfaForm() {
  const [state, action] = useActionState(disableMfa, idle);
  const router = useRouter();
  useActionToast(state);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);
  return (
    <form action={action} className="grid gap-3" noValidate>
      <Field label="Current password" name="currentPassword" required error={state.fieldErrors?.currentPassword} hint="Required to turn two-step verification off.">{(p) => <Input {...p} type="password" autoComplete="current-password" />}</Field>
      <FormError state={state} />
      <div><SubmitButton variant="outline" pendingText="Turning off…">Turn off</SubmitButton></div>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changeOwnPassword, idle);
  const router = useRouter();
  // The password change ended this session; the refresh sends the user to sign in.
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state.ok, router]);
  return (
    <form action={action} className="grid gap-3" noValidate>
      <Field label="Current password" name="currentPassword" required error={state.fieldErrors?.currentPassword}>{(p) => <Input {...p} type="password" autoComplete="current-password" />}</Field>
      <Field label="New password" name="newPassword" required error={state.fieldErrors?.newPassword} hint="At least 12 characters. A short sentence works well.">{(p) => <Input {...p} type="password" autoComplete="new-password" />}</Field>
      <FormError state={state} />
      <div><SubmitButton pendingText="Saving…">Change password</SubmitButton></div>
    </form>
  );
}
