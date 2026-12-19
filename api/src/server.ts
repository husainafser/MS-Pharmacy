// Entry point for local runs, Docker and Vercel. Vercel finds it by name (src/server.ts) and checks that
// this file itself imports fastify and calls listen(). Keep both here.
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
