import { decode } from "@auth/core/jwt";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { staffUsers } from "@/db/schema";
import { env } from "../../bootstrap/env";
import { logger } from "../../bootstrap/logger";
import { readSessionCookie } from "./cookies";
import type { SessionClaims, StaffSession } from "./auth.types";

const USER_ID = /^[0-9a-f-]{36}$/i;

/** Decrypts and verifies the Auth.js cookie. Returns null for a missing, expired, tampered or foreign cookie. */
export async function readSessionClaims(cookieHeader: string | undefined, secret: string | undefined = env.authSecret): Promise<SessionClaims | null> {
  if (!secret) return null;
  const cookie = readSessionCookie(cookieHeader);
  if (!cookie) return null;
  try {
    const token = await decode({ token: cookie.value, secret, salt: cookie.name });
    const userId = token?.sub;
    if (!userId || !USER_ID.test(userId)) return null;
    return { userId, sessionVersion: typeof token?.sessionVersion === "number" ? token.sessionVersion : -1 };
  } catch {
    return null;
  }
}

/**
 * The signed-in staff member, or null. Same rule as the Next app's getCurrentStaff: the row is re-read
 * from the database on every request, so a deactivated user, a changed password or a changed role
 * (which bumps sessionVersion) takes effect immediately.
 */
export async function getStaffFromCookie(cookieHeader: string | undefined, secret?: string): Promise<StaffSession | null> {
  const claims = await readSessionClaims(cookieHeader, secret ?? env.authSecret);
  if (!claims) return null;
  try {
    const staff = await getDb().query.staffUsers.findFirst({
      where: eq(staffUsers.id, claims.userId),
      columns: { id: true, name: true, email: true, role: true, mfaEnabled: true, active: true, sessionVersion: true }
    });
    if (!staff || !staff.active || staff.sessionVersion !== claims.sessionVersion) return null;
    return { id: staff.id, name: staff.name, email: staff.email, role: staff.role, mfaEnabled: staff.mfaEnabled };
  } catch (error) {
    logger.error("auth.staff_lookup_failed", { error });
    return null;
  }
}
