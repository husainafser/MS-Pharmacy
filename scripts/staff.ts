/**
 * Emergency staff tools for when nobody can sign in. Day-to-day staff management
 * happens in Admin → Staff.
 *
 *   npm run staff -- list
 *   npm run staff -- reset-password <email>   # prints a new random password once
 *   npm run staff -- disable-mfa <email>
 *   npm run staff -- activate <email>
 *
 * Every change signs the user out everywhere and is written to the audit log.
 */
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";

const [command, emailArg] = process.argv.slice(2);

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
  const client = postgres(process.env.DATABASE_URL, { max: 1 });
  const db = drizzle(client, { schema });
  const { staffUsers, auditLogs } = schema;
  try {
    if (command === "list") {
      const rows = await db.select({ email: staffUsers.email, role: staffUsers.role, active: staffUsers.active, mfa: staffUsers.mfaEnabled }).from(staffUsers).orderBy(staffUsers.email);
      console.table(rows);
      return;
    }
    const email = emailArg?.trim().toLowerCase();
    if (!email || !["reset-password", "disable-mfa", "activate"].includes(command ?? "")) {
      throw new Error("Usage: npm run staff -- list | reset-password <email> | disable-mfa <email> | activate <email>");
    }
    const staff = await db.query.staffUsers.findFirst({ where: eq(sql`lower(${staffUsers.email})`, email) });
    if (!staff) throw new Error(`No staff account for ${email}.`);

    const bump = { sessionVersion: staff.sessionVersion + 1, updatedAt: new Date() };
    if (command === "reset-password") {
      const password = randomBytes(15).toString("base64url");
      await db.update(staffUsers).set({ ...bump, passwordHash: await hash(password) }).where(eq(staffUsers.id, staff.id));
      process.stdout.write(`New password for ${email} (shown once): ${password}\nAsk them to change it after signing in.\n`);
    } else if (command === "disable-mfa") {
      await db.update(staffUsers).set({ ...bump, mfaEnabled: false, mfaSecretEncrypted: null }).where(eq(staffUsers.id, staff.id));
      process.stdout.write(`MFA disabled for ${email}. They should set it up again after signing in.\n`);
    } else {
      await db.update(staffUsers).set({ ...bump, active: true }).where(eq(staffUsers.id, staff.id));
      process.stdout.write(`${email} reactivated.\n`);
    }
    await db.insert(auditLogs).values({ actorId: null, action: `staff.cli_${command!.replace("-", "_")}`, entityType: "staff_user", entityId: staff.id, metadata: { email, via: "cli" } });
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
