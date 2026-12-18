import { z } from "zod";
import type { WhatsappConfig } from "./whatsapp.types";

const schema = z.object({
  WHATSAPP_PROVIDER: z.enum(["console"]).default("console")
});

/**
 * The Next app sends WhatsApp alerts with CallMeBot today. Add that vendor here
 * (enum value, adapter file, its keys) when you decide to move notifications to this API.
 */
export function loadWhatsappConfig(source: Record<string, string | undefined> = process.env): WhatsappConfig {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid WhatsApp config:\n${z.prettifyError(result.error)}`);
  return { provider: result.data.WHATSAPP_PROVIDER };
}
