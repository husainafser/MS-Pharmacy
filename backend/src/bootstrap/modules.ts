import { catalogueRoutes } from "../modules/catalogue";
import { healthRoutes } from "../modules/health";
import { importTemplateRoutes } from "../modules/import-template";
import { productImageRoutes } from "../modules/product-images";
import { quotationDocumentRoutes } from "../modules/quotation-documents";
import type { AppInstance } from "./server";

/**
 * The only bootstrap file that imports modules.
 * To add a feature: copy a folder in src/modules, rename it, and register it here.
 */
export async function registerModules(app: AppInstance) {
  await app.register(healthRoutes);
  await app.register(catalogueRoutes);
  await app.register(productImageRoutes);
  await app.register(importTemplateRoutes);
  await app.register(quotationDocumentRoutes);
}
