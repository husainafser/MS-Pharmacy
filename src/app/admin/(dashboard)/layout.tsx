import { AdminShell } from "@/components/admin/admin-shell";
import { requireStaff } from "@/lib/authorization";

export const dynamic = "force-dynamic";

/**
 * The shell needs the staff member for navigation. Every page and action also
 * checks auth itself — a layout check alone is not enough because layouts are
 * not re-run on client-side navigation.
 */
export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const staff = await requireStaff();
  return <AdminShell staff={staff}>{children}</AdminShell>;
}
