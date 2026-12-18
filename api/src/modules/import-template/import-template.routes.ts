import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../shared/auth";
import { apiErrorSchema } from "../../shared/schemas";
import { getImportTemplate } from "./import-template.service";

export const importTemplateRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api/admin/import-template",
    {
      // The old Next route answered 403 with the text "Unauthorized". Kept the same.
      preHandler: requirePermission("manage_catalogue", { unauthorized: "Unauthorized", forbidden: "Unauthorized" }),
      schema: {
        tags: ["admin"],
        summary: "Medicine import template (CSV)",
        description: "Staff with the `manage_catalogue` permission only. Returns the CSV file used by the catalogue import page.",
        response: { 200: z.string().describe("CSV file (text/csv, UTF-8 with a byte order mark)."), 401: apiErrorSchema, 403: apiErrorSchema }
      }
    },
    async (_request, reply) => {
      const file = getImportTemplate();
      return reply
        .code(200)
        .type(file.contentType)
        .header("Content-Disposition", `attachment; filename="${file.filename}"`)
        .header("Cache-Control", "private, no-store")
        .send(file.content);
    }
  );
};
