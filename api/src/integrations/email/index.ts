export { loadEmailConfig } from "./email.config";
export { getEmailProvider, resetEmailProviderForTests, sendEmail } from "./email.service";
export type { EmailConfig, EmailProvider, SendEmailInput, SendEmailResult } from "./email.types";
