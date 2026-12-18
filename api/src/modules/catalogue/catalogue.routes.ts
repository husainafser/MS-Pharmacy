import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { logger } from "../../bootstrap/logger";
import { catalogueOkSchema, catalogueQuerySchema, catalogueUnavailableSchema } from "./catalogue.schema";
import { lookupCatalogue, parseLookupQuery } from "./catalogue.service";

const CACHE = "public, max-age=30, s-maxage=60, stale-while-revalidate=300";

export const catalogueRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/catalogue",
    {
      schema: {
        tags: ["catalogue"],
        summary: "Catalogue lookup for the quote form",
        description: "Public. Published products only. `?q=para` returns up to 10 search results. `?ids=a,b,c` returns those products (basket items). Bad values are ignored, never rejected.",
        querystring: catalogueQuerySchema,
        response: { 200: catalogueOkSchema, 503: catalogueUnavailableSchema }
      }
    },
    async (request, reply) => {
      try {
        const items = await lookupCatalogue(parseLookupQuery(request.query));
        reply.header("Cache-Control", CACHE);
        return reply.code(200).send({ items });
      } catch (error) {
        logger.error("catalogue.lookup_failed", { error });
        return reply.code(503).send({ items: [], error: "Catalogue temporarily unavailable." });
      }
    }
  );
};
