import {
  createServer,
  registerDocs,
  registerErrorHandler,
  registerInfra,
  registerIntegrations,
  registerModules,
  registerSecurity
} from "./bootstrap";
import type { DocsOptions } from "./bootstrap/docs";

export type BuildAppOptions = {
  /** Overrides for Swagger. Tests use this; normally it follows NODE_ENV and DOCS_ENABLED. */
  docs?: Partial<DocsOptions>;
  /** The Fastify function. src/server.ts passes it. Leave it out in tests. */
  fastify?: Parameters<typeof createServer>[0];
};

/** Builds the API without starting it. Tests call this and use `app.inject(...)`. */
export async function buildApp(options: BuildAppOptions = {}) {
  const app = createServer(options.fastify);
  registerErrorHandler(app);
  await registerInfra(app);
  await registerSecurity(app);
  await registerDocs(app, options.docs); // before the modules, so Swagger sees every route
  await registerIntegrations(app);
  await registerModules(app);
  return app;
}
