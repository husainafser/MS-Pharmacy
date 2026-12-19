import { z } from "zod";
import { createConsoleWhatsappProvider } from "./providers/console.provider";
import { loadWhatsappConfig } from "./whatsapp.config";
import type { SendWhatsappInput, SendWhatsappResult, WhatsappProvider } from "./whatsapp.types";

const inputSchema = z.object({
  to: z.string().regex(/^\+[1-9]\d{6,14}$/, "Use international format, for example +919876543210."),
  message: z.string().trim().min(1).max(4000)
});

let provider: WhatsappProvider | undefined;

export function getWhatsappProvider(): WhatsappProvider {
  if (!provider) {
    const config = loadWhatsappConfig();
    switch (config.provider) {
      case "console":
        provider = createConsoleWhatsappProvider();
        break;
    }
  }
  return provider!;
}

/** The only WhatsApp function modules call. Validates the input, then hands it to the configured adapter. */
export async function sendWhatsapp(input: SendWhatsappInput): Promise<SendWhatsappResult> {
  return getWhatsappProvider().send(inputSchema.parse(input));
}

export function resetWhatsappProviderForTests(): void {
  provider = undefined;
}
