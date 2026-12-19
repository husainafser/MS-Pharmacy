import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { baseLogger } from "./logger";

/**
 * Creates the Fastify instance with zod validation and serialization. Registers nothing else.
 * `factory` is the Fastify function. src/server.ts passes it in (Vercel wants the entry file to import fastify);
 * everything else uses the default.
 */
export function createServer(factory: typeof Fastify = Fastify) {
  const app = factory({
    loggerInstance: baseLogger,
    trustProxy: true,
    bodyLimit: 1024 * 1024,
    genReqId: (request) => String(request.headers["x-vercel-id"] ?? request.headers["x-request-id"] ?? randomUUID())
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  return app;
}

export type AppInstance = ReturnType<typeof createServer>;
