import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import { baseLogger } from "./logger";

/** Creates the Fastify instance with zod validation and serialization. Registers nothing else. */
export function createServer() {
  const app = Fastify({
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
