"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn, signOut } from "@/auth";
import { failure, type ActionState } from "@/lib/action-result";

export type LoginState = ActionState & { needsOtp?: boolean };

export async function authenticateStaff(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const otp = String(formData.get("otp") ?? "").trim();
  const values = { email };

  const fieldErrors: Record<string, string[]> = {};
  if (!email) fieldErrors.email = ["Enter your work email."];
  if (!password) fieldErrors.password = ["Enter your password."];
  if (otp && !/^\d{6}$/.test(otp)) fieldErrors.otp = ["The code is 6 digits."];
  if (Object.keys(fieldErrors).length) return { ...failure("Please fix the highlighted fields.", { fieldErrors, values }), needsOtp: Boolean(otp) };

  try {
    // Only include the code when one was typed: undefined would be sent as the string "undefined".
    await signIn("credentials", { email, password, ...(otp ? { otp } : {}), redirectTo: "/admin" });
    return { ok: true };
  } catch (error) {
    if (error instanceof AuthError) {
      const code = error instanceof CredentialsSignin ? error.code : undefined;
      if (code === "rate_limited") return failure("Too many sign-in attempts. Please wait 15 minutes and try again.", { values });
      if (code === "mfa_required") return { ...failure("Enter the 6-digit code from your authenticator app.", { values }), needsOtp: true };
      return { ...failure("Incorrect email, password or authenticator code.", { values }), needsOtp: Boolean(otp) };
    }
    throw error; // successful sign-in redirects by throwing NEXT_REDIRECT
  }
}

export async function signOutStaff() {
  await signOut({ redirectTo: "/admin/login" });
}
