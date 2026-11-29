"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ClipboardList, FileSpreadsheet, FileText, FolderTree, LayoutDashboard, Menu, Pill, ScrollText, Settings, UserCircle, Users, UsersRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const icons = {
  dashboard: LayoutDashboard,
  requests: ClipboardList,
  quotations: FileText,
  customers: Building2,
  catalogue: Pill,
  categories: FolderTree,
  imports: FileSpreadsheet,
  staff: UsersRound,
  settings: Settings,
  audit: ScrollText,
  account: UserCircle,
  users: Users
} as const;

export type NavItem = { label: string; href: string; icon: keyof typeof icons };

function isActive(pathname: string, href: string, all: NavItem[]) {
  if (href === "/admin") return pathname === "/admin";
  if (!(pathname === href || pathname.startsWith(`${href}/`))) return false;
  // Prefer the most specific match (e.g. /admin/catalogue/imports over /admin/catalogue).
  return !all.some((other) => other.href.length > href.length && (pathname === other.href || pathname.startsWith(`${other.href}/`)));
}

export function AdminNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="grid gap-0.5">
      {items.map((item) => {
        const Icon = icons[item.icon];
        const active = isActive(pathname, item.href, items);
        return (
          <Link key={item.href} href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            className={cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition", active ? "bg-secondary text-secondary-foreground" : "text-foreground/75 hover:bg-muted hover:text-foreground")}>
            <Icon className="size-4" aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminMobileNav({ items, staffName, roleLabel, footer }: { items: NavItem[]; staffName: string; roleLabel: string; footer: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open navigation"><Menu className="size-5" aria-hidden="true" /></Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-72 p-0">
        <SheetHeader className="border-b">
          <SheetTitle className="text-left">{staffName}</SheetTitle>
          <p className="text-left text-xs text-muted-foreground">{roleLabel}</p>
        </SheetHeader>
        <div className="p-3"><AdminNav items={items} onNavigate={() => setOpen(false)} /></div>
        <div className="mt-auto border-t p-3">{footer}</div>
      </SheetContent>
    </Sheet>
  );
}
