import { ShieldCheck, ShieldOff } from "lucide-react";
import { ActionButton } from "@/components/forms/action-button";
import { PageHeader, StatusBadge, TableCard } from "@/components/admin/list-kit";
import { ChangeRoleForm, CreateStaffDialog, ResetPasswordDialog } from "@/components/admin/staff-forms";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { disableMfa, toggleStaffActive } from "@/features/staff/actions";
import { listStaff } from "@/features/staff/queries";
import { requirePermission } from "@/lib/authorization";
import { formatDateTime } from "@/lib/format";
import { roleDescriptions, roleLabels, staffRoles } from "@/lib/permissions";

export const metadata = { title: "Staff" };

export default async function StaffPage() {
  const me = await requirePermission("manage_staff");
  const staff = await listStaff();
  return (
    <>
      <PageHeader eyebrow="Administration" title="Staff" description="Who can sign in to this workspace and what they can do." actions={<CreateStaffDialog />} />
      <TableCard>
        <Table>
          <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead className="hidden md:table-cell">Two-step</TableHead><TableHead>Status</TableHead><TableHead className="hidden lg:table-cell">Last sign-in</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {staff.map((member) => {
              const self = member.id === me.id;
              return (
                <TableRow key={member.id}>
                  <TableCell><p className="font-medium">{member.name}{self ? <span className="ml-1 text-xs text-muted-foreground">(you)</span> : null}</p><p className="text-xs text-muted-foreground">{member.email}</p></TableCell>
                  <TableCell>{self ? roleLabels[member.role] : <ChangeRoleForm staffId={member.id} role={member.role} />}</TableCell>
                  <TableCell className="hidden md:table-cell">{member.mfaEnabled ? <span className="inline-flex items-center gap-1 text-sm text-success"><ShieldCheck className="size-4" aria-hidden="true" />On</span> : <span className="inline-flex items-center gap-1 text-sm text-warning"><ShieldOff className="size-4" aria-hidden="true" />Off</span>}</TableCell>
                  <TableCell><StatusBadge status={member.active ? "active" : "inactive"} label={member.active ? "Active" : "Deactivated"} /></TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">{member.lastSignedInAt ? formatDateTime(member.lastSignedInAt) : "Never"}</TableCell>
                  <TableCell>
                    {self ? <p className="text-right text-xs text-muted-foreground">Manage in My account</p> : (
                      <div className="flex flex-wrap justify-end gap-2">
                        <ResetPasswordDialog staffId={member.id} name={member.name} />
                        {member.mfaEnabled ? <ActionButton action={disableMfa} fields={{ staffId: member.id }} confirm={{ title: `Reset two-step verification for ${member.name}?`, description: "Use this if they lost their phone. They will be signed out and can set it up again.", confirmLabel: "Reset" }}>Reset 2-step</ActionButton> : null}
                        <ActionButton action={toggleStaffActive} fields={{ staffId: member.id }} variant={member.active ? "destructive" : "outline"}
                          confirm={member.active ? { title: `Deactivate ${member.name}?`, description: "They will be signed out immediately and cannot sign in until reactivated.", confirmLabel: "Deactivate" } : undefined}>
                          {member.active ? "Deactivate" : "Reactivate"}
                        </ActionButton>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableCard>
      <Card className="mt-8">
        <CardHeader><CardTitle className="text-base">What each role can do</CardTitle></CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-3">
            {staffRoles.map((role) => <div key={role} className="rounded-lg border p-3"><dt className="font-medium">{roleLabels[role]}</dt><dd className="mt-1 text-sm text-muted-foreground">{roleDescriptions[role]}</dd></div>)}
          </dl>
        </CardContent>
      </Card>
    </>
  );
}
