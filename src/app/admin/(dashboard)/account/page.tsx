import { PageHeader } from "@/components/admin/list-kit";
import { ChangePasswordForm, DisableMfaForm, MfaSetup } from "@/components/admin/account-forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/authorization";
import { roleLabels } from "@/lib/permissions";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const me = await requireStaff();
  return (
    <>
      <PageHeader title="My account" description={`${me.name} · ${me.email} · ${roleLabels[me.role]}`} />
      <div className="mt-6 grid max-w-4xl gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Two-step verification</CardTitle>
            <CardDescription>{me.mfaEnabled ? "On. You enter a code from your authenticator app when you sign in." : "Protect your account with a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…)."}</CardDescription>
          </CardHeader>
          <CardContent>{me.mfaEnabled ? <DisableMfaForm /> : <MfaSetup />}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Change password</CardTitle>
            <CardDescription>You will be signed out of all devices.</CardDescription>
          </CardHeader>
          <CardContent><ChangePasswordForm /></CardContent>
        </Card>
      </div>
    </>
  );
}
