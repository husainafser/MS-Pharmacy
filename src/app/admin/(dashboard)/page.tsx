import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/admin/list-kit";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessSettings, getDashboardMetrics } from "@/features/admin/queries";
import { requireStaff } from "@/lib/authorization";
import { countryName } from "@/lib/countries";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const staff = await requireStaff();
  const [metrics, settings] = await Promise.all([getDashboardMetrics(), getBusinessSettings()]);
  const showQuotes = can(staff.role, "view_quotes");
  const showCatalogue = can(staff.role, "view_catalogue");

  const checklist = [
    { done: staff.mfaEnabled, label: "Turn on two-step verification for your account", href: "/admin/account" },
    ...(can(staff.role, "manage_settings") ? [
      { done: Boolean(settings && !settings.legalName.startsWith("TODO") && !settings.defaultTerms.startsWith("TODO")), label: "Complete business details and quotation terms", href: "/admin/settings" },
      { done: Boolean(process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL_TO), label: "Connect email notifications (RESEND_API_KEY)", href: "/admin/settings" },
      { done: Boolean(process.env.CALLMEBOT_API_KEY && process.env.NOTIFY_WHATSAPP_TO), label: "Connect WhatsApp notifications (CALLMEBOT_API_KEY)", href: "/admin/settings" }
    ] : [])
  ];
  const pending = checklist.filter((item) => !item.done);

  const tiles = [
    ...(showQuotes ? [
      { label: "Open requests", value: metrics.openRequests, href: "/admin/quote-requests?status=submitted" },
      { label: "Requests (30 days)", value: metrics.requests30, href: "/admin/quote-requests" },
      { label: "Draft quotations", value: metrics.draftQuotes, href: "/admin/quotations?status=draft" },
      { label: "Awaiting customer", value: metrics.sentQuotes, href: "/admin/quotations?status=sent" }
    ] : []),
    ...(showCatalogue ? [
      { label: "Published medicines", value: metrics.published, href: "/admin/catalogue?status=published" },
      { label: "Draft medicines", value: metrics.drafts, href: "/admin/catalogue?status=draft" }
    ] : [])
  ];

  return (
    <>
      <PageHeader eyebrow="Overview" title={`Welcome, ${staff.name.split(" ")[0]}`} description="What needs attention today." />

      {pending.length ? (
        <Card className="mt-6 border-amber-200 bg-amber-50/60">
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><AlertCircle className="size-4 text-warning" aria-hidden="true" />Setup checklist</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  {item.done ? <CheckCircle2 className="size-4 text-success" aria-label="Done" /> : <span role="img" className="size-4 rounded-full border-2 border-amber-400" aria-label="To do" />}
                  {item.done ? <span className="text-muted-foreground line-through">{item.label}</span> : <Link href={item.href} className="font-medium underline-offset-2 hover:underline">{item.label}</Link>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => (
          <Link key={tile.label} href={tile.href} className="rounded-xl border bg-card p-5 shadow-xs transition hover:border-primary/40 hover:shadow-sm">
            <p className="text-sm text-muted-foreground">{tile.label}</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums">{tile.value.toLocaleString("en-IN")}</p>
          </Link>
        ))}
      </div>

      {showQuotes ? (
        <Card className="mt-6">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Latest quote requests</CardTitle>
            <Link href="/admin/quote-requests" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">View all <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </CardHeader>
          <CardContent>
            {metrics.recentRequests.length ? (
              <ul className="divide-y">
                {metrics.recentRequests.map((request) => (
                  <li key={request.id}>
                    <Link href={`/admin/quote-requests/${request.id}`} className="flex flex-col gap-1 py-3 hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between">
                      <span>
                        <span className="font-mono text-sm font-medium">{request.reference}</span>
                        <span className="ml-2 text-sm">{request.companyName ?? request.fullName}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{countryName(request.country)}</span>
                      </span>
                      <span className="flex items-center gap-3 text-xs text-muted-foreground">{formatDateTime(request.createdAt)}<StatusBadge status={request.status} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No requests yet. They’ll appear here as soon as a customer submits one.</p>}
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
