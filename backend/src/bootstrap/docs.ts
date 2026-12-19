import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { jsonSchemaTransform } from "fastify-type-provider-zod";
import pkg from "../../package.json" with { type: "json" };
import { requirePermission } from "../shared/auth";
import { env } from "./env";
import type { AppInstance } from "./server";

/**
 * Swagger UI at /api/docs and the OpenAPI spec at /api/docs/json, generated from the zod route schemas.
 * Must be registered BEFORE the modules so every route is collected.
 * On in development, off in production unless DOCS_ENABLED=true.
 * In production the docs need a signed-in staff member with the `view_audit` permission (super admin).
 * In development they are open.
 */
export type DocsOptions = { enabled: boolean; protect: boolean };

/**
 * In the built bundle Swagger UI is bundled too (see tsup.config.ts), so it cannot find its own asset folder.
 * The build copies that folder to dist/swagger-ui-static; use it when it exists.
 * In development (tsx) and in tests the package is loaded normally and finds its own assets.
 */
function bundledAssets() {
  const baseDir = fileURLToPath(new URL("./swagger-ui-static", import.meta.url));
  if (!existsSync(baseDir)) return {};
  return { baseDir, logo: { type: "image/svg+xml", content: readFileSync(join(baseDir, "logo.svg")) } };
}

export async function registerDocs(app: AppInstance, options: Partial<DocsOptions> = {}) {
  const { enabled, protect }: DocsOptions = { enabled: env.docsEnabled, protect: env.isProduction, ...options };
  if (!enabled) return;
  if (protect) {
    const check = requirePermission("view_audit");
    app.addHook("onRequest", async (request, reply) => {
      if (request.url === "/api/docs" || request.url.startsWith("/api/docs/") || request.url.startsWith("/api/docs?")) await check(request, reply);
    });
  }
  await app.register(swagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: "MS Pharma Impex API",
        description: "REST routes behind the MS Pharma Impex site and admin. The site calls them through the same URLs as before.",
        version: pkg.version
      },
      tags: [
        { name: "health", description: "Uptime" },
        { name: "catalogue", description: "Public medicine catalogue" },
        { name: "product-images", description: "Product photos" },
        { name: "admin", description: "Staff only (sign-in required)" }
      ]
    },
    transform: jsonSchemaTransform
  });
  await app.register(swaggerUi, { routePrefix: "/api/docs", ...bundledAssets() });
}
