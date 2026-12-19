import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { logger } from "../../bootstrap/logger";
import { requirePermission } from "../../shared/auth";
import { apiErrorSchema } from "../../shared/schemas";
import { quotationParamsSchema } from "./quotation-documents.schema";
import { buildQuotationPdf } from "./quotation-documents.service";

export const quotationDocumentRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/documents/quotes/:id",
    {
      preHandler: requirePermission("view_quotes", { unauthorized: "Unauthorized", forbidden: "Forbidden" }),
      schema: {
        tags: ["admin"],
        summary: "Quotation PDF",
        description: "Staff with the `view_quotes` permission only. Returns the quotation as a PDF download. Drafts are marked DRAFT in the file name.",
        params: quotationParamsSchema,
        response: { 200: z.any().describe("PDF file (application/pdf)."), 401: apiErrorSchema, 403: apiErrorSchema, 404: apiErrorSchema, 500: apiErrorSchema }
      }
    },
    async (request, reply) => {
      const { id } = request.params;
      reply.header("Cache-Control", "private, no-store");
      try {
        const result = await buildQuotationPdf(id);
        if (result.kind === "not_found") return reply.code(404).send({ error: "Not found" });
        return reply
          .code(200)
          .type("application/pdf")
          .header("Content-Disposition", `attachment; filename="${result.filename}"`)
          .header("X-Content-Type-Options", "nosniff")
          .send(Buffer.from(result.buffer));
      } catch (error) {
        logger.error("quotation.pdf_failed", { id, error });
        return reply.code(500).send({ error: "Could not generate the PDF." });
      }
    }
  );
};
