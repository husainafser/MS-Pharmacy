import { z } from "zod";
import type { SmsConfig } from "./sms.types";

const schema = z.object({
  SMS_PROVIDER: z.enum(["console"]).default("console")
});

/** Add a vendor name to the enum above when its adapter exists, then read its keys here. */
export function loadSmsConfig(source: Record<string, string | undefined> = process.env): SmsConfig {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid SMS config:\n${z.prettifyError(result.error)}`);
  return { provider: result.data.SMS_PROVIDER };
}
