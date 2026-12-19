import { randomUUID } from "node:crypto";
import { logger } from "../../../bootstrap/logger";
import type { EmailProvider } from "../email.types";

/** Development and test adapter. Sends nothing. Logs sizes only, never the address or the message. */
export function createConsoleEmailProvider(): EmailProvider {
  return {
    name: "console",
    async send(input) {
      const id = randomUUID();
      logger.info("integrations.email.console", { id, subjectLength: input.subject.length, textLength: input.text.length, hasHtml: Boolean(input.html) });
      return { id, provider: "console" };
    }
  };
}
