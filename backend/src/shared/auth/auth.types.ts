import type { StaffRole } from "@/lib/permissions";

/** The signed-in staff member, re-read from the database on every request (same fields as the Next app). */
export type StaffSession = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  mfaEnabled: boolean;
};

/** What the Auth.js cookie holds that the API needs. The role is never taken from the cookie. */
export type SessionClaims = {
  userId: string;
  sessionVersion: number;
};
