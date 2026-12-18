import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { productImageParamsSchema, productImageQuerySchema } from "./product-images.schema";
import { findProductImage } from "./product-images.service";

/**
 * Serves an uploaded product photo (?size=thumb for the small version).
 * Photos never change once uploaded (a new upload gets a new id), so browsers and the CDN may
 * cache them for a year and the database is read only on the first request.
 */
export const productImageRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/product-images/:id",
    {
      schema: {
        tags: ["product-images"],
        summary: "Product photo",
        description: "Public. Returns the image bytes (`image/*`) or a plain-text 404. `?size=thumb` returns the small version. Cached for a year.",
        params: productImageParamsSchema,
        querystring: productImageQuerySchema
      }
    },
    async (request, reply) => {
      const result = await findProductImage(request.params.id, request.query.size === "thumb" ? "thumb" : "full");
      if (result.kind !== "found") {
        if (result.kind === "missing") reply.header("Cache-Control", "public, max-age=60");
        return reply.code(404).type("text/plain; charset=utf-8").send("Not found");
      }
      const { image } = result;
      return reply
        .code(200)
        .type(image.contentType)
        .header("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable")
        .header("Content-Disposition", "inline")
        .header("Content-Security-Policy", "default-src 'none'; sandbox")
        .send(Buffer.from(image.data));
    }
  );
};
