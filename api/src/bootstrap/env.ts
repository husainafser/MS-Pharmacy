import { z } from "zod";

const emptyToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DOCS_ENABLED: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).optional()),
  REDIS_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  // Same value as the Next app. Needed to read the staff sign-in cookie (admin routes, docs in production).
  AUTH_SECRET: z.preprocess(emptyToUndefined, z.string().min(32, "must be at least 32 characters").optional())
});

export type Env = ReturnType<typeof parseEnv>;

/** Validates a set of environment variables. Throws one readable error listing every problem. */
export function parseEnv(source: Record<string, string | undefined>) {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`);
  const value = result.data;
  if (value.NODE_ENV === "production" && !value.AUTH_SECRET) {
    throw new Error("Invalid environment:\nAUTH_SECRET is required in production (use the same value as the Next app).");
  }
  return {
    nodeEnv: value.NODE_ENV,
    isProduction: value.NODE_ENV === "production",
    host: value.HOST,
    port: value.PORT,
    logLevel: value.LOG_LEVEL,
    /** Swagger UI. On in development, off in production unless DOCS_ENABLED=true. */
    docsEnabled: value.DOCS_ENABLED ? value.DOCS_ENABLED === "true" : value.NODE_ENV !== "production",
    redisUrl: value.REDIS_URL,
    authSecret: value.AUTH_SECRET
  };
}

/** Ready-to-use values for the running process. Import this anywhere. */
export const env = parseEnv(process.env);
