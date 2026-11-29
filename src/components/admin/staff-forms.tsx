"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, FormError, idle, SubmitButton, useActionToast } from "@/components/forms/form-kit";
import { changeStaffRole, createStaffMember, resetStaffPassword } from "@/features/staff/actions";
import { roleLabels, staffRoles, type StaffRole } from "@/lib/permissions";

const selectClass = "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs";

function useCloseOnSuccess(ok: boolean, at: number | undefined, close: () => void) {
  useEffect(() => {
    if (ok) close();
  }, [ok, at, close]);
}

export function CreateStaffDialog() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(createStaffMember, idle);
  useActionToast(state);
  useCloseOnSuccess(state.ok, state.at, () => setOpen(false));
  const e = state.fieldErrors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><UserPlus className="size-4" aria-hidden="true" />Add staff</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a staff member</DialogTitle>
          <DialogDescription>Share the password with them securely (not by email). Ask them to change it and turn on two-step verification.</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-3" noValidate key={state.ok ? state.at : "form"}>
          <Field label="Full name" name="name" required error={e.name}>{(p) => <Input {...p} defaultValue={state.ok ? "" : state.values?.name} autoComplete="off" />}</Field>
          <Field label="Work email" name="email" required error={e.email}>{(p) => <Input {...p} type="email" defaultValue={state.ok ? "" : state.values?.email} autoComplete="off" />}</Field>
          <Field label="Temporary password" name="password" required error={e.password} hint="At least 12 characters.">{(p) => <Input {...p} type="password" autoComplete="new-password" />}</Field>
          <Field label="Role" name="role" required error={e.role}>
            {(p) => <select {...p} defaultValue={state.values?.role ?? "sales"} className={selectClass}>{staffRoles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}</select>}
          </Field>
          <FormError state={state} />
          <SubmitButton pendingText="Creating…">Create account</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ResetPasswordDialog({ staffId, name }: { staffId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(resetStaffPassword, idle);
  useActionToast(state);
  useCloseOnSuccess(state.ok, state.at, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm">Set password</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set a new password for {name}</DialogTitle>
          <DialogDescription>They will be signed out everywhere.</DialogDescription>
        </DialogHeader>
        <form action={action} className="grid gap-3" noValidate>
          <input type="hidden" name="staffId" value={staffId} />
          <Field label="New password" name="newPassword" required error={state.fieldErrors?.newPassword} hint="At least 12 characters.">{(p) => <Input {...p} type="password" autoComplete="new-password" />}</Field>
          <FormError state={state} />
          <SubmitButton pendingText="Saving…">Set password</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChangeRoleForm({ staffId, role }: { staffId: string; role: StaffRole }) {
  const [state, action] = useActionState(changeStaffRole, idle);
  useActionToast(state, { success: true, error: true });
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="staffId" value={staffId} />
      <label className="sr-only" htmlFor={`role-${staffId}`}>Role</label>
      <select id={`role-${staffId}`} name="role" defaultValue={role} key={state.at} className={`${selectClass} w-40`}>
        {staffRoles.map((r) => <option key={r} value={r}>{roleLabels[r]}</option>)}
      </select>
      <SubmitButton variant="outline" size="sm" pendingText="…">Save</SubmitButton>
    </form>
  );
}
