export async function register() {
  // Fail fast on misconfiguration when the server boots (not during `next build`).
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { serverEnv } = await import("@/lib/env");
    serverEnv();
  }
}
