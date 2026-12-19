import { z } from "zod";
import { loadEmailConfig } from "./email.config";
import { createConsoleEmailProvider } from "./providers/console.provider";
import type { EmailProvider, SendEmailInput, SendEmailResult } from "./email.types";

const inputSchema = z.object({
  to: z.string().trim().email().max(320),
  subject: z.string().trim().min(1).max(200),
  text: z.string().min(1).max(20_000),
  html: z.string().max(100_000).optional()
});

let provider: EmailProvider | undefined;

export function getEmailProvider(): EmailProvider {
  if (!provider) {
    const config = loadEmailConfig();
    switch (config.provider) {
      case "console":
        provider = createConsoleEmailProvider();
        break;
    }
  }
  return provider!;
}

/** The only email function modules call. Validates the input, then hands it to the configured adapter. */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  return getEmailProvider().send(inputSchema.parse(input));
}

export function resetEmailProviderForTests(): void {
  provider = undefined;
}
