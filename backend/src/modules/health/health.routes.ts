import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { healthDegradedSchema, healthOkSchema } from "./health.schema";
import { checkHealth } from "./health.service";

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/health",
    {
      schema: {
        tags: ["health"],
        summary: "Uptime check",
        description: "Returns 200 when the API and the database respond, 503 otherwise. Public. Reveals no configuration.",
        response: { 200: healthOkSchema, 503: healthDegradedSchema }
      }
    },
    async (_request, reply) => {
      const result = await checkHealth();
      reply.header("Cache-Control", "no-store");
      if (result.httpStatus === 200) return reply.code(200).send(result.body);
      return reply.code(503).send(result.body);
    }
  );
};
