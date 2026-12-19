import { z } from "zod";
import type { EmailConfig } from "./email.types";

const schema = z.object({
  EMAIL_PROVIDER: z.enum(["console"]).default("console")
});

/** Add a vendor name to the enum above when its adapter exists, then read its keys here. */
export function loadEmailConfig(source: Record<string, string | undefined> = process.env): EmailConfig {
  const result = schema.safeParse(source);
  if (!result.success) throw new Error(`Invalid email config:\n${z.prettifyError(result.error)}`);
  return { provider: result.data.EMAIL_PROVIDER };
}
