// Production entry point (Vercel, Docker, `npm start`). Plain JavaScript on purpose.
//
// Vercel finds the server by this file name and checks that it imports fastify and calls listen().
// It compiles TypeScript entries itself, and that plain compile cannot run our code (extensionless
// imports, @/ aliases), which crashed every request with FUNCTION_INVOCATION_FAILED. A .js entry is
// not compiled, so Vercel runs the bundle that `npm run build` makes (dist/app.js), the same one
// the tests and CI use.
//
// Keep this file free of other names Vercel looks for: there must be no src/app, src/index or src/server.
import Fastify from "fastify";
import { buildApp, env, logger, registerShutdown } from "./dist/app.js";

try {
  const app = await buildApp({ fastify: Fastify });
  registerShutdown(app);
  await app.listen({ host: env.host, port: env.port });
} catch (error) {
  logger.error("startup.failed", { error });
  process.exit(1);
}
