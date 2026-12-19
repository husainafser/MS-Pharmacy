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

const startedAt = Date.now();
const elapsed = () => Date.now() - startedAt;
logger.info("startup.begin", { node: process.version, onVercel: Boolean(process.env.VERCEL), port: env.port });

let app;
try {
  app = await buildApp({ fastify: Fastify });
} catch (error) {
  logger.error("startup.failed", { stage: "build", error });
  process.exit(1);
}
logger.info("startup.app_built", { ms: elapsed() });
registerShutdown(app);

// Do not `await` listen() at the top level. Vercel takes over the listening step, and a module that waits
// for it can wait forever, so the function never finishes starting. Report the result in the logs instead.
app.listen({ host: env.host, port: env.port }).then(
  () => logger.info("startup.listening", { ms: elapsed(), host: env.host, port: env.port }),
  (error) => {
    logger.error("startup.failed", { stage: "listen", error });
    process.exit(1);
  }
);
