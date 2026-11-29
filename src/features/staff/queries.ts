import "server-only";

import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { staffUsers } from "@/db/schema";

export async function listStaff() {
  return getDb()
    .select({ id: staffUsers.id, name: staffUsers.name, email: staffUsers.email, role: staffUsers.role, active: staffUsers.active, mfaEnabled: staffUsers.mfaEnabled, lastSignedInAt: staffUsers.lastSignedInAt, createdAt: staffUsers.createdAt })
    .from(staffUsers)
    .orderBy(asc(staffUsers.name));
}

export type StaffListItem = Awaited<ReturnType<typeof listStaff>>[number];
