import "server-only";

import { ActionAuthError } from "@/lib/authorization";
import { logger } from "@/lib/logger";
import { RateLimitError } from "@/lib/rate-limit";

/** Shape returned by every Server Action used with useActionState. */
export type ActionState = {
  ok: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Submitted text values, echoed back so the form keeps them after an error. */
  values?: Record<string, string>;
  /** Id of a record the action created (the form decides where to go next). */
  createdId?: string;
  /** Changes on every submission so client effects (toasts) fire once per result. */
  at?: number;
};

export const idleState: ActionState = { ok: false };

/** An error whose message is safe and helpful to show to the user. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

export function success(message?: string): ActionState {
  return { ok: true, message, at: Date.now() };
}

export function failure(error: string, extra: Omit<ActionState, "ok" | "error"> = {}): ActionState {
  return { ok: false, error, at: Date.now(), ...extra };
}

/** Text fields of a FormData (files and internal Next.js fields excluded). */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION") && !/password|otp/i.test(key)) values[key] = value;
  }
  return values;
}

/** Map any thrown error to a safe ActionState; unexpected errors are logged, never shown. */
export function toFailure(error: unknown, event: string, values?: Record<string, string>): ActionState {
  if (error instanceof UserFacingError || error instanceof ActionAuthError || error instanceof RateLimitError) {
    return failure(error.message, { values });
  }
  if (isUniqueViolation(error)) {
    return failure("That record already exists. Check for a duplicate name, SKU or email.", { values });
  }
  logger.error(event, { error });
  return failure("Something went wrong on our side. Please try again in a moment.", { values });
}

export function isUniqueViolation(error: unknown): boolean {
  const cause = (error as { cause?: { code?: string }; code?: string } | null);
  return cause?.code === "23505" || cause?.cause?.code === "23505";
}
