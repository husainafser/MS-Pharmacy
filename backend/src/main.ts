// Development entry point (`npm run dev`, with tsx and hot reload).
// Production starts from ../server.js, which loads the bundle. Keep the two in step.
import Fastify from "fastify";
import { env, logger, registerShutdown } from "./bootstrap";
import { buildApp } from "./build-app";

try {
  const app = await buildApp({ fastify: Fastify });
  registerShutdown(app);
  await app.listen({ host: env.host, port: env.port });
} catch (error) {
  logger.error("startup.failed", { error });
  process.exit(1);
}
