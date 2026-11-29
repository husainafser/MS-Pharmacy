import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // Fail fast on misconfiguration when the server boots (not during `next build`).
  if (process.env.NEXT_PHASE !== "phase-production-build") {
    const { serverEnv } = await import("@/lib/env");
    serverEnv();
  }

  // Error monitoring is optional: nothing is sent unless SENTRY_DSN is set.
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
      tracesSampleRate: 0.1,
      sendDefaultPii: false,
      // Never forward request bodies or cookies (quote forms contain personal data).
      beforeSend(event) {
        if (event.request) {
          delete event.request.data;
          delete event.request.cookies;
          if (event.request.headers) delete event.request.headers.cookie;
        }
        return event;
      }
    });
  }
}

/** Reports errors from Server Components, route handlers and Server Actions. */
export const onRequestError = Sentry.captureRequestError;
