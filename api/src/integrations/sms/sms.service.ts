import { z } from "zod";
import { createConsoleSmsProvider } from "./providers/console.provider";
import { loadSmsConfig } from "./sms.config";
import type { SendSmsInput, SendSmsResult, SmsProvider } from "./sms.types";

const inputSchema = z.object({
  to: z.string().regex(/^\+[1-9]\d{6,14}$/, "Use international format, for example +919876543210."),
  message: z.string().trim().min(1).max(1000)
});

let provider: SmsProvider | undefined;

export function getSmsProvider(): SmsProvider {
  if (!provider) {
    const config = loadSmsConfig();
    switch (config.provider) {
      case "console":
        provider = createConsoleSmsProvider();
        break;
    }
  }
  return provider!;
}

/** The only SMS function modules call. Validates the input, then hands it to the configured adapter. */
export async function sendSms(input: SendSmsInput): Promise<SendSmsResult> {
  return getSmsProvider().send(inputSchema.parse(input));
}

export function resetSmsProviderForTests(): void {
  provider = undefined;
}
