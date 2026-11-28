import "server-only";

import { z } from "zod";

const optionalString = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

const base64Key32 = z.string().refine((value) => {
  try {
    return Buffer.from(value, "base64").length === 32;
  } catch {
    return false;
  }
}, "must be a base64-encoded 32-byte key (generate with: openssl rand -base64 32)");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url("must be a postgres:// connection URL"),
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters (generate with: openssl rand -base64 32)"),
  MFA_ENCRYPTION_KEY: base64Key32,
  NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
  ALLOW_INDEXING: z.enum(["true", "false"]).optional(),
  RESEND_API_KEY: optionalString,
  NOTIFY_EMAIL_TO: z.string().email().optional().or(z.literal("").transform(() => undefined)),
  NOTIFY_EMAIL_FROM: optionalString,
  CALLMEBOT_API_KEY: optionalString,
  NOTIFY_WHATSAPP_TO: z.string().regex(/^\+?[0-9]{8,15}$/, "must be an international number such as +919876543210").optional().or(z.literal("").transform(() => undefined)),
  SENTRY_DSN: optionalString
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | undefined;

/**
 * Validated server environment. Throws a readable error listing every
 * missing/invalid variable. Called at server start from instrumentation.ts,
 * so misconfiguration fails the deployment instead of individual requests.
 */
export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${problems}\nSee .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");
}
