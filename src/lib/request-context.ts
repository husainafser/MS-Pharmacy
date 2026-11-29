import "server-only";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";

/**
 * Best-effort client IP. On Vercel these headers are set by the platform and
 * cannot be spoofed by the client. If self-hosting, put the app behind a proxy
 * that overwrites X-Forwarded-For.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Keyed hash so raw IPs are never stored but repeat offenders can still be correlated. */
export function hashIdentifier(value: string): string {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "development-only").update(value).digest("hex");
}

export async function clientIpHash(): Promise<string> {
  return hashIdentifier(await clientIp());
}
