import { NextResponse } from "next/server";
import { IMPORT_TEMPLATE_CSV } from "@/features/imports/validation";
import { getCurrentStaff } from "@/lib/authorization";
import { can } from "@/lib/permissions";

export async function GET() {
  const staff = await getCurrentStaff();
  if (!staff || !can(staff.role, "manage_catalogue")) return NextResponse.json({ error: "Unauthorized" }, { status: staff ? 403 : 401 });
  return new NextResponse(`﻿${IMPORT_TEMPLATE_CSV}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="medicine-import-template.csv"', "Cache-Control": "private, no-store" }
  });
}
