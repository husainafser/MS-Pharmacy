import "server-only";

import { hash as hashPassword, verify as verifyPassword } from "@node-rs/argon2";
import { eq, sql } from "drizzle-orm";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { verify as verifyTotp } from "otplib";
import { z } from "zod";
import { getDb } from "@/db";
import { staffUsers } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { logger } from "@/lib/logger";
import { consumeRateLimit } from "@/lib/rate-limit";
import { hashIdentifier } from "@/lib/request-context";
import { decryptMfaSecret } from "@/lib/secrets";

class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}
class MfaRequiredSignin extends CredentialsSignin {
  code = "mfa_required";
}

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  password: z.string().min(1).max(256),
  otp: z.preprocess((value) => (typeof value === "string" && value.trim() ? value.trim() : undefined), z.string().regex(/^\d{6}$/).optional())
});

// Verifying against a dummy hash when the account does not exist keeps response
// time similar, so attackers cannot tell which emails are registered.
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-account-password"));

function requestIp(request: Request | undefined) {
  const h = request?.headers;
  return h?.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || h?.get("x-real-ip")?.trim() || h?.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  pages: { signIn: "/admin/login", error: "/admin/login" },
  providers: [
    Credentials({
      name: "Staff credentials",
      credentials: {
        email: { label: "Work email", type: "email" },
        password: { label: "Password", type: "password" },
        otp: { label: "Authenticator code", type: "text" }
      },
      async authorize(credentials, request) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password, otp } = parsed.data;
        const ip = requestIp(request);

        const [perAccount, perIp] = await Promise.all([
          consumeRateLimit("staff-login", `${email}|${ip}`),
          consumeRateLimit("staff-login-ip", ip)
        ]);
        if (!perAccount.allowed || !perIp.allowed) {
          logger.warn("auth.rate_limited", { emailHash: hashIdentifier(email) });
          throw new RateLimitedSignin();
        }

        const db = getDb();
        const staff = await db.query.staffUsers.findFirst({ where: eq(sql`lower(${staffUsers.email})`, email) });
        let passwordOk = false;
        try {
          passwordOk = await verifyPassword(staff?.passwordHash ?? (await getDummyHash()), password);
        } catch {
          passwordOk = false;
        }
        if (!staff || !staff.active || !passwordOk) return null;

        if (staff.mfaEnabled) {
          if (!otp) throw new MfaRequiredSignin();
          try {
            const result = await verifyTotp({ secret: decryptMfaSecret(staff.mfaSecretEncrypted!), token: otp });
            if (!result.valid) return null;
          } catch {
            return null;
          }
        }

        await db.update(staffUsers).set({ lastSignedInAt: new Date() }).where(eq(staffUsers.id, staff.id));
        await recordAudit(db, { actorId: staff.id, action: "staff.signed_in", entityType: "staff_user", entityId: staff.id, ipHash: hashIdentifier(ip) });
        return { id: staff.id, name: staff.name, email: staff.email, role: staff.role, sessionVersion: staff.sessionVersion };
      }
    })
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = user.role;
        token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.role = token.role ?? "sales";
        session.user.sessionVersion = token.sessionVersion ?? -1;
      }
      return session;
    }
  }
});
