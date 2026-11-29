import "server-only";

import { eq } from "drizzle-orm";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { getDb } from "@/db";
import { staffUsers } from "@/db/schema";
import { can, type Permission, type StaffRole } from "@/lib/permissions";

export type CurrentStaff = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  mfaEnabled: boolean;
};

export class ActionAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionAuthError";
  }
}

/**
 * The signed-in staff member, re-read from the database on every request
 * (memoised per request). Deactivated users, changed passwords and changed
 * roles take effect immediately because the JWT's sessionVersion must match.
 */
export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const staff = await getDb().query.staffUsers.findFirst({
    where: eq(staffUsers.id, id),
    columns: { id: true, name: true, email: true, role: true, mfaEnabled: true, active: true, sessionVersion: true }
  });
  if (!staff || !staff.active || staff.sessionVersion !== session.user.sessionVersion) return null;
  return { id: staff.id, name: staff.name, email: staff.email, role: staff.role, mfaEnabled: staff.mfaEnabled };
});

/** For pages and layouts: redirect to sign-in when there is no valid session. */
export async function requireStaff(): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/admin/login");
  return staff;
}

/** For pages: render the 403 page when the role lacks the permission. */
export async function requirePermission(permission: Permission): Promise<CurrentStaff> {
  const staff = await requireStaff();
  if (!can(staff.role, permission)) forbidden();
  return staff;
}

/** For Server Actions and route handlers: throws ActionAuthError (mapped to a friendly message). */
export async function authorizeAction(permission?: Permission): Promise<CurrentStaff> {
  const staff = await getCurrentStaff();
  if (!staff) throw new ActionAuthError("Your session has ended. Please sign in again.");
  if (permission && !can(staff.role, permission)) throw new ActionAuthError("You do not have permission to do that.");
  return staff;
}
