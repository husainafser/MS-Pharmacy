import { LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AdminNav, AdminMobileNav, type NavItem } from "@/components/admin/admin-nav";
import { Logo } from "@/components/site/logo";
import { signOutStaff } from "@/features/admin/auth-actions";
import type { CurrentStaff } from "@/lib/authorization";
import { can, roleLabels } from "@/lib/permissions";

export function AdminShell({ staff, children }: { staff: CurrentStaff; children: ReactNode }) {
  const items: NavItem[] = [
    { label: "Dashboard", href: "/admin", icon: "dashboard" },
    ...(can(staff.role, "view_quotes") ? [
      { label: "Quote requests", href: "/admin/quote-requests", icon: "requests" } as const,
      { label: "Quotations", href: "/admin/quotations", icon: "quotations" } as const,
      { label: "Customers", href: "/admin/customers", icon: "customers" } as const
    ] : []),
    ...(can(staff.role, "view_catalogue") ? [{ label: "Medicines", href: "/admin/catalogue", icon: "catalogue" } as const] : []),
    ...(can(staff.role, "manage_catalogue") ? [
      { label: "Categories", href: "/admin/categories", icon: "categories" } as const,
      { label: "Imports", href: "/admin/catalogue/imports", icon: "imports" } as const
    ] : []),
    ...(can(staff.role, "manage_staff") ? [{ label: "Staff", href: "/admin/staff", icon: "staff" } as const] : []),
    ...(can(staff.role, "manage_settings") ? [{ label: "Settings", href: "/admin/settings", icon: "settings" } as const] : []),
    ...(can(staff.role, "view_audit") ? [{ label: "Audit log", href: "/admin/audit-log", icon: "audit" } as const] : []),
    { label: "My account", href: "/admin/account", icon: "account" }
  ];

  const signOut = (
    <form action={signOutStaff}>
      <Button type="submit" variant="ghost" className="w-full justify-start gap-3 text-muted-foreground">
        <LogOut className="size-4" aria-hidden="true" /> Sign out
      </Button>
    </form>
  );

  return (
    <div className="min-h-dvh bg-muted/30">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 lg:hidden">
        <Logo href="/admin" />
        <AdminMobileNav items={items} staffName={staff.name} roleLabel={roleLabels[staff.role]} footer={signOut} />
      </header>
      <div className="mx-auto flex max-w-[1400px]">
        <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-background lg:flex" aria-label="Staff navigation">
          <div className="border-b p-4"><Logo href="/admin" /></div>
          <div className="flex-1 overflow-y-auto p-3"><AdminNav items={items} /></div>
          <div className="border-t p-3">
            <div className="px-3 pb-2">
              <p className="truncate text-sm font-medium">{staff.name}</p>
              <p className="text-xs text-muted-foreground">{roleLabels[staff.role]}</p>
            </div>
            {signOut}
          </div>
        </aside>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
