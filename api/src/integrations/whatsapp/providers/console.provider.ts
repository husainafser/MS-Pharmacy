import { randomUUID } from "node:crypto";
import { logger } from "../../../bootstrap/logger";
import type { WhatsappProvider } from "../whatsapp.types";

/** Development and test adapter. Sends nothing. Logs sizes only, never the number or the message. */
export function createConsoleWhatsappProvider(): WhatsappProvider {
  return {
    name: "console",
    async send(input) {
      const id = randomUUID();
      logger.info("integrations.whatsapp.console", { id, messageLength: input.message.length });
      return { id, provider: "console" };
    }
  };
}
