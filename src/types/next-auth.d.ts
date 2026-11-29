import "next-auth";
import type { StaffRole } from "@/lib/permissions";

declare module "next-auth" {
  interface User {
    role: StaffRole;
    sessionVersion: number;
  }

  interface Session {
    user: {
      id: string;
      role: StaffRole;
      sessionVersion: number;
    } & NonNullable<Session["user"]>;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: StaffRole;
    sessionVersion?: number;
  }
}
