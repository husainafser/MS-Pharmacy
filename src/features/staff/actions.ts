"use server";

import { hash, verify as verifyPassword } from "@node-rs/argon2";
import { and, count, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { generateSecret, generateURI, verify as verifyTotp } from "otplib";
import QRCode from "qrcode";
import { z } from "zod";
import { getDb, type Transaction } from "@/db";
import { staffUsers } from "@/db/schema";
import { failure, formValues, success, toFailure, UserFacingError, type ActionState } from "@/lib/action-result";
import { recordAudit } from "@/lib/audit";
import { authorizeAction } from "@/lib/authorization";
import { staffRoles } from "@/lib/permissions";
import { clientIpHash } from "@/lib/request-context";
import { encryptMfaSecret } from "@/lib/secrets";
import { passwordSchema } from "@/features/staff/schema";

const idSchema = z.string().uuid();

async function assertAnotherActiveSuperAdmin(tx: Transaction, excludingId: string) {
  const [{ value }] = await tx.select({ value: count() }).from(staffUsers).where(and(eq(staffUsers.role, "super_admin"), eq(staffUsers.active, true), ne(staffUsers.id, excludingId)));
  if (value === 0) throw new UserFacingError("At least one active super admin is required.");
}

const createSchema = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(160),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(320),
  password: passwordSchema,
  role: z.enum(staffRoles)
});

export async function createStaffMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const values = formValues(formData);
  try {
    const actor = await authorizeAction("manage_staff");
    const parsed = createSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return failure("Please fix the highlighted fields.", { fieldErrors: z.flattenError(parsed.error).fieldErrors, values });
    const db = getDb();
    const passwordHash = await hash(parsed.data.password);
    const ipHash = await clientIpHash();
    await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: staffUsers.id }).from(staffUsers).where(eq(sql`lower(${staffUsers.email})`, parsed.data.email)).limit(1);
      if (existing) throw new UserFacingError("A staff account with this email already exists.");
      const [created] = await tx.insert(staffUsers).values({ name: parsed.data.name, email: parsed.data.email, passwordHash, role: parsed.data.role }).returning({ id: staffUsers.id });
      await recordAudit(tx, { actorId: actor.id, action: "staff.created", entityType: "staff_user", entityId: created.id, ipHash, metadata: { email: parsed.data.email, role: parsed.data.role } });
    });
    revalidatePath("/admin/staff");
    return success(`Account created for ${parsed.data.email}. Share the password securely and ask them to enable MFA.`);
  } catch (error) {
    return toFailure(error, "staff.create_failed", values);
  }
}

const updateSchema = z.object({ staffId: idSchema, role: z.enum(staffRoles) });

export async function changeStaffRole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_staff");
    const { staffId, role } = updateSchema.parse({ staffId: formData.get("staffId"), role: formData.get("role") });
    const db = getDb();
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(staffUsers).where(eq(staffUsers.id, staffId)).for("update");
      if (!target) throw new UserFacingError("Staff member not found.");
      if (target.role === role) return;
      if (target.role === "super_admin") await assertAnotherActiveSuperAdmin(tx, staffId);
      await tx.update(staffUsers).set({ role, sessionVersion: target.sessionVersion + 1, updatedAt: new Date() }).where(eq(staffUsers.id, staffId));
      await recordAudit(tx, { actorId: actor.id, action: "staff.role_changed", entityType: "staff_user", entityId: staffId, metadata: { email: target.email, from: target.role, to: role } });
    });
    revalidatePath("/admin/staff");
    return success("Role updated. They will need to sign in again.");
  } catch (error) {
    return toFailure(error, "staff.role_failed");
  }
}

export async function resetStaffPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_staff");
    const staffId = idSchema.parse(formData.get("staffId"));
    const password = passwordSchema.safeParse(formData.get("newPassword"));
    if (!password.success) return failure(password.error.issues[0]?.message ?? "Invalid password.", { fieldErrors: { newPassword: password.error.issues.map((issue) => issue.message) } });
    const db = getDb();
    const passwordHash = await hash(password.data);
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(staffUsers).where(eq(staffUsers.id, staffId)).for("update");
      if (!target) throw new UserFacingError("Staff member not found.");
      await tx.update(staffUsers).set({ passwordHash, sessionVersion: target.sessionVersion + 1, updatedAt: new Date() }).where(eq(staffUsers.id, staffId));
      await recordAudit(tx, { actorId: actor.id, action: "staff.password_reset", entityType: "staff_user", entityId: staffId, metadata: { email: target.email } });
    });
    revalidatePath("/admin/staff");
    return success("Password changed. Existing sessions for that account were signed out.");
  } catch (error) {
    return toFailure(error, "staff.password_reset_failed");
  }
}

