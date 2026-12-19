import type { AppInstance } from "./server";

/** Closes the server cleanly (and the connections registered in infra.ts) on SIGINT and SIGTERM. */
export function registerShutdown(app: AppInstance) {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, async () => {
      app.log.info({ signal }, "shutdown.start");
      try {
        await app.close();
        process.exit(0);
      } catch (error) {
        app.log.error({ err: error }, "shutdown.failed");
        process.exit(1);
      }
    });
  }
}
