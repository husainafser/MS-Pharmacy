// Local and Docker entry point. (Vercel uses index.ts.)
import { buildApp } from "./app";
import { env, logger, registerShutdown } from "./bootstrap";

try {
  const app = await buildApp();
  registerShutdown(app);
  await app.listen({ host: env.host, port: env.port });
} catch (error) {
  logger.error("startup.failed", { error });
  process.exit(1);
}
