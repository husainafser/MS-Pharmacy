"use client";

import { useActionState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, idle, SubmitButton, useActionToast } from "@/components/forms/form-kit";
import { saveBusinessSettings } from "@/features/settings/actions";

type Settings = {
  legalName: string;
  displayName: string;
  gstin: string | null;
  drugLicenceNumbers: string | null;
  email: string | null;
  phone: string | null;
  legalAddress: string | null;
  quotationValidityDays: number;
  defaultTerms: string;
  authorizedSignatory: string | null;
} | null;

export function SettingsForm({ settings }: { settings: Settings }) {
  const [state, action] = useActionState(saveBusinessSettings, idle);
  useActionToast(state);
  const e = state.fieldErrors ?? {};
  const v = (key: keyof NonNullable<Settings>) => state.values?.[key] ?? String(settings?.[key] ?? "");
  return (
    <form action={action} className="grid gap-6" noValidate key={state.at ?? "initial"}>
      <Card>
        <CardHeader><CardTitle className="text-base">Company</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Registered legal name" name="legalName" required error={e.legalName}>{(p) => <Input {...p} defaultValue={v("legalName")} />}</Field>
          <Field label="Display name" name="displayName" required error={e.displayName}>{(p) => <Input {...p} defaultValue={v("displayName")} />}</Field>
          <Field label="GSTIN" name="gstin" error={e.gstin}>{(p) => <Input {...p} defaultValue={v("gstin")} maxLength={15} className="font-mono uppercase" />}</Field>
          <Field label="Drug licence number(s)" name="drugLicenceNumbers" error={e.drugLicenceNumbers} hint="e.g. wholesale licence numbers — printed on quotations.">{(p) => <Input {...p} defaultValue={v("drugLicenceNumbers")} maxLength={300} />}</Field>
          <Field label="Public email" name="email" error={e.email}>{(p) => <Input {...p} type="email" defaultValue={v("email")} />}</Field>
          <Field label="Public phone" name="phone" error={e.phone}>{(p) => <Input {...p} type="tel" defaultValue={v("phone")} />}</Field>
          <Field label="Registered address" name="legalAddress" error={e.legalAddress} className="sm:col-span-2">{(p) => <Textarea {...p} defaultValue={v("legalAddress")} rows={3} />}</Field>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Quotation defaults</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Default validity (days)" name="quotationValidityDays" required error={e.quotationValidityDays}>{(p) => <Input {...p} type="number" min={1} max={365} defaultValue={v("quotationValidityDays") || "30"} />}</Field>
          <Field label="Authorised signatory" name="authorizedSignatory" error={e.authorizedSignatory}>{(p) => <Input {...p} defaultValue={v("authorizedSignatory")} />}</Field>
          <Field label="Default terms" name="defaultTerms" required error={e.defaultTerms} className="sm:col-span-2" hint="Copied into each new quotation, where it can be edited before sending. Have these reviewed before use.">{(p) => <Textarea {...p} defaultValue={v("defaultTerms")} rows={6} maxLength={4000} />}</Field>
        </CardContent>
      </Card>
      <FormError state={state} />
      <div><SubmitButton pendingText="Saving…">Save settings</SubmitButton></div>
    </form>
  );
}
