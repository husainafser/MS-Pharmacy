import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy. Next.js injects inline bootstrap scripts, so
 * script-src needs 'unsafe-inline' unless every page uses per-request nonces
 * (which would make all pages dynamic). Everything else is locked to this origin.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  `connect-src 'self'${process.env.NEXT_PUBLIC_SENTRY_DSN ? " https://*.ingest.sentry.io https://*.ingest.de.sentry.io" : ""}${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"])
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" }
];

/**
 * These routes are served by the Fastify API (see backend/). Next forwards them there. There are no Next
 * route handlers for them any more, so the API must be reachable: FASTIFY_API_URL is its address.
 * - On Vercel it is required (for example https://ms-pharma-api.vercel.app). A build without it fails on purpose,
 *   because the site would deploy with a dead catalogue, photos and downloads.
 * - Locally it defaults to http://127.0.0.1:4000 (`npm run api:dev`).
 * The admin routes and the Swagger docs need AUTH_SECRET on the API (same value as here) to read the staff cookie.
 * Auth.js itself (/api/auth/*) stays in Next.
 */
const fastifyRoutes = [
  "/api/health",
  "/api/catalogue",
  "/api/product-images/:id",
  "/api/admin/import-template",
  "/api/documents/quotes/:id",
  "/api/docs/:path*"
];

const LOCAL_API = "http://127.0.0.1:4000";

function fastifyTarget() {
  const raw = process.env.FASTIFY_API_URL?.trim();
  if (!raw) {
    if (process.env.VERCEL) {
      throw new Error("FASTIFY_API_URL is required on Vercel: set it to the address of the Fastify API project (for example https://ms-pharma-api.vercel.app) for every environment.");
    }
    return LOCAL_API;
  }
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("not http(s)");
    return url.origin;
  } catch {
    throw new Error(`FASTIFY_API_URL must be an http(s) address, got "${raw}".`);
  }
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Enables forbidden() → app/forbidden.tsx for role-based 403 pages.
    authInterrupts: true,
    // Catalogue imports upload files up to 4 MB through a Server Action.
    serverActions: { bodySizeLimit: "5mb" }
  },
  serverExternalPackages: ["@node-rs/argon2", "@react-pdf/renderer"],
  async rewrites() {
    const target = fastifyTarget();
    return { beforeFiles: fastifyRoutes.map((source) => ({ source, destination: `${target}${source}` })), afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Private areas must never be stored by browsers or shared caches.
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/api/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] }
    ];
  }
};

export default nextConfig;
