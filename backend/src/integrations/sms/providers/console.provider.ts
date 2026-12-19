import { randomUUID } from "node:crypto";
import { logger } from "../../../bootstrap/logger";
import type { SmsProvider } from "../sms.types";

/** Development and test adapter. Sends nothing. Logs sizes only, never the number or the message. */
export function createConsoleSmsProvider(): SmsProvider {
  return {
    name: "console",
    async send(input) {
      const id = randomUUID();
      logger.info("integrations.sms.console", { id, messageLength: input.message.length });
      return { id, provider: "console" };
    }
  };
}