export async function toggleStaffActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction("manage_staff");
    const staffId = idSchema.parse(formData.get("staffId"));
    if (staffId === actor.id) throw new UserFacingError("You cannot deactivate your own account.");
    const db = getDb();
    const nowActive = await db.transaction(async (tx) => {
      const [target] = await tx.select().from(staffUsers).where(eq(staffUsers.id, staffId)).for("update");
      if (!target) throw new UserFacingError("Staff member not found.");
      if (target.active && target.role === "super_admin") await assertAnotherActiveSuperAdmin(tx, staffId);
      await tx.update(staffUsers).set({ active: !target.active, sessionVersion: target.sessionVersion + 1, updatedAt: new Date() }).where(eq(staffUsers.id, staffId));
      await recordAudit(tx, { actorId: actor.id, action: target.active ? "staff.deactivated" : "staff.activated", entityType: "staff_user", entityId: staffId, metadata: { email: target.email } });
      return !target.active;
    });
    revalidatePath("/admin/staff");
    return success(nowActive ? "Account reactivated." : "Account deactivated and signed out everywhere.");
  } catch (error) {
    return toFailure(error, "staff.toggle_failed");
  }
}

/** Own password change — requires the current password. */
export async function changeOwnPassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction();
    const current = String(formData.get("currentPassword") ?? "");
    const next = passwordSchema.safeParse(formData.get("newPassword"));
    if (!next.success) return failure(next.error.issues[0]?.message ?? "Invalid password.", { fieldErrors: { newPassword: next.error.issues.map((issue) => issue.message) } });
    const db = getDb();
    const [me] = await db.select().from(staffUsers).where(eq(staffUsers.id, actor.id));
    if (!(await verifyPassword(me.passwordHash, current).catch(() => false))) return failure("Your current password is incorrect.", { fieldErrors: { currentPassword: ["Incorrect password."] } });
    const passwordHash = await hash(next.data);
    await db.transaction(async (tx) => {
      // Bumping the version signs out every session, including this one.
      await tx.update(staffUsers).set({ passwordHash, sessionVersion: me.sessionVersion + 1, updatedAt: new Date() }).where(eq(staffUsers.id, actor.id));
      await recordAudit(tx, { actorId: actor.id, action: "staff.password_changed", entityType: "staff_user", entityId: actor.id });
    });
    return success("Password changed. Please sign in again with your new password.");
  } catch (error) {
    return toFailure(error, "staff.password_change_failed");
  }
}

export async function startMfaSetup(): Promise<{ ok: true; secret: string; qrCodeUrl: string } | { ok: false; error: string }> {
  try {
    const actor = await authorizeAction();
    const secret = generateSecret();
    const uri = generateURI({ secret, label: actor.email, issuer: "MS Pharma Impex" });
    return { ok: true, secret, qrCodeUrl: await QRCode.toDataURL(uri, { margin: 1, width: 220 }) };
  } catch {
    return { ok: false, error: "Could not start MFA setup. Please try again." };
  }
}

export async function confirmMfaSetup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction();
    const secret = z.string().regex(/^[A-Z2-7]{16,64}$/).parse(formData.get("secret"));
    const token = String(formData.get("token") ?? "").trim();
    if (!/^\d{6}$/.test(token)) return failure("Enter the 6-digit code from your app.", { fieldErrors: { token: ["Enter the 6-digit code."] } });
    const result = await verifyTotp({ secret, token });
    if (!result.valid) return failure("That code did not match. Check your phone's clock and try a new code.", { fieldErrors: { token: ["Code did not match."] } });
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.update(staffUsers).set({ mfaEnabled: true, mfaSecretEncrypted: encryptMfaSecret(secret), updatedAt: new Date() }).where(eq(staffUsers.id, actor.id));
      await recordAudit(tx, { actorId: actor.id, action: "staff.mfa_enabled", entityType: "staff_user", entityId: actor.id });
    });
    revalidatePath("/admin/account");
    revalidatePath("/admin/staff");
    return success("Two-step verification is on. You'll need a code each time you sign in.");
  } catch (error) {
    return toFailure(error, "staff.mfa_enable_failed");
  }
}

/** Disable MFA: your own (password required) or anyone's as super admin (e.g. lost phone). */
export async function disableMfa(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await authorizeAction();
    const rawTarget = formData.get("staffId");
    const targetId = rawTarget ? idSchema.parse(rawTarget) : actor.id;
    const db = getDb();
    if (targetId === actor.id) {
      const [me] = await db.select().from(staffUsers).where(eq(staffUsers.id, actor.id));
      if (!(await verifyPassword(me.passwordHash, String(formData.get("currentPassword") ?? "")).catch(() => false))) return failure("Your current password is incorrect.", { fieldErrors: { currentPassword: ["Incorrect password."] } });
    } else {
      await authorizeAction("manage_staff");
    }
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(staffUsers).where(eq(staffUsers.id, targetId)).for("update");
      if (!target) throw new UserFacingError("Staff member not found.");
      await tx.update(staffUsers).set({ mfaEnabled: false, mfaSecretEncrypted: null, sessionVersion: targetId === actor.id ? target.sessionVersion : target.sessionVersion + 1, updatedAt: new Date() }).where(eq(staffUsers.id, targetId));
      await recordAudit(tx, { actorId: actor.id, action: "staff.mfa_disabled", entityType: "staff_user", entityId: targetId, metadata: { email: target.email, self: targetId === actor.id } });
    });
    revalidatePath("/admin/account");
    revalidatePath("/admin/staff");
    return success(targetId === actor.id ? "Two-step verification turned off." : "MFA reset. They can set it up again after signing in.");
  } catch (error) {
    return toFailure(error, "staff.mfa_disable_failed");
  }
}
