import { loadEmailConfig } from "../integrations/email";
import { loadSmsConfig } from "../integrations/sms";
import { loadWhatsappConfig } from "../integrations/whatsapp";
import { logger } from "./logger";
import type { AppInstance } from "./server";

/** Fails fast: a bad provider setting stops the server at start, not at the first message. */
export async function registerIntegrations(_app: AppInstance) {
  const providers = { email: loadEmailConfig().provider, sms: loadSmsConfig().provider, whatsapp: loadWhatsappConfig().provider };
  logger.info("integrations.ready", providers);
}
