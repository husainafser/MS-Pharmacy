import { PageHeader } from "@/components/admin/list-kit";
import { SettingsForm } from "@/components/admin/settings-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessSettings } from "@/features/admin/queries";
import { requirePermission } from "@/lib/authorization";

export const metadata = { title: "Settings" };

function maskEmail(value: string | undefined) {
  if (!value) return null;
  const [user, domain] = value.split("@");
  return `${user.slice(0, 2)}•••@${domain}`;
}
function maskPhone(value: string | undefined) {
  return value ? `${value.slice(0, 4)}•••••${value.slice(-3)}` : null;
}

export default async function SettingsPage() {
  await requirePermission("manage_settings");
  const settings = await getBusinessSettings();
  const email = process.env.RESEND_API_KEY ? maskEmail(process.env.NOTIFY_EMAIL_TO) : null;
  const whatsapp = process.env.CALLMEBOT_API_KEY ? maskPhone(process.env.NOTIFY_WHATSAPP_TO) : null;
  return (
    <>
      <PageHeader eyebrow="Administration" title="Settings" description="Business details printed on quotations and shown on the Contact page." />
      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_320px]">
        <SettingsForm settings={settings} />
        <Card className="h-fit">
          <CardHeader><CardTitle className="text-base">New request notifications</CardTitle></CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <p>Email: {email ? <span className="font-medium">{email}</span> : <span className="text-warning">not configured</span>}</p>
            <p>WhatsApp: {whatsapp ? <span className="font-medium">{whatsapp}</span> : <span className="text-warning">not configured</span>}</p>
            <p className="text-xs text-muted-foreground">Recipients and API keys are environment variables (RESEND_API_KEY, NOTIFY_EMAIL_TO, CALLMEBOT_API_KEY, NOTIFY_WHATSAPP_TO) so they are never stored in the database. Change them in Vercel → Project → Settings → Environment Variables, then redeploy. See README.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
